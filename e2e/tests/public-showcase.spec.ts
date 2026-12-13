import {
    expect,
    test,
} from "@playwright/test";

test.describe("public showcase", () => {
    test("visitor sees profile, experience, work, and contact with no console errors or horizontal overflow", async ({ page }) => {
        const errors: string[] = [];
        page.on("pageerror", error => errors.push(`pageerror: ${error.message}`));
        page.on("console", message => {
            if (message.type() === "error") errors.push(`console.error: ${message.text()}`);
        });

        await page.goto("/");

        await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
        await expect(page.locator("#path")).toBeVisible();
        await expect(page.locator("#work")).toBeVisible();
        await expect(page.locator("#contact")).toBeVisible();

        const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
        expect(overflow, "page must not overflow horizontally").toBeLessThanOrEqual(0);

        const markerOffsets = await page.evaluate(() => {
            const spine = document.querySelector("#path .path-spine-fill");
            if (!spine) return null;
            const spineRect = spine.getBoundingClientRect();
            const spineCenterX = spineRect.left + spineRect.width / 2;
            const markers = [...document.querySelectorAll("#path [data-timeline-marker]")];
            return markers.map(marker => {
                const rect = marker.getBoundingClientRect();
                return Math.abs(rect.left + rect.width / 2 - spineCenterX);
            });
        });
        expect(markerOffsets, "timeline spine and markers must render").not.toBeNull();
        expect(markerOffsets!.length).toBeGreaterThan(0);
        for (const offset of markerOffsets!) {
            expect(offset, "timeline markers must be centered on the spine").toBeLessThanOrEqual(0.25);
        }

        expect(errors).toEqual([]);
    });
});
