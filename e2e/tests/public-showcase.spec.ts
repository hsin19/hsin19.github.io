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
        expect(errors).toEqual([]);
    });
});
