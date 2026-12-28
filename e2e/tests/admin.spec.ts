import { expect, test } from "@playwright/test";

// The page itself is tested in apps/web/src/app-tests. Needs a real browser: the built admin chunk, and the Worker next to it.
test("the Worker answers its health check, and the admin page asks for a sign-in", async ({
    page,
    request,
}) => {
    const health = await request.get("/healthz");
    expect(health.status()).toBe(200);
    expect(await health.json()).toEqual({ ok: true, service: "hsin19" });

    // Mocked, because a local .dev.vars may sign everyone in; tests/worker-api.test.ts proves that the Worker fails closed.
    await page.route("**/api/session", (route) =>
        route.fulfill({
            status: 401,
            contentType: "application/json",
            body: JSON.stringify({ error: "Missing Cf-Access-Jwt-Assertion header" }),
        }),
    );
    await page.goto("/admin");
    await expect(page.getByRole("heading", { name: "Sign in required" })).toBeVisible();
    await expect(
        page.getByRole("button", { name: "Sign in with Cloudflare Access" }),
    ).toBeVisible();
});
