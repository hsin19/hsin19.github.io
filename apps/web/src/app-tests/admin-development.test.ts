import { screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";
import type { GitHubOverviewResponse } from "../contracts/admin.ts";
import {
    createAdminApp,
    FETCHED_AT,
    FINCHIE_ONLINE,
    gate,
    githubOverview,
    serviceStatus,
} from "./admin.ts";
import { type App, json } from "./harness.tsx";

const openDevelopment = async (app: App) => {
    await app.open("/admin");
    await app.user.click(await screen.findByRole("tab", { name: "Development" }));
};
const services = () => within(screen.getByRole("region", { name: "Services" }));
const serviceTile = (name: string) =>
    services()
        .getAllByRole("listitem")
        .find((tile) => tile.textContent.includes(name))!;

const pullRequest = {
    repo: "finchie",
    isDraft: false,
    updatedAt: FETCHED_AT,
} satisfies Partial<GitHubOverviewResponse["pullRequests"][number]>;
const failedRun = {
    workflowName: "CI",
    branch: "main",
    event: "push",
    updatedAt: FETCHED_AT,
} satisfies Partial<GitHubOverviewResponse["failedRuns"][number]>;
const OVERVIEW = githubOverview({
    status: "ok",
    totalOpenPrs: 2,
    totalOpenIssues: 1,
    activeRepos: [
        {
            name: "finchie",
            url: "https://example.com",
            isPrivate: false,
            pushedAt: FETCHED_AT,
            openPrCount: 2,
            openIssueCount: 1,
        },
    ],
    pullRequests: [
        {
            ...pullRequest,
            id: "pr-1",
            number: 42,
            title: "Add bank statement parser",
            url: "https://example.com",
            author: "hsin19",
            isDependabot: false,
            checkState: "success",
        },
        {
            ...pullRequest,
            id: "pr-2",
            number: 43,
            title: "Bump vite from 8.4.0 to 8.4.2",
            url: "https://example.com",
            author: "dependabot",
            isDependabot: true,
            checkState: "failure",
        },
    ],
    issues: [
        {
            id: "iss-1",
            number: 12,
            repo: "finchie",
            title: "Track PDF OCR edge case",
            url: "https://example.com",
            labels: ["bug"],
            comments: 1,
            updatedAt: FETCHED_AT,
        },
    ],
    failedRuns: [
        {
            ...failedRun,
            id: 9001,
            repo: "finchie",
            title: "fix: parser edge case",
            url: "https://example.com",
        },
        {
            ...failedRun,
            id: 9002,
            repo: "site",
            title: "bump workers-types",
            url: "https://example.com",
        },
    ],
});

describe("admin development tab", () => {
    it("lists failed runs, issues, and pull requests, with Dependabot's on request", async () => {
        const app = createAdminApp({ github: true });
        app.api("/api/github/overview", () => json(OVERVIEW));
        await openDevelopment(app);

        expect(await screen.findByText("fix: parser edge case")).toBeTruthy();
        expect(screen.getByText("Track PDF OCR edge case")).toBeTruthy();
        expect(screen.getByText("Add bank statement parser")).toBeTruthy();
        expect(screen.queryByText("Bump vite from 8.4.0 to 8.4.2")).toBeNull();
        await app.user.click(screen.getByRole("button", { name: "Show Dependabot (1)" }));
        expect(screen.getByText("Bump vite from 8.4.0 to 8.4.2")).toBeTruthy();

        // These totals belong to this tab only.
        expect(screen.getByText("1 human · 1 bot")).toBeTruthy();
        await app.user.click(screen.getByRole("tab", { name: "Metrics" }));
        expect(screen.queryByText("1 human · 1 bot")).toBeNull();
    });

    it("narrows every block, totals included, to the picked service", async () => {
        const app = createAdminApp({ github: true });
        app.api("/api/github/overview", () => json(OVERVIEW));
        await openDevelopment(app);
        await screen.findByText("fix: parser edge case");

        await app.user.click(services().getByRole("button", { name: /^Finchie/ }));
        expect(screen.getByText("fix: parser edge case")).toBeTruthy();
        expect(screen.queryByText("bump workers-types")).toBeNull();

        await app.user.click(services().getByRole("button", { name: /^Hop/ }));
        expect(screen.getByText("0 human · 0 bot")).toBeTruthy();
        expect(screen.getByText("No open pull requests in hop.")).toBeTruthy();
        expect(screen.getByText("No open issues in hop.")).toBeTruthy();
    });

    it("tells loading, failed, and not configured apart, and shows services meanwhile", async () => {
        const app = createAdminApp({ github: true });
        const { opened, release } = gate();
        app.api("/api/github/overview", async () => {
            await opened;
            return json({ error: "Upstream GitHub gateway failed" }, 502);
        });
        app.api("/api/telemetry/overview", () =>
            json(serviceStatus({ status: "ok", services: [FINCHIE_ONLINE] })),
        );
        await openDevelopment(app);
        expect(screen.getByText(/Loading GitHub repositories/)).toBeTruthy();
        await waitFor(() => expect(serviceTile("Finchie").textContent).toContain("ONLINE"));

        release();
        expect(await screen.findByText("GitHub Request Failed")).toBeTruthy();
        expect(screen.getByText("Upstream GitHub gateway failed")).toBeTruthy();
        expect(screen.queryByText("GitHub Integration Not Configured")).toBeNull();

        app.api("/api/github/overview", () => json(githubOverview()));
        await openDevelopment(app);
        expect(await screen.findByText("GitHub Integration Not Configured")).toBeTruthy();
    });
});

describe("admin service strip", () => {
    it("says where each service runs when their status is unknown, and never links away", async () => {
        await createAdminApp().open("/admin");
        await screen.findByRole("region", { name: "Services" });
        await waitFor(() => expect(serviceTile("Hop").textContent).toContain("CF EDGE"));
        expect(serviceTile("Finchie").textContent).toContain("HOMELAB · TUNNEL");
        expect(services().queryAllByRole("link")).toHaveLength(0);
    });

    it("explains a failed status check", async () => {
        const app = createAdminApp({ grafana: true });
        app.api("/api/telemetry/overview", () =>
            json(serviceStatus({ status: "error", message: "Prometheus returned HTTP 502" })),
        );
        await app.open("/admin");
        expect(
            await screen.findByText("Service status unavailable: Prometheus returned HTTP 502"),
        ).toBeTruthy();
    });
});
