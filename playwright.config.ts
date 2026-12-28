import { defineConfig, devices } from "@playwright/test";

// E2E smoke runs against the built SPA (`vite preview` on fixed port 6477).
const BASE_URL = "http://localhost:6477";

export default defineConfig({
    testDir: "./e2e/tests",
    outputDir: "./e2e/test-results",
    fullyParallel: true,
    forbidOnly: !!process.env.CI,
    retries: process.env.CI ? 2 : 0,
    // The headless browser draws the moving stage without a graphics card, so more of them at once starve each other.
    workers: process.env.CI ? 1 : "50%",
    reporter: [["html", { outputFolder: "./e2e/playwright-report", open: "never" }], ["list"]],
    use: {
        baseURL: BASE_URL,
        trace: "on-first-retry",
        timezoneId: "Asia/Taipei",
        contextOptions: { reducedMotion: "reduce" },
    },
    projects: [
        {
            name: "desktop-chromium",
            use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } },
        },
        { name: "mobile-chromium", use: { ...devices["Pixel 7"] } },
    ],
    webServer: {
        // `check` sets E2E_SKIP_BUILD right after `check:slim`, which builds, so the build output is guaranteed fresh.
        command: process.env.E2E_SKIP_BUILD
            ? "pnpm --filter @hsin19/web preview"
            : "pnpm run build && pnpm --filter @hsin19/web preview",
        url: BASE_URL,
        reuseExistingServer: !process.env.CI,
        timeout: 120_000,
    },
});
