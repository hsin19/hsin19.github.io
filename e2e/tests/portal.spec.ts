import { expect, test } from "@playwright/test";

test.describe("portal", () => {
    test("user toggles the portal, filters real content, and switches between / and /admin", async ({
        page,
    }) => {
        // Isolate from any local apps/web/.dev.vars so E2E never hits external GitHub APIs.
        await page.route("**/api/session", (route) =>
            route.fulfill({
                status: 401,
                contentType: "application/json",
                body: JSON.stringify({ error: "Access sign-in required" }),
            }),
        );

        await page.goto("/");
        await expect(page.getByRole("heading", { level: 1 })).toBeVisible();

        // Global keyboard shortcut opens and Escape closes the portal.
        await page.keyboard.press("Control+k");
        const dialog = page.getByRole("dialog");
        await expect(dialog).toBeVisible();
        await page.keyboard.press("Escape");
        await expect(dialog).toBeHidden();

        // TopBar trigger opens the portal, filters live catalog items, and navigates to /admin.
        await page.getByRole("button", { name: "Open portal" }).click();
        await expect(dialog).toBeVisible();

        const search = dialog.getByRole("textbox");
        await search.fill("finchie");
        await expect(dialog.getByRole("button", { name: /^Finchie\b/ })).toBeVisible();

        // Services without a public page stay out of the public portal.
        await search.fill("scout");
        await expect(dialog.getByRole("button", { name: /^Scout\b/ })).toHaveCount(0);

        await search.fill("admin");
        await dialog.getByRole("button", { name: /^Admin\b/ }).click();
        await expect(page).toHaveURL(/\/admin$/);
        await expect(page.getByRole("heading", { name: "Admin" })).toBeVisible();

        await page.getByRole("link", { name: "Home", exact: true }).click();
        await expect(page).toHaveURL(/\/$/);
    });
});
