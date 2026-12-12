import {
    expect,
    test,
} from "@playwright/test";

test.describe("internal dashboard", () => {
    test("owner checks service scopes, manages bookmarks, and keeps scratchpad notes across reloads", async ({ page }) => {
        const errors: string[] = [];
        page.on("pageerror", error => errors.push(`pageerror: ${error.message}`));

        await page.goto("/dashboard");

        // Real services from @hsin19/content render with their scope probes.
        await expect(page.getByText("CF EDGE").first()).toBeVisible();
        await expect(page.getByText("HOMELAB · TUNNEL").first()).toBeVisible();

        // Rejects empty bookmark submission before saving.
        await page.getByRole("button", { name: "Add" }).click();
        await page.getByRole("button", { name: "Save Bookmark" }).click();
        await expect(page.getByText("Provide both a label and a valid URL.")).toBeVisible();

        // Adds a bookmark and updates the scratchpad.
        await page.getByPlaceholder("Label (e.g. Proxmox)").fill("Grafana");
        await page.getByPlaceholder("https://...").fill("grafana.hsin19.com");
        await page.getByRole("button", { name: "Save Bookmark" }).click();
        await expect(page.getByRole("link", { name: /Grafana/ })).toBeVisible();

        const scratchpad = page.locator("textarea");
        await scratchpad.fill("Verify alert pipeline after deploy");

        // Reloads and confirms persistence.
        await page.reload();
        await expect(page.getByRole("link", { name: /Grafana/ })).toBeVisible();
        await expect(page.locator("textarea")).toHaveValue("Verify alert pipeline after deploy");

        // Removes the bookmark and confirms deletion persists.
        await page.getByRole("button", { name: "Remove Grafana" }).click();
        await expect(page.getByRole("link", { name: /Grafana/ })).toBeHidden();
        await page.reload();
        await expect(page.getByRole("link", { name: /Grafana/ })).toBeHidden();

        expect(errors).toEqual([]);
    });

    test("dashboard recovers cleanly to defaults when localStorage holds corrupted JSON", async ({ page }) => {
        const errors: string[] = [];
        page.on("pageerror", error => errors.push(`pageerror: ${error.message}`));

        await page.addInitScript(() => {
            window.localStorage.setItem("hsin19:dashboard:links:v1", "{corrupted-json");
            window.localStorage.setItem("hsin19:dashboard:note:v1", "not-json");
        });

        await page.goto("/dashboard");

        await expect(page.getByRole("link", { name: /Cloudflare Dashboard/ })).toBeVisible();
        await expect(page.locator("textarea")).toHaveValue(/Scratchpad/);
        expect(errors).toEqual([]);
    });
});
