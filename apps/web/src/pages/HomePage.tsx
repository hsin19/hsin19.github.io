import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import Lenis from "lenis";
import { useEffect } from "react";
import ContactSection from "../components/home/ContactSection.tsx";
import ExperienceSection from "../components/home/ExperienceSection.tsx";
import HeroSection from "../components/home/HeroSection.tsx";
import SceneRail from "../components/home/SceneRail.tsx";
import TopBar from "../components/home/TopBar.tsx";
import WorkSection from "../components/home/WorkSection.tsx";
import { getFonts } from "../lib/browser-apis.ts";
import { WORLD_DIVE_EVENT, WORLD_JUMP_EVENT, type WorldJumpDetail } from "../lib/world-jump.ts";
import WorldTreeStage from "../stage/WorldTreeStage.tsx";

gsap.registerPlugin(useGSAP, ScrollTrigger);

interface PageStop {
    id: string;
    start: number;
    end: number;
    /** Whether free scrolling is allowed between start and end (used only for the trunk timeline). */
    freeInside: boolean;
}

interface FlipPlan {
    y: number;
    duration: number;
}

/** Cumulative wheel distance (px) required to break open a page flip. */
const HERO_BREAKAWAY_PX = 360;
const PAGE_BREAKAWAY_PX = 160;
const HERO_TOUCH_BREAKAWAY_PX = 100;
const PAGE_TOUCH_BREAKAWAY_PX = 56;
/** Silence window (ms) after arrival before decaying trackpad inertia is considered finished. */
const INERTIA_SILENCE_MS = 150;

const easeInOutCubic = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

function normalizeWheelPx(event: WheelEvent): number {
    if (event.deltaMode === 1) return event.deltaY * 32;
    if (event.deltaMode === 2) return event.deltaY * window.innerHeight;
    return event.deltaY;
}

/** Collects every ordered full-page stop from Canopy -> Trunk -> Projects Intro -> Realms -> Contact. */
function collectPageStops(): PageStop[] {
    const vh = window.innerHeight;
    const currentY = window.scrollY;
    const maxY = Math.max(0, document.documentElement.scrollHeight - vh);
    const clampY = (y: number) => Math.max(0, Math.min(maxY, Math.round(y)));
    const absTop = (el: HTMLElement) => el.getBoundingClientRect().top + currentY;

    const pathEl = document.getElementById("path");
    if (!pathEl) return [];

    const pathTop = clampY(absTop(pathEl));
    const pathBottom = absTop(pathEl) + pathEl.offsetHeight;
    const pathFreeEnd = clampY(Math.max(pathTop, pathBottom - vh));

    const discreteStops = [...document.querySelectorAll<HTMLElement>("[data-page-stop]")].map(
        (el) => {
            const y = clampY(absTop(el));
            return { id: el.id || "stop", start: y, end: y, freeInside: false };
        },
    );

    return [
        { id: "top", start: 0, end: 0, freeInside: false },
        { id: "path", start: pathTop, end: pathFreeEnd, freeInside: pathFreeEnd > pathTop + 40 },
        ...discreteStops,
    ];
}

function transitionDuration(from: PageStop, to: PageStop): number {
    if ((from.id === "top" && to.id === "path") || (from.id === "path" && to.id === "top")) {
        return 1.55;
    }
    if (to.id === "contact" || from.id === "contact") {
        return 1.15;
    }
    return 0.95;
}

/**
 * Resolves a gated page flip when the visitor is parked on a full-page stop (or at the top/bottom
 * edge of the trunk timeline). Returns null while freely scrolling inside the trunk timeline.
 */
