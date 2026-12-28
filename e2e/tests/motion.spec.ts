import { expect, type Locator, type Page, test } from "@playwright/test";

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
            // The water starts once the 4K ground is decoded, which takes a while with other tests running.
            await expect
                .poll(readDrawn, { timeout: 15_000 })
                .toEqual(expect.arrayContaining(["harbor", "water-harbor"]));
            expect(await readDrawn(), "the spire is far outside this view").not.toContain("spire");

            await page.locator('header a[href="#top"]').click();
            await expect.poll(readDrawn, { timeout: 10_000 }).toEqual(["sun-cover"]);
        });

        test("clouds drift over the cover and the continent without a gap, and the cover's moon stays put", async ({
            page,
        }) => {
            /** Moves the clouds to some point of their way. How far they reach past both sides of their frame there. */
            const readMargins = (clouds: Locator, share: number) =>
                clouds.evaluate((track, at) => {
                    const [drift] = track.getAnimations();
                    if (!drift) throw new Error("the clouds stand still");
                    drift.currentTime = Number(drift.effect!.getComputedTiming().duration) * at;
                    const inner = track.getBoundingClientRect();
                    const frame = track.parentElement!.getBoundingClientRect();
                    return { left: frame.left - inner.left, right: inner.right - frame.right };
                }, share);
            const expectDrift = async (clouds: Locator) => {
                await expect(clouds).toBeAttached();
                for (const share of [0, 0.5, 0.999]) {
                    const { left, right } = await readMargins(clouds, share);
                    expect(left).toBeGreaterThanOrEqual(-1);
                    expect(right).toBeGreaterThanOrEqual(-1);
                }
                const [start, half] = [
                    await readMargins(clouds, 0),
                    await readMargins(clouds, 0.5),
                ];
                expect(start.left - half.left, "they move to the right").toBeGreaterThan(100);

                // After one round every copy is where the next one was, so starting over can't be seen.
                const step = await clouds.evaluate((track) => {
                    const [first, second] = [...track.children].map(
                        (copy) => copy.getBoundingClientRect().left,
                    );
                    return second! - first!;
                });
                expect(2 * (start.left - half.left)).toBeCloseTo(step, 0);
            };

            await page.goto("/");
            const moon = page.locator('img[src*="sky-moon"]');
            const readMoon = async () => Math.round((await moon.boundingBox())!.x);
            const moonAt = await readMoon();
            await expectDrift(page.locator(".plate-sky .cloud-drift"));
            expect(await readMoon()).toBe(moonAt);

            await expectDrift(page.locator(".world-effects-layer .cloud-drift"));
        });

        test("sunlight fills the cover's sky from the top and keeps moving", async ({ page }) => {
            await page.goto("/");
            /** How much light there is in cells across the upper left, where the sun is. */
            const readLight = () =>
                page
                    .locator('[data-scene="sun-cover"]')
                    .evaluate(async (canvas: HTMLCanvasElement) => {
                        // The canvas can only be read in the frame that drew it.
                        await new Promise(requestAnimationFrame);
                        const box = canvas.getBoundingClientRect();
                        const copy = document.createElement("canvas");
                        [copy.width, copy.height] = [24, 24];
                        const context = copy.getContext("2d")!;
                        const [scaleX, scaleY] = [
                            canvas.width / box.width,
                            canvas.height / box.height,
                        ];
                        const [width, height] = [window.innerWidth / 2, window.innerHeight / 2];
                        context.drawImage(
                            canvas,
                            -box.x * scaleX,
                            -box.y * scaleY,
                            width * scaleX,
                            height * scaleY,
                            0,
                            0,
                            24,
                            24,
                        );
                        const { data } = context.getImageData(0, 0, 24, 24);
                        return Array.from({ length: 24 * 24 }, (_, i) => data[i * 4 + 3]!);
                    });
            const topRow = async () => Math.max(...(await readLight()).slice(0, 24));
            await expect.poll(topRow).toBeGreaterThan(60);

            const before = await readLight();
            await expect
                .poll(async () => {
                    const now = await readLight();
                    return Math.max(...now.map((amount, i) => Math.abs(amount - before[i]!)));
                })
                .toBeGreaterThan(20);
        });

        test("the pointer sways the treetop on the cover, but not the moon or the sunlight", async ({
            page,
            isMobile,
        }) => {
            test.skip(isMobile, "phones have no pointer to sway it with");
            /** Light along a line near the top of the window, every 4px. Up there the sun's own sweep hardly shows. */
            const readLine = (sun: Locator) =>
                sun.evaluate(async (canvas: HTMLCanvasElement) => {
                    // The canvas can only be read in the frame that drew it.
                    await new Promise(requestAnimationFrame);
                    const box = canvas.getBoundingClientRect();
                    const copy = document.createElement("canvas");
                    [copy.width, copy.height] = [canvas.width, canvas.height];
                    const context = copy.getContext("2d")!;
                    context.drawImage(canvas, 0, 0);
                    const { data } = context.getImageData(0, 0, copy.width, copy.height);
                    const row = Math.round(((60 - box.y) / box.height) * copy.height);
                    return Array.from({ length: 180 }, (_, i) => {
                        const column = Math.round(((i * 4 - box.x) / box.width) * copy.width);
                        return data[(row * copy.width + column) * 4 + 3]!;
                    });
                });
            /** How many pixels the light has moved between two readings: the shift at which they agree best. */
            const shiftBetween = (before: number[], after: number[]) => {
                const errorAt = (shift: number) => {
                    let sum = 0;
                    for (let i = 20; i < 160; i += 1) sum += (after[i + shift]! - before[i]!) ** 2;
                    return sum;
                };
                const shifts = Array.from({ length: 41 }, (_, i) => i - 20);
                return (
                    4 *
                    shifts.reduce((best, shift) => (errorAt(shift) < errorAt(best) ? shift : best))
                );
            };

            await page.goto("/");
            const sun = page.locator('[data-scene="sun-cover"]');
            const leftOf = async (picture: Locator) => (await picture.boundingBox())!.x;
            const treetop = page.locator(".canopy-cutout");
            const moon = page.locator('img[src*="sky-moon"]');
            await expect.poll(async () => Math.max(...(await readLine(sun)))).toBeGreaterThan(60);
            const center = await leftOf(treetop);
            /** Holds the pointer at one side until the treetop has swayed all the way. */
            const swayTo = async (x: number) => {
                await expect
                    .poll(async () => {
                        await page.mouse.move(x, 450);
                        return ((await leftOf(treetop)) - center) * (x < 720 ? 1 : -1);
                    })
                    .toBeGreaterThan(17);
                await page.waitForTimeout(300);
            };
            await swayTo(5);
            const [light, moonAt] = [await readLine(sun), await leftOf(moon)];
            await swayTo(1435);
            expect(await leftOf(moon)).toBeCloseTo(moonAt, 1);
            // The sun's own sweep takes a few pixels meanwhile; swaying along took 48.
            expect(Math.abs(shiftBetween(light, await readLine(sun)))).toBeLessThanOrEqual(20);
        });

        test("the spire's light bends through a crystal ball at the pointer, and its core flares up", async ({
            page,
            isMobile,
        }) => {
            test.skip(isMobile, "phones have no pointer to hover with");
            // Without a graphics card, and with other tests running, a frame can take a good part of a second.
            test.slow();
            const { poll } = expect.configure({ timeout: 15_000 });
            await page.goto("/#contact");
            const beam = page.locator('[data-scene="beam"]');
            await expect(beam).toBeInViewport();

            /** Light in one row of the canvas: how far it has moved aside, and how much there is `aside` of the middle. */
            const readRow = (row: number, aside = 0) =>
                beam.evaluate(
                    async (canvas: HTMLCanvasElement, at) => {
                        // The canvas can only be read in the frame that drew it.
                        await new Promise(requestAnimationFrame);
                        const copy = document.createElement("canvas");
                        copy.width = canvas.width;
                        copy.height = 1;
                        const context = copy.getContext("2d")!;
                        context.drawImage(canvas, 0, -at.row);
                        const { data } = context.getImageData(0, 0, copy.width, 1);
                        const middle = copy.width / 2;
                        let light = 0;
                        let moment = 0;
                        for (let x = 0; x < copy.width; x += 1) {
                            const amount = data[x * 4 + 3]!;
                            light += amount;
                            moment += amount * (x + 0.5 - middle);
                        }
                        return { lean: moment / light, amount: data[(middle + at.aside) * 4 + 3]! };
                    },
                    { row, aside },
                );
            /** The scene drifts with the pointer, so this aims again each time. Everything is in pixels of the canvas. */
            const pointAt = async (aside: number, row: number) => {
                const [box, width] = await Promise.all([
                    beam.boundingBox(),
                    beam.evaluate((canvas: HTMLCanvasElement) => canvas.width),
                ]);
                const scale = box!.width / width;
                await page.mouse.move(box!.x + (width / 2 + aside) * scale, box!.y + row * scale);
            };
            const leanAt = async (row: number, pointer: [aside: number, row: number]) => {
                await pointAt(...pointer);
                return (await readRow(row)).lean;
            };
            const straight = async (row: number) => Math.abs((await readRow(row)).lean) <= 4;

            // Like any glass ball it turns the light towards its own middle, whichever side it is on.
            await poll(() => straight(385)).toBe(true);
            await poll(() => leanAt(385, [28, 455])).toBeGreaterThan(15);
            await poll(() => leanAt(385, [-28, 455])).toBeLessThan(-15);

            // It follows the pointer in between the prongs.
            await poll(() => leanAt(490, [9, 565])).toBeGreaterThan(5);

            // Beside the core, outside the prongs, there is only light when it flares up.
            await page.mouse.move(200, 600);
            await poll(async () => (await readRow(612, 55)).amount).toBeLessThan(5);
            await pointAt(-60, 640);
            await poll(async () => (await readRow(612, 55)).amount).toBeGreaterThan(40);

            await page.mouse.move(200, 600);
            await poll(async () => (await readRow(612, 55)).amount).toBeLessThan(5);
            await poll(() => straight(385)).toBe(true);
        });

        test("jumping straight from the cover to #contact reveals the full World Tree panorama", async ({
            page,
        }) => {
            await page.goto("/");
            await expect(page.locator("html")).toHaveClass(/lenis/);
            await expect(page.locator('.hero-stagger[style*="opacity"]')).toHaveCount(0);
            await page.evaluate(() => document.fonts.ready);
            await page.waitForTimeout(300);

            await page.evaluate(() => {
                location.hash = "#contact";
            });
            await expect(page.locator("#contact")).toBeInViewport();
            // Wait past the longest scrub duration (0.5s) so a slower upstream timeline cannot overwrite the camera later.
            await page.waitForTimeout(800);

            const tree = await page.locator(".plate-tree").boundingBox();
            const viewport = page.viewportSize()!;
            expect(tree, "the World Tree should be rendered").not.toBeNull();
            expect(
                tree!.y,
                "the tree crown should stay inside the viewport",
            ).toBeGreaterThanOrEqual(0);
            expect(
                tree!.y + tree!.height,
                "the tree roots should stay inside the viewport",
            ).toBeLessThanOrEqual(viewport.height);
        });

        test("leaving the home page releases its WebGL contexts and returning restores them", async ({
            page,
        }) => {
            await page.route("**/api/session", (route) =>
                route.fulfill({
                    status: 401,
                    contentType: "application/json",
                    body: JSON.stringify({ error: "Access sign-in required" }),
                }),
            );
            await page.addInitScript(() => {
                const contexts: WebGLRenderingContext[] = [];
                Object.assign(window, { __glContexts: contexts });
                const original = Reflect.get(HTMLCanvasElement.prototype, "getContext") as (
                    this: HTMLCanvasElement,
                    type: string,
                    ...rest: unknown[]
                ) => RenderingContext | null;
                Reflect.set(
                    HTMLCanvasElement.prototype,
                    "getContext",
                    function (this: HTMLCanvasElement, type: string, ...rest: unknown[]) {
                        const ctx = original.apply(this, [type, ...rest]);
                        if (type === "webgl" && ctx) contexts.push(ctx as WebGLRenderingContext);
                        return ctx;
                    },
                );
            });

            // Enter `/` via SPA navigation from `/admin` so browser Back unmounts HomePage in the same document.
            await page.goto("/admin");
            await page.getByRole("link", { name: "Home", exact: true }).click();
            await expect(page.getByRole("heading", { level: 1 })).toBeVisible();

            await expect
                .poll(() =>
                    page.evaluate(
                        () =>
                            (window as unknown as { __glContexts: WebGLRenderingContext[] })
                                .__glContexts.length,
                    ),
                )
                .toBeGreaterThan(0);

            const firstBatch = await page.evaluate(
                () =>
                    (window as unknown as { __glContexts: WebGLRenderingContext[] }).__glContexts
                        .length,
            );

            await page.goBack();
            await expect(page).toHaveURL(/\/admin$/);

            await expect
                .poll(() =>
                    page.evaluate((count) => {
                        const list = (
                            window as unknown as { __glContexts: WebGLRenderingContext[] }
                        ).__glContexts.slice(0, count);
                        return list.length === count && list.every((gl) => gl.isContextLost());
                    }, firstBatch),
                )
                .toBe(true);

            await page.goForward();
            await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
            await expect
                .poll(() =>
                    page.evaluate((count) => {
                        const list = (
                            window as unknown as { __glContexts: WebGLRenderingContext[] }
                        ).__glContexts.slice(count);
                        return list.length > 0 && list.every((gl) => !gl.isContextLost());
                    }, firstBatch),
                )
                .toBe(true);
        });
    });
});
