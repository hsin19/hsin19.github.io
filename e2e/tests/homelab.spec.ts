import { expect, test } from "@playwright/test";
import { homelab } from "../../packages/content/src/homelab.ts";
import { profile } from "../../packages/content/src/index.ts";

// Needs a real browser: layout, scrolling sideways, pictures, and the page as it is built and served. Where its links lead is
// tested in apps/web/src/app-tests.

const PHONE = { viewport: { width: 412, height: 839 }, isMobile: true, hasTouch: true };

test.describe("homelab tour", () => {
    for (const [screen, use] of Object.entries({ desktop: {}, phone: PHONE })) {
        test.describe(`on a ${screen}`, () => {
            test.use(use);

            test("visitor gets all pictures, with no errors or horizontal overflow", async ({
                page,
            }) => {
                const errors: string[] = [];
                page.on("pageerror", (error) => errors.push(error.message));
                await page.goto("/homelab");
                await expect(page.getByRole("heading", { level: 1 })).toBeVisible();

                const broken = await page.locator("main img").evaluateAll(async (images) => {
                    const results = await Promise.all(
                        (images as HTMLImageElement[]).map(async (image) => {
                            image.loading = "eager";
                            return image.decode().then(
                                () => null,
                                () => image.src,
                            );
                        }),
                    );
                    return results.filter(Boolean);
                });
                expect(broken).toEqual([]);

                for (const width of [page.viewportSize()!.width, 320]) {
                    await page.setViewportSize({ width, height: 800 });
                    const overflow = await page.evaluate(
                        () =>
                            document.documentElement.scrollWidth -
                            document.documentElement.clientWidth,
                    );
                    expect(overflow, `at ${width}px`).toBeLessThanOrEqual(0);
                }
                expect(errors).toEqual([]);
            });
        });
    }

    test.describe("on a phone, where a service's details open between the rows", () => {
        test.use(PHONE);

        test("the row under the finger stays there when the one above it closes", async ({
            page,
        }) => {
            await page.goto("/homelab");
            const finchie = page.getByRole("button", { name: /^Finchie My finance app/ });
            const postgres = page.getByRole("button", { name: /^Postgres/ });
            await finchie.click();
            await postgres.scrollIntoViewIfNeeded();
            const before = (await postgres.boundingBox())!.y;
            await postgres.click();
            await expect(finchie).toHaveAttribute("aria-expanded", "false");
            expect(Math.abs((await postgres.boundingBox())!.y - before)).toBeLessThanOrEqual(1);
        });
    });

    test("visitor steps through what the monitoring sees, with the buttons or a swipe", async ({
        page,
    }) => {
        await page.goto("/homelab");
        const gallery = page.getByRole("region", { name: homelab.failure.signals.title });
        const track = gallery.getByRole("group");
        const alerts = gallery.getByRole("button", { name: "Alerts", exact: true });
        const alertRule = gallery.getByText("Mac mini sends no metrics");
        await track.scrollIntoViewIfNeeded();
        await expect(alertRule).not.toBeInViewport();

        await alerts.click();
        // The click may leave the buttons at the very bottom of the window, with the slide below it.
        await track.scrollIntoViewIfNeeded();
        await expect(alertRule).toBeInViewport();
        await expect(alerts).toHaveAttribute("aria-current", "true");

        // A swipe ends as a scroll of the track, and the buttons must follow it.
        await track.evaluate((element) =>
            element.scrollTo({ left: 2 * element.clientWidth, behavior: "instant" }),
        );
        await expect(gallery.getByRole("button", { name: "Logs", exact: true })).toHaveAttribute(
            "aria-current",
            "true",
        );
    });

    test("visitor fills the screen with a picture, and comes back to the same place on the page", async ({
        page,
    }) => {
        await page.goto("/homelab");
        const picture = page.getByRole("button", { name: /^Trace waterfall/ });
        const fullScreen = page.getByRole("dialog", { name: /^Trace waterfall/ });
        await picture.scrollIntoViewIfNeeded();
        // Text changes height when the fonts arrive, which would look like the page moving.
        await page.evaluate(async () => {
            await document.fonts.ready;
        });
        await picture.click();
        const placeOnScreen = async () => Math.round((await picture.boundingBox())!.y);
        const place = await placeOnScreen();

        await expect(fullScreen).toBeVisible();
        expect(await fullScreen.boundingBox()).toEqual({ x: 0, y: 0, ...page.viewportSize() });
        // The portal would open behind it.
        await page.keyboard.press("Control+k");
        await expect(page.getByRole("dialog", { name: "Portal" })).toHaveCount(0);

        await page.mouse.wheel(0, 600);
        await fullScreen.click();
        await expect(fullScreen).toBeHidden();
        expect(await placeOnScreen()).toBe(place);
    });

    test("a link to a section opens the page there", async ({ page }) => {
        await page.goto("/homelab#tradeoffs");
        const heading = page.getByRole("heading", { name: homelab.tradeoffs.title });
        await expect(heading).toBeVisible();
        // What loads late above the section must not push it away again.
        await page.evaluate(async () => {
            await document.fonts.ready;
        });
        await expect(heading).toBeInViewport({ ratio: 1 });
    });

    test("search engines and link previews get the tour, not the home page", async ({
        request,
    }) => {
        const response = await request.get("/homelab");
        expect(response.status()).toBe(200);
        expect(response.headers()["x-robots-tag"]).toBeUndefined();
        const html = await response.text();
        const address = `${profile.website}/homelab`;
        expect(html).toContain(`<title>Homelab · ${profile.name}</title>`);
        expect(html).toContain(`<link rel="canonical" href="${address}" />`);
        expect(html).toContain(`<meta property="og:url" content="${address}" />`);
        expect(html, "says that the page is about a person").not.toContain("ProfilePage");

        const picture = html.match(/property="og:image" content="([^"]+)"/)![1]!;
        const served = await request.get(new URL(picture).pathname);
        expect(served.headers()["content-type"]).toBe("image/jpeg");
    });

    test("an AI agent finds the tour as Markdown from its page", async ({ request }) => {
        const html = await (await request.get("/homelab")).text();
        const address = html.match(/type="text\/markdown" href="([^"]+)"/)![1]!;
        const response = await request.get(new URL(address).pathname);
        expect(response.status()).toBe(200);
        expect(response.headers()["content-type"]).toBe("text/markdown; charset=utf-8");
        const text = await response.text();
        expect(text).toMatch(new RegExp(`^# ${homelab.title}\n`));
        for (const { choice } of homelab.tradeoffs.items) expect(text).toContain(`### ${choice}\n`);
    });

    test.describe("without scripts", () => {
        test.use({ javaScriptEnabled: false });

        test("crawlers and visitors can read all of it, also what the page only shows on a click", async ({
            page,
        }) => {
            await page.goto("/homelab");
            await expect(page.getByRole("heading", { level: 1 })).toHaveText(homelab.title);
            const text = await page.locator("body").innerText();
            for (const { summary, details } of homelab.architecture.services)
                for (const line of [summary, ...details.map(({ value }) => value)])
                    expect(text).toContain(line);
            for (const { text: line } of [...homelab.delivery.steps, ...homelab.failure.points])
                expect(text).toContain(line);
            for (const { why, cost } of homelab.tradeoffs.items)
                for (const line of [why, cost]) expect(text).toContain(line);
            expect(text).not.toContain(profile.bio);
        });
    });
});
