import { afterEach, describe, expect, it } from "vite-plus/test";
import {
    coverBreakaway,
    keyScrollPx,
    normalizeWheelPx,
    type PageStop,
    resolveCoverRelease,
    resolveMove,
} from "../lib/page-scroll.ts";

const [DOWN, UP] = [1, -1];
/** A 900 px screen: a cover, a career list taller than the screen, and three pages that fill it. */
const STOPS: PageStop[] = [
    { id: "top", start: 0, end: 0 },
    { id: "path", start: 900, end: 2400 },
    { id: "work-intro", start: 3300, end: 3300 },
    { id: "realm", start: 4200, end: 4200 },
    { id: "contact", start: 5100, end: 5100 },
];
const flipTo = (y: number) => ({ kind: "flip", plan: { y } });

describe("where a scroll leads", () => {
    it.each([
        ["one page down", 3300, DOWN, 4200],
        ["one page up", 4200, UP, 3300],
        ["back to the end of a tall page", 3300, UP, 2400],
        ["on from the end of a tall page", 2400, DOWN, 3300],
        ["to the next page from between two", 3700, DOWN, 4200],
        ["to the previous page from between two", 3700, UP, 3300],
        ["on from a few pixels off", 3310, DOWN, 4200],
    ])("%s", (_, y, direction, target) => {
        expect(resolveMove(STOPS, y, direction)).toMatchObject(flipTo(target));
    });

    it("stays inside a page that has more to show", () => {
        const inside = { kind: "scroll", min: 900, max: 2400 };
        expect(resolveMove(STOPS, 900, DOWN)).toEqual(inside);
        expect(resolveMove(STOPS, 1700, DOWN)).toEqual(inside);
        expect(resolveMove(STOPS, 1700, UP)).toEqual(inside);
    });

    it("lets the cover follow the hand, in both directions", () => {
        const cover = { kind: "cover", min: 0, max: 900 };
        expect(resolveMove(STOPS, 0, DOWN)).toMatchObject({ ...cover, plan: { y: 900 } });
        expect(resolveMove(STOPS, 200, DOWN)).toMatchObject({ ...cover, plan: { y: 900 } });
        expect(resolveMove(STOPS, 900, UP)).toMatchObject({ ...cover, plan: { y: 0 } });
    });

    it("leads nowhere past either end", () => {
        expect(resolveMove(STOPS, 0, UP)).toBeNull();
        expect(resolveMove(STOPS, 5100, DOWN)).toBeNull();
    });
});

describe("letting go of the cover", () => {
    const release = (y: number, direction: number) => {
        const move = resolveMove(STOPS, direction === DOWN ? 0 : 900, direction);
        if (move?.kind !== "cover") throw new Error("not on the cover");
        return resolveCoverRelease(move, y, direction, 320);
    };

    it("settles back after less than the breakaway, and opens from there on", () => {
        expect(release(319, DOWN)).toMatchObject({ opens: false, plan: { y: 0 } });
        expect(release(320, DOWN)).toMatchObject({ opens: true, plan: { y: 900 } });
        expect(release(581, UP)).toMatchObject({ opens: false, plan: { y: 900 } });
        expect(release(580, UP)).toMatchObject({ opens: true, plan: { y: 0 } });
    });

    it("takes less time the less is left", () => {
        const [early, late] = [release(330, DOWN), release(700, DOWN)];
        expect(late.plan.duration).toBeLessThan(early.plan.duration);
    });

    it("stays unlocked when a short nudge is taken back", () => {
        const { opens, plan } = release(150, UP);
        expect(opens).toBe(false);
        expect(plan.y).toBe(0);
        expect(plan.duration).toBeLessThan(0.5);
    });

    it("needs less of a push on a short screen", () => {
        const height = window.innerHeight;
        window.innerHeight = 1200;
        expect(coverBreakaway()).toBe(320);
        window.innerHeight = 600;
        expect(coverBreakaway()).toBe(216);
        window.innerHeight = height;
    });
});

describe("what a key press or a wheel notch is worth", () => {
    afterEach(() => {
        document.body.innerHTML = "";
    });
    const press = (key: string, init: KeyboardEventInit = {}, target: Element = document.body) => {
        let px: number | null = null;
        const read = (event: Event) => (px = keyScrollPx(event as KeyboardEvent));
        window.addEventListener("keydown", read, { once: true });
        target.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, ...init }));
        return px;
    };
    const add = (html: string) => {
        document.body.innerHTML = html;
        return document.body.firstElementChild!;
    };

    it("scrolls with arrows, Page keys, and Space", () => {
        const screen = window.innerHeight * 0.85;
        expect(press("ArrowDown")).toBe(80);
        expect(press("ArrowUp")).toBe(-80);
        expect(press("PageDown")).toBe(screen);
        expect(press("PageUp")).toBe(-screen);
        expect(press(" ")).toBe(screen);
        expect(press(" ", { shiftKey: true })).toBe(-screen);
    });

    it("leaves other keys, shortcuts, and typing alone", () => {
        expect(press("a")).toBeNull();
        expect(press("ArrowDown", { metaKey: true })).toBeNull();
        expect(press("ArrowDown", {}, add("<textarea></textarea>"))).toBeNull();
    });

    it("lets Space press a focused button, which arrows still scroll past", () => {
        const button = add("<button>Inspect</button>");
        expect(press(" ", {}, button)).toBeNull();
        expect(press("ArrowDown", {}, button)).toBe(80);
    });

    it("reads wheels that count in lines or pages", () => {
        const wheel = (deltaMode: number) =>
            normalizeWheelPx({ deltaY: 3, deltaMode } as WheelEvent);
        expect([wheel(0), wheel(1), wheel(2)]).toEqual([3, 96, 3 * window.innerHeight]);
    });
});
