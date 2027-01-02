import Lenis, { type VirtualScrollData } from "lenis";

/** Seconds it takes to dive through the clouds between the cover and the career list, and to turn any other page. */
const DIVE_S = 1.55;
const TURN_S = 0.95;
/** And to get back to it after it got shorter. */
const SETTLE_S = 0.4;
/** How far to push before a page turns: enough to ignore a finger that only rests on a trackpad or a screen. */
const PUSH_PX = 12;
const SWIPE_PX = 40;
/** This close to the edge of a page counts as being at it. */
const NEAR_PX = 14;
/** What is higher up than this is under the logo (scroll-padding-top in index.css). */
const LOGO_PX = 80;
/** A wheel at rest for this long starts something new. */
const PAUSE_MS = 150;
/** So does one that gets this many times faster, unless it only creeps. */
const FASTER = 1.45;
const CREEP_PX = 18;

const easeInOutCubic = (t: number) => (t < 0.5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2);

let lenis: Lenis | null = null;

/** Scroll positions at which each page fills the screen. They differ for one taller than the screen. */
function measurePages(): { start: number; end: number }[] {
    const pages = document.querySelectorAll<HTMLElement>("#top, #path, [data-page-stop]");
    return [...pages].map((page) => {
        const { top, height } = page.getBoundingClientRect();
        const start = Math.round(top + window.scrollY);
        // The cover is only that tall because it holds still for a while. Scrolling shows nothing more of it.
        const cover = page.querySelector(".cover-pin");
        if (cover && getComputedStyle(cover).position === "sticky") return { start, end: start };
        return { start, end: Math.max(start, Math.round(start + height - window.innerHeight)) };
    });
}

/** Nothing scrolls behind a dialog. A pinch, a sideways swipe, and what scrolls by itself are the browser's. */
function isForBrowser({ deltaX, deltaY, event }: VirtualScrollData): boolean {
    const own = event.target instanceof Element ? event.target.closest("[data-own-scroll]") : null;
    return (
        document.documentElement.style.overflow === "hidden" ||
        event.ctrlKey ||
        ("touches" in event && event.touches.length > 1) ||
        Math.abs(deltaX) > Math.abs(deltaY) ||
        (own !== null && own.scrollHeight > own.clientHeight)
    );
}

function glide(y: number, onComplete?: () => void): void {
    const dives = Math.min(y, window.scrollY) < (measurePages()[1]?.start ?? 0) - NEAR_PX;
    const duration = dives ? DIVE_S : TURN_S;
    lenis?.scrollTo(y, { lock: true, duration, easing: easeInOutCubic, onComplete });
}

/**
 * Goes to a section: to one next to this like a page turn, and straight to any other, without showing what lies in between.
 * Visitors who prefer reduced motion are there at once.
 */
export function goTo(id: string): void {
    const section = document.getElementById(id);
    if (!section) return;
    const { top } = section.getBoundingClientRect();
    if (lenis && Math.abs(top) < window.innerHeight * 2) glide(top + window.scrollY);
    else section.scrollIntoView({ behavior: "instant" });
}

/**
 * For when something on a page has opened or closed from `row`: gets back to that page if the screen now reaches past its
 * end, and to the row if that went off the top, under the logo included.
 */
export function stayOnPage(row: Element): void {
    const page = row.closest("[data-page-stop]");
    if (!lenis || !page) return;
    const { top, bottom } = page.getBoundingClientRect();
    const toRow = Math.min(0, row.getBoundingClientRect().top - LOGO_PX);
    const by = Math.max(top, Math.min(toRow, Math.max(top, bottom - window.innerHeight)));
    if (Math.abs(by) < 1) return;
    lenis.scrollTo(window.scrollY + by, {
        lock: true,
        duration: SETTLE_S,
        easing: easeInOutCubic,
    });
}

