import {
    expect,
    test,
} from "@playwright/test";

test.describe("control room dashboard", () => {
    test("real Worker exposes /healthz publicly and /dashboard renders Access sign-in gate on 401", async ({ page, request }) => {
        const health = await request.get("/healthz");
        expect(health.status()).toBe(200);
        expect(await health.json()).toEqual({ ok: true, service: "hsin19" });

        // Mock /api/session 401 so local apps/web/.dev.vars (DEV_AUTH_BYPASS=true) never breaks E2E;
        // fail-closed Worker auth is verified directly in tests/worker-api.test.ts.
        await page.route("**/api/session", route =>
            route.fulfill({
                status: 401,
                contentType: "application/json",
                body: JSON.stringify({ error: "Missing Cf-Access-Jwt-Assertion header" }),
            }));

        await page.goto("/dashboard");
        await expect(page.getByRole("heading", { name: "Sign in required" })).toBeVisible();
        await expect(page.getByRole("button", { name: "Sign in with Cloudflare Access" })).toBeVisible();
    });

    test("local workspace mode checks service scopes, manages bookmarks, and keeps scratchpad notes across reloads", async ({ page }) => {
        const errors: string[] = [];
        page.on("pageerror", error => errors.push(`pageerror: ${error.message}`));

        await page.route("**/api/session", route =>
            route.fulfill({
                status: 200,
                contentType: "application/json",
                body: JSON.stringify({
                    email: "dev@local",
                    authMode: "dev-bypass",
                    integrations: { github: false, grafana: false, workspace: false },
                    checkedAt: "2026-12-13T12:00:00.000Z",
                }),
            }));
        await page.route("**/api/github/overview*", route =>
            route.fulfill({
                status: 200,
                contentType: "application/json",
                body: JSON.stringify({
                    status: "unconfigured",
                    owner: "hsin19",
                    windowDays: 180,
                    fetchedAt: "2026-12-13T12:00:00.000Z",
                    message: "Set GITHUB_TOKEN to load repositories.",
                    activeRepos: [],
                    totalOpenPrs: 0,
                    totalOpenIssues: 0,
                    pullRequests: [],
                    issues: [],
                    failedRuns: [],
                }),
            }));
        await page.route("**/api/telemetry/overview", route =>
            route.fulfill({
                status: 200,
                contentType: "application/json",
                body: JSON.stringify({
                    status: "unconfigured",
                    fetchedAt: "2026-12-13T12:00:00.000Z",
                    services: [],
                }),
            }));

        await page.goto("/dashboard");
        await expect(page.getByText("GitHub Integration Not Configured")).toBeVisible();

        await page.getByRole("tab", { name: "Telemetry" }).click();
        await expect(page.getByText("CF EDGE").first()).toBeVisible();
        await expect(page.getByText("HOMELAB · TUNNEL").first()).toBeVisible();

        await page.getByRole("tab", { name: "Workspace" }).click();

        // Rejects empty bookmark submission before saving.
        await page.getByRole("button", { name: "Add" }).click();
        await page.getByRole("button", { name: "Save Bookmark" }).click();
        await expect(page.getByText("Provide both a label and a valid URL.")).toBeVisible();

        // Adds a bookmark and updates the scratchpad.
        await page.getByPlaceholder("Label (e.g. Grafana)").fill("Grafana");
        await page.getByPlaceholder("https://...").fill("grafana.hsin19.com");
        await page.getByRole("button", { name: "Save Bookmark" }).click();
        await expect(page.getByRole("link", { name: /Grafana/ })).toBeVisible();

        const scratchpad = page.locator("textarea");
        await scratchpad.fill("Verify alert pipeline after deploy");

        // Reloads and confirms persistence.
        await page.reload();
        await page.getByRole("tab", { name: "Workspace" }).click();
        await expect(page.getByRole("link", { name: /Grafana/ })).toBeVisible();
        await expect(page.locator("textarea")).toHaveValue("Verify alert pipeline after deploy");

        // Removes the bookmark and confirms deletion persists.
        await page.getByRole("button", { name: "Remove Grafana" }).click();
        await expect(page.getByRole("link", { name: /Grafana/ })).toBeHidden();
        await page.reload();
        await page.getByRole("tab", { name: "Workspace" }).click();
        await expect(page.getByRole("link", { name: /Grafana/ })).toBeHidden();

        expect(errors).toEqual([]);
    });

    test("renders loading state without flashing Not Configured and surfaces API failures distinctly", async ({ page }) => {
        await page.route("**/api/session", route =>
            route.fulfill({
                status: 200,
                contentType: "application/json",
                body: JSON.stringify({
                    email: "owner@example.com",
                    authMode: "cloudflare-access",
                    integrations: { github: true, grafana: false, workspace: false },
                    checkedAt: "2026-12-13T12:00:00.000Z",
                }),
            }));

        let releaseGitHub: (() => void) | null = null;
        const githubGate = new Promise<void>(resolve => {
            releaseGitHub = resolve;
        });

        await page.route("**/api/github/overview*", async route => {
            await githubGate;
            await route.fulfill({
                status: 502,
                contentType: "application/json",
                body: JSON.stringify({ error: "Upstream GitHub gateway failed" }),
            });
        });

        await page.route("**/api/telemetry/overview", route =>
            route.fulfill({
                status: 200,
                contentType: "application/json",
                body: JSON.stringify({
                    status: "unconfigured",
                    fetchedAt: "2026-12-13T12:00:00.000Z",
                    services: [],
                }),
            }));

        await page.goto("/dashboard");
        await expect(page.getByText("Loading GitHub repositories")).toBeVisible();
        await expect(page.getByText("GitHub Integration Not Configured")).toBeHidden();

        releaseGitHub!();
        await expect(page.getByText("GitHub Request Failed")).toBeVisible();
        await expect(page.getByText("Upstream GitHub gateway failed")).toBeVisible();
        await expect(page.getByText("GitHub Integration Not Configured")).toBeHidden();
    });

    test("renders authenticated session, GitHub CI failures, PR Dependabot toggle, live Telemetry, and debounced KV saves", async ({ page }) => {
        let notePutCount = 0;

        await page.route("**/api/session", route =>
            route.fulfill({
                status: 200,
                contentType: "application/json",
                body: JSON.stringify({
                    email: "owner@example.com",
                    authMode: "cloudflare-access",
                    integrations: { github: true, grafana: true, workspace: true },
                    checkedAt: "2026-12-13T12:00:00.000Z",
                }),
            }));

        await page.route("**/api/github/overview*", route =>
            route.fulfill({
                status: 200,
                contentType: "application/json",
                body: JSON.stringify({
                    status: "ok",
                    owner: "hsin19",
                    windowDays: 180,
                    fetchedAt: "2026-12-13T12:00:00.000Z",
                    totalOpenPrs: 2,
                    totalOpenIssues: 1,
                    activeRepos: [
                        {
                            name: "finchie",
                            url: "https://github.com/hsin19/finchie",
                            isPrivate: false,
                            pushedAt: "2026-12-13T10:00:00.000Z",
                            openPrCount: 2,
                            openIssueCount: 1,
                        },
                    ],
                    pullRequests: [
                        {
                            id: "pr-1",
                            number: 42,
                            repo: "finchie",
                            title: "Add bank statement parser",
                            url: "https://github.com/hsin19/finchie/pull/42",
                            author: "hsin19",
                            isDraft: false,
                            isDependabot: false,
                            checkState: "success",
                            updatedAt: "2026-12-13T11:00:00.000Z",
                        },
                        {
                            id: "pr-2",
                            number: 43,
                            repo: "finchie",
                            title: "Bump vite from 8.4.0 to 8.4.2",
                            url: "https://github.com/hsin19/finchie/pull/43",
                            author: "dependabot",
                            isDraft: false,
                            isDependabot: true,
                            checkState: "failure",
                            updatedAt: "2026-12-13T11:30:00.000Z",
                        },
                    ],
                    issues: [
                        {
                            id: "iss-1",
                            number: 12,
                            repo: "finchie",
                            title: "Track PDF OCR edge case",
                            url: "https://github.com/hsin19/finchie/issues/12",
                            labels: ["bug"],
                            comments: 1,
                            updatedAt: "2026-12-12T10:00:00.000Z",
                        },
                    ],
                    failedRuns: [
                        {
                            id: 9001,
                            repo: "finchie",
                            workflowName: "CI",
                            branch: "main",
                            event: "push",
                            title: "fix: parser edge case",
                            url: "https://github.com/hsin19/finchie/actions/runs/9001",
                            updatedAt: "2026-12-13T09:00:00.000Z",
                        },
                    ],
                }),
            }));

        await page.route("**/api/telemetry/overview", route =>
            route.fulfill({
                status: 200,
                contentType: "application/json",
                body: JSON.stringify({
                    status: "ok",
                    fetchedAt: "2026-12-13T12:00:00.000Z",
                    services: [
                        {
                            id: "finchie",
                            name: "Finchie",
                            note: "Personal finance · CF Access",
                            href: "https://finchie.hsin19.com",
                            scope: "homelab",
                            state: "online",
                            label: "ONLINE",
                        },
                    ],
                }),
            }));

        await page.route("**/api/workspace", route =>
            route.fulfill({
                status: 200,
                contentType: "application/json",
                body: JSON.stringify({
                    storage: "remote",
                    quickLinks: [],
                    note: { content: "", updatedAt: "" },
                }),
            }));

        await page.route("**/api/workspace/note", route => {
            notePutCount += 1;
            if (notePutCount === 1) {
                return route.fulfill({
                    status: 429,
                    contentType: "application/json",
                    body: JSON.stringify({ error: "Too many writes" }),
                });
            }
            return route.fulfill({
                status: 200,
                contentType: "application/json",
                body: JSON.stringify({ ok: true }),
            });
        });

        await page.goto("/dashboard");
        await expect(page.locator("main").getByText("owner@example.com")).toBeVisible();
        await expect(page.getByText("fix: parser edge case")).toBeVisible();
        await expect(page.getByText("Add bank statement parser")).toBeVisible();
        await expect(page.getByText("Bump vite from 8.4.0 to 8.4.2")).toBeHidden();

        await page.getByRole("button", { name: "Show Dependabot (1)" }).click();
        await expect(page.getByText("Bump vite from 8.4.0 to 8.4.2")).toBeVisible();
        await expect(page.getByText("Track PDF OCR edge case")).toBeVisible();

        await page.getByRole("tab", { name: "Telemetry" }).click();
        await expect(page.getByText("GRAFANA LIVE")).toBeVisible();
        await expect(page.getByText("ONLINE").first()).toBeVisible();

        // Rapid typing into KV-backed scratchpad coalesces into one debounced PUT and surfaces 429 with Retry.
        await page.getByRole("tab", { name: "Workspace" }).click();
        const scratchpad = page.locator("textarea");
        await scratchpad.pressSequentially("hello", { delay: 40 });
        await expect(page.getByText("Unsaved changes...")).toBeVisible();
        expect(notePutCount).toBe(0);

        await expect(page.getByText(/Rate limited \(HTTP 429\)/)).toBeVisible({ timeout: 4000 });
        expect(notePutCount).toBe(1);

        await page.getByRole("button", { name: "Retry" }).click();
        await expect(page.getByText(/Saved /)).toBeVisible();
        expect(notePutCount).toBe(2);

        // Navigating away within the 1.5s debounce window flushes the pending edit immediately.
        await scratchpad.pressSequentially("!", { delay: 20 });
        await expect(page.getByText("Unsaved changes...")).toBeVisible();
        expect(notePutCount).toBe(2);

        await page.getByRole("link", { name: "Public", exact: true }).click();
        await expect(page).toHaveURL(/\/$/);
        await expect.poll(() => notePutCount).toBe(3);
    });

    test("retries failed remote workspace load via GET without overwriting remote links", async ({ page }) => {
        let workspaceGetCount = 0;
        let linksPutCount = 0;

        await page.route("**/api/session", route =>
            route.fulfill({
                status: 200,
                contentType: "application/json",
                body: JSON.stringify({
                    email: "owner@example.com",
                    authMode: "cloudflare-access",
                    integrations: { github: false, grafana: false, workspace: true },
                    checkedAt: "2026-12-13T12:00:00.000Z",
                }),
            }));
        await page.route("**/api/github/overview*", route =>
            route.fulfill({
                status: 200,
                contentType: "application/json",
                body: JSON.stringify({
                    status: "unconfigured",
                    owner: "hsin19",
                    windowDays: 180,
                    fetchedAt: "2026-12-13T12:00:00.000Z",
                    activeRepos: [],
                    totalOpenPrs: 0,
                    totalOpenIssues: 0,
                    pullRequests: [],
                    issues: [],
                    failedRuns: [],
                }),
            }));
        await page.route("**/api/telemetry/overview", route =>
            route.fulfill({
                status: 200,
                contentType: "application/json",
                body: JSON.stringify({
                    status: "unconfigured",
                    fetchedAt: "2026-12-13T12:00:00.000Z",
                    services: [],
                }),
            }));
        await page.route("**/api/workspace", route => {
            workspaceGetCount += 1;
            if (workspaceGetCount === 1) {
                return route.fulfill({
                    status: 503,
                    contentType: "application/json",
                    body: JSON.stringify({ error: "KV temporarily unavailable" }),
                });
            }
            return route.fulfill({
                status: 200,
                contentType: "application/json",
                body: JSON.stringify({
                    storage: "remote",
                    quickLinks: [
                        {
                            id: "remote-1",
                            label: "Remote Bookmark",
                            href: "https://example.com",
                            createdAt: "2026-12-13T00:00:00.000Z",
                        },
                    ],
                    note: { content: "Synced note", updatedAt: "2026-12-13T12:00:00.000Z" },
                }),
            });
        });
        await page.route("**/api/workspace/links", route => {
            linksPutCount += 1;
            return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true }) });
        });

        await page.goto("/dashboard");
        await page.getByRole("tab", { name: "Workspace" }).click();
        await expect(page.getByText("Failed to load synced workspace")).toBeVisible();

        await page.getByRole("button", { name: "Retry Load" }).click();
        await expect(page.getByRole("link", { name: /Remote Bookmark/ })).toBeVisible();
        expect(workspaceGetCount).toBe(2);
        expect(linksPutCount).toBe(0);
    });

    test("dashboard recovers cleanly to defaults when localStorage holds corrupted JSON", async ({ page }) => {
        const errors: string[] = [];
        page.on("pageerror", error => errors.push(`pageerror: ${error.message}`));

        await page.route("**/api/session", route => route.abort("failed"));

        await page.addInitScript(() => {
            window.localStorage.setItem("hsin19:dashboard:links:v1", "{corrupted-json");
            window.localStorage.setItem("hsin19:dashboard:note:v1", "not-json");
        });

        await page.goto("/dashboard");
        await page.getByRole("tab", { name: "Workspace" }).click();

        await expect(page.getByRole("link", { name: /Cloudflare Dashboard/ })).toBeVisible();
        await expect(page.locator("textarea")).toHaveValue(/Scratchpad/);
        expect(errors).toEqual([]);
    });
});
