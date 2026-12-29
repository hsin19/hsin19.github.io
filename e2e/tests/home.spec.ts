import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";

// Needs a real browser: layout, and the files as they are built and served. What a click does is tested in
// apps/web/src/app-tests.

test.describe("home page", () => {
    for (const [screen, use] of Object.entries({
        desktop: {},
        phone: { viewport: { width: 412, height: 839 }, isMobile: true, hasTouch: true },
    })) {
        test.describe(`on a ${screen}`, () => {
            test.use(use);

            test("visitor sees profile, experience, work, and contact with no console errors or horizontal overflow", async ({
                page,
            }) => {
                const errors: string[] = [];
                page.on("pageerror", (error) => errors.push(`pageerror: ${error.message}`));
                page.on("console", (message) => {
                    if (message.type() === "error") errors.push(`console.error: ${message.text()}`);
                });

                // Cloudflare Access answers signed-out API calls with a redirect to its login page.
                await page.route("**/api/session", (route) =>
                    route.fulfill({
                        status: 302,
                        headers: {
                            Location: "https://team.cloudflareaccess.com/cdn-cgi/access/login",
                        },
                    }),
                );
                const sessionCheck = page.waitForRequest("**/api/session");

                await page.goto("/");
                await sessionCheck;

                await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
                await expect(page.locator("#path")).toBeVisible();
                await expect(page.locator("#work")).toBeVisible();
                await expect(page.locator("#contact")).toBeVisible();

                const overflow = await page.evaluate(
                    () =>
                        document.documentElement.scrollWidth - document.documentElement.clientWidth,
                );
                expect(overflow, "page must not overflow horizontally").toBeLessThanOrEqual(0);

                const markerOffsets = await page.evaluate(() => {
                    const spine = document.querySelector("#path .path-spine-fill");
                    if (!spine) return null;
                    const spineRect = spine.getBoundingClientRect();
                    const spineCenterX = spineRect.left + spineRect.width / 2;
                    const markers = [...document.querySelectorAll("#path [data-timeline-marker]")];
                    return markers.map((marker) => {
                        const rect = marker.getBoundingClientRect();
                        return Math.abs(rect.left + rect.width / 2 - spineCenterX);
                    });
                });
                expect(markerOffsets, "timeline spine and markers must render").not.toBeNull();
                expect(markerOffsets!.length).toBeGreaterThan(0);
                for (const offset of markerOffsets!) {
                    expect(
                        offset,
                        "timeline markers must be centered on the spine",
                    ).toBeLessThanOrEqual(0.25);
                }

                // The narrowest phones still in use; the screens here are both wider.
                await page.setViewportSize({ width: 320, height: 700 });
                const narrowOverflow = await page.evaluate(
                    () =>
                        document.documentElement.scrollWidth - document.documentElement.clientWidth,
                );
                expect(
                    narrowOverflow,
                    "page must not overflow horizontally at 320px",
                ).toBeLessThanOrEqual(0);

                expect(errors).toEqual([]);
            });
        });
    }

    test("browser finds the icons the page names for its tab and the iOS home screen", async ({
        page,
    }) => {
        await page.goto("/");
        const icons = await page
            .locator('link[rel="icon"], link[rel="apple-touch-icon"]')
            .evaluateAll((links: HTMLLinkElement[]) =>
                Promise.all(
                    links.map(async (link) => {
                        const image = new Image();
                        image.src = link.href;
                        await image.decode();
                        const size = `${image.naturalWidth}x${image.naturalHeight}`;
                        const promised = link.getAttribute("sizes");
                        return {
                            rel: link.rel,
                            asPromised: promised === "any" || promised === size,
                        };
                    }),
                ),
            );
        expect(icons).toEqual([
            { rel: "icon", asPromised: true },
            { rel: "icon", asPromised: true },
            { rel: "apple-touch-icon", asPromised: true },
        ]);
    });

    test("cards blur the painting behind them, so that their text stays readable", async ({
        page,
    }) => {
        // The minifier drops `backdrop-filter` when a `-webkit-` one follows it, and only Safari knows that one.
        await page.goto("/");
        const card = page.locator(".realm-card").first();
        await expect(card).toHaveCSS("backdrop-filter", /blur/);
    });

    test.describe("while the cover plates are still arriving", () => {
        test.use({ contextOptions: { reducedMotion: "no-preference" } });

        test("the built page preloads the cover plates, locks the cover until ready, and defers the world behind it", async ({
            page,
            request,
        }) => {
            const html = await (await request.get("/")).text();
            const fontPreloads = [
                ...html.matchAll(
                    /<link[^>]+rel="preload"[^>]+as="font"[^>]+href="([^"]+)"[^>]+crossorigin[^>]*>/g,
                ),
            ].map((match) => match[1]!);
            const imagePreloads = [
                ...html.matchAll(
                    /<link[^>]+rel="preload"[^>]+as="image"[^>]+href="([^"]+)"[^>]*>/g,
                ),
            ].map((match) => match[1]!);
            expect(fontPreloads).toHaveLength(3);
            expect(imagePreloads).toHaveLength(3);
            for (const href of [...fontPreloads, ...imagePreloads]) {
                expect((await request.get(href)).status(), `${href} must be served`).toBe(200);
            }

            // Hold one cover plate and one world plate in flight to verify the two-stage load and lock.
            let releaseCanopy!: () => void;
            const canopyHeld = new Promise<void>((resolve) => {
                releaseCanopy = resolve;
            });
            let releaseGround!: () => void;
            const groundHeld = new Promise<void>((resolve) => {
                releaseGround = resolve;
            });
            const requestedWorld: string[] = [];
            page.on("request", (req) => {
                if (/\/assets\/world-(ground|tree)-/.test(req.url()))
                    requestedWorld.push(req.url());
            });
            await page.route(/\/assets\/canopy-cutout-/, async (route) => {
                await canopyHeld;
                await route.continue();
            });
            await page.route(/\/assets\/world-ground-[^/]+\.webp$/, async (route) => {
                await groundHeld;
                await route.continue();
            });

            await page.goto("/", { waitUntil: "domcontentloaded" });
            await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
            await expect(page.locator(".canopy-cutout img")).toHaveCSS("opacity", "0");
            await expect(page.getByRole("button", { name: "Loading" })).toBeDisabled();
            const pathNavButton = page
                .getByRole("navigation", { name: "Sections" })
                .getByRole("button", { name: "Path" });
            await expect(pathNavButton).toBeDisabled();
            await page.mouse.wheel(0, 400);
            await page.waitForTimeout(150);
            expect(await page.evaluate(() => window.scrollY)).toBe(0);
            expect(requestedWorld, "world plates must wait for the cover").toEqual([]);

            // Stage 1 done: cover reveals atomically and world starts fetching, while scrolling and section jumps stay locked until the world is ready.
            releaseCanopy();
            await expect(page.locator(".canopy-cutout img")).toHaveCSS("opacity", "1");
            await expect
                .poll(() => requestedWorld.length, { timeout: 10_000 })
                .toBeGreaterThanOrEqual(2);
            await expect(page.getByRole("button", { name: "Loading" })).toBeDisabled();
            await expect(pathNavButton).toBeDisabled();
            await page.mouse.wheel(0, 400);
            await page.waitForTimeout(150);
            expect(await page.evaluate(() => window.scrollY)).toBe(0);

            // Stage 2 done: world plates decoded, journey and section rail unlock.
            releaseGround();
            await expect(page.getByRole("button", { name: "Begin Journey" })).toBeEnabled();
            await expect(pathNavButton).toBeEnabled();
        });
    });

    test("visitor downloads the PDF resume from the hero and the contact section", async ({
        page,
    }) => {
        await page.goto("/");
        for (const section of ["#top", "#contact"]) {
            const downloading = page.waitForEvent("download");
            await page.locator(section).getByRole("link", { name: "Resume" }).click();
            const download = await downloading;

            expect(download.suggestedFilename()).toBe("eric-yeh-resume.pdf");
            // An unknown path answers 200 with the page shell, so a broken link would still download something.
            expect(
                readFileSync(await download.path())
                    .subarray(0, 5)
                    .toString(),
            ).toBe("%PDF-");
        }
    });

    test("a missing build file is an uncached 404 while other unknown paths still open the app", async ({
        request,
    }) => {
        const html = await (await request.get("/")).text();
        const stylesheet = html.match(/\/assets\/[^"]+\.css/)![0];
        const built = await request.get(stylesheet);
        expect(built.headers()["content-type"]).toContain("text/css");
        expect(built.headers()["cache-control"]).toContain("immutable");

        // Happens when a request lands in the middle of a deploy; the page shell here would stay cached as the stylesheet.
        const missing = await request.get("/assets/index-missing.css");
        expect(missing.status()).toBe(404);
        expect(missing.headers()["cache-control"]).toBe("no-store");

        const route = await request.get("/some/client/route");
        expect(route.status()).toBe(200);
        expect(await route.text()).toBe(html);
        expect(route.headers()["x-frame-options"]).toBe("DENY");
        expect(route.headers()["cache-control"]).not.toContain("immutable");
    });
});
