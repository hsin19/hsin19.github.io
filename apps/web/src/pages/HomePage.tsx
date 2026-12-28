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
    /** Scroll positions at which this page fills the screen. They differ when it is taller than the screen. */
    start: number;
    end: number;
}

interface FlipPlan {
    y: number;
    duration: number;
}

type Move =
    /** The page has more to show in this direction. */
    | { kind: "scroll"; min: number; max: number }
    /** Between the cover and the career list, where the canopy follows the visitor's hand. */
    | { kind: "cover"; min: number; max: number; plan: FlipPlan }
    | { kind: "flip"; plan: FlipPlan };

/** How far the cover has to be pushed before it opens by itself; anything less settles back. */
const COVER_BREAKAWAY_PX = 320;
const COVER_TOUCH_BREAKAWAY_PX = 150;
/** How long a wheel has to rest before the cover settles back. Longer than the gap between slow notches. */
const COVER_SETTLE_MS = 700;
const COVER_RETURN_S = 0.9;
/** Enough to ignore a finger resting on a trackpad, while any deliberate scroll turns the page. */
const PAGE_BREAKAWAY_PX = 12;
const PAGE_CHARGE_MS = 400;
const PAGE_TOUCH_BREAKAWAY_PX = 56;
/** Silence window (ms) after arrival before decaying trackpad inertia is considered finished. */
const INERTIA_SILENCE_MS = 150;
const EDGE_EPS = 14;
const ARROW_KEY_PX = 80;

const clamp = (min: number, max: number, value: number) => Math.max(min, Math.min(max, value));

const easeInOutCubic = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
const easeOutCubic = (t: number) => 1 - (1 - t) ** 3;
/** Eases to a stop from a given starting speed, so taking over from the visitor's hand shows no hitch. */
const easeFromSpeed = (speed: number) => (t: number) =>
    speed * (t ** 3 - 2 * t ** 2 + t) + t * t * (3 - 2 * t);

function normalizeWheelPx(event: WheelEvent): number {
    if (event.deltaMode === 1) return event.deltaY * 32;
    if (event.deltaMode === 2) return event.deltaY * window.innerHeight;
    return event.deltaY;
}

/** Collects every ordered full-page stop from Canopy -> Trunk -> Projects Intro -> Realms -> Contact. */
function collectPageStops(): PageStop[] {
    const vh = window.innerHeight;
    const maxY = Math.max(0, document.documentElement.scrollHeight - vh);
    const clampY = (y: number) => clamp(0, maxY, Math.round(y));
    const toStop = (id: string, el: HTMLElement): PageStop => {
        const top = el.getBoundingClientRect().top + window.scrollY;
        return { id, start: clampY(top), end: clampY(Math.max(top, top + el.offsetHeight - vh)) };
    };

    const cover = document.querySelector<HTMLElement>(".cover-pin");
    const pathEl = document.getElementById("path");
    if (!cover || !pathEl) return [];

    // A pinned cover never shows more by scrolling; one on a screen too short to pin it does.
    const pinned = getComputedStyle(cover).position === "sticky";
    const coverEnd = pinned ? 0 : clampY(cover.offsetHeight - vh);

    return [
        { id: "top", start: 0, end: coverEnd },
        toStop("path", pathEl),
        ...[...document.querySelectorAll<HTMLElement>("[data-page-stop]")].map((el) =>
            toStop(el.id || "stop", el),
        ),
    ];
}

function transitionDuration(from: PageStop, to: PageStop): number {
    if (from.id === "top" || to.id === "top") return 1.55;
    if (to.id === "contact" || from.id === "contact") return 1.15;
    return 0.95;
}

/** What scrolling in this direction should do from `y`, or null at the very top and bottom of the page. */
function resolveMove(stops: readonly PageStop[], y: number, direction: number): Move | null {
    const index = stops.findIndex((stop) => y >= stop.start - EDGE_EPS && y <= stop.end + EDGE_EPS);
    const current = stops[index];
    if (current) {
        const room = direction > 0 ? current.end - y : y - current.start;
        if (room > EDGE_EPS) return { kind: "scroll", min: current.start, max: current.end };
    }

    const next = current
        ? stops[index + direction]
        : direction > 0
          ? stops.find((stop) => stop.start > y)
          : stops.findLast((stop) => stop.end < y);
    if (!next) return null;
    const from = current ?? next;
    const plan = {
        y: direction > 0 ? next.start : next.end,
        duration: transitionDuration(from, next),
    };

    const [cover, path] = stops;
    if (cover && path && y >= cover.end - EDGE_EPS && y <= path.start + EDGE_EPS) {
        const crossing = { y: plan.y, duration: transitionDuration(cover, path) };
        return { kind: "cover", min: cover.end, max: path.start, plan: crossing };
    }
    return { kind: "flip", plan };
}

