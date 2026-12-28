import { describe, expect, it } from "vite-plus/test";
import { traceBall } from "../apps/web/src/stage/crystal-ball.ts";

const GLASS = 1.5;
const degrees = (radians: number) => (radians * 180) / Math.PI;

describe("light going up into a glass ball", () => {
    it("passes straight through the middle", () => {
        const { through } = traceBall(0, GLASS);
        expect(through.turn).toBeCloseTo(0);
        expect(through.x).toBeCloseTo(0);
        expect(through.y).toBeCloseTo(-1);
        // Glass reflects about 4% at each of the two surfaces.
        expect(through.share).toBeCloseTo(0.92, 2);
    });

    it("bends towards the middle, more the further out it hits", () => {
        const turns = [0.2, 0.4, 0.6, 0.8, 0.95].map((offset) => {
            const { turn } = traceBall(offset, GLASS).through;
            expect(traceBall(-offset, GLASS).through.turn).toBeCloseTo(-turn);
            return turn;
        });
        expect(turns.every((turn, i) => turn < (turns[i - 1] ?? 0))).toBe(true);
        // Snell's law by hand: asin(0.6) = 36.87°, asin(0.4) = 23.58°, and the same bend again on the way out.
        expect(degrees(traceBall(0.6, GLASS).through.turn)).toBeCloseTo(-26.58, 1);
    });

    it("leaves from the surface of the ball", () => {
        for (const offset of [-0.9, -0.3, 0.5, 0.99]) {
            const { through, reflected } = traceBall(offset, GLASS);
            expect(Math.hypot(through.x, through.y)).toBeCloseTo(1);
            expect(Math.hypot(reflected.x, reflected.y)).toBeCloseTo(1);
        }
    });

    it("carries on almost undisturbed when it only grazes the ball", () => {
        const { reflected, through } = traceBall(0.99999, GLASS);
        expect(degrees(reflected.turn)).toBeLessThan(1);
        expect(reflected.share).toBeGreaterThan(0.95);
        expect(through.share).toBeLessThan(0.01);
    });

    it("bends blue more than red", () => {
        const [red, blue] = [1.44, 1.6].map((index) => traceBall(0.7, index).through.turn);
        expect(blue!).toBeLessThan(red!);
    });
});
