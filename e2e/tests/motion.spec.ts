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

        test("the button on the cover is glass from the moment it shows up until it has scrolled away", async ({
            page,
        }) => {
            // Browsers blur nothing behind glass that is inside something see-through, so it has to fade by itself.
            await page.addInitScript(() => {
                const seen = { fading: false, blurless: false };
                Object.assign(window, { seen });
                const look = () => {
                    const glass = document.querySelector("#top .world-glass-soft");
                    const opacity = (element: Element) => Number(getComputedStyle(element).opacity);
                    if (glass && opacity(glass) < 1) seen.fading = true;
                    for (let at = glass?.parentElement; at; at = at.parentElement) {
                        if (opacity(at) < 1) seen.blurless = true;
                    }
                    requestAnimationFrame(look);
                };
                look();
            });
            const readSeen = () =>
                page.evaluate(() => {
                    const { seen } = window as unknown as { seen: Record<string, boolean> };
                    const copy = { ...seen };
                    seen.fading = false;
                    return copy;
                });

            await page.goto("/");
            const button = page.getByRole("button", { name: "Begin Journey" });
            await expect(page.locator('.hero-stagger[style*="--arrived"]')).toHaveCount(0);
            await expect(button).toHaveCSS("opacity", "1");
            expect(await readSeen(), "on arrival").toEqual({ fading: true, blurless: false });

            await page.evaluate(() => {
                const cover = document.getElementById("top")!;
                window.scrollTo(0, cover.offsetHeight - window.innerHeight);
            });
            await expect(button).toHaveCSS("opacity", "0");
            expect(await readSeen(), "on leaving").toEqual({ fading: true, blurless: false });
        });

        test("a project's details open on the side its text is on, and a click on its landmark brings the text back", async ({
            page,
        }) => {
            const { width, height } = page.viewportSize()!;
            for (const [id, landmarkX] of [
                ["teams-gateway", width * 0.75],
                ["finchie", width * 0.25],
            ] as const) {
                await page.goto(`/#realm-${id}`);
                const realm = page.locator(`#realm-${id}`);
                await realm.getByRole("button", { name: "Inspect" }).click();

                const dialog = page.getByRole("dialog");
                const closeButton = dialog.getByRole("button", { name: "Close details" });
                await expect(closeButton).toHaveCSS("opacity", "1");
                const { x } = (await closeButton.boundingBox())!;
                expect(x < width / 2, `${id}'s landmark must stay clear`).toBe(
                    landmarkX > width / 2,
                );

                await page.mouse.click(landmarkX, height / 2);
                await expect(dialog).toHaveCount(0);
                await expect(realm.locator("[data-heading]")).toHaveCSS("opacity", "1");
            }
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

        test("the spire's light bends through a crystal ball at the pointer, and its core flares up", async ({
            page,
        }) => {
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
            await poll(() => leanAt(490, [9, 610])).toBeGreaterThan(5);

            // Beside the core, outside the prongs, there is only light when it flares up.
            await page.mouse.move(200, 600);
            await poll(async () => (await readRow(754, 55)).amount).toBeLessThan(5);
            await pointAt(-60, 775);
            await poll(async () => (await readRow(754, 55)).amount).toBeGreaterThan(40);

            await page.mouse.move(200, 600);
            await poll(async () => (await readRow(754, 55)).amount).toBeLessThan(5);
            await poll(() => straight(385)).toBe(true);
        });

        test.describe("on a phone", () => {
            // Where a jump used to leave the camera behind most often.
            test.use({ viewport: { width: 412, height: 839 }, isMobile: true, hasTouch: true });

            test("the camera ends up where the page does, however quickly it gets there", async ({
                page,
            }) => {
                await page.goto("/");
                await expect(page.locator("html")).toHaveClass(/lenis/);
                await expect(page.locator('.hero-stagger[style*="--arrived"]')).toHaveCount(0);
                await page.evaluate(() => document.fonts.ready);

                const jump = (hash: string) =>
                    page.evaluate((to) => {
                        location.hash = to;
                    }, hash);
                /** How much of the screen's height the World Tree takes up, once the camera has come to rest. */
                const readTree = async () => {
                    // Longer than the slowest camera move, because a late one used to take over at the end.
                    await page.waitForTimeout(900);
                    const { height } = (await page.locator(".plate-tree").boundingBox())!;
                    return height / page.viewportSize()!.height;
                };

                await jump("#contact");
                expect(await readTree(), "all of the tree").toBeLessThan(1);
                await jump("#path");
                expect(await readTree(), "a close-up of its trunk").toBeGreaterThan(1.5);

                await jump("#contact");
                await page.waitForTimeout(200);
                await jump("#path");
                expect(await readTree(), "the close-up again").toBeGreaterThan(1.5);
            });
        });

        test("leaving the home page gives its WebGL contexts back, and returning gets new ones", async ({
            page,
        }) => {
            // Phones allow only a few, and drop the oldest without a word.
            const CONTEXTS = 6;
            await page.addInitScript(() => {
                const contexts = new Set<WebGLRenderingContext>();
                Object.assign(window, { contexts });
                const original = Reflect.get(HTMLCanvasElement.prototype, "getContext") as (
                    ...args: unknown[]
                ) => RenderingContext | null;
                Reflect.set(
                    HTMLCanvasElement.prototype,
                    "getContext",
                    function (this: HTMLCanvasElement, ...args: unknown[]) {
                        const context = original.apply(this, args);
                        if (context instanceof WebGLRenderingContext) contexts.add(context);
                        return context;
                    },
                );
            });
            const countAlive = () =>
                page.evaluate(() => {
                    const { contexts } = window as unknown as {
                        contexts: Set<WebGLRenderingContext>;
                    };
                    return [...contexts].filter((context) => !context.isContextLost()).length;
                });
            // The water's come last, once the 4K ground is decoded.
            const expectAlive = (count: number) =>
                expect.poll(countAlive, { timeout: 15_000 }).toBe(count);

            // From /admin, so that going back leaves the home page without loading a new document.
            await page.goto("/admin");
            await page.getByRole("link", { name: "Home", exact: true }).click();
            await expectAlive(CONTEXTS);
            await page.goBack();
            await expectAlive(0);
            await page.goForward();
            await expectAlive(CONTEXTS);
        });
    });
});
