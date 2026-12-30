import { type RefObject, useEffect, useRef, useState } from "react";
import canopyCutoutImg from "../assets/canopy-cutout.avif";
import cloudsBankImg from "../assets/clouds-bank.avif";
import rootMistFgImg from "../assets/root-mist-fg.webp";
import skyBackdropImg from "../assets/sky-backdrop.avif";
import worldGroundBlurImg from "../assets/world-ground-blur.avif";
import worldGroundImg from "../assets/world-ground.avif";
import worldTreeImg from "../assets/world-tree.avif";
import { useMotion } from "../lib/use-motion.ts";
import { WORLD_JUMP_EVENT, type WorldJumpDetail } from "../lib/world-jump.ts";
import SunRays from "./SunRays.tsx";
import { cameraOffsets, REALM_LANDMARKS } from "./world-landmarks.ts";
import WorldEffectsLayer, { loadEffectPictures } from "./WorldEffectsLayer.tsx";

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

type Arrival = "loading" | "fading" | "instant";

const REVEAL: Record<Arrival, string> = {
    loading: "opacity-0",
    fading: "opacity-100 transition-opacity duration-500 ease-out",
    instant: "opacity-100",
};

/**
 * Follows the pictures `selector` finds, from when they are `wanted` until every one is decoded, so that they can show up
 * in one go. `loadOthers` loads what else has to be there. Pictures the browser still had need no fade.
 */
function useArrival(
    stageRef: RefObject<HTMLElement | null>,
    selector: string,
    wanted: boolean,
    loadOthers?: () => Promise<unknown>,
): Arrival {
    const [arrival, setArrival] = useState<Arrival>("loading");

    useEffect(() => {
        if (!wanted) return;
        const images = [...(stageRef.current?.querySelectorAll<HTMLImageElement>(selector) ?? [])];
        const cached = images.every((image) => image.complete && image.naturalWidth > 0);
        let cancelled = false;
        // Settled, because one missing picture must not hide all the others.
        void Promise.allSettled([...images.map((image) => image.decode()), loadOthers?.()]).then(
            () => {
                if (!cancelled) setArrival(cached ? "instant" : "fading");
            },
        );
        return () => {
            cancelled = true;
        };
    }, [stageRef, selector, wanted, loadOthers]);

    return arrival;
}

/**
 * Single-tree four-act World Tree stage:
 * - Act 1 (#top): 4K azure sky + domed emerald summit canopy + 2-layer cloud dive.
 * - Act 2 (#path): Colossal standalone trunk locked in close-up over a softly out-of-focus
 *   horizon (world-ground-blur.avif) — roots remain below frame while scrolling the experience list.
 * - Act 2 -> Act 3 (#work-intro): Zero-cloud optical Rack Focus + Pull-Back; the blurred horizon
 *   snaps to 4K clarity while the exact same tree scales down and plants into foreground root mist.
 * - Act 3 -> Act 4 (#work -> #contact): Camera glides across all four landmarks to the full horizon.
 */
