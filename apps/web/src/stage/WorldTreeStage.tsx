import { useEffect, useRef } from "react";
import canopyCutoutImg from "../assets/canopy-cutout.png";
import cloudsBankImg from "../assets/clouds-bank.png";
import skyBackdropImg from "../assets/sky-backdrop.jpg";
import trunkCutoutImg from "../assets/trunk-cutout.png";
import worldPanoramaImg from "../assets/world-panorama.jpg";
import { useMotion } from "../lib/use-motion.ts";
import { WORLD_JUMP_EVENT, type WorldJumpDetail } from "../lib/world-jump.ts";
import { cameraOffsets, REALM_LANDMARKS } from "./world-landmarks.ts";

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

const TRUNK_START = { yPercent: 4, scale: 1.14, xPercent: 2 };
const TRUNK_MID = { yPercent: -2, scale: 1.06, xPercent: 0 };
const TRUNK_BASE = { yPercent: -9, scale: 0.98, xPercent: 4 };
const TRUNK_MERGED = { yPercent: 18, scale: 0.44, xPercent: -6 };

const WORLD_TRUNK_START = { scale: 1.72, xPercent: -4, yPercent: 30 };
const WORLD_TRUNK_MID = { scale: 1.54, xPercent: 0, yPercent: 16 };
const WORLD_TRUNK_BASE = { scale: 1.42, xPercent: 0, yPercent: 6 };
const WORLD_OTHER = { scale: 1.42, xPercent: 0, yPercent: -12 };
const WORLD_HORIZON = { scale: 1.02, xPercent: 0, yPercent: 0 };

/**
 * Multiplane four-act World Tree stage using explicit fromTo segments so both linear scrolling
 * and direct jumps remain 100% deterministic with zero stale start values.
 */