/** Where the cover comes to rest once the visitor lets go of it at `y`. */
function resolveCoverRelease(
    move: Extract<Move, { kind: "cover" }>,
    y: number,
    direction: number,
    breakaway: number,
): { opens: boolean; plan: FlipPlan } {
    const pushed = direction > 0 ? y - move.min : move.max - y;
    const span = Math.max(1, move.max - move.min);
    const remaining = Math.abs(move.plan.y - y);
    if (pushed >= breakaway) {
        // Reversing after a short nudge only has a short way back, so stay unlocked and settle quickly.
        if (remaining < breakaway) {
            const duration = clamp(0.35, COVER_RETURN_S, (remaining / breakaway) * COVER_RETURN_S);
            return { opens: false, plan: { y: move.plan.y, duration } };
        }
        const duration = clamp(0.45, move.plan.duration, (remaining / span) * move.plan.duration);
        return { opens: true, plan: { y: move.plan.y, duration } };
    }
    const origin = direction > 0 ? move.min : move.max;
    return { opens: false, plan: { y: origin, duration: COVER_RETURN_S } };
}

const coverBreakaway = () => Math.min(COVER_BREAKAWAY_PX, window.innerHeight * 0.36);

/** Distance a key press scrolls, signed by direction, or null when the key does not scroll here. */
function keyScrollPx(event: KeyboardEvent): number | null {
    if (event.defaultPrevented || event.ctrlKey || event.altKey || event.metaKey) return null;
    const target = event.target instanceof Element ? event.target : null;
    if (target?.closest("input, textarea, select, [contenteditable]")) return null;
    const screen = window.innerHeight * 0.85;
    switch (event.key) {
        case "ArrowDown":
            return ARROW_KEY_PX;
        case "ArrowUp":
            return -ARROW_KEY_PX;
        case "PageDown":
            return screen;
        case "PageUp":
            return -screen;
        case " ":
            // Space presses a focused button.
            if (target?.closest("button, summary")) return null;
            return event.shiftKey ? -screen : screen;
        default:
            return null;
    }
}

interface TouchGesture {
    startY: number;
    startScroll: number;
    lastY: number;
    lastTime: number;
    /** Finger speed in px/s, positive while the page moves down. */
    speed: number;
    move: Move | "native" | null;
    direction: number;
}