export default function WorldTreeStage() {
    const stageRef = useRef<HTMLDivElement>(null);
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const abyssRef = useRef(0);
    const shadeRef = useRef<HTMLDivElement>(null);
    // The page is complete without the art, so nothing waits for it. The cover comes first; the world behind it follows, or
    // comes at once when the visitor leaves the cover.
    const [leftCover, setLeftCover] = useState(false);
    const cover = useArrival(stageRef, '[data-art="cover"] img', true);
    const wantsWorld = cover !== "loading" || leftCover;
    const world = useArrival(stageRef, '[data-art="world"] img', wantsWorld, loadEffectPictures);

    useEffect(() => {
        if (wantsWorld) return;
        const onScroll = () => {
            if (window.scrollY > 0) setLeftCover(true);
        };
        onScroll();
        window.addEventListener("scroll", onScroll, { passive: true });
        return () => window.removeEventListener("scroll", onScroll);
    }, [wantsWorld]);

    useEffect(() => {
        // From when a project's text comes up to the middle of the screen until it is nearly gone at the top.
        const shown = new Set<HTMLElement>();
        const observer = new IntersectionObserver(
            (entries) => {
                for (const { target, isIntersecting } of entries) {
                    if (isIntersecting) shown.add(target as HTMLElement);
                    else shown.delete(target as HTMLElement);
                }
                const sides = new Set([...shown].map((page) => page.dataset.side));
                shadeRef.current?.toggleAttribute("data-left", sides.has("left"));
                shadeRef.current?.toggleAttribute("data-right", sides.has("right"));
            },
            { rootMargin: "-15% 0px -50%" },
        );
        for (const page of document.querySelectorAll("[data-realm]")) observer.observe(page);
        return () => observer.disconnect();
    }, []);

    useMotion(
        stageRef,
        (gsap) => {
            const topEl = document.getElementById("top");
            const pathEl = document.getElementById("path");
            const workIntroEl = document.getElementById("work-intro");
            const workOtherEl = document.getElementById("work-other");
            const contactEl = document.getElementById("contact");
            if (!topEl || !pathEl || !workIntroEl || !contactEl) return;

            const isWide = window.innerWidth >= 1024;
            const stageRect = stageRef.current?.getBoundingClientRect();
            const stageAspect =
                stageRect && stageRect.height > 0
                    ? stageRect.width / stageRect.height
                    : window.innerWidth / window.innerHeight;
            // Upright screens have a project's text at the bottom, where .realm-shade-bottom is nearly black from here down. The
            // stage goes on below the window on iOS.
            const isUpright = window.matchMedia("(orientation: portrait)").matches;
            const rem = Number.parseFloat(getComputedStyle(document.documentElement).fontSize);
            const shaded =
                stageRect && isUpright
                    ? (stageRect.bottom - window.innerHeight + 12.5 * rem) / stageRect.height
                    : 0;
            // Act 2 stays locked on the upper/mid braided trunk so roots never float into view during long timeline scrolling.
            const trunkStart = {
                scale: isWide ? 3.65 : 3.25,
                xPercent: isWide ? 18 : 0,
                yPercent: isWide ? 42 : 36,
            };
            const trunkHold = {
                scale: isWide ? 3.55 : 3.18,
                xPercent: isWide ? 17.5 : 0,
                yPercent: isWide ? 38 : 33,
            };
            const worldBase = {
                scale: 1.56,
                xPercent: isWide ? 12 : 0,
                yPercent: -2,
            };

            const [firstLandmark, ...nextLandmarks] = REALM_LANDMARKS;
            if (!firstLandmark) return;
            const firstCamera = cameraOffsets(firstLandmark, isUpright, stageAspect, shaded);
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
            gsap.set(".cloud-dive-front", {
                opacity: 0,
                yPercent: 112,
                scale: 1.24,
                scaleX: -1.24,
            });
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
                .to(
                    ".cloud-mist-dive",
                    { opacity: 0.52, ease: "power1.inOut", duration: 0.16 },
                    0.36,
                )
                .to(".cloud-mist-dive", { opacity: 0, ease: "power1.out", duration: 0.2 }, 0.54)
                .to(
                    [".plate-sky", ".cover-sun"],
                    { opacity: 0, ease: "none", duration: 0.12 },
                    0.46,
                )
                .to(".world-camera", { opacity: 1, ease: "none", duration: 0.14 }, 0.46);

            // Several pages can be scrolling in or out at once after a jump. So none of them moves the camera itself: each
            // reports how far along it is, and the camera follows from all of them in page order, whichever reports last.
            const legs: { frame: CameraFrame; eased: (t: number) => number; progress: number }[] =
                [];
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
                addLeg(
                    landTl,
                    { ...firstCamera, abyss: firstLandmark.abyssOpacity },
                    "power2.inOut",
                );
            }

            // Act 3: from one ground landmark to the next.
            for (const landmark of nextLandmarks) {
                const stopEl = document.querySelector<HTMLElement>(`[data-realm="${landmark.id}"]`);
                if (!stopEl) continue;
                const target = cameraOffsets(landmark, isUpright, stageAspect, shaded);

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
                    toCamera = cameraOffsets(landmark, isUpright, stageAspect, shaded);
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
                                {
                                    opacity: 1,
                                    duration: 0.55,
                                    ease: "power2.out",
                                    overwrite: false,
                                },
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
        },
        "(orientation: portrait)",
    );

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
            canvas.width = Math.floor(canvas.clientWidth * dpr);
            canvas.height = Math.floor(canvas.clientHeight * dpr);
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        };
        resize();
        window.addEventListener("resize", resize);

        let rafId = 0;
        let time = 0;
        const frame = () => {
            time += 0.016;
            const width = canvas.clientWidth;
            const height = canvas.clientHeight;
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

    return (
        <div className="past-bars relative z-0">
            <div
                ref={stageRef}
                data-stage
                className="pointer-events-none fixed inset-x-0 -top-(--bleed-top) -bottom-(--bleed-bottom) overflow-hidden bg-(image:--world-haze)"
                aria-hidden="true"
            >
                {/* Act 1 sky. Outside the rigs, because it is too far away to sway with the pointer. */}
                <div className="plate-sky cover-sky-base world-frame absolute inset-0 overflow-hidden">
                    {/* Its left and right ends meet, so two of them side by side drift on forever. */}
                    <div
                        data-art="cover"
                        className={`cloud-drift cover-clouds absolute top-1/2 left-0 [transform:translateY(-50%)] ${REVEAL[cover]}`}
                    >
                        <img src={skyBackdropImg} alt="" fetchPriority="high" />
                        <img src={skyBackdropImg} alt="" />
                    </div>
                </div>

                {/* Background multiplane rig: 16:9-locked single World Tree over Rack-Focus continent */}
                <div
                    data-art="world"
                    className={`parallax-back absolute -inset-4 ${REVEAL[world]}`}
                >
                    <div className="world-frame absolute inset-0 flex items-center justify-center overflow-hidden">
                        <div className="world-camera relative opacity-0">
                            {/* Act 2 Rack-Focus out-of-focus horizon (cross-fades cleanly into 4K ground at 60fps) */}
                            <img
                                src={wantsWorld ? worldGroundBlurImg : undefined}
                                alt=""
                                className="plate-ground-blur absolute inset-0 h-full w-full"
                            />
                            {/* Act 3 & Act 4 sharp 4K treeless continent */}
                            <img
                                src={wantsWorld ? worldGroundImg : undefined}
                                alt=""
                                className="plate-ground absolute inset-0 h-full w-full opacity-0"
                            />
                            {/* 16:9 world-aligned ground effects (rivers, waterfalls, departing sailboat, beacon beam, crystal core). */}
                            <div
                                data-world-effects="ground"
                                className="world-effects-layer pointer-events-none absolute inset-0 opacity-0"
                            >
                                {wantsWorld && <WorldEffectsLayer layer="ground" />}
                            </div>
                            {/* Grounding contact shadow directly beneath the World Tree roots */}
                            <div className="tree-shadow pointer-events-none absolute top-[53%] left-[37%] h-[11%] w-[26%] rounded-full bg-[radial-gradient(ellipse_50%_50%_at_50%_50%,rgba(8,26,34,0.44)_0%,rgba(12,34,42,0.16)_52%,transparent_100%)] opacity-0 blur-md" />
                            {/* Exact 4x standalone World Tree locked 1:1 to the continent */}
                            <img
                                src={wantsWorld ? worldTreeImg : undefined}
                                alt=""
                                className="plate-tree absolute top-[4.7619%] left-[24.1815%] h-[55.0265%] w-[51.8601%]"
                            />
                            {/* Foreground mountain mist hugging the lower root tips so the tree embeds seamlessly into the ridge */}
                            <img
                                src={wantsWorld ? rootMistFgImg : undefined}
                                alt=""
                                className="root-mist-fg absolute top-[51%] left-[33%] h-[18%] w-[36%] opacity-0"
                            />
                            {/* 16:9 world-aligned foreground wildlife (golden finches soaring over Finchie's Treasury Vault). */}
                            <div
                                data-world-effects="foreground"
                                className="world-effects-layer pointer-events-none absolute inset-0 opacity-0"
                            >
                                {wantsWorld && <WorldEffectsLayer layer="foreground" />}
                            </div>
                        </div>
                    </div>
                </div>

                {/* Foreground multiplane rig: domed Act 1 canopy crown & 2-layer dive clouds */}
                <div className="parallax-front absolute -inset-6">
                    <div data-art="cover" className={`absolute inset-0 ${REVEAL[cover]}`}>
                        <img
                            src={canopyCutoutImg}
                            alt=""
                            fetchPriority="high"
                            className="canopy-cutout absolute inset-x-0 -bottom-8 h-[calc(52vh+var(--bleed-bottom))] min-h-[calc(290px+var(--bleed-bottom))] w-full object-cover object-top sm:h-[calc(56vh+var(--bleed-bottom))]"
                        />
                        {/* Over the treetop too, so that it lights up where the rays land. */}
                        <div className="cover-sun absolute inset-0">
                            <SunRays over="cover" />
                        </div>
                        <div className="cloud-mist-dive pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_95%_75%_at_50%_50%,rgba(248,252,255,0.96)_15%,rgba(224,240,255,0.78)_62%,rgba(205,228,248,0.45)_100%)] opacity-0" />
                    </div>
                    <div data-art="world" className={`absolute inset-0 ${REVEAL[world]}`}>
                        <img
                            src={wantsWorld ? cloudsBankImg : undefined}
                            alt=""
                            className="cloud-dive-back absolute inset-x-0 -top-[12vh] h-[calc(124vh+var(--bleed-top)+var(--bleed-bottom))] w-full object-cover opacity-0"
                        />
                        <img
                            src={wantsWorld ? cloudsBankImg : undefined}
                            alt=""
                            className="cloud-dive-front absolute inset-x-0 -top-[6vh] h-[calc(124vh+var(--bleed-top)+var(--bleed-bottom))] w-full object-cover opacity-0"
                        />
                    </div>
                </div>

                {/* Subtle sky readability & root-cavern depth veil */}
                <div className="abyss-veil pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_44%,rgba(8,24,40,0.08)_18%,rgba(5,14,24,0.72)_100%)] opacity-20" />

                {/* Ambient leaves / sun motes / cyan root spores */}
                <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" />

                {/* Behind a project's text. Here and not on the page, where their edges would scroll past. */}
                <div ref={shadeRef}>
                    <div className="realm-shade realm-shade-bottom" />
                    <div className="realm-shade realm-shade-left" />
                    <div className="realm-shade realm-shade-right" />
                </div>
            </div>
        </div>
    );
}
