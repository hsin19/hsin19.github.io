import { expect, type Page, test } from "@playwright/test";

/** What is moving right after the page loads. */
async function readMotion(page: Page) {
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    return page.evaluate(() => ({
        cssAnimations: document.getAnimations().length,
        gsapTweens: document.querySelectorAll('[style*="transform"]').length,
    }));
}

test.describe("motion", () => {
    test("visitor who prefers reduced motion gets a still page and instant portal jumps", async ({
        page,
    }) => {
        expect(await readMotion(page)).toEqual({
            cssAnimations: 0,
            gsapTweens: 0,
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

        test.describe("reading about an experience beside the list", () => {
            // Too low for all of the longest one.
            test.use({ viewport: { width: 1440, height: 700 } });

            test("visitor goes from one to the next, scrolls the details, and leaves them behind with the page", async ({
                page,
            }) => {
                await page.goto("/#path");
                const entry = (org: string) =>
                    page.locator("#path").getByRole("button", { name: org });
                const details = (org: string) => page.getByRole("region", { name: org });
                const listTop = async () => (await page.locator("#path").boundingBox())!.y;

                // While it is still coming in, Playwright scrolls the page to get at it.
                await expect(entry("Chroma ATE")).not.toHaveAttribute("style", /opacity/);
                await entry("Chroma ATE").click();
                await expect(details("Chroma ATE")).toBeVisible();
                await entry("AscentisTech").click();
                await expect(details("AscentisTech")).toBeVisible();
                await expect(details("Chroma ATE")).toHaveCount(0);

                const before = await listTop();
                const lastTag = details("AscentisTech").getByText("ELK", { exact: true });
                await expect(lastTag).not.toBeInViewport();
                await details("AscentisTech").getByText("zero rollbacks").hover();
                await page.mouse.wheel(0, 1000);
                await expect(lastTag).toBeInViewport({ ratio: 1 });
                expect(await listTop(), "the list stays where it is").toBe(before);

                await entry("AscentisTech").hover();
                await page.mouse.wheel(0, 2000);
                await expect(details("AscentisTech")).toBeHidden();
            });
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

        test("the spire's core flares up near the mouse, and more so for a moment after a click", async ({
            page,
        }) => {
            /** How far down the beam's canvas its core is. */
            const CORE = 754 / 860;
            await page.goto("/#realm-teams-gateway");
            const beam = page.locator('[data-scene="beam"]');
            await expect(beam).toBeInViewport();
            /** Light on the metal beside the core, which only a flare reaches. */
            const readGlow = () =>
                beam.evaluate(async (canvas: HTMLCanvasElement, core) => {
                    // The canvas can only be read in the frame that drew it.
                    await new Promise(requestAnimationFrame);
                    const copy = new OffscreenCanvas(1, 1).getContext("2d")!;
                    copy.drawImage(canvas, -(canvas.width / 2 + 55), -canvas.height * core);
                    return copy.getImageData(0, 0, 1, 1).data[3]!;
                }, CORE);
            const { poll } = expect.configure({ timeout: 15_000 });
            await poll(readGlow).toBeLessThan(5);

            await poll(async () => {
                // The camera may still be on its way there, so this aims again each time.
                const { x, y, width, height } = (await beam.boundingBox())!;
                await page.mouse.move(x + width / 2, y + height * CORE);
                return readGlow();
            }).toBeGreaterThan(40);
            await page.waitForTimeout(500);
            expect(await readGlow()).toBeLessThan(75);

            await page.mouse.down();
            await page.mouse.up();
            await poll(readGlow, { intervals: [50] }).toBeGreaterThan(75);
            await page.mouse.move(200, 600);
            await poll(readGlow).toBeLessThan(5);
        });

        test.describe("on a phone", () => {
            // Where a jump used to leave the camera behind most often.
            test.use({ viewport: { width: 412, height: 839 }, isMobile: true, hasTouch: true });

            test("the camera ends up where the page does, however quickly it gets there", async ({
                page,
            }) => {
                await page.goto("/");
                await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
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
