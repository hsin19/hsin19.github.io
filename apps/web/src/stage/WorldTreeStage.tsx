import { lazy, Suspense, useEffect, useRef, useState } from "react";
import canopyCutoutImg from "../assets/canopy-cutout.webp";
import cloudsBankImg from "../assets/clouds-bank.webp";
import rootMistFgImg from "../assets/root-mist-fg.webp";
import skyBackdropImg from "../assets/sky-backdrop.webp";
import skyMoonImg from "../assets/sky-moon.webp";
import worldGroundBlurImg from "../assets/world-ground-blur.webp";
import worldGroundImg from "../assets/world-ground.webp";
import worldTreeImg from "../assets/world-tree.webp";
import { useMotion } from "../lib/use-motion.ts";
import { WORLD_DIVE_EVENT, WORLD_JUMP_EVENT, type WorldJumpDetail } from "../lib/world-jump.ts";
import SunRays from "./SunRays.tsx";
import { cameraOffsets, REALM_LANDMARKS } from "./world-landmarks.ts";

const LazyWorldEffectsLayer = lazy(() => import("./WorldEffectsLayer.tsx"));
const COVER_LOCK_FALLBACK_MS = 8000;
const WORLD_LOCK_FALLBACK_MS = 15_000;

/** Resolves once an <img> finishes loading (or fails) and decodes, pushing any listener cleanups into `cleanups`. */
function waitForImage(img: HTMLImageElement, cleanups: (() => void)[]): Promise<void> {
    return new Promise<void>((resolve) => {
        const finish = () => {
            if (img.naturalWidth > 0 && typeof img.decode === "function") {
                void img.decode().then(resolve, resolve);
            } else {
                resolve();
            }
        };
        if (img.complete) {
            finish();
            return;
        }
        const onDone = () => {
            img.removeEventListener("load", onDone);
            img.removeEventListener("error", onDone);
            finish();
        };
        img.addEventListener("load", onDone, { once: true });
        img.addEventListener("error", onDone, { once: true });
        cleanups.push(() => {
            img.removeEventListener("load", onDone);
            img.removeEventListener("error", onDone);
        });
    });
}

interface Particle {
    x: number;
    y: number;
    vx: number;
    vy: number;
    size: number;
    rot: number;
    vrot: number;
    leaf: boolean;
    phase: number;
}

/** Where the camera is, and how dark the veil over it. */
interface CameraFrame {
    scale: number;
    xPercent: number;
    yPercent: number;
    abyss: number;
}

const WORLD_OTHER = { scale: 1.38, xPercent: 0, yPercent: -10 };
const WORLD_HORIZON = { scale: 1.02, xPercent: 0, yPercent: 0 };

/**
 * Single-tree four-act World Tree stage:
 * - Act 1 (#top): 4K azure sky + domed emerald summit canopy + 2-layer cloud dive.
 * - Act 2 (#path): Colossal standalone trunk locked in close-up over a softly out-of-focus
 *   horizon (world-ground-blur.webp) — roots remain below frame while scrolling the experience list.
 * - Act 2 -> Act 3 (#work-intro): Zero-cloud optical Rack Focus + Pull-Back; the blurred horizon
 *   snaps to 4K clarity while the exact same tree scales down and plants into foreground root mist.
 * - Act 3 -> Act 4 (#work -> #contact): Camera glides across all four landmarks to the full horizon.
 */
