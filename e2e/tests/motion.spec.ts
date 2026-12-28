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

        test("the spire's beam gives way to a pointer on either side and straightens when it leaves", async ({
            page,
            isMobile,
        }) => {
            test.skip(isMobile, "phones have no pointer to hover with");
            await page.goto("/#contact");
            const beam = page.locator('[data-scene="beam"]');
            await expect(beam).toBeInViewport();

            /** Where the beam is, a little above the prongs, and how far that is from straight. */
            const measure = async () => {
                const box = (await beam.boundingBox())!;
                const straightX = box.x + box.width / 2;
                const y = box.y + box.height * 0.6;
                const clip = { x: straightX - 40, y: y - 10, width: 80, height: 20 };
                const shot = (await page.screenshot({ clip })).toString("base64");
                const lean = await page.evaluate(async (base64) => {
                    const image = new Image();
                    image.src = `data:image/png;base64,${base64}`;
                    await image.decode();
                    const canvas = document.createElement("canvas");
                    canvas.width = image.width;
                    canvas.height = image.height;
                    const context = canvas.getContext("2d")!;
                    context.drawImage(image, 0, 0);
                    const { data } = context.getImageData(0, 0, image.width, image.height);
                    // The beam is the brightest column against the sky.
                    const columns = Array.from({ length: image.width }, (_, x) => {
                        let sum = 0;
                        for (let row = 0; row < image.height; row += 1) {
                            sum += data[(row * image.width + x) * 4 + 1]!;
                        }
                        return sum;
                    });
                    return columns.indexOf(Math.max(...columns)) - image.width / 2;
                }, shot);
                return { straightX, y, lean };
            };
            const lean = async () => (await measure()).lean;
            const straight = async () => Math.abs(await lean()) <= 3;

            /** The scene drifts with the pointer, so aims again each time. */
            const leanWithPointerAt = async (offset: number) => {
                const { straightX, y } = await measure();
                await page.mouse.move(straightX + offset, y);
                return lean();
            };

            await expect.poll(straight).toBe(true);
            await leanWithPointerAt(-200);
            await expect.poll(() => leanWithPointerAt(-6)).toBeGreaterThan(8);
            await leanWithPointerAt(200);
            await expect.poll(straight).toBe(true);
            await expect.poll(() => leanWithPointerAt(6)).toBeLessThan(-8);
            await leanWithPointerAt(200);
            await expect.poll(straight).toBe(true);
        });
    });
});