function resolveGatedFlip(
    stops: readonly PageStop[],
    currentY: number,
    direction: number,
): { plan: FlipPlan; threshold: number } | null {
    const EDGE_EPS = 14;
    for (let i = 0; i < stops.length; i += 1) {
        const stop = stops[i];
        if (!stop) continue;

        // Inside the multi-entry trunk timeline: allow free scrolling until reaching its top/bottom edge.
        if (stop.freeInside) {
            if (currentY > stop.start + EDGE_EPS && currentY < stop.end - EDGE_EPS) {
                return null;
            }
            if (Math.abs(currentY - stop.start) <= EDGE_EPS && direction < 0) {
                const prev = stops[i - 1];
                if (!prev) return null;
                return {
                    plan: { y: prev.end, duration: transitionDuration(stop, prev) },
                    threshold: HERO_BREAKAWAY_PX,
                };
            }
            if (Math.abs(currentY - stop.end) <= EDGE_EPS && direction > 0) {
                const next = stops[i + 1];
                if (!next) return null;
                return {
                    plan: { y: next.start, duration: transitionDuration(stop, next) },
                    threshold: PAGE_BREAKAWAY_PX,
                };
            }
            continue;
        }

        // Parked on any discrete full-page stop (#top, #work-intro, project realms, #contact).
        if (Math.abs(currentY - stop.start) <= EDGE_EPS) {
            const targetStop = direction > 0 ? stops[i + 1] : stops[i - 1];
            if (!targetStop) return null;
            const targetY = direction > 0 ? targetStop.start : targetStop.end;
            const threshold =
                stop.id === "top" || (stop.id === "path" && targetStop.id === "top")
                    ? HERO_BREAKAWAY_PX
                    : PAGE_BREAKAWAY_PX;
            return {
                plan: { y: targetY, duration: transitionDuration(stop, targetStop) },
                threshold,
            };
        }
    }
    return null;
}

/** Fallback settle for scrollbar drags or mid-gap pauses: never leaves any page stuck halfway. */
function findNearestSnap(
    stops: readonly PageStop[],
    currentY: number,
    direction: number,
): FlipPlan | null {
    for (let i = 0; i < stops.length; i += 1) {
        const stop = stops[i];
        if (!stop) continue;
        if (stop.freeInside && currentY > stop.start + 12 && currentY < stop.end - 12) {
            return null;
        }
    }

    for (let i = 0; i < stops.length - 1; i += 1) {
        const prev = stops[i];
        const next = stops[i + 1];
        if (!prev || !next) continue;
        if (currentY >= prev.end && currentY <= next.start) {
            const span = next.start - prev.end;
            if (span < 12) return null;
            const ratio = (currentY - prev.end) / span;
            const downThreshold = i === 0 ? 0.34 : 0.18;
            const upThreshold = i === 0 ? 0.66 : 0.82;
            const goingNext = direction > 0 ? ratio > downThreshold : ratio >= upThreshold;
            const targetY = goingNext ? next.start : prev.end;
            if (Math.abs(targetY - currentY) <= 6) return null;
            return { y: targetY, duration: transitionDuration(prev, next) };
        }
    }
    return null;
}

