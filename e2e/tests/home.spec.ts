import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";

test.describe("home page", () => {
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
                headers: { Location: "https://team.cloudflareaccess.com/cdn-cgi/access/login" },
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
            () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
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
            expect(offset, "timeline markers must be centered on the spine").toBeLessThanOrEqual(
                0.25,
            );
        }

        await expect(
            page.getByRole("banner").locator('a[href="/admin"]'),
            "the top bar shortcut is for the signed-in owner",
        ).toHaveCount(0);
        await expect(page.locator("#contact").getByRole("link", { name: "Admin" })).toHaveAttribute(
            "href",
            "/admin",
        );

        // Visitor can inspect a ground realm's full details and system schematic in the drawer.
        await page.locator("#work").getByRole("button", { name: "Inspect" }).first().click();
        const drawer = page.getByRole("dialog");
        await expect(drawer).toBeVisible();
        await expect(drawer.getByText("SYSTEM VIEW")).toBeVisible();
        await page.keyboard.press("Escape");
        await expect(drawer).toBeHidden();

        // The narrowest phones still in use; the project viewports are all wider.
        await page.setViewportSize({ width: 320, height: 700 });
        const narrowOverflow = await page.evaluate(
            () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
        );
        expect(narrowOverflow, "page must not overflow horizontally at 320px").toBeLessThanOrEqual(
            0,
        );

        expect(errors).toEqual([]);
    });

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

    test("signed-in owner gets an admin link in the top bar", async ({ page }) => {
        await page.route("**/api/session", (route) =>
            route.fulfill({
                status: 200,
                contentType: "application/json",
                body: JSON.stringify({
                    email: "owner@example.com",
                    authMode: "cloudflare-access",
                    integrations: { github: false, grafana: false, workspace: false },
                    checkedAt: "2026-12-13T12:00:00.000Z",
                }),
            }),
        );

        await page.goto("/");
        await expect(page.getByRole("banner").getByRole("link", { name: "Admin" })).toHaveAttribute(
            "href",
            "/admin",
        );
    });
});