/**
 * Turns the home page one page at a time: a push with a wheel, a finger, or a key glides to the next page and comes to
 * rest there. Inside a page taller than the screen it scrolls, and stops at the end, so that nobody skips it.
 */
export function startPageTurns(): () => void {
    let pushed = 0;
    /** This gesture has turned a page or got to the end of one. What is left of it does nothing. */
    let done = false;
    let last = { at: 0, delta: 0, speed: 0 };
    let timer = 0;
    let frame = 0;

    const startOver = () => {
        done = false;
        pushed = 0;
    };
    const stopWaiting = () => {
        window.clearTimeout(timer);
        window.cancelAnimationFrame(frame);
    };
    /**
     * After a swipe a trackpad goes on sending ever smaller steps. The swipe is only over once they stop. Steps that piled up
     * while the page was busy arrive before the next frame, so this waits for that one too.
     */
    const waitForRest = () => {
        stopWaiting();
        timer = window.setTimeout(() => {
            frame = window.requestAnimationFrame(startOver);
        }, PAUSE_MS);
    };
    /** Or once they get faster again. Not bigger, because while the page is busy they pile up into a big one. */
    const startsGesture = ({ deltaY, event }: VirtualScrollData): boolean => {
        const { at, delta, speed } = last;
        const elapsed = Math.max(8, event.timeStamp - at);
        last = { at: event.timeStamp, delta: deltaY, speed: Math.abs(deltaY) / elapsed };
        if (deltaY * delta < 0) return true;
        if (event.type === "wheel")
            return Math.abs(deltaY) > CREEP_PX && last.speed > speed * FASTER;
        return event.type === "touchstart" || ("repeat" in event && !event.repeat);
    };

    const onInput = (lenis: Lenis, data: VirtualScrollData): boolean => {
        const { deltaY, event } = data;
        if (isForBrowser(data)) return false;
        if ("key" in event && (event.key === "Home" || event.key === "End")) return true;
        const isNew = startsGesture(data);
        if (!lenis.isLocked) {
            if (isNew) startOver();
            if (event.type === "wheel") waitForRest();
        }
        // The start of a touch, which stops a page that is still coasting.
        if (deltaY === 0) return true;
        if (event.cancelable) event.preventDefault();
        if (done || lenis.isLocked) return false;

        const pages = measurePages();
        const y = lenis.targetScroll;
        const down = deltaY > 0;
        const page = pages.find(({ start, end }) => y >= start - NEAR_PX && y <= end + NEAR_PX);
        const edge = page && (down ? page.end : page.start);
        if (edge !== undefined && Math.abs(edge - y) > NEAR_PX) {
            const { touchInertiaExponent, syncTouchLerp, lerp } = lenis.options;
            const [distance, follow] =
                event.type === "touchend"
                    ? [
                          Math.sign(deltaY) * Math.abs(lenis.velocity) ** touchInertiaExponent,
                          syncTouchLerp,
                      ]
                    : [deltaY, event.type === "touchmove" ? 1 : lerp];
            const target = y + distance;
            done = down ? target >= edge - NEAR_PX : target <= edge + NEAR_PX;
            lenis.scrollTo(done ? edge : target, { programmatic: false, lerp: follow });
            return false;
        }

        pushed += deltaY;
        const next = down
            ? pages.find(({ start }) => start > y + NEAR_PX)
            : pages.findLast(({ end }) => end < y - NEAR_PX);
        if (next && Math.abs(pushed) >= ("touches" in event ? SWIPE_PX : PUSH_PX)) {
            done = true;
            stopWaiting();
            glide(down ? next.start : next.end, waitForRest);
        }
        return false;
    };

    const started: Lenis = new Lenis({
        autoRaf: true,
        syncTouch: true,
        smoothKeyboard: true,
        virtualScroll: (data) => onInput(started, data),
    });
    lenis = started;
    return () => {
        stopWaiting();
        started.destroy();
        lenis = null;
    };
}