export default function WorldTreeStage({ onWorldReady }: { onWorldReady?: () => void }) {
    const stageRef = useRef<HTMLDivElement>(null);
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const skyImgRef = useRef<HTMLImageElement>(null);
    const moonImgRef = useRef<HTMLImageElement>(null);
    const canopyImgRef = useRef<HTMLImageElement>(null);
    const cloudsImgRef = useRef<HTMLImageElement>(null);
    const groundBlurImgRef = useRef<HTMLImageElement>(null);
    const groundImgRef = useRef<HTMLImageElement>(null);
    const treeImgRef = useRef<HTMLImageElement>(null);
    const rootMistImgRef = useRef<HTMLImageElement>(null);
    const abyssRef = useRef(0);

    const [startedAway] = useState(() => window.location.hash.length > 1 || window.scrollY > 0);
    const [coverState, setCoverState] = useState<"loading" | "fading" | "instant">("loading");
    const [worldState, setWorldState] = useState<"loading" | "fading" | "instant">("loading");
    const [awayFromCover, setAwayFromCover] = useState(startedAway);
    const [returnedToCover, setReturnedToCover] = useState(false);
    const coverReady = coverState !== "loading";
    const worldReady = worldState !== "loading";
    const loadWorld = coverReady || awayFromCover;
    const loadCover = !startedAway || worldReady || returnedToCover;

    // Wake behind-the-cover assets immediately if the visitor navigates before the cover finishes decoding.
    useEffect(() => {
        if (awayFromCover) return;
        const wake = () => setAwayFromCover(true);
        window.addEventListener("scroll", wake, { once: true, passive: true });
        window.addEventListener("hashchange", wake, { once: true });
        window.addEventListener(WORLD_JUMP_EVENT, wake, { once: true });
        window.addEventListener(WORLD_DIVE_EVENT, wake, { once: true });
        return () => {
            window.removeEventListener("scroll", wake);
            window.removeEventListener("hashchange", wake);
            window.removeEventListener(WORLD_JUMP_EVENT, wake);
            window.removeEventListener(WORLD_DIVE_EVENT, wake);
        };
    }, [awayFromCover]);

    // When landing directly on a section hash, wake the cover immediately if the visitor returns to #top before the world finishes.
    useEffect(() => {
        if (loadCover) return;
        const onScroll = () => {
            if (window.scrollY < window.innerHeight) setReturnedToCover(true);
        };
        const onHash = () => {
            if (!window.location.hash || window.location.hash === "#top") setReturnedToCover(true);
        };
        window.addEventListener("scroll", onScroll, { passive: true });
        window.addEventListener("hashchange", onHash);
        return () => {
            window.removeEventListener("scroll", onScroll);
            window.removeEventListener("hashchange", onHash);
        };
    }, [loadCover]);

    // Stage 1: reveal the three cover plates together once all are decoded, so slow links never pop sky, moon, and canopy in piecemeal.
    useEffect(() => {
        if (!loadCover || coverReady) return;
        const images = [skyImgRef.current, moonImgRef.current, canopyImgRef.current].filter(
            (img): img is HTMLImageElement => img !== null,
        );
        if (images.length === 0) return;

        // Already decoded in browser cache (reload or returning from /admin): show immediately with no fade flash.
        if (images.every((img) => img.complete && img.naturalWidth > 0)) {
            setCoverState("instant");
            return;
        }

        let cancelled = false;
        const cleanups: (() => void)[] = [];
        const timeout = window.setTimeout(() => {
            if (!cancelled) setCoverState("fading");
        }, COVER_LOCK_FALLBACK_MS);

        void Promise.all(images.map((img) => waitForImage(img, cleanups))).then(() => {
            window.clearTimeout(timeout);
            if (!cancelled) setCoverState("fading");
        });

        return () => {
            cancelled = true;
            window.clearTimeout(timeout);
            for (const cleanup of cleanups) cleanup();
        };
    }, [loadCover, coverReady]);

    // Stage 2: wait until the behind-the-cover continent and dive plates finish decoding before revealing them and unlocking the journey.
    useEffect(() => {
        if (!loadWorld || worldReady) return;
        const images = [
            cloudsImgRef.current,
            groundBlurImgRef.current,
            treeImgRef.current,
            groundImgRef.current,
            rootMistImgRef.current,
        ].filter((img): img is HTMLImageElement => img !== null);
        if (images.length === 0) return;

        if (images.every((img) => img.complete && img.naturalWidth > 0)) {
            setWorldState("instant");
            return;
        }

        let cancelled = false;
        const cleanups: (() => void)[] = [];
        const timeout = window.setTimeout(() => {
            if (!cancelled) setWorldState("fading");
        }, WORLD_LOCK_FALLBACK_MS);

        void Promise.all(images.map((img) => waitForImage(img, cleanups))).then(() => {
            window.clearTimeout(timeout);
            if (!cancelled) setWorldState("fading");
        });

        return () => {
            cancelled = true;
            window.clearTimeout(timeout);
            for (const cleanup of cleanups) cleanup();
        };
    }, [loadWorld, worldReady]);

    useEffect(() => {
        if (worldReady) onWorldReady?.();
    }, [worldReady, onWorldReady]);

    useMotion(stageRef, (gsap) => {
        const topEl = document.getElementById("top");
        const pathEl = document.getElementById("path");
        const workIntroEl = document.getElementById("work-intro");
        const workOtherEl = document.getElementById("work-other");
        const contactEl = document.getElementById("contact");
        if (!topEl || !pathEl || !workIntroEl || !contactEl) return;

        const isWide = window.innerWidth >= 1024;
        // Act 2 stays locked on the upper/mid braided trunk so roots never float into view during long timeline scrolling.
        const trunkStart = {
            scale: isWide ? 3.65 : 3.1,
            xPercent: isWide ? 18 : 0,
            yPercent: isWide ? 36 : 32,
        };
        const trunkHold = {
            scale: isWide ? 3.55 : 3.02,
            xPercent: isWide ? 17.5 : 0,
            yPercent: isWide ? 32 : 29,
        };
        const worldBase = {
            scale: 1.56,
            xPercent: isWide ? 12 : 0,
            yPercent: -2,
        };

        const [firstLandmark, ...nextLandmarks] = REALM_LANDMARKS;
        if (!firstLandmark) return;
        const firstCamera = cameraOffsets(firstLandmark, !isWide);
        const firstRealmEl = document.querySelector<HTMLElement>(
            `[data-realm="${firstLandmark.id}"]`,
        );

        // Initial Act 1 multiplane staging.
        gsap.set(".plate-sky", { opacity: 1, scale: 1.08, yPercent: 0 });
        gsap.set(".cover-sun", { opacity: 1 });
        gsap.set(".canopy-cutout", {
            opacity: 1,
            yPercent: 0,
            scale: 1.04,
            transformOrigin: "50% 100%",
        });
        gsap.set(".cloud-dive-back", { opacity: 0, yPercent: 95, scale: 1.15 });
        gsap.set(".cloud-dive-front", { opacity: 0, yPercent: 112, scale: 1.24, scaleX: -1.24 });
        gsap.set(".cloud-mist-dive", { opacity: 0 });
        gsap.set(".world-camera", { opacity: 0, ...trunkStart });
        gsap.set(".plate-ground-blur", { opacity: 1 });
        gsap.set(".plate-ground", { opacity: 0 });
        gsap.set(".world-effects-layer", { opacity: 0 });
        gsap.set(".tree-shadow", { opacity: 0 });
        gsap.set(".root-mist-fg", { opacity: 0 });
        gsap.set(".abyss-veil", { opacity: 0.14 });

        // Subtle two-depth pointer parallax: the canopy shifts more than the continent, and the sky behind it not at all.
        const onPointerMove = window.matchMedia("(pointer: fine)").matches
            ? (() => {
                  const bgRig = stageRef.current?.querySelector<HTMLElement>(".parallax-back");
                  const fgRig = stageRef.current?.querySelector<HTMLElement>(".parallax-front");
                  if (!bgRig || !fgRig) return null;
                  const bgX = gsap.quickTo(bgRig, "x", { duration: 1, ease: "power2.out" });
                  const bgY = gsap.quickTo(bgRig, "y", { duration: 1, ease: "power2.out" });
                  const fgX = gsap.quickTo(fgRig, "x", { duration: 0.85, ease: "power2.out" });
                  const fgY = gsap.quickTo(fgRig, "y", { duration: 0.85, ease: "power2.out" });
                  const handler = (event: PointerEvent) => {
                      const nx = (event.clientX / window.innerWidth - 0.5) * 2;
                      const ny = (event.clientY / window.innerHeight - 0.5) * 2;
                      bgX(-nx * 9);
                      bgY(-ny * 6);
                      fgX(-nx * 18);
                      fgY(-ny * 10);
                  };
                  window.addEventListener("pointermove", handler, { passive: true });
                  return handler;
              })()
            : null;

        // Act 1 -> Act 2: Domed canopy rises overhead -> clouds sweep across -> colossal trunk unveiled over softly blurred horizon.
        const diveTl = gsap.timeline({
            scrollTrigger: {
                trigger: topEl,
                start: "top top",
                end: "bottom top",
                scrub: 0.4,
            },
        });
        diveTl
            .to(".plate-sky", { yPercent: -5, scale: 1.12, ease: "none", duration: 0.55 }, 0)
            // Grows from the bottom edge first, because visitors can stop here and lifting it would show where the art ends.
            .to(".canopy-cutout", { scale: 1.45, ease: "none", duration: 0.24 }, 0)
            .to(
                ".canopy-cutout",
                { yPercent: -102, scale: 1.7, ease: "power1.in", duration: 0.32 },
                0.24,
            )
            .to(".canopy-cutout", { opacity: 0, ease: "none", duration: 0.14 }, 0.42)
            .to(
                ".cloud-dive-back",
                { yPercent: -124, scale: 1.28, ease: "none", duration: 0.72 },
                0.16,
            )
            .to(".cloud-dive-back", { opacity: 1, ease: "power1.out", duration: 0.18 }, 0.16)
            .to(".cloud-dive-back", { opacity: 0, ease: "power1.in", duration: 0.22 }, 0.66)
            .to(
                ".cloud-dive-front",
                { yPercent: -130, scale: 1.38, scaleX: -1.38, ease: "none", duration: 0.7 },
                0.2,
            )
            .to(".cloud-dive-front", { opacity: 1, ease: "power1.out", duration: 0.18 }, 0.2)
            .to(".cloud-dive-front", { opacity: 0, ease: "power1.in", duration: 0.22 }, 0.68)
            .to(".cloud-mist-dive", { opacity: 0.52, ease: "power1.inOut", duration: 0.16 }, 0.36)
            .to(".cloud-mist-dive", { opacity: 0, ease: "power1.out", duration: 0.2 }, 0.54)
            .to([".plate-sky", ".cover-sun"], { opacity: 0, ease: "none", duration: 0.12 }, 0.46)
            .to(".world-camera", { opacity: 1, ease: "none", duration: 0.14 }, 0.46);

        // Several pages can be scrolling in or out at once after a jump. So none of them moves the camera itself: each
        // reports how far along it is, and the camera follows from all of them in page order, whichever reports last.
        const legs: { frame: CameraFrame; eased: (t: number) => number; progress: number }[] = [];
        const frameCamera = () => {
            const now: CameraFrame = { ...trunkStart, abyss: 0.14 };
            for (const { frame, eased, progress } of legs) {
                const t = eased(progress);
                now.scale += (frame.scale - now.scale) * t;
                now.xPercent += (frame.xPercent - now.xPercent) * t;
                now.yPercent += (frame.yPercent - now.yPercent) * t;
                now.abyss += (frame.abyss - now.abyss) * progress;
            }
            const { abyss, ...camera } = now;
            gsap.set(".world-camera", camera);
            gsap.set(".abyss-veil", { opacity: abyss });
        };
        /** Moves the camera on to `frame` while `timeline` plays. To be called in page order. */
        const addLeg = (timeline: gsap.core.Timeline, frame: CameraFrame, ease: string) => {
            const leg = { frame, eased: gsap.parseEase(ease), progress: 0 };
            legs.push(leg);
            // A setter and not onUpdate, which GSAP skips when it restores a timeline after a resize.
            const playhead = {
                get progress() {
                    return leg.progress;
                },
                set progress(value: number) {
                    leg.progress = value;
                    frameCamera();
                },
            };
            timeline.fromTo(
                playhead,
                { progress: 0 },
                { progress: 1, ease: "none", duration: 1, immediateRender: false },
                0,
            );
        };

        // Act 2: Trunk remains practically anchored (only subtle breath) while scrolling through the career timeline.
        const trunkScrollTl = gsap.timeline({
            scrollTrigger: {
                trigger: pathEl,
                start: "top top",
                end: "bottom bottom",
                scrub: 0.5,
            },
        });
        addLeg(trunkScrollTl, { ...trunkHold, abyss: 0.14 }, "none");

        // Act 2 -> Projects Intro (#work-intro): Zero-cloud optical Rack Focus + Pull-Back into the 4K continent.
        const rackFocusTl = gsap.timeline({
            scrollTrigger: {
                trigger: workIntroEl,
                start: "top bottom",
                end: "top top",
                scrub: 0.45,
            },
        });
        addLeg(rackFocusTl, { ...worldBase, abyss: 0.14 }, "power2.inOut");
        rackFocusTl
            .fromTo(
                ".plate-ground",
                { opacity: 0 },
                { opacity: 1, ease: "power2.inOut", duration: 0.85, immediateRender: false },
                0.05,
            )
            .fromTo(
                ".world-effects-layer",
                { opacity: 0 },
                { opacity: 1, ease: "power2.inOut", duration: 0.8, immediateRender: false },
                0.2,
            )
            .fromTo(
                ".plate-ground-blur",
                { opacity: 1 },
                { opacity: 0, ease: "power2.inOut", duration: 0.85, immediateRender: false },
                0.15,
            )
            .fromTo(
                ".tree-shadow",
                { opacity: 0 },
                { opacity: 0.44, ease: "power2.inOut", duration: 0.8, immediateRender: false },
                0.18,
            )
            .fromTo(
                ".root-mist-fg",
                { opacity: 0 },
                { opacity: 0.62, ease: "power2.inOut", duration: 0.78, immediateRender: false },
                0.22,
            );

        // Projects Intro -> First ground project: Pan smoothly from the trunk base to the coastal harbor & sailboat.
        if (firstRealmEl) {
            const landTl = gsap.timeline({
                scrollTrigger: {
                    trigger: firstRealmEl,
                    start: "top bottom",
                    end: "top top",
                    scrub: 0.45,
                },
            });
            addLeg(landTl, { ...firstCamera, abyss: firstLandmark.abyssOpacity }, "power2.inOut");
        }

        // Act 3: from one ground landmark to the next.
        for (const landmark of nextLandmarks) {
            const stopEl = document.querySelector<HTMLElement>(`[data-realm="${landmark.id}"]`);
            if (!stopEl) continue;
            const target = cameraOffsets(landmark, !isWide);

            const realmTl = gsap.timeline({
                scrollTrigger: {
                    trigger: stopEl,
                    start: "top bottom",
                    end: "top top",
                    scrub: 0.45,
                    onUpdate: (self) => {
                        if (landmark.id === "homelab") {
                            abyssRef.current = self.progress;
                        }
                    },
                },
            });
            addLeg(realmTl, { ...target, abyss: landmark.abyssOpacity }, "power2.inOut");
        }

        // Dedicated Other Open Source page: lift halfway out of the root chasm toward the wider vista.
        if (workOtherEl) {
            const liftTl = gsap.timeline({
                scrollTrigger: {
                    trigger: workOtherEl,
                    start: "top bottom",
                    end: "top top",
                    scrub: 0.45,
                    onUpdate: (self) => {
                        abyssRef.current = Math.max(0, 1 - self.progress * 1.3);
                    },
                },
            });
            addLeg(liftTl, { ...WORLD_OTHER, abyss: 0.28 }, "power2.inOut");
        }

        // Act 4: Dramatic full-world panorama pull-back reveal synced with the #contact page flip.
        const revealTl = gsap.timeline({
            scrollTrigger: {
                trigger: contactEl,
                start: "top bottom",
                end: "top top",
                scrub: 0.45,
                onUpdate: (self) => {
                    if (!workOtherEl) {
                        abyssRef.current = Math.max(0, 1 - self.progress * 1.4);
                    }
                },
            },
        });
        addLeg(revealTl, { ...WORLD_HORIZON, abyss: 0.14 }, "power2.out");

        // Direct-line camera flight when jumping straight to a project/page without killing ScrollTriggers.
        let activeJumpTl: gsap.core.Timeline | null = null;
        const onWorldJump = (event: Event) => {
            const detail = (event as CustomEvent<WorldJumpDetail>).detail;
            const cameraEl = stageRef.current?.querySelector<HTMLElement>(".world-camera");
            const groundEl = stageRef.current?.querySelector<HTMLElement>(".plate-ground");
            const effectsEls =
                stageRef.current?.querySelectorAll<HTMLElement>(".world-effects-layer");
            const blurEl = stageRef.current?.querySelector<HTMLElement>(".plate-ground-blur");
            const shadowEl = stageRef.current?.querySelector<HTMLElement>(".tree-shadow");
            const mistEl = stageRef.current?.querySelector<HTMLElement>(".root-mist-fg");
            const abyssEl = stageRef.current?.querySelector<HTMLElement>(".abyss-veil");
            if (!cameraEl || !groundEl || !blurEl || !shadowEl || !mistEl || !abyssEl) return;

            activeJumpTl?.kill();

            const fromCamera = {
                xPercent: Number(gsap.getProperty(cameraEl, "xPercent")),
                yPercent: Number(gsap.getProperty(cameraEl, "yPercent")),
                scale: Number(gsap.getProperty(cameraEl, "scale")),
            };
            const fromGround = Number(gsap.getProperty(groundEl, "opacity"));
            const fromBlur = Number(gsap.getProperty(blurEl, "opacity"));
            const fromShadow = Number(gsap.getProperty(shadowEl, "opacity"));
            const fromMist = Number(gsap.getProperty(mistEl, "opacity"));
            const fromAbyss = Number(gsap.getProperty(abyssEl, "opacity"));

            const targetEl = document.getElementById(detail.targetId);
            const realmId = targetEl?.dataset.realm;
            const landmark = REALM_LANDMARKS.find((item) => item.id === realmId);

            let toCamera = WORLD_HORIZON;
            let toAbyss = 0.14;
            let toAbyssParticles = 0;

            if (landmark) {
                toCamera = cameraOffsets(landmark, !isWide);
                toAbyss = landmark.abyssOpacity;
                toAbyssParticles = landmark.id === "homelab" ? 1 : 0;
            } else if (detail.targetId === "work-other") {
                toCamera = WORLD_OTHER;
                toAbyss = 0.28;
            } else if (detail.targetId === "work-intro") {
                toCamera = worldBase;
                toAbyss = 0.14;
            }

            // Microtask runs right after HomePage's immediate scroll + ScrollTrigger sync, before paint.
            // Crucially uses overwrite: false so none of the ScrollTrigger scrub tweens are killed.
            queueMicrotask(() => {
                const tl = gsap.timeline({
                    onComplete: () => {
                        activeJumpTl = null;
                    },
                });
                tl.fromTo(
                    cameraEl,
                    fromCamera,
                    { ...toCamera, duration: 0.82, ease: "power3.inOut", overwrite: false },
                    0,
                );
                if (fromGround < 0.99) {
                    tl.fromTo(
                        groundEl,
                        { opacity: fromGround },
                        { opacity: 1, duration: 0.55, ease: "power2.out", overwrite: false },
                        0,
                    );
                    if (effectsEls && effectsEls.length > 0) {
                        tl.to(
                            effectsEls,
                            { opacity: 1, duration: 0.55, ease: "power2.out", overwrite: false },
                            0,
                        );
                    }
                }
                if (fromBlur > 0.01) {
                    tl.fromTo(
                        blurEl,
                        { opacity: fromBlur },
                        { opacity: 0, duration: 0.55, ease: "power2.out", overwrite: false },
                        0,
                    );
                }
                if (fromShadow < 0.43) {
                    tl.fromTo(
                        shadowEl,
                        { opacity: fromShadow },
                        { opacity: 0.44, duration: 0.55, ease: "power2.out", overwrite: false },
                        0,
                    );
                }
                if (fromMist < 0.61) {
                    tl.fromTo(
                        mistEl,
                        { opacity: fromMist },
                        { opacity: 0.62, duration: 0.55, ease: "power2.out", overwrite: false },
                        0,
                    );
                }
                tl.fromTo(
                    abyssEl,
                    { opacity: fromAbyss },
                    { opacity: toAbyss, duration: 0.72, ease: "power2.out", overwrite: false },
                    0,
                );
                abyssRef.current = toAbyssParticles;

                const targetCard = targetEl?.querySelector<HTMLElement>(".realm-card");
                if (targetCard) {
                    tl.fromTo(
                        targetCard,
                        { opacity: 0, y: 18 },
                        {
                            opacity: 1,
                            y: 0,
                            duration: 0.5,
                            ease: "power3.out",
                            clearProps: "transform,opacity",
                            overwrite: false,
                        },
                        0.24,
                    );
                }
                activeJumpTl = tl;
            });
        };
        window.addEventListener(WORLD_JUMP_EVENT, onWorldJump);

        return () => {
            activeJumpTl?.kill();
            window.removeEventListener(WORLD_JUMP_EVENT, onWorldJump);
            if (onPointerMove) window.removeEventListener("pointermove", onPointerMove);
        };
    });

    // Ambient sunlit leaves & cyan root-cavern motes (disabled under reduced motion).
    useEffect(() => {
        if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
        const canvas = canvasRef.current;
        if (!canvas) return;
        const ctx = canvas.getContext("2d");
        if (!ctx) return;

        const particles: Particle[] = Array.from({ length: 34 }, () => ({
            x: Math.random(),
            y: Math.random(),
            vx: (Math.random() - 0.32) * 0.00038,
            vy: 0.0002 + Math.random() * 0.00038,
            size: 2 + Math.random() * 3.8,
            rot: Math.random() * Math.PI * 2,
            vrot: (Math.random() - 0.5) * 0.025,
            leaf: Math.random() > 0.45,
            phase: Math.random() * Math.PI * 2,
        }));

        const resize = () => {
            const dpr = Math.min(window.devicePixelRatio || 1, 2);
            canvas.width = Math.floor(window.innerWidth * dpr);
            canvas.height = Math.floor(window.innerHeight * dpr);
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        };
        resize();
        window.addEventListener("resize", resize);

        let rafId = 0;
        let time = 0;
        const frame = () => {
            time += 0.016;
            const width = window.innerWidth;
            const height = window.innerHeight;
            ctx.clearRect(0, 0, width, height);

            const cyanMix = abyssRef.current;
            for (const p of particles) {
                p.x += p.vx + Math.sin(time + p.phase) * 0.00014;
                p.y += cyanMix > 0.45 ? -p.vy * 1.1 : p.vy;
                p.rot += p.vrot;
                if (p.x > 1.05) p.x = -0.05;
                if (p.x < -0.05) p.x = 1.05;
                if (p.y > 1.05) p.y = -0.05;
                if (p.y < -0.05) p.y = 1.05;

                ctx.save();
                ctx.translate(p.x * width, p.y * height);
                ctx.rotate(p.rot);
                if (cyanMix > 0.45) {
                    const alpha = 0.35 + 0.35 * Math.sin(time * 2.4 + p.phase);
                    ctx.fillStyle = `rgba(98, 229, 255, ${alpha.toFixed(2)})`;
                    ctx.beginPath();
                    ctx.arc(0, 0, p.size * 0.55, 0, Math.PI * 2);
                    ctx.fill();
                } else if (p.leaf) {
                    ctx.fillStyle = "rgba(182, 232, 138, 0.65)";
                    ctx.beginPath();
                    ctx.ellipse(0, 0, p.size * 1.3, p.size * 0.5, 0, 0, Math.PI * 2);
                    ctx.fill();
                } else {
                    const alpha = 0.28 + 0.25 * Math.sin(time * 2 + p.phase);
                    ctx.fillStyle = `rgba(255, 245, 212, ${alpha.toFixed(2)})`;
                    ctx.beginPath();
                    ctx.arc(0, 0, p.size * 0.45, 0, Math.PI * 2);
                    ctx.fill();
                }
                ctx.restore();
            }
            rafId = requestAnimationFrame(frame);
        };
        const onVisibilityChange = () => {
            if (document.hidden) {
                cancelAnimationFrame(rafId);
                rafId = 0;
            } else if (rafId === 0) {
                rafId = requestAnimationFrame(frame);
            }
        };
        if (!document.hidden) rafId = requestAnimationFrame(frame);
        document.addEventListener("visibilitychange", onVisibilityChange);

        return () => {
            cancelAnimationFrame(rafId);
            document.removeEventListener("visibilitychange", onVisibilityChange);
            window.removeEventListener("resize", resize);
        };
    }, []);

    const coverRevealClass =
        coverState === "instant"
            ? "opacity-100"
            : coverState === "fading"
              ? "opacity-100 transition-opacity duration-500 ease-out"
              : "opacity-0";
    const worldRevealClass =
        worldState === "instant"
            ? "opacity-100"
            : worldState === "fading"
              ? "opacity-100 transition-opacity duration-500 ease-out"
              : "opacity-0";

    return (
        <div
            ref={stageRef}
            className="pointer-events-none fixed inset-0 z-0 overflow-hidden bg-sky-deep"
            aria-hidden="true"
        >
            {/* Act 1 sky. Outside the rigs, because it is too far away to sway with the pointer. */}
            <div className="plate-sky cover-sky-base world-frame absolute inset-0 overflow-hidden">
                {/* Its left and right ends meet, so two of them side by side drift on forever. */}
                <div
                    className={`cloud-drift cover-clouds absolute top-1/2 left-0 [transform:translateY(-50%)] ${coverRevealClass}`}
                >
                    {loadCover && (
                        <>
                            <img ref={skyImgRef} src={skyBackdropImg} alt="" fetchPriority="high" />
                            <img src={skyBackdropImg} alt="" />
                        </>
                    )}
                </div>
                {/* The moon stays where it is while the clouds go by. */}
                <div className="absolute top-1/2 left-1/2 aspect-video w-[max(100cqw,calc(100cqh*16/9))] -translate-x-1/2 -translate-y-1/2">
                    {loadCover && (
                        <img
                            ref={moonImgRef}
                            src={skyMoonImg}
                            alt=""
                            fetchPriority="high"
                            className={`absolute top-[14.676%] left-[70.443%] w-[13.542%] ${coverRevealClass}`}
                        />
                    )}
                </div>
            </div>
            {/* Background multiplane rig: 16:9-locked single World Tree over Rack-Focus continent */}
            <div className="parallax-back absolute -inset-4">
                <div className="world-frame absolute inset-0 flex items-center justify-center overflow-hidden">
                    <div className="world-camera relative opacity-0">
                        {/* Act 2 Rack-Focus out-of-focus horizon (cross-fades cleanly into 4K ground at 60fps) */}
                        <div className="plate-ground-blur absolute inset-0 h-full w-full">
                            {loadWorld && (
                                <img
                                    ref={groundBlurImgRef}
                                    src={worldGroundBlurImg}
                                    alt=""
                                    className={`h-full w-full ${worldRevealClass}`}
                                />
                            )}
                        </div>
                        {/* Act 3 & Act 4 sharp 4K treeless continent */}
                        <div className="plate-ground absolute inset-0 h-full w-full opacity-0">
                            {loadWorld && (
                                <img
                                    ref={groundImgRef}
                                    src={worldGroundImg}
                                    alt=""
                                    className={`h-full w-full ${worldRevealClass}`}
                                />
                            )}
                        </div>
                        {/* 16:9 world-aligned ground effects (rivers, waterfalls, departing sailboat, beacon beam, crystal core). */}
                        <div
                            data-world-effects="ground"
                            className="world-effects-layer pointer-events-none absolute inset-0 opacity-0"
                        >
                            {worldReady && (
                                <Suspense fallback={null}>
                                    <LazyWorldEffectsLayer layer="ground" />
                                </Suspense>
                            )}
                        </div>
                        {/* Grounding contact shadow directly beneath the World Tree roots */}
                        <div className="tree-shadow pointer-events-none absolute top-[53%] left-[33%] h-[13%] w-[34%] rounded-full bg-[radial-gradient(ellipse_50%_50%_at_50%_50%,rgba(8,26,34,0.44)_0%,rgba(12,34,42,0.16)_52%,transparent_100%)] opacity-0 blur-md" />
                        {/* Exact 4x standalone World Tree locked 1:1 to the continent */}
                        <div className="plate-tree absolute top-[3.0423%] left-[29.4643%] h-[60.4497%] w-[41.0714%]">
                            {loadWorld && (
                                <img
                                    ref={treeImgRef}
                                    src={worldTreeImg}
                                    alt=""
                                    className={`h-full w-full ${worldRevealClass}`}
                                />
                            )}
                        </div>
                        {/* Foreground mountain mist hugging the lower root tips so the tree embeds seamlessly into the ridge */}
                        <div className="root-mist-fg absolute top-[48%] left-[32%] h-[20%] w-[38%] opacity-0">
                            {loadWorld && (
                                <img
                                    ref={rootMistImgRef}
                                    src={rootMistFgImg}
                                    alt=""
                                    className={`h-full w-full ${worldRevealClass}`}
                                />
                            )}
                        </div>
                        {/* 16:9 world-aligned foreground wildlife (golden finches soaring over Finchie's Treasury Vault). */}
                        <div
                            data-world-effects="foreground"
                            className="world-effects-layer pointer-events-none absolute inset-0 opacity-0"
                        >
                            {worldReady && (
                                <Suspense fallback={null}>
                                    <LazyWorldEffectsLayer layer="foreground" />
                                </Suspense>
                            )}
                        </div>
                    </div>
                </div>
            </div>

            {/* Foreground multiplane rig: domed Act 1 canopy crown & 2-layer dive clouds */}
            <div className="parallax-front absolute -inset-6">
                <div className="canopy-cutout absolute inset-x-0 -bottom-8 h-[52vh] min-h-[290px] w-full sm:h-[56vh]">
                    {loadCover && (
                        <img
                            ref={canopyImgRef}
                            src={canopyCutoutImg}
                            alt=""
                            fetchPriority="high"
                            className={`h-full w-full object-cover object-top ${coverRevealClass}`}
                        />
                    )}
                </div>
                {/* Over the treetop too, so that it lights up where the rays land. */}
                <div className="cover-sun absolute inset-0">
                    <SunRays over="cover" />
                </div>
                <div className="cloud-mist-dive pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_95%_75%_at_50%_50%,rgba(248,252,255,0.96)_15%,rgba(224,240,255,0.78)_62%,rgba(205,228,248,0.45)_100%)] opacity-0" />
                <div className="cloud-dive-back absolute inset-x-0 -top-[12vh] h-[124vh] w-full opacity-0">
                    {loadWorld && (
                        <img
                            ref={cloudsImgRef}
                            src={cloudsBankImg}
                            alt=""
                            className={`h-full w-full object-cover ${worldRevealClass}`}
                        />
                    )}
                </div>
                <div className="cloud-dive-front absolute inset-x-0 -top-[6vh] h-[124vh] w-full opacity-0">
                    {loadWorld && (
                        <img
                            src={cloudsBankImg}
                            alt=""
                            className={`h-full w-full object-cover ${worldRevealClass}`}
                        />
                    )}
                </div>
            </div>

            {/* Subtle sky readability & root-cavern depth veil */}
            <div className="abyss-veil pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_44%,rgba(8,24,40,0.08)_18%,rgba(5,14,24,0.72)_100%)] opacity-20" />

            {/* Ambient leaves / sun motes / cyan root spores */}
            <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" />
        </div>
    );
}
