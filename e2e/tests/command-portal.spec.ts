import {
    expect,
    test,
} from "@playwright/test";

test.describe("command portal", () => {
    test("user toggles the portal, filters real content, and switches between / and /dashboard", async ({ page }) => {
        await page.goto("/");
        await expect(page.getByRole("heading", { level: 1 })).toBeVisible();

        // Global keyboard shortcut opens and Escape closes the portal.
        await page.keyboard.press("Control+k");
        const dialog = page.getByRole("dialog");
        await expect(dialog).toBeVisible();
        await page.keyboard.press("Escape");
        await expect(dialog).toBeHidden();

        // TopBar trigger opens the portal, filters live catalog items, and navigates to /dashboard.
        await page.getByRole("button", { name: "Open command portal" }).click();
        await expect(dialog).toBeVisible();

        const search = dialog.getByRole("textbox");
        await search.fill("finchie");
        await expect(dialog.getByRole("button", { name: /^Finchie\b/ })).toBeVisible();

        await search.fill("dashboard");
        await dialog.getByRole("button", { name: /Open Internal Dashboard/ }).click();
        await expect(page).toHaveURL(/\/dashboard$/);
        await expect(page.getByRole("heading", { name: "Quick Links" })).toBeVisible();

        await page.getByRole("link", { name: "Public", exact: true }).click();
        await expect(page).toHaveURL(/\/$/);
    });
});
