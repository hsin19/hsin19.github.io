import { expect, type Locator, type Page, type Route, test } from "@playwright/test";
import type { LogEntry, LogsResponse, MetricsResponse } from "../../apps/worker/src/contracts.ts";

const FETCHED_AT = "2026-12-13T12:00:00.000Z";

function fulfillJson(route: Route, body: unknown, status = 200) {
    return route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) });
}

// Typed against the Worker contract, so a contract change breaks these mocks at typecheck instead of drifting.
function logsResponse(overrides: Partial<LogsResponse> = {}): LogsResponse {
    return {
        status: "ok",
        fetchedAt: FETCHED_AT,
        range: "1h",
        limit: 200,
        services: [],
        hidden: [],
        levelCounts: [],
        entries: [],
        ...overrides,
    };
}

const UNCONFIGURED_LOGS = logsResponse({
    status: "unconfigured",
    levelCounts: null,
    message:
        "Set GRAFANA_LOKI_URL, GRAFANA_LOKI_USER, and GRAFANA_READ_TOKEN (logs:read) to stream logs.",
});

function metricsResponse(overrides: Partial<MetricsResponse> = {}): MetricsResponse {
    return { status: "ok", fetchedAt: FETCHED_AT, cards: [], ...overrides };
}

/**
 * Signed-in admin page with GitHub and Prometheus unconfigured. `sessionGate` holds the session probe open;
 * `workspace` keeps links and notes on the server instead of in the browser.
 */
async function mockSignedInAdmin(
    page: Page,
    options?: { sessionGate?: Promise<void>; workspace?: boolean },
) {
    await page.route("**/api/session", async (route) => {
        await options?.sessionGate;
        await fulfillJson(route, {
            email: "dev@local",
            authMode: "dev-bypass",
            integrations: {
                github: false,
                grafana: true,
                workspace: options?.workspace ?? false,
            },
            checkedAt: FETCHED_AT,
        });
    });
    await page.route("**/api/github/overview*", (route) =>
        fulfillJson(route, {
            status: "unconfigured",
            owner: "hsin19",
            windowDays: 180,
            fetchedAt: FETCHED_AT,
            activeRepos: [],
            totalOpenPrs: 0,
            totalOpenIssues: 0,
            pullRequests: [],
            issues: [],
            failedRuns: [],
        }),
    );
    await page.route("**/api/telemetry/overview", (route) =>
        fulfillJson(route, { status: "unconfigured", fetchedAt: FETCHED_AT, services: [] }),
    );
}

/** Expects children on one line that overflows sideways inside its own scroller, without widening the page. */
async function expectSingleScrollingRow(row: Locator) {
    const layout = await row.evaluate((element) => {
        element.scrollLeft = element.scrollWidth;
        return {
            rows: new Set(
                [...element.children].map((child) => Math.round(child.getBoundingClientRect().top)),
            ).size,
            scrolled: element.scrollLeft > 0,
            pageOverflow:
                document.documentElement.scrollWidth - document.documentElement.clientWidth,
        };
    });
    expect(layout).toEqual({ rows: 1, scrolled: true, pageOverflow: 0 });
}