export default function HomePage() {
    useEffect(() => {
        if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

        const lenis = new Lenis({ autoRaf: false, allowNestedScroll: true });
        let settleTimer: number | null = null;
        let chargeDecayTimer: number | null = null;
        let inertiaTimer: number | null = null;
        let jumpUnlockTimer: number | null = null;
        let isAutoSnapping = false;
        let isLockedGlide = false;
        let awaitingGestureEnd = false;
        let lastInertiaMag = 0;
        let userScrolled = false;
        let lastDirection = 1;
        let gateCharge = 0;
        let gateDirection = 0;
        let touchStartY: number | null = null;

        const clearSettle = () => {
            if (settleTimer !== null) {
                window.clearTimeout(settleTimer);
                settleTimer = null;
            }
        };

        const clearChargeDecay = () => {
            if (chargeDecayTimer !== null) {
                window.clearTimeout(chargeDecayTimer);
                chargeDecayTimer = null;
            }
        };

        const clearInertiaTimer = () => {
            if (inertiaTimer !== null) {
                window.clearTimeout(inertiaTimer);
                inertiaTimer = null;
            }
        };

        const clearJumpUnlock = () => {
            if (jumpUnlockTimer !== null) {
                window.clearTimeout(jumpUnlockTimer);
                jumpUnlockTimer = null;
            }
        };

        const scheduleInertiaRelease = () => {
            clearInertiaTimer();
            inertiaTimer = window.setTimeout(() => {
                inertiaTimer = null;
                awaitingGestureEnd = false;
                lastInertiaMag = 0;
            }, INERTIA_SILENCE_MS);
        };

        const launchLockedGlide = (plan: FlipPlan) => {
            gateCharge = 0;
            gateDirection = 0;
            clearChargeDecay();
            clearSettle();
            clearInertiaTimer();
            userScrolled = false;
            isAutoSnapping = true;
            isLockedGlide = true;
            awaitingGestureEnd = false;
            lenis.scrollTo(plan.y, {
                duration: plan.duration,
                easing: easeInOutCubic,
                lock: true,
                onComplete: () => {
                    isAutoSnapping = false;
                    isLockedGlide = false;
                    awaitingGestureEnd = true;
                    scheduleInertiaRelease();
                },
            });
        };

        const armUserScroll = (directionHint?: number) => {
            if (directionHint && directionHint !== 0) lastDirection = Math.sign(directionHint);
            isAutoSnapping = false;
            userScrolled = true;
            clearSettle();
        };

        const onWheel = (event: WheelEvent) => {
            if (document.querySelector('[role="dialog"]')) return;

            const deltaPx = normalizeWheelPx(event);
            if (deltaPx === 0) return;
            const dir = Math.sign(deltaPx);
            const mag = Math.abs(deltaPx);

            if (isLockedGlide) {
                event.preventDefault();
                event.stopImmediatePropagation();
                lastInertiaMag = mag;
                return;
            }

            if (awaitingGestureEnd) {
                const isFreshSwipe = mag > 18 && mag > lastInertiaMag * 1.45;
                if (!isFreshSwipe) {
                    event.preventDefault();
                    event.stopImmediatePropagation();
                    lastInertiaMag = mag;
                    scheduleInertiaRelease();
                    return;
                }
                awaitingGestureEnd = false;
                clearInertiaTimer();
            }

            const stops = collectPageStops();
            const gated = resolveGatedFlip(stops, window.scrollY, dir);
            if (gated) {
                event.preventDefault();
                event.stopImmediatePropagation();
                if (gateDirection !== dir) {
                    gateDirection = dir;
                    gateCharge = 0;
                }
                gateCharge += mag;
                lastInertiaMag = mag;
                clearChargeDecay();
                if (gateCharge >= gated.threshold) {
                    launchLockedGlide(gated.plan);
                } else {
                    chargeDecayTimer = window.setTimeout(() => {
                        gateCharge = 0;
                        gateDirection = 0;
                    }, 180);
                }
                return;
            }

            gateCharge = 0;
            gateDirection = 0;
            armUserScroll(deltaPx);
        };

        const onTouchStart = (event: TouchEvent) => {
            if (document.querySelector('[role="dialog"]')) return;
            awaitingGestureEnd = false;
            clearInertiaTimer();
            touchStartY = event.touches[0]?.clientY ?? null;
        };

        const onTouchMove = (event: TouchEvent) => {
            if (document.querySelector('[role="dialog"]')) return;
            if (isLockedGlide) {
                event.preventDefault();
                event.stopImmediatePropagation();
                return;
            }
            if (touchStartY !== null) {
                const currentTouchY = event.touches[0]?.clientY ?? touchStartY;
                const swipeDelta = touchStartY - currentTouchY;
                if (Math.abs(swipeDelta) > 4) {
                    const dir = Math.sign(swipeDelta);
                    const stops = collectPageStops();
                    const gated = resolveGatedFlip(stops, window.scrollY, dir);
                    if (gated) {
                        event.preventDefault();
                        event.stopImmediatePropagation();
                        const touchThreshold =
                            gated.threshold === HERO_BREAKAWAY_PX
                                ? HERO_TOUCH_BREAKAWAY_PX
                                : PAGE_TOUCH_BREAKAWAY_PX;
                        if (Math.abs(swipeDelta) >= touchThreshold) {
                            touchStartY = null;
                            launchLockedGlide(gated.plan);
                        }
                        return;
                    }
                }
            }
            armUserScroll();
        };

        const onKeyDown = (event: KeyboardEvent) => {
            if (document.querySelector('[role="dialog"]')) return;
            awaitingGestureEnd = false;
            clearInertiaTimer();
            if (event.key === "PageDown" || event.key === " " || event.key === "PageUp") {
                const dir = event.key === "PageUp" ? -1 : 1;
                const gated = resolveGatedFlip(collectPageStops(), window.scrollY, dir);
                if (gated) {
                    event.preventDefault();
                    launchLockedGlide(gated.plan);
                    return;
                }
                armUserScroll(dir);
            } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
                armUserScroll(event.key === "ArrowDown" ? 1 : -1);
            }
        };

        lenis.on("scroll", (instance) => {
            ScrollTrigger.update();
            if (instance.direction !== 0) lastDirection = instance.direction;
            if (isAutoSnapping || !userScrolled) return;

            clearSettle();
            settleTimer = window.setTimeout(() => {
                settleTimer = null;
                userScrolled = false;
                if (document.querySelector('[role="dialog"]')) return;
                const target = findNearestSnap(collectPageStops(), window.scrollY, lastDirection);
                if (target === null) return;
                launchLockedGlide(target);
            }, 85);
        });

        // Direct camera jump: teleport scroll position immediately so intermediate pages never flash by.
        const onWorldJump = (event: Event) => {
            const detail = (event as CustomEvent<WorldJumpDetail>).detail;
            const targetEl = document.getElementById(detail.targetId);
            if (!targetEl) return;
            const maxY = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
            const targetY = Math.max(
                0,
                Math.min(maxY, Math.round(targetEl.getBoundingClientRect().top + window.scrollY)),
            );
            gateCharge = 0;
            gateDirection = 0;
            clearChargeDecay();
            clearSettle();
            clearInertiaTimer();
            clearJumpUnlock();
            userScrolled = false;
            isAutoSnapping = false;
            isLockedGlide = true;
            awaitingGestureEnd = false;

            try {
                lenis.scrollTo(targetY, { immediate: true, force: true });
                ScrollTrigger.update();
                // Finish any scrub catch-up tweens immediately so the direct flight runs uncontested.
                for (const trigger of ScrollTrigger.getAll()) {
                    // GSAP's getTween() returns false/undefined when a trigger has no active numeric scrub tween.
                    const scrubTween: unknown = trigger.getTween();
                    if (
                        typeof scrubTween === "object" &&
                        scrubTween !== null &&
                        "progress" in scrubTween &&
                        typeof scrubTween.progress === "function"
                    ) {
                        (scrubTween as gsap.core.Tween).progress(1);
                    }
                }
            } finally {
                jumpUnlockTimer = window.setTimeout(() => {
                    jumpUnlockTimer = null;
                    isLockedGlide = false;
                }, 850);
            }
        };

        const onWorldDive = () => {
            const pathEl = document.getElementById("path");
            if (!pathEl) return;
            const maxY = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
            const pathTop = Math.max(
                0,
                Math.min(maxY, Math.round(pathEl.getBoundingClientRect().top + window.scrollY)),
            );
            launchLockedGlide({ y: pathTop, duration: 1.55 });
        };

        window.addEventListener("wheel", onWheel, { passive: false, capture: true });
        window.addEventListener("touchstart", onTouchStart, { passive: true, capture: true });
        window.addEventListener("touchmove", onTouchMove, { passive: false, capture: true });
        window.addEventListener("keydown", onKeyDown, { passive: false });
        window.addEventListener(WORLD_JUMP_EVENT, onWorldJump);
        window.addEventListener(WORLD_DIVE_EVENT, onWorldDive);

        const raf = (time: number) => lenis.raf(time * 1000);
        gsap.ticker.add(raf);
        gsap.ticker.lagSmoothing(0);

        void getFonts()?.ready.then(() => {
            lenis.resize();
            ScrollTrigger.refresh();
        });

        return () => {
            clearSettle();
            clearChargeDecay();
            clearInertiaTimer();
            clearJumpUnlock();
            window.removeEventListener("wheel", onWheel, { capture: true });
            window.removeEventListener("touchstart", onTouchStart, { capture: true });
            window.removeEventListener("touchmove", onTouchMove, { capture: true });
            window.removeEventListener("keydown", onKeyDown);
            window.removeEventListener(WORLD_JUMP_EVENT, onWorldJump);
            window.removeEventListener(WORLD_DIVE_EVENT, onWorldDive);
            gsap.ticker.remove(raf);
            lenis.destroy();
        };
    }, []);

    return (
        <div className="relative min-h-[100svh] bg-sky-deep text-ink">
            <WorldTreeStage />
            <TopBar />
            <SceneRail />
            <main className="relative z-10">
                <HeroSection />
                <ExperienceSection />
                <WorkSection />
            </main>
            <div className="relative z-10">
                <ContactSection />
            </div>
        </div>
    );
}
