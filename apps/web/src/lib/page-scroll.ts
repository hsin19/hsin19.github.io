// What a wheel, a finger, or a key press does on the home page. HomePage.tsx measures the page and moves it; the rules are
// here, where every case can be tested without a browser (app-tests/page-scroll.test.ts).

export interface PageStop {
    id: string;
    /** Scroll positions at which this page fills the screen. They differ when it is taller than the screen. */
    start: number;
    end: number;
}

export interface FlipPlan {
    y: number;
    duration: number;
}

export type Move =
    /** The page has more to show in this direction. */
    | { kind: "scroll"; min: number; max: number }
    /** Between the cover and the career list, where the canopy follows the visitor's hand. */
    | { kind: "cover"; min: number; max: number; plan: FlipPlan }
    | { kind: "flip"; plan: FlipPlan };

/** How far the cover has to be pushed before it opens by itself; anything less settles back. */
const COVER_BREAKAWAY_PX = 320;
export const COVER_RETURN_S = 0.9;
/** This close to a page's edge counts as being at it. */
export const EDGE_EPS = 14;
const ARROW_KEY_PX = 80;

export const clamp = (min: number, max: number, value: number) =>
    Math.max(min, Math.min(max, value));

export function normalizeWheelPx(event: WheelEvent): number {
    if (event.deltaMode === 1) return event.deltaY * 32;
    if (event.deltaMode === 2) return event.deltaY * window.innerHeight;
    return event.deltaY;
}

/** Whether this is in a part of the page that scrolls by itself, and has more to show than fits. */
export function scrollsByItself(target: EventTarget | null): boolean {
    const part = target instanceof Element ? target.closest("[data-own-scroll]") : null;
    return part !== null && part.scrollHeight > part.clientHeight;
}

function transitionDuration(from: PageStop, to: PageStop): number {
    if (from.id === "top" || to.id === "top") return 1.55;
    if (to.id === "contact" || from.id === "contact") return 1.15;
    return 0.95;
}

/** What scrolling in this direction should do from `y`, or null at the very top and bottom of the page. */
export function resolveMove(stops: readonly PageStop[], y: number, direction: number): Move | null {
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
export function resolveCoverRelease(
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

export const coverBreakaway = () => Math.min(COVER_BREAKAWAY_PX, window.innerHeight * 0.36);

/** Distance a key press scrolls, signed by direction, or null when the key does not scroll here. */
export function keyScrollPx(event: KeyboardEvent): number | null {
    if (event.defaultPrevented || event.ctrlKey || event.altKey || event.metaKey) return null;
    const target = event.target instanceof Element ? event.target : null;
    if (target?.closest("input, textarea, select, [contenteditable]")) return null;
    if (scrollsByItself(target)) return null;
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