test.describe("admin page", () => {
    test.beforeEach(async ({ page }) => {
        // Without a mock the preview Worker answers 401, which flips the whole page to the sign-in gate.
        await page.route("**/api/telemetry/metrics", (route) =>
            fulfillJson(route, metricsResponse({ status: "unconfigured" })),
        );
    });

    test("real Worker exposes /healthz publicly and /admin renders Access sign-in gate on 401", async ({
        page,
        request,
    }) => {
        const health = await request.get("/healthz");
        expect(health.status()).toBe(200);
        expect(await health.json()).toEqual({ ok: true, service: "hsin19" });

        // Mock /api/session 401 so this covers only the gate; fail-closed Worker auth is verified directly in
        // tests/worker-api.test.ts.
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

    test("local workspace mode checks service scopes, manages bookmarks, and keeps scratchpad notes across reloads", async ({
        page,
    }) => {
        const errors: string[] = [];
        page.on("pageerror", (error) => errors.push(`pageerror: ${error.message}`));

        await page.route("**/api/session", (route) =>
            route.fulfill({
                status: 200,
                contentType: "application/json",
                body: JSON.stringify({
                    email: "dev@local",
                    authMode: "dev-bypass",
                    integrations: { github: false, grafana: false, workspace: false },
                    checkedAt: "2026-12-13T12:00:00.000Z",
                }),
            }),
        );
        await page.route("**/api/github/overview*", (route) =>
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
            }),
        );
        await page.route("**/api/telemetry/overview", (route) =>
            route.fulfill({
                status: 200,
                contentType: "application/json",
                body: JSON.stringify({
                    status: "unconfigured",
                    fetchedAt: "2026-12-13T12:00:00.000Z",
                    services: [],
                }),
            }),
        );

        await page.route("**/api/telemetry/logs*", (route) =>
            fulfillJson(route, UNCONFIGURED_LOGS),
        );

        await page.goto("/admin");
        await page.getByRole("tab", { name: "Development" }).click();
        await expect(page.getByText("GitHub Integration Not Configured")).toBeVisible();

        // Services sit above the tabs, so they show on every tab.
        // Status has no visible text, so it is asserted through the tile's accessible content.
        const servicesPanel = page.getByRole("region", { name: "Services" });
        await expect(servicesPanel.getByRole("listitem").filter({ hasText: "Hop" })).toContainText(
            "CF EDGE",
        );
        await expect(
            servicesPanel.getByRole("listitem").filter({ hasText: "Finchie" }),
        ).toContainText("HOMELAB · TUNNEL");

        // On phones, tiles shrink to square icons on one row that scrolls sideways; they never navigate away.
        await expect(servicesPanel.getByRole("link")).toHaveCount(0);
        await page.setViewportSize({ width: 320, height: 844 });
        const row = await servicesPanel.getByRole("list").evaluate((list) => {
            const tiles = [...list.children].map((tile) => tile.getBoundingClientRect());
            list.scrollLeft = list.scrollWidth;
            return {
                rows: new Set(tiles.map((tile) => Math.round(tile.top))).size,
                square: tiles.every((tile) => Math.abs(tile.width - tile.height) < 1),
                scrolled: list.scrollLeft > 0,
                pageOverflow:
                    document.documentElement.scrollWidth - document.documentElement.clientWidth,
            };
        });
        expect(row).toEqual({ rows: 1, square: true, scrolled: true, pageOverflow: 0 });
        await expectSingleScrollingRow(page.getByRole("tablist", { name: "Admin sections" }));

        await page.getByRole("tab", { name: "Logs" }).click();
        await expectSingleScrollingRow(page.getByRole("group", { name: "Log levels" }));
        const logsPanel = page.getByRole("region", { name: "Logs" });
        await expect(logsPanel.getByText("NOT CONFIGURED")).toBeVisible();
        await expect(logsPanel.getByText(UNCONFIGURED_LOGS.message!)).toBeVisible();
        await expect(
            logsPanel.getByRole("button", { name: "All levels", exact: true }),
        ).toBeVisible();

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

    test("renders loading state without flashing Not Configured and surfaces API failures distinctly", async ({
        page,
    }) => {
        await page.route("**/api/session", (route) =>
            route.fulfill({
                status: 200,
                contentType: "application/json",
                body: JSON.stringify({
                    email: "owner@example.com",
                    authMode: "cloudflare-access",
                    integrations: { github: true, grafana: false, workspace: false },
                    checkedAt: "2026-12-13T12:00:00.000Z",
                }),
            }),
        );

        let releaseGitHub: (() => void) | null = null;
        const githubGate = new Promise<void>((resolve) => {
            releaseGitHub = resolve;
        });

        await page.route("**/api/github/overview*", async (route) => {
            await githubGate;
            await route.fulfill({
                status: 502,
                contentType: "application/json",
                body: JSON.stringify({ error: "Upstream GitHub gateway failed" }),
            });
        });

        await page.route("**/api/telemetry/overview", (route) =>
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
                            note: "",
                            scope: "homelab",
                            state: "online",
                            label: "ONLINE",
                        },
                    ],
                }),
            }),
        );

        await page.goto("/admin");
        await page.getByRole("tab", { name: "Development" }).click();
        await expect(page.getByText("Loading GitHub repositories")).toBeVisible();
        await expect(page.getByText("GitHub Integration Not Configured")).toBeHidden();
        // Service status must not wait for the much slower GitHub overview.
        await expect(
            page
                .getByRole("region", { name: "Services" })
                .getByRole("listitem")
                .filter({ hasText: "Finchie" }),
        ).toContainText("ONLINE");

        releaseGitHub!();
        await expect(page.getByText("GitHub Request Failed")).toBeVisible();
        await expect(page.getByText("Upstream GitHub gateway failed")).toBeVisible();
        await expect(page.getByText("GitHub Integration Not Configured")).toBeHidden();
    });

    test("renders authenticated session, GitHub CI failures, PR Dependabot toggle, live Telemetry, and debounced KV saves", async ({
        page,
    }) => {
        let notePutCount = 0;

        await page.route("**/api/session", (route) =>
            route.fulfill({
                status: 200,
                contentType: "application/json",
                body: JSON.stringify({
                    email: "owner@example.com",
                    authMode: "cloudflare-access",
                    integrations: { github: true, grafana: true, workspace: true },
                    checkedAt: "2026-12-13T12:00:00.000Z",
                }),
            }),
        );

        await page.route("**/api/github/overview*", (route) =>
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
                        {
                            // Dependabot runs carry long unbroken branch names and titles; they must not widen the page.
                            id: 9002,
                            repo: "hsin19.github.io",
                            workflowName: "Pull Request",
                            branch: "dependabot/npm_and_yarn/apps/web/cloudflare/vite-plugin-1.31.0",
                            event: "pull_request",
                            title: "build(deps-dev): bump @cloudflare/workers-types from 5.20261201.1 to 5.20261210.1 in the dev-dependencies group",
                            url: "https://github.com/hsin19/hsin19.github.io/actions/runs/9002",
                            updatedAt: "2026-12-13T08:00:00.000Z",
                        },
                    ],
                }),
            }),
        );

        await page.route("**/api/telemetry/overview", (route) =>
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
            }),
        );

        await page.route("**/api/workspace", (route) =>
            route.fulfill({
                status: 200,
                contentType: "application/json",
                body: JSON.stringify({
                    storage: "remote",
                    quickLinks: [],
                    note: { content: "", updatedAt: "" },
                }),
            }),
        );

        await page.route("**/api/workspace/note", (route) => {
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

        await page.route("**/api/telemetry/logs*", (route) =>
            fulfillJson(route, UNCONFIGURED_LOGS),
        );

        await page.goto("/admin");
        await expect(page.locator("main").getByText("owner@example.com")).toBeVisible();
        await page.getByRole("tab", { name: "Development" }).click();
        await expect(page.getByText("fix: parser edge case")).toBeVisible();
        const overflow = await page.evaluate(
            () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
        );
        expect(
            overflow,
            "long CI run branches and titles must truncate, not widen the page",
        ).toBeLessThanOrEqual(0);
        await expect(page.getByText("Add bank statement parser")).toBeVisible();
        await expect(page.getByText("Bump vite from 8.4.0 to 8.4.2")).toBeHidden();

        await page.getByRole("button", { name: "Show Dependabot (1)" }).click();
        await expect(page.getByText("Bump vite from 8.4.0 to 8.4.2")).toBeVisible();
        await expect(page.getByText("Track PDF OCR edge case")).toBeVisible();

        // A selected service narrows every block, totals included, to its repository.
        const services = page.getByRole("region", { name: "Services" });
        await services.getByRole("button", { name: /^Finchie/ }).click();
        await expect(page.getByText("fix: parser edge case")).toBeVisible();
        await expect(page.getByText(/bump @cloudflare\/workers-types/)).toBeHidden();
        await services.getByRole("button", { name: /^Hop/ }).click();
        await expect(page.getByText("0 human · 0 bot")).toBeVisible();
        await expect(page.getByText("No open pull requests in hop.")).toBeVisible();
        await expect(page.getByText("No open issues in hop.")).toBeVisible();
        await services.getByRole("button", { name: /^Hop/ }).click();

        // GitHub totals belong to the Development tab only.
        await expect(page.getByText("1 human · 1 bot")).toBeVisible();
        await page.getByRole("tab", { name: "Metrics" }).click();
        await expect(page.getByText("1 human · 1 bot")).toBeHidden();
        await expect(
            page
                .getByRole("region", { name: "Services" })
                .getByRole("listitem")
                .filter({ hasText: "Finchie" }),
        ).toContainText("ONLINE");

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

        await page.getByRole("link", { name: "Home", exact: true }).click();
        await expect(page).toHaveURL(/\/$/);
        await expect.poll(() => notePutCount).toBe(3);
    });

    test("retries failed remote workspace load via GET without overwriting remote links", async ({
        page,
    }) => {
        let workspaceGetCount = 0;
        let linksPutCount = 0;

        await page.route("**/api/session", (route) =>
            route.fulfill({
                status: 200,
                contentType: "application/json",
                body: JSON.stringify({
                    email: "owner@example.com",
                    authMode: "cloudflare-access",
                    integrations: { github: false, grafana: false, workspace: true },
                    checkedAt: "2026-12-13T12:00:00.000Z",
                }),
            }),
        );
        await page.route("**/api/github/overview*", (route) =>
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
            }),
        );
        await page.route("**/api/telemetry/overview", (route) =>
            route.fulfill({
                status: 200,
                contentType: "application/json",
                body: JSON.stringify({
                    status: "unconfigured",
                    fetchedAt: "2026-12-13T12:00:00.000Z",
                    services: [],
                }),
            }),
        );
        await page.route("**/api/workspace", (route) => {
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
        await page.route("**/api/workspace/links", (route) => {
            linksPutCount += 1;
            return route.fulfill({
                status: 200,
                contentType: "application/json",
                body: JSON.stringify({ ok: true }),
            });
        });

        await page.goto("/admin");
        await page.getByRole("tab", { name: "Workspace" }).click();
        await expect(page.getByText("Failed to load synced workspace")).toBeVisible();

        await page.getByRole("button", { name: "Retry Load" }).click();
        await expect(page.getByRole("link", { name: /Remote Bookmark/ })).toBeVisible();
        expect(workspaceGetCount).toBe(2);
        expect(linksPutCount).toBe(0);
    });

    test("a link added while an earlier save is failing is saved too", async ({ page }) => {
        await mockSignedInAdmin(page, { workspace: true });
        await page.route("**/api/workspace", (route) =>
            fulfillJson(route, {
                storage: "remote",
                quickLinks: [
                    {
                        id: "saved-1",
                        label: "Saved",
                        href: "https://example.com",
                        createdAt: FETCHED_AT,
                    },
                ],
                note: { content: "", updatedAt: FETCHED_AT },
            }),
        );
        let failFirstSave = () => {};
        const secondAdded = new Promise<void>((resolve) => {
            failFirstSave = resolve;
        });
        const saves: string[][] = [];
        await page.route("**/api/workspace/links", async (route) => {
            const links = route.request().postDataJSON() as { label: string }[];
            saves.push(links.map((link) => link.label));
            if (saves.length > 1) return fulfillJson(route, { ok: true });
            await secondAdded;
            return fulfillJson(route, { error: "KV temporarily unavailable" }, 503);
        });

        await page.goto("/admin");
        await page.getByRole("tab", { name: "Workspace" }).click();
        await expect(page.getByRole("link", { name: /Saved/ })).toBeVisible();
        const addLink = async (label: string) => {
            await page.getByRole("button", { name: "Add" }).click();
            await page.getByPlaceholder("Label (e.g. Grafana)").fill(label);
            await page.getByPlaceholder("https://...").fill("https://example.com");
            await page.getByRole("button", { name: "Save Bookmark" }).click();
        };
        await addLink("First");
        await expect.poll(() => saves).toEqual([["First", "Saved"]]);
        await addLink("Second");
        failFirstSave();

        await expect
            .poll(() => saves)
            .toEqual([
                ["First", "Saved"],
                ["Second", "First", "Saved"],
            ]);
        await expect(page.getByText("KV temporarily unavailable")).toBeHidden();
    });

    test("admin page recovers cleanly to defaults when localStorage holds corrupted JSON", async ({
        page,
    }) => {
        const errors: string[] = [];
        page.on("pageerror", (error) => errors.push(`pageerror: ${error.message}`));

        await page.route("**/api/session", (route) => route.abort("failed"));

        await page.addInitScript(() => {
            window.localStorage.setItem("hsin19:admin:links:v1", "{corrupted-json");
            window.localStorage.setItem("hsin19:admin:note:v1", "not-json");
        });

        await page.goto("/admin");
        await page.getByRole("tab", { name: "Workspace" }).click();

        await expect(page.getByRole("link", { name: /Cloudflare Dashboard/ })).toBeVisible();
        await expect(page.locator("textarea")).toHaveValue(/Scratchpad/);
        expect(errors).toEqual([]);
    });

    test("filters Loki logs by service dropdown, level chips with counts, time range, and debounced search", async ({
        page,
    }) => {
        const logRequests: URLSearchParams[] = [];

        // Fake timers (flowing naturally until paused) make the search debounce window deterministic.
        await page.clock.install();
        await mockSignedInAdmin(page);
        await page.route("**/api/telemetry/logs*", (route) => {
            const params = new URL(route.request().url()).searchParams;
            logRequests.push(params);
            const service = params.get("service");
            const levels = (params.get("level") ?? "").split(",").filter(Boolean);
            const all: LogEntry[] = [
                {
                    id: "3-a",
                    timestamp: "2026-12-13T11:59:30.000Z",
                    service: "finchie-backend",
                    level: "error",
                    line: "db timeout after 5s",
                },
                {
                    id: "2-b",
                    timestamp: "2026-12-13T11:59:00.000Z",
                    service: "postgres",
                    level: "warn",
                    line: "checkpoints are occurring too frequently",
                },
                {
                    id: "1-c",
                    timestamp: "2026-12-13T11:58:00.000Z",
                    service: "finchie-backend",
                    level: "info",
                    line: "GET /health 200",
                },
            ];
            const entries = all.filter(
                (entry) =>
                    (!service || entry.service === service) &&
                    (levels.length === 0 || levels.includes(entry.level)),
            );
            return fulfillJson(
                route,
                logsResponse({
                    range: (params.get("range") ?? "1h") as LogsResponse["range"],
                    services: ["finchie-backend", "postgres"],
                    levelCounts:
                        service === "postgres"
                            ? [{ level: "warn", count: 4 }]
                            : [
                                  { level: "error", count: 2 },
                                  { level: "warn", count: 4 },
                                  { level: "info", count: 30 },
                              ],
                    entries,
                }),
            );
        });

        await page.goto("/admin");
        await page.getByRole("tab", { name: "Logs" }).click();

        const logs = page.getByRole("list", { name: "Log lines" });
        await expect(page.getByText("LOKI LIVE")).toBeVisible();
        await expect(logs.getByRole("listitem")).toHaveCount(3);
        await expect(page.getByRole("button", { name: /All levels 36/ })).toHaveAttribute(
            "aria-pressed",
            "true",
        );

        await page.getByRole("button", { name: /^error 2$/i }).click();
        await page.getByRole("button", { name: /^warn 4$/i }).click();
        await expect(logs.getByRole("listitem")).toHaveCount(2);
        await expect(logs.getByText("GET /health 200")).toBeHidden();
        expect(logRequests.at(-1)?.get("level")).toBe("error,warn");

        await page.getByLabel("Service", { exact: true }).selectOption("postgres");
        await expect(logs.getByRole("listitem")).toHaveCount(1);
        await expect(logs.getByText("checkpoints are occurring too frequently")).toBeVisible();
        expect(logRequests.at(-1)?.get("service")).toBe("postgres");

        await page.getByRole("button", { name: "6h" }).click();
        await expect.poll(() => logRequests.at(-1)?.get("range")).toBe("6h");

        // Paused time makes the debounce window exact regardless of runner speed: a pause just under
        // 400 ms sends nothing, and once the window passes exactly one request goes out.
        await page.clock.pauseAt((await page.evaluate(() => Date.now())) + 1_000);
        const before = logRequests.length;
        const searchBox = page.getByLabel("Search log lines");
        await searchBox.pressSequentially("check");
        await page.clock.runFor(399);
        await searchBox.pressSequentially("point");
        await page.clock.runFor(400);
        await expect.poll(() => logRequests.at(-1)?.get("q")).toBe("checkpoint");
        expect(logRequests.slice(before).map((params) => params.get("q"))).toEqual(["checkpoint"]);
        await page.clock.resume();

        // Clearing the service fires its own request (still filtered by level); wait for the one after "All levels".
        await page.getByLabel("Service", { exact: true }).selectOption("");
        await page.getByRole("button", { name: /All levels/ }).click();
        await expect
            .poll(() => {
                const last = logRequests.at(-1);
                return last && { service: last.has("service"), level: last.has("level") };
            })
            .toEqual({ service: false, level: false });
    });

    test("logs panel waits for the session, keeps an opened row across refreshes, and drops stale lines on errors, partial counts, empty results, and expiry", async ({
        page,
    }) => {
        let releaseSession!: () => void;
        const sessionGate = new Promise<void>((resolve) => {
            releaseSession = resolve;
        });
        await mockSignedInAdmin(page, { sessionGate });

        const panic: LogEntry = {
            id: "100-a",
            timestamp: "2026-12-13T11:59:30.000Z",
            service: "finchie-backend",
            level: "critical",
            line: "panic: assignment to entry in nil map\ngoroutine 1 [running]",
        };
        const health: LogEntry = {
            id: "200-b",
            timestamp: "2026-12-13T11:59:50.000Z",
            service: "finchie-backend",
            level: "info",
            line: "GET /health 200",
        };
        let reply: (route: Route) => Promise<void> = (route) =>
            fulfillJson(
                route,
                logsResponse({ entries: [panic], levelCounts: [{ level: "critical", count: 1 }] }),
            );
        await page.route("**/api/telemetry/logs*", (route) => reply(route));

        await page.goto("/admin");
        await page.getByRole("tab", { name: "Logs" }).click();
        const panel = page.getByRole("region", { name: "Logs" });
        const lines = panel.getByRole("list", { name: "Log lines" });
        const refresh = panel.getByRole("button", { name: "Refresh logs" });

        // While the session probe is pending the panel waits instead of claiming the user is signed out.
        await expect(panel.getByText("LOKI PENDING")).toBeVisible();
        await expect(panel.getByText(/need a signed-in session/)).toBeHidden();
        releaseSession();

        const panicRow = lines.getByRole("button", { name: /panic: assignment/ });
        await panicRow.click();
        await expect(panicRow).toHaveAttribute("aria-expanded", "true");

        // A newer line on refresh must not collapse the row the reader opened.
        reply = (route) =>
            fulfillJson(
                route,
                logsResponse({
                    entries: [health, panic],
                    levelCounts: [
                        { level: "critical", count: 1 },
                        { level: "info", count: 1 },
                    ],
                }),
            );
        await refresh.click();
        await expect(lines.getByRole("listitem")).toHaveCount(2);
        await expect(panicRow).toHaveAttribute("aria-expanded", "true");

        reply = (route) =>
            fulfillJson(
                route,
                logsResponse({
                    status: "error",
                    message: "Grafana Loki returned HTTP 502: bad gateway",
                    levelCounts: null,
                }),
            );
        await refresh.click();
        await expect(panel.getByText("LOKI ERROR")).toBeVisible();
        await expect(panel.getByText("Grafana Loki returned HTTP 502: bad gateway")).toBeVisible();
        await expect(lines).toBeHidden();
        // Counts are unknown here, so the chips carry no number rather than a false 0.
        await expect(panel.getByRole("button", { name: "All levels", exact: true })).toBeVisible();

        // When the Worker request itself fails, the previous filter's lines must not stay on screen.
        reply = (route) => fulfillJson(route, logsResponse({ entries: [health, panic] }));
        await refresh.click();
        await expect(lines.getByRole("listitem")).toHaveCount(2);
        reply = (route) => fulfillJson(route, { error: "Internal server error" }, 500);
        await panel.getByRole("button", { name: "6h" }).click();
        await expect(panel.getByText("Internal server error")).toBeVisible();
        await expect(lines).toBeHidden();

        // Lines without counts: show the lines, say what is missing, and show no count rather than a false 0.
        reply = (route) =>
            fulfillJson(
                route,
                logsResponse({
                    range: "6h",
                    entries: [panic],
                    levelCounts: null,
                    message: "Level counts unavailable: Grafana Loki returned HTTP 504",
                }),
            );
        await refresh.click();
        await expect(lines.getByRole("listitem")).toHaveCount(1);
        await expect(panel.getByText("LOKI LIVE")).toBeVisible();
        await expect(
            panel.getByText("Level counts unavailable: Grafana Loki returned HTTP 504"),
        ).toBeVisible();
        await expect(panel.getByRole("button", { name: "All levels", exact: true })).toBeVisible();
        await expect(panel.getByRole("button", { name: "error", exact: true })).toBeVisible();

        reply = (route) => fulfillJson(route, logsResponse({ range: "6h" }));
        await refresh.click();
        await expect(
            panel.getByText("No log lines match these filters in the last 6h."),
        ).toBeVisible();

        reply = (route) => fulfillJson(route, { error: "Cloudflare Access session expired" }, 401);
        await refresh.click();
        await expect(page.getByRole("heading", { name: "Sign in required" })).toBeVisible();
    });

    test("metrics panel shows current values, reads out and pins past periods, flags breaches and silent hosts, and refetches on Refresh", async ({
        page,
    }) => {
        await mockSignedInAdmin(page);
        await page.route("**/api/telemetry/logs*", (route) =>
            fulfillJson(route, UNCONFIGURED_LOGS),
        );
        let memory = 71.2;
        await page.route("**/api/telemetry/metrics", (route) =>
            fulfillJson(
                route,
                metricsResponse({
                    cards: [
                        {
                            id: "memory",
                            serviceId: "homelab",
                            label: "Memory",
                            unit: "percent",
                            value: memory,
                            detail: "Alerts above 95%",
                            tone: memory > 95 ? "critical" : "normal",
                            trend: {
                                kind: "line",
                                window: "24h",
                                points: [
                                    { at: "2026-12-13T11:00:00.000Z", value: 70 },
                                    { at: FETCHED_AT, value: memory },
                                ],
                            },
                        },
                        {
                            id: "scout-cost",
                            serviceId: "scout",
                            label: "Agent cost",
                            unit: "usd",
                            value: 3.22,
                            detail: "schedule $2.97 · chat $0.25",
                            tone: "normal",
                            trend: {
                                kind: "bars",
                                window: "7d",
                                points: [
                                    { at: "2026-12-12T12:00:00.000Z", value: 2.4 },
                                    { at: FETCHED_AT, value: 0.82 },
                                ],
                            },
                        },
                        {
                            id: "backup",
                            serviceId: "homelab",
                            label: "Last backup",
                            unit: "hours-ago",
                            value: null,
                            detail: "",
                            tone: "normal",
                        },
                    ],
                }),
            ),
        );

        // Metrics is the landing tab, so nothing has to be clicked first.
        await page.goto("/admin");
        const panel = page.getByRole("region", { name: "Metrics" });
        const tile = (label: string) => panel.getByRole("listitem").filter({ hasText: label });
        await expect(panel.getByText("GRAFANA LIVE")).toBeVisible();
        await expect(tile("Memory")).toContainText("71%");
        await expect(tile("Agent cost")).toContainText("$3.22");
        await expect(tile("Last backup")).toContainText("No data");
        await expect(panel.getByText("ALERT", { exact: true })).toHaveCount(0);

        // Pointing at a bar swaps the caption for that day's amount, then restores it.
        const trend = tile("Agent cost").getByRole("slider", {
            name: "Agent cost, 7d trend, low $0.82, high $2.40",
        });
        await trend.hover({ position: { x: 5, y: 10 } });
        await expect(tile("Agent cost")).toContainText("24h to Dec 12, 20:00 · $2.40");
        await page.mouse.move(0, 0);
        await expect(tile("Agent cost")).toContainText("schedule $2.97 · chat $0.25");

        // A click keeps that day on screen without hover, which touch screens do not have.
        await trend.click({ position: { x: 5, y: 10 } });
        await page.mouse.move(0, 0);
        await expect(tile("Agent cost")).toContainText("24h to Dec 12, 20:00 · $2.40");

        // Refresh means "show me now", so it also lets go of the pin.
        memory = 96.4;
        await page.getByRole("button", { name: "Refresh data" }).click();
        await expect(tile("Memory")).toContainText("96%");
        await expect(tile("Memory")).toContainText("ALERT");
        await expect(tile("Agent cost")).toContainText("schedule $2.97 · chat $0.25");

        await trend.click({ position: { x: 5, y: 10 } });
        await page.getByRole("button", { name: "Unpin Agent cost" }).click();
        await expect(tile("Agent cost")).toContainText("schedule $2.97 · chat $0.25");

        await trend.press("ArrowLeft");
        await expect(tile("Agent cost")).toContainText("24h to Dec 12, 20:00 · $2.40");
        await trend.press("Escape");
        await expect(tile("Agent cost")).toContainText("schedule $2.97 · chat $0.25");
    });

    test("picking a service narrows metrics and logs, survives switching tabs, and is only offered where it applies", async ({
        page,
    }) => {
        await mockSignedInAdmin(page);
        const card = { unit: "count", value: 1, detail: "", tone: "normal" } as const;
        await page.route("**/api/telemetry/metrics", (route) =>
            fulfillJson(
                route,
                metricsResponse({
                    cards: [
                        { ...card, id: "memory", serviceId: "homelab", label: "Memory" },
                        { ...card, id: "jobs", serviceId: "finchie", label: "Jobs" },
                    ],
                }),
            ),
        );
        const logRequests: URLSearchParams[] = [];
        await page.route("**/api/telemetry/logs*", (route) => {
            const params = new URL(route.request().url()).searchParams;
            logRequests.push(params);
            return fulfillJson(
                route,
                logsResponse({
                    services: [
                        "finchie-backend",
                        "finchie-web",
                        "integrations/db-o11y",
                        "postgres",
                    ],
                    hidden: params.has("serviceId") ? [] : ["integrations/db-o11y"],
                }),
            );
        });

        await page.goto("/admin");
        const strip = page.getByRole("region", { name: "Services" });
        const tile = (name: RegExp) => strip.getByRole("button", { name });
        const metrics = page.getByRole("region", { name: "Metrics" });
        await expect(metrics.getByRole("listitem")).toHaveCount(2);

        await tile(/^Finchie/).click();
        await expect(tile(/^Finchie/)).toHaveAttribute("aria-pressed", "true");
        await expect(metrics.getByRole("listitem")).toHaveText(/Jobs/);

        // Workspace has nothing to filter by service, so tiles there are plain status.
        await page.getByRole("tab", { name: "Workspace" }).click();
        await expect(strip.getByRole("button")).toHaveCount(0);

        await page.getByRole("tab", { name: "Logs" }).click();
        const logs = page.getByRole("region", { name: "Logs" });
        const picker = page.getByLabel("Service", { exact: true });
        await expect(picker.getByRole("option")).toHaveText([
            "All of Finchie",
            "finchie-backend",
            "finchie-web",
        ]);
        expect(logRequests.map((params) => params.get("serviceId"))).toEqual(["finchie"]);

        // Changing the service drops the name picked under the previous one.
        await picker.selectOption("finchie-web");
        await expect.poll(() => logRequests.at(-1)?.get("service")).toBe("finchie-web");
        await tile(/^Homelab/).click();
        await expect(picker.getByRole("option")).toHaveText([
            "All of Homelab",
            "integrations/db-o11y",
            "postgres",
        ]);
        await expect.poll(() => logRequests.at(-1)?.toString()).toBe("range=1h&serviceId=homelab");

        const before = logRequests.length;
        await tile(/^Show Me Way/).click();
        await expect(logs.getByText("Show Me Way does not send logs.")).toBeVisible();
        expect(logRequests).toHaveLength(before);

        // A second click on the same tile goes back to everything.
        await tile(/^Show Me Way/).click();
        await expect(logs.getByText(/integrations\/db-o11y hidden/)).toBeVisible();
        expect(logRequests.at(-1)?.toString()).toBe("range=1h");

        await page.getByRole("tab", { name: "Metrics" }).click();
        await expect(metrics.getByRole("listitem")).toHaveCount(2);
        await tile(/^Hop/).click();
        await expect(metrics.getByText("No metrics for Hop yet.")).toBeVisible();
    });

    test("a failed status check is explained under the service strip on every tab", async ({
        page,
    }) => {
        await mockSignedInAdmin(page);
        await page.route("**/api/telemetry/overview", (route) =>
            fulfillJson(route, {
                status: "error",
                fetchedAt: FETCHED_AT,
                message: "Grafana Prometheus returned HTTP 502",
                services: [],
            }),
        );

        await page.goto("/admin");
        await expect(
            page
                .getByRole("region", { name: "Services" })
                .getByText("Service status unavailable: Grafana Prometheus returned HTTP 502"),
        ).toBeVisible();
    });
});