export default function WorldTreeStage() {
    const stageRef = useRef<HTMLDivElement>(null);
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const abyssRef = useRef(0);

    useMotion(stageRef, (gsap) => {
        const topEl = document.getElementById("top");
        const pathEl = document.getElementById("path");
        const workIntroEl = document.getElementById("work-intro");
        const workOtherEl = document.getElementById("work-other");
        const contactEl = document.getElementById("contact");
        if (!topEl || !pathEl || !workIntroEl || !contactEl) return;

        const [firstLandmark, ...nextLandmarks] = REALM_LANDMARKS;
        if (!firstLandmark) return;
        const firstCamera = cameraOffsets(firstLandmark);
        const firstRealmEl = document.querySelector<HTMLElement>(
            `[data-realm="${firstLandmark.id}"]`,
        );

        // Initial Act 1 multiplane staging.
        gsap.set(".plate-sky", { opacity: 1, scale: 1.08, yPercent: 0 });
        gsap.set(".canopy-cutout", { opacity: 1, yPercent: 0, scale: 1.04 });
        gsap.set(".cloud-dive-back", { opacity: 0, yPercent: 95, scale: 1.15 });
        gsap.set(".cloud-dive-front", { opacity: 0, yPercent: 112, scale: 1.24, scaleX: -1.24 });
        gsap.set(".cloud-mist-dive", { opacity: 0 });
        gsap.set(".plate-world", { opacity: 0, ...WORLD_TRUNK_START });
        gsap.set(".trunk-cutout", { opacity: 0, ...TRUNK_START });
        gsap.set(".abyss-veil", { opacity: 0.14 });

        // Subtle two-depth pointer parallax (foreground canopy & trunk shift slightly more than world/sky).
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

        // Act 1 -> Act 2: Canopy rises overhead -> billowing clouds sweep across -> trunk + world unveiled.
        const diveTl = gsap.timeline({
            scrollTrigger: {
                trigger: topEl,
                start: "top top",
                end: "bottom top",
                scrub: 0.4,
            },
        });
        diveTl
            .to(".plate-sky", { yPercent: -4, scale: 1.12, ease: "none", duration: 0.55 }, 0)
            .to(
                ".canopy-cutout",
                { yPercent: -102, scale: 1.28, ease: "power1.in", duration: 0.54 },
                0,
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
            .to(".plate-sky", { opacity: 0, ease: "none", duration: 0.1 }, 0.47)
            .to(".plate-world", { opacity: 1, ease: "none", duration: 0.12 }, 0.47)
            .to(".trunk-cutout", { opacity: 1, ease: "none", duration: 0.12 }, 0.47);

        // Act 2: Descend along the trunk cutout while the distant horizon rises behind it.
        const trunkScrollTl = gsap.timeline({
            scrollTrigger: {
                trigger: pathEl,
                start: "top top",
                end: "bottom bottom",
                scrub: 0.5,
            },
        });
        trunkScrollTl
            .fromTo(
                ".trunk-cutout",
                TRUNK_START,
                { ...TRUNK_MID, ease: "none", immediateRender: false },
                0,
            )
            .fromTo(
                ".plate-world",
                WORLD_TRUNK_START,
                { ...WORLD_TRUNK_MID, ease: "none", immediateRender: false },
                0,
            );

        // Act 2 -> Projects Intro (#work-intro): Settle calmly right at the mossy base of the trunk.
        const trunkBaseTl = gsap.timeline({
            scrollTrigger: {
                trigger: workIntroEl,
                start: "top bottom",
                end: "top top",
                scrub: 0.45,
            },
        });
        trunkBaseTl
            .fromTo(
                ".trunk-cutout",
                TRUNK_MID,
                { ...TRUNK_BASE, ease: "power2.inOut", duration: 1, immediateRender: false },
                0,
            )
            .fromTo(
                ".plate-world",
                WORLD_TRUNK_MID,
                { ...WORLD_TRUNK_BASE, ease: "power2.inOut", duration: 1, immediateRender: false },
                0,
            );

        // Projects Intro -> First ground project: Trunk merges onto continent while camera flies to bridge.
        if (firstRealmEl) {
            const landTl = gsap.timeline({
                scrollTrigger: {
                    trigger: firstRealmEl,
                    start: "top bottom",
                    end: "top top",
                    scrub: 0.45,
                },
            });
            landTl
                .fromTo(
                    ".trunk-cutout",
                    { ...TRUNK_BASE, opacity: 1 },
                    {
                        ...TRUNK_MERGED,
                        opacity: 0,
                        ease: "power2.inOut",
                        duration: 0.85,
                        immediateRender: false,
                    },
                    0,
                )
                .fromTo(
                    ".plate-world",
                    WORLD_TRUNK_BASE,
                    { ...firstCamera, ease: "power2.inOut", duration: 1, immediateRender: false },
                    0,
                )
                .fromTo(
                    ".abyss-veil",
                    { opacity: 0.14 },
                    {
                        opacity: firstLandmark.abyssOpacity,
                        ease: "none",
                        duration: 1,
                        immediateRender: false,
                    },
                    0,
                );
        }

        // Act 3: Explicit fromTo between consecutive ground landmarks so teleporting never corrupts states.
        let prevCamera = firstCamera;
        let prevAbyss = firstLandmark.abyssOpacity;
        for (const landmark of nextLandmarks) {
            const stopEl = document.querySelector<HTMLElement>(`[data-realm="${landmark.id}"]`);
            if (!stopEl) continue;
            const target = cameraOffsets(landmark);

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
            realmTl
                .fromTo(
                    ".plate-world",
                    prevCamera,
                    { ...target, ease: "power2.inOut", duration: 1, immediateRender: false },
                    0,
                )
                .fromTo(
                    ".abyss-veil",
                    { opacity: prevAbyss },
                    {
                        opacity: landmark.abyssOpacity,
                        ease: "none",
                        duration: 1,
                        immediateRender: false,
                    },
                    0,
                );

            prevCamera = target;
            prevAbyss = landmark.abyssOpacity;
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
            liftTl
                .fromTo(
                    ".plate-world",
                    prevCamera,
                    { ...WORLD_OTHER, ease: "power2.inOut", duration: 1, immediateRender: false },
                    0,
                )
                .fromTo(
                    ".abyss-veil",
                    { opacity: prevAbyss },
                    { opacity: 0.28, ease: "none", duration: 1, immediateRender: false },
                    0,
                );
            prevCamera = WORLD_OTHER;
            prevAbyss = 0.28;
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
        revealTl
            .fromTo(
                ".plate-world",
                prevCamera,
                { ...WORLD_HORIZON, ease: "power2.out", duration: 1, immediateRender: false },
                0,
            )
            .fromTo(
                ".abyss-veil",
                { opacity: prevAbyss },
                { opacity: 0.14, ease: "none", duration: 1, immediateRender: false },
                0,
            );

        // Direct-line camera flight when jumping straight to a project/page without killing ScrollTriggers.
        let activeJumpTl: gsap.core.Timeline | null = null;
        const onWorldJump = (event: Event) => {
            const detail = (event as CustomEvent<WorldJumpDetail>).detail;
            const worldEl = stageRef.current?.querySelector<HTMLElement>(".plate-world");
            const trunkEl = stageRef.current?.querySelector<HTMLElement>(".trunk-cutout");
            const abyssEl = stageRef.current?.querySelector<HTMLElement>(".abyss-veil");
            if (!worldEl || !trunkEl || !abyssEl) return;

            activeJumpTl?.kill();

            const fromWorld = {
                xPercent: Number(gsap.getProperty(worldEl, "xPercent")),
                yPercent: Number(gsap.getProperty(worldEl, "yPercent")),
                scale: Number(gsap.getProperty(worldEl, "scale")),
            };
            const fromTrunk = {
                opacity: Number(gsap.getProperty(trunkEl, "opacity")),
                scale: Number(gsap.getProperty(trunkEl, "scale")),
                xPercent: Number(gsap.getProperty(trunkEl, "xPercent")),
                yPercent: Number(gsap.getProperty(trunkEl, "yPercent")),
            };
            const fromAbyss = Number(gsap.getProperty(abyssEl, "opacity"));

            const targetEl = document.getElementById(detail.targetId);
            const realmId = targetEl?.dataset.realm;
            const landmark = REALM_LANDMARKS.find((item) => item.id === realmId);

            let toWorld = WORLD_HORIZON;
            let toAbyss = 0.14;
            let toAbyssParticles = 0;

            if (landmark) {
                toWorld = cameraOffsets(landmark);
                toAbyss = landmark.abyssOpacity;
                toAbyssParticles = landmark.id === "homelab" ? 1 : 0;
            } else if (detail.targetId === "work-other") {
                toWorld = WORLD_OTHER;
                toAbyss = 0.28;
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
                    worldEl,
                    fromWorld,
                    { ...toWorld, duration: 0.82, ease: "power3.inOut", overwrite: false },
                    0,
                );
                if (fromTrunk.opacity > 0.01) {
                    tl.fromTo(
                        trunkEl,
                        fromTrunk,
                        {
                            ...TRUNK_MERGED,
                            opacity: 0,
                            duration: 0.62,
                            ease: "power2.inOut",
                            overwrite: false,
                        },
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
        rafId = requestAnimationFrame(frame);

        return () => {
            cancelAnimationFrame(rafId);
            window.removeEventListener("resize", resize);
        };
    }, []);

    return (
        <div
            ref={stageRef}
            className="pointer-events-none fixed inset-0 z-0 overflow-hidden bg-sky-deep"
            aria-hidden="true"
        >
            {/* Background multiplane rig */}
            <div className="parallax-back absolute -inset-4">
                <img
                    src={skyBackdropImg}
                    alt=""
                    fetchPriority="high"
                    className="plate-sky absolute inset-0 h-full w-full object-cover"
                />
                <img
                    src={worldPanoramaImg}
                    alt=""
                    className="plate-world absolute inset-0 h-full w-full object-cover opacity-0"
                />
            </div>

            {/* Foreground multiplane rig */}
            <div className="parallax-front absolute -inset-6">
                <img
                    src={trunkCutoutImg}
                    alt=""
                    className="trunk-cutout absolute inset-0 h-full w-full object-cover opacity-0"
                />
                <img
                    src={canopyCutoutImg}
                    alt=""
                    fetchPriority="high"
                    className="canopy-cutout absolute inset-x-0 -bottom-10 h-[58vh] min-h-[320px] w-full object-cover object-top sm:h-[62vh]"
                />
                <div className="cloud-mist-dive pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_95%_75%_at_50%_50%,rgba(248,252,255,0.96)_15%,rgba(224,240,255,0.78)_62%,rgba(205,228,248,0.45)_100%)] opacity-0" />
                <img
                    src={cloudsBankImg}
                    alt=""
                    className="cloud-dive-back absolute inset-x-0 -top-[12vh] h-[124vh] w-full object-cover opacity-0"
                />
                <img
                    src={cloudsBankImg}
                    alt=""
                    className="cloud-dive-front absolute inset-x-0 -top-[6vh] h-[124vh] w-full object-cover opacity-0"
                />
            </div>

            {/* Subtle sky readability & root-cavern depth veil */}
            <div className="abyss-veil pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_44%,rgba(8,24,40,0.08)_18%,rgba(5,14,24,0.72)_100%)] opacity-20" />

            {/* Ambient leaves / sun motes / cyan root spores */}
            <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" />
        </div>
    );
}
