import { describe, expect, it } from "vite-plus/test";
import { type CacheLike, createApp } from "../apps/worker/src/app.ts";
import type { WorkerEnv } from "../apps/worker/src/env.ts";
import type { Stats } from "../packages/content/src/stats.ts";

const NOW_MS = Date.parse("2026-12-13T12:00:00.000Z");
const NOW = NOW_MS / 1000;
const env: WorkerEnv = {
    GRAFANA_PROM_URL: "https://prom.example.com",
    GRAFANA_PROM_USER: "12345",
    GRAFANA_READ_TOKEN: "glc_fake",
    GITHUB_TOKEN: "github_pat_fake",
};

const sample = (value: number | string, metric = {}) => ({ metric, value: [NOW, String(value)] });
const check = (job: string, value: 0 | 1) => sample(value, { job });

/** What Grafana and GitHub say when all is well, by a part of the query only that one has. */
const HEALTHY = {
    // The last 30 days, in all of my repositories, without those I merged myself.
    "user:hsin19 author:app/dependabot is:pr is:merged label:auto-merged merged:>=2026-11-13": [
        212,
    ],
    probe_success: [
        check("teams-gateway-health", 1),
        check("finchie-health", 1),
        check("app-a-health", 1),
    ],
    homelab_backup_last_success_seconds: [sample(NOW - 3.2 * 3_600)],
    system_uptime_seconds: [sample(33.9 * 86_400)],
    teams_gateway_push_latency_seconds_bucket: [sample(0.4321)],
    teams_gateway_messages_delivered_total: [sample(244.04)],
    'status!="ok"': [] as unknown[],
    river_work_count_total: [sample(429.17)],
};

function createSite(replies: Record<string, unknown[] | "fail">, cache?: CacheLike) {
    let queries = 0;
    const answer = (input: RequestInfo | URL, init?: RequestInit): Response => {
        queries += 1;
        const url = new URL(input instanceof Request ? input.url : input);
        const isGitHub = url.hostname === "api.github.com";
        const query = isGitHub ? (init?.body as string) : url.searchParams.get("query")!;
        const reply = Object.entries(replies).find(([part]) => query.includes(part))?.[1] ?? [];
        if (reply === "fail") return new Response("bad gateway", { status: 502 });
        if (isGitHub) return Response.json({ data: { search: { issueCount: reply[0] } } });
        return Response.json({ status: "success", data: { result: reply } });
    };
    const fetchImpl: typeof fetch = (input, init) => Promise.resolve(answer(input, init));
    const app = createApp({ fetchImpl, nowMs: () => NOW_MS, cache });
    return {
        queries: () => queries,
        // Without a sign-in, like every visitor of the home page.
        get: (path = "/stats.json", as = env) => app.request(`https://hsin19.com${path}`, {}, as),
    };
}

const statsFor = async (replies: Partial<Record<keyof typeof HEALTHY, unknown[] | "fail">>) =>
    (await (await createSite({ ...HEALTHY, ...replies }).get()).json()) as Stats;

describe("numbers about the projects that anyone can see", () => {
    it("are only numbers, so no app of the homelab is named", async () => {
        const res = await createSite(HEALTHY).get();
        expect(res.status).toBe(200);
        expect(await res.json()).toEqual({
            appsOnline: 3,
            appsTotal: 3,
            backupHours: 3,
            uptimeDays: 33,
            teamsPushSeconds: 0.4,
            teamsMessages: 244,
            finchieJobs: 429,
            finchieFailures: 0,
            dependencyUpdates: 212,
        });
    });

    it("count an app that is down, and leave out what that app did before", async () => {
        const stats = await statsFor({
            probe_success: [
                check("teams-gateway-health", 0),
                check("finchie-health", 1),
                check("app-a-health", 1),
            ],
        });
        expect(stats).toMatchObject({ appsOnline: 2, appsTotal: 3, finchieJobs: 429 });
        expect(stats).not.toHaveProperty("teamsPushSeconds");
        expect(stats).not.toHaveProperty("teamsMessages");
    });

    it("leave out what is not known instead of calling it zero", async () => {
        // The host went silent: nothing recent, but the totals of the week are still there. GitHub knows nothing of it.
        expect(
            await statsFor({
                probe_success: [],
                homelab_backup_last_success_seconds: [],
                system_uptime_seconds: [],
            }),
        ).toEqual({ dependencyUpdates: 212 });

        const partly = await statsFor({
            homelab_backup_last_success_seconds: [sample(0)],
            teams_gateway_push_latency_seconds_bucket: [sample("NaN")],
            'status!="ok"': "fail",
        });
        expect(partly).toMatchObject({ appsOnline: 3, teamsMessages: 244, finchieJobs: 429 });
        for (const name of ["backupHours", "teamsPushSeconds", "finchieFailures"])
            expect(partly).not.toHaveProperty(name);
    });

    it("still come from one of Grafana and GitHub when the other has nothing to say", async () => {
        const github =
            "user:hsin19 author:app/dependabot is:pr is:merged label:auto-merged merged:>=2026-11-13";
        const withoutGitHub = await statsFor({ [github]: "fail" });
        expect(withoutGitHub).toMatchObject({ appsOnline: 3, finchieJobs: 429 });
        expect(withoutGitHub).not.toHaveProperty("dependencyUpdates");

        expect(await statsFor({ [github]: [0] })).not.toHaveProperty("dependencyUpdates");

        const onlyGitHub = await createSite(HEALTHY).get("/stats.json", {
            GITHUB_TOKEN: env.GITHUB_TOKEN,
        });
        expect(await onlyGitHub.json()).toEqual({ dependencyUpdates: 212 });
    });

    it("ask once for many visitors, also while Grafana or GitHub is failing", async () => {
        for (const [replies, keptFor] of [
            [HEALTHY, "public, s-maxage=300"],
            [{ ...HEALTHY, system_uptime_seconds: "fail" }, "public, s-maxage=60"],
        ] as const) {
            const kept = new Map<string, Response>();
            const site = createSite(replies, {
                // Cloudflare hands out what it kept with the zone's own time for browsers, four hours.
                match: (request) => {
                    const hit = kept.get(request.url)?.clone();
                    hit?.headers.set("Cache-Control", "public, max-age=14400");
                    return Promise.resolve(hit);
                },
                put: (request, response) => Promise.resolve(void kept.set(request.url, response)),
            });
            const first = await site.get();
            expect([...kept.values()][0]?.headers.get("Cache-Control")).toBe(keptFor);
            const asked = site.queries();
            const second = await site.get("/stats.json?again=1");
            expect(await second.json()).toEqual(await first.json());
            expect(site.queries()).toBe(asked);
            // Browsers have to come back soon, or they show old numbers as live.
            for (const res of [first, second])
                expect(res.headers.get("Cache-Control")).toBe("public, max-age=60");
        }
    });

    it("are empty where neither is set up, as in a pull request preview", async () => {
        const site = createSite(HEALTHY);
        expect(await (await site.get("/stats.json", {})).json()).toEqual({});
        expect(site.queries()).toBe(0);
    });
});
