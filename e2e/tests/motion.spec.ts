import { expect, type Page, test } from "@playwright/test";

/** What is moving right after the page loads. */
async function readMotion(page: Page) {
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    return page.evaluate(() => ({
        cssAnimations: document.getAnimations().length,
        gsapTweens: document.querySelectorAll('[style*="transform"]').length,
        smoothScroll: document.documentElement.classList.contains("lenis"),
    }));
}

test.describe("motion", () => {
    test("visitor who prefers reduced motion gets a still page and instant portal jumps", async ({
        page,
    }) => {
        expect(await readMotion(page)).toEqual({
            cssAnimations: 0,
            gsapTweens: 0,
            smoothScroll: false,
        });

        await page.keyboard.press("Control+k");
        await page.getByRole("dialog").getByRole("textbox").fill("contact");
        // A smooth scroll reports its first positions near the top, long before it arrives.
        const arrival = await page.evaluateHandle(() => {
            const result = { atFirstScroll: false };
            window.addEventListener(
                "scroll",
                () => {
                    const { top } = document.getElementById("contact")!.getBoundingClientRect();
                    result.atFirstScroll = top < window.innerHeight;
                },
                { once: true },
            );
            return result;
        });
        await page.keyboard.press("Enter");
        await expect(page.locator("#contact")).toBeInViewport();
        expect(await arrival.jsonValue(), "portal jumps must not scroll smoothly").toEqual({
            atFirstScroll: true,
        });
    });

    test.describe("without that preference", () => {
        test.use({ contextOptions: { reducedMotion: "no-preference" } });

        // Also proves that the test above would notice motion.
        test("visitor sees the page animate", async ({ page }) => {
            const motion = await readMotion(page);
            expect(motion.cssAnimations).toBeGreaterThan(0);
            expect(motion.gsapTweens).toBeGreaterThan(0);
            expect(motion.smoothScroll).toBe(true);
        });

        test("the world animates only the scenes on screen, and none behind the cover", async ({
            page,
        }) => {
            await page.addInitScript(() => {
                const drawn = new Set<string>();
                Object.assign(window, { drawn });
                const watch = (contextPrototype: object, method: string) => {
                    const original = Reflect.get(contextPrototype, method) as () => unknown;
                    Reflect.set(
                        contextPrototype,
                        method,
                        function (this: { canvas: HTMLCanvasElement }, ...args: []) {
                            const { scene } = this.canvas.dataset;
                            if (scene) drawn.add(scene);
                            return original.apply(this, args);
                        },
                    );
                };
                watch(CanvasRenderingContext2D.prototype, "clearRect");
                watch(WebGLRenderingContext.prototype, "drawArrays");
            });
            /** Scenes that drew a frame during the next moment. */
            const readDrawn = () =>
                page.evaluate(async () => {
                    const { drawn } = window as unknown as { drawn: Set<string> };
                    drawn.clear();
                    await new Promise((resolve) => setTimeout(resolve, 300));
                    return [...drawn];
                });

            await page.goto("/#realm-show-me-way");
            await expect
                .poll(readDrawn)
                .toEqual(expect.arrayContaining(["harbor", "water-harbor"]));
            expect(await readDrawn(), "the spire is far outside this view").not.toContain("spire");

            await page.locator('header a[href="#top"]').click();
            await expect.poll(readDrawn, { timeout: 10_000 }).toEqual([]);
        });

        test("the spire's beam bends through a crystal ball at the pointer and is whole again when it leaves", async ({
            page,
            isMobile,
        }) => {
            test.skip(isMobile, "phones have no pointer to hover with");
            await page.goto("/#contact");
            const beam = page.locator('[data-scene="beam"]');
            await expect(beam).toBeInViewport();

            /** Where to hold the ball, and how far the light has moved aside just above it. */
            const measure = () =>
                beam.evaluate(async (canvas: HTMLCanvasElement) => {
                    // The canvas can only be read in the frame that drew it.
                    await new Promise(requestAnimationFrame);
                    const box = canvas.getBoundingClientRect();
                    const y = box.y + box.height * 0.65;
                    const row = Math.round((y - 30 - box.y) * (canvas.height / box.height));
                    const copy = document.createElement("canvas");
                    copy.width = canvas.width;
                    copy.height = 1;
                    const context = copy.getContext("2d")!;
                    context.drawImage(canvas, 0, -row);
                    const { data } = context.getImageData(0, 0, copy.width, 1);
                    let light = 0;
                    let moment = 0;
                    for (let x = 0; x < copy.width; x += 1) {
                        const amount = data[x * 4 + 3]!;
                        light += amount;
                        moment += amount * (x + 0.5 - copy.width / 2);
                    }
                    const lean = (moment / light) * (box.width / canvas.width);
                    return { straightX: box.x + box.width / 2, y, lean };
                });
            const lean = async () => (await measure()).lean;
            const straight = async () => Math.abs(await lean()) <= 3;

            /** The scene drifts with the pointer, so aims again each time. */
            const leanWithPointerAt = async (offset: number) => {
                const { straightX, y } = await measure();
                await page.mouse.move(straightX + offset, y);
                return lean();
            };

            await expect.poll(straight).toBe(true);
            // Like any glass ball it turns the light towards its own middle, whichever side it is on.
            await expect.poll(() => leanWithPointerAt(12)).toBeGreaterThan(8);
            await expect.poll(() => leanWithPointerAt(-12)).toBeLessThan(-8);
            await expect.poll(async () => Math.abs(await leanWithPointerAt(0))).toBeLessThan(4);
            await leanWithPointerAt(-12);
            await page.mouse.move(200, 600);
            await expect.poll(straight).toBe(true);
        });
    });
});