export default function HomePage() {
    useEffect(() => {
        if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

        const lenis = new Lenis({ autoRaf: false, allowNestedScroll: true });
        let settleTimer: number | null = null;
        let chargeDecayTimer: number | null = null;
        let inertiaTimer: number | null = null;
        let jumpUnlockTimer: number | null = null;
        let isLockedGlide = false;
        let awaitingGestureEnd = false;
        let lastInertiaMag = 0;
        let lastWheelDirection = 0;
        /** The wheel is moving the cover, so letting go of it has to open it or settle it back. */
        let holdsCover = false;
        let gateCharge = 0;
        let gateDirection = 0;
        let touch: TouchGesture | null = null;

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

        /** `speed` is how fast the page is already moving, in px/s. */
        const launchLockedGlide = (plan: FlipPlan, speed = 0) => {
            gateCharge = 0;
            gateDirection = 0;
            clearChargeDecay();
            clearSettle();
            clearInertiaTimer();
            holdsCover = false;
            isLockedGlide = true;
            awaitingGestureEnd = false;
            // Otherwise Lenis skips the glide when the visitor's own scroll was already heading to the same place.
            lenis.reset();
            const distance = plan.y - lenis.animatedScroll;
            const relativeSpeed =
                distance === 0 ? 0 : clamp(0, 3, (speed * plan.duration) / distance);
            lenis.scrollTo(plan.y, {
                duration: plan.duration,
                easing: relativeSpeed > 0 ? easeFromSpeed(relativeSpeed) : easeInOutCubic,
                lock: true,
                onComplete: () => {
                    isLockedGlide = false;
                    awaitingGestureEnd = true;
                    scheduleInertiaRelease();
                },
            });
        };

        /** Stays unlocked, so pushing again on the way back opens the cover after all. */
        const settleCover = (plan: FlipPlan) => {
            clearSettle();
            holdsCover = false;
            lenis.reset();
            lenis.scrollTo(plan.y, { duration: plan.duration, easing: easeInOutCubic });
        };

        /** Scrolls inside a page taller than the screen. Leaving it takes another gesture, so its end is never skipped. */
        const scrollWithin = (move: { min: number; max: number }, delta: number) => {
            const target = clamp(move.min, move.max, lenis.targetScroll + delta);
            lenis.scrollTo(target, { programmatic: false, lerp: lenis.options.lerp });
            return target === (delta > 0 ? move.max : move.min);
        };

        const onWheel = (event: WheelEvent) => {
            if (document.querySelector('[role="dialog"]')) return;

            const deltaPx = normalizeWheelPx(event);
            if (deltaPx === 0) return;
            const dir = Math.sign(deltaPx);
            const mag = Math.abs(deltaPx);
            const turnedAround = dir !== lastWheelDirection;
            lastWheelDirection = dir;

            if (isLockedGlide) {
                event.preventDefault();
                event.stopImmediatePropagation();
                lastInertiaMag = mag;
                return;
            }

            if (awaitingGestureEnd) {
                const isFreshSwipe = turnedAround || (mag > 18 && mag > lastInertiaMag * 1.45);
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

            const move = resolveMove(collectPageStops(), window.scrollY, dir);
            if (!move) return;
            if (move.kind === "cover") {
                // Lenis scrolls it; the scroll listener below decides when it opens.
                holdsCover = true;
                clearSettle();
                return;
            }

            event.preventDefault();
            event.stopImmediatePropagation();
            lastInertiaMag = mag;

            if (move.kind === "scroll") {
                if (scrollWithin(move, deltaPx)) {
                    awaitingGestureEnd = true;
                    scheduleInertiaRelease();
                }
                return;
            }

            if (gateDirection !== dir) {
                gateDirection = dir;
                gateCharge = 0;
            }
            gateCharge += mag;
            clearChargeDecay();
            if (gateCharge >= PAGE_BREAKAWAY_PX) {
                launchLockedGlide(move.plan);
            } else {
                chargeDecayTimer = window.setTimeout(() => {
                    gateCharge = 0;
                    gateDirection = 0;
                }, PAGE_CHARGE_MS);
            }
        };

        const onTouchStart = (event: TouchEvent) => {
            touch = null;
            if (document.querySelector('[role="dialog"]')) return;
            awaitingGestureEnd = false;
            clearInertiaTimer();
            const finger = event.touches[0];
            if (!finger || event.touches.length > 1 || isLockedGlide) return;
            // A finger on the glass stops a page that is still coasting.
            lenis.reset();
            touch = {
                startY: finger.clientY,
                startScroll: window.scrollY,
                lastY: finger.clientY,
                lastTime: event.timeStamp,
                speed: 0,
                move: null,
                direction: 0,
            };
        };

        // Browsers coast on after a swipe and cannot be stopped at the end of a page, so the page follows the finger here.
        const onTouchMove = (event: TouchEvent) => {
            if (document.querySelector('[role="dialog"]')) return;
            if (isLockedGlide) {
                if (event.cancelable) event.preventDefault();
                event.stopImmediatePropagation();
                return;
            }
            const finger = event.touches[0];
            if (!touch || !finger || touch.move === "native") return;

            const swiped = touch.startY - finger.clientY;
            if (touch.move === null) {
                if (Math.abs(swiped) <= 4) return;
                touch.direction = Math.sign(swiped);
                touch.move =
                    event.touches.length > 1
                        ? "native"
                        : (resolveMove(collectPageStops(), touch.startScroll, touch.direction) ??
                          "native");
                if (touch.move === "native") return;
            }

            if (event.cancelable) event.preventDefault();
            event.stopImmediatePropagation();

            const { move } = touch;
            if (move.kind === "flip") {
                if (swiped * touch.direction >= PAGE_TOUCH_BREAKAWAY_PX) {
                    touch = null;
                    launchLockedGlide(move.plan);
                }
                return;
            }

            const elapsed = event.timeStamp - touch.lastTime;
            if (elapsed > 0) {
                touch.speed = ((touch.lastY - finger.clientY) / elapsed) * 1000;
                touch.lastY = finger.clientY;
                touch.lastTime = event.timeStamp;
            }
            lenis.scrollTo(clamp(move.min, move.max, touch.startScroll + swiped), {
                immediate: true,
            });
        };

        const onTouchEnd = (event: TouchEvent) => {
            const released = touch;
            touch = null;
            if (!released || released.move === null || released.move === "native") return;
            // A finger that stopped before lifting is not a flick.
            const speed = event.timeStamp - released.lastTime > 60 ? 0 : released.speed;

            const { move } = released;
            if (move.kind === "scroll") {
                lenis.scrollTo(clamp(move.min, move.max, window.scrollY + speed * 0.3), {
                    programmatic: false,
                    duration: 0.9,
                    easing: easeOutCubic,
                });
            } else if (move.kind === "cover") {
                const { opens, plan } = resolveCoverRelease(
                    move,
                    window.scrollY + speed * 0.16,
                    released.direction,
                    COVER_TOUCH_BREAKAWAY_PX,
                );
                if (opens) launchLockedGlide(plan, speed);
                else settleCover(plan);
            }
        };

        const onKeyDown = (event: KeyboardEvent) => {
            if (document.querySelector('[role="dialog"]')) return;
            const px = keyScrollPx(event);
            if (px === null) return;
            const move = resolveMove(collectPageStops(), window.scrollY, Math.sign(px));
            if (!move) return;
            event.preventDefault();
            if (isLockedGlide) return;
            awaitingGestureEnd = false;
            clearInertiaTimer();
            if (move.kind === "scroll") {
                scrollWithin(move, px);
            } else if (!event.repeat) {
                // Holding a key down scrolls to the end of a page, but does not race through the pages after it.
                launchLockedGlide(move.plan);
            }
        };

        // Lenis would hold the page against the native scroll of a link clicked while the wheel is still easing out.
        const onClick = () => {
            if (holdsCover) lenis.reset();
        };

        // Tabbing back to the cover scrolls to wherever its button happens to be, where the cover has already faded out.
        const onFocusIn = (event: FocusEvent) => {
            const { target } = event;
            if (!(target instanceof HTMLElement) || !target.matches("#top :focus-visible")) return;
            const [cover] = collectPageStops();
            if (cover && window.scrollY > cover.end + EDGE_EPS) {
                launchLockedGlide({ y: cover.start, duration: COVER_RETURN_S });
            }
        };

        lenis.on("scroll", (instance) => {
            ScrollTrigger.update();
            if (!holdsCover) return;

            clearSettle();
            const y = window.scrollY;
            const move = resolveMove(collectPageStops(), y, lastWheelDirection);
            // A native scroll is a link or the browser moving the page, not the wheel.
            if (move?.kind !== "cover" || instance.isScrolling === "native") {
                holdsCover = false;
                return;
            }
            const release = resolveCoverRelease(move, y, lastWheelDirection, coverBreakaway());
            if (release.opens) {
                const pxPerSecond = (instance.velocity * 60) / gsap.ticker.deltaRatio();
                launchLockedGlide(release.plan, pxPerSecond);
                return;
            }
            settleTimer = window.setTimeout(() => {
                settleTimer = null;
                settleCover(release.plan);
            }, COVER_SETTLE_MS);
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
            holdsCover = false;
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
        window.addEventListener("touchend", onTouchEnd, { capture: true });
        window.addEventListener("touchcancel", onTouchEnd, { capture: true });
        window.addEventListener("keydown", onKeyDown, { passive: false });
        window.addEventListener("focusin", onFocusIn);
        window.addEventListener("click", onClick, { capture: true });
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
            window.removeEventListener("touchend", onTouchEnd, { capture: true });
            window.removeEventListener("touchcancel", onTouchEnd, { capture: true });
            window.removeEventListener("keydown", onKeyDown);
            window.removeEventListener("focusin", onFocusIn);
            window.removeEventListener("click", onClick, { capture: true });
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
