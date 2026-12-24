import { beforeEach, describe, expect, it } from "vite-plus/test";
import type { CloudflareKvBinding } from "../apps/worker/src/adapters/cloudflare-kv.ts";
import { type CacheLike, createApp } from "../apps/worker/src/app.ts";
import { clearJwksCache } from "../apps/worker/src/auth.ts";
import {
    type GitHubOverviewResponse,
    LOG_SEARCH_MAX_LENGTH,
    type LogsResponse,
    type MetricsResponse,
    type SessionResponse,
    type TelemetryOverviewResponse,
    type WorkspaceResponse,
} from "../apps/worker/src/contracts.ts";
import type { WorkerEnv } from "../apps/worker/src/env.ts";
import { createMemoryWorkspaceStore } from "../apps/worker/src/workspace.ts";

const TEAM_DOMAIN = "example-team.cloudflareaccess.com";
const ACCESS_AUD = "test-aud-tag-123";
const FIXED_NOW_MS = Date.parse("2026-12-13T12:00:00.000Z");

function requestUrl(input: RequestInfo | URL): string {
    return input instanceof Request ? input.url : input.toString();
}

function toBase64Url(bytes: Uint8Array): string {
    return Buffer.from(bytes)
        .toString("base64")
        .replace(/\+/g, "-")
        .replace(/\//g, "_")
        .replace(/=+$/, "");
}

function encodeJsonSegment(value: object): string {
    return toBase64Url(new TextEncoder().encode(JSON.stringify(value)));
}

async function createSigningFixture() {
    const pair = await crypto.subtle.generateKey(
        {
            name: "RSASSA-PKCS1-v1_5",
            modulusLength: 2048,
            publicExponent: new Uint8Array([1, 0, 1]),
            hash: "SHA-256",
        },
        true,
        ["sign", "verify"],
    );
    const publicJwk = (await crypto.subtle.exportKey("jwk", pair.publicKey)) as JsonWebKey & {
        kid?: string;
    };
    publicJwk.kid = "key-1";

    async function signJwt(payload: Record<string, unknown>, kid = "key-1"): Promise<string> {
        const header = encodeJsonSegment({ alg: "RS256", typ: "JWT", kid });
        const body = encodeJsonSegment(payload);
        const input = `${header}.${body}`;
        const sig = await crypto.subtle.sign(
            "RSASSA-PKCS1-v1_5",
            pair.privateKey,
            new TextEncoder().encode(input),
        );
        return `${input}.${toBase64Url(new Uint8Array(sig))}`;
    }

    return { publicJwk, signJwt };
}

function createFakeCloudflareKv(): CloudflareKvBinding {
    const store = new Map<string, string>();
    return {
        async get<T = unknown>(key: string, _type: "json"): Promise<T | null> {
            const raw = store.get(key);
            return raw === undefined ? null : (JSON.parse(raw) as T);
        },
        async put(key: string, value: string): Promise<void> {
            store.set(key, value);
        },
    };
}

function createMemoryCache(options?: {
    failPut?: boolean;
}): CacheLike & { storedHeaders: Map<string, string> } {
    const entries = new Map<
        string,
        { body: string; status: number; headers: [string, string][] }
    >();
    const storedHeaders = new Map<string, string>();

    return {
        storedHeaders,
        async match(request: Request): Promise<Response | undefined> {
            const hit = entries.get(request.url);
            if (!hit) return undefined;
            return new Response(hit.body, { status: hit.status, headers: hit.headers });
        },
        async put(request: Request, response: Response): Promise<void> {
            if (options?.failPut) {
                throw new Error("Simulated cache put rejection");
            }
            const cacheControl = response.headers.get("Cache-Control") ?? "";
            // Mirror Cloudflare Cache API: reject `private` responses.
            if (cacheControl.includes("private")) {
                throw new Error("Cannot cache response with Cache-Control: private");
            }
            storedHeaders.set(request.url, cacheControl);
            entries.set(request.url, {
                body: await response.text(),
                status: response.status,
                headers: [...response.headers.entries()],
            });
        },
    };
}

const LOKI_ENV: WorkerEnv = {
    DEV_AUTH_BYPASS: "true",
    GRAFANA_LOKI_URL: "https://logs.example.com/",
    GRAFANA_LOKI_USER: "67890",
    GRAFANA_READ_TOKEN: "glc_fake",
};

type LokiRoute = "labels" | "range" | "count";
type LokiReplies = Partial<Record<LokiRoute, () => Response | Promise<Response>>>;

/** Fake Grafana Loki: each endpoint answers from `replies` (read per call, so tests can swap them), and every call is recorded. */
function createLokiFake(replies: LokiReplies) {
    const calls: Array<{
        route: LokiRoute;
        path: string;
        params: URLSearchParams;
        auth: string | null;
    }> = [];
    const fetchImpl: typeof fetch = async (input, init) => {
        const url = new URL(requestUrl(input));
        const route: LokiRoute = url.pathname.endsWith("/label/service_name/values")
            ? "labels"
            : url.pathname.endsWith("/query_range")
              ? "range"
              : "count";
        calls.push({
            route,
            path: url.pathname,
            params: url.searchParams,
            auth: new Headers(init?.headers).get("Authorization"),
        });
        const reply = replies[route];
        if (reply) return reply();
        return Response.json({ status: "success", data: route === "labels" ? [] : { result: [] } });
    };
    const lastQuery = (route: LokiRoute) =>
        calls.findLast((call) => call.route === route)?.params.get("query");
    return { calls, fetchImpl, lastQuery };
}

beforeEach(() => {
    clearJwksCache();
});

describe("worker admin API", () => {
    it("exposes /healthz publicly while failing closed on all /api/* routes", async () => {
        const app = createApp({ nowMs: () => FIXED_NOW_MS });

        const healthRes = await app.request("/healthz", {}, {});
        expect(healthRes.status).toBe(200);
        expect(await healthRes.json()).toEqual({ ok: true, service: "hsin19" });

        // Unconfigured Access env must still reject every /api/* endpoint.
        const unconfiguredRes = await app.request("/api/session", {}, {});
        expect(unconfiguredRes.status).toBe(401);

        const configuredEnv: WorkerEnv = {
            CF_ACCESS_TEAM_DOMAIN: TEAM_DOMAIN,
            CF_ACCESS_AUD: ACCESS_AUD,
        };
        const missingHeaderRes = await app.request("/api/session", {}, configuredEnv);
        expect(missingHeaderRes.status).toBe(401);
        expect((await app.request("/api/telemetry/logs", {}, configuredEnv)).status).toBe(401);
        expect((await app.request("/api/telemetry/metrics", {}, configuredEnv)).status).toBe(401);
    });

    it("only allows DEV_AUTH_BYPASS on localhost and rejects it on production hostnames", async () => {
        const app = createApp({ nowMs: () => FIXED_NOW_MS });
        const env: WorkerEnv = { DEV_AUTH_BYPASS: "true", DEV_AUTH_EMAIL: "dev@local" };

        const prodRes = await app.request("https://hsin19.com/api/session", {}, env);
        expect(prodRes.status).toBe(401);

        const localRes = await app.request("http://localhost:8787/api/session", {}, env);
        expect(localRes.status).toBe(200);
        const session = (await localRes.json()) as SessionResponse;
        expect(session.email).toBe("dev@local");
        expect(session.authMode).toBe("dev-bypass");
    });

    it("verifies Cloudflare Access RS256 JWTs via JWKS and rejects expired, wrong-audience, or tampered tokens", async () => {
        const { publicJwk, signJwt } = await createSigningFixture();
        const nowSeconds = Math.floor(FIXED_NOW_MS / 1000);

        const fakeFetch: typeof fetch = async (input) => {
            const url =
                typeof input === "string"
                    ? input
                    : input instanceof URL
                      ? input.toString()
                      : input.url;
            if (url === `https://${TEAM_DOMAIN}/cdn-cgi/access/certs`) {
                return Response.json({ keys: [publicJwk] });
            }
            return new Response("Not found", { status: 404 });
        };

        const app = createApp({ fetchImpl: fakeFetch, nowMs: () => FIXED_NOW_MS });
        const env: WorkerEnv = {
            CF_ACCESS_TEAM_DOMAIN: TEAM_DOMAIN,
            CF_ACCESS_AUD: ACCESS_AUD,
            GITHUB_TOKEN: "ghp_fake",
        };

        const validToken = await signJwt({
            iss: `https://${TEAM_DOMAIN}`,
            aud: [ACCESS_AUD],
            email: "owner@example.com",
            exp: nowSeconds + 3600,
            nbf: nowSeconds - 10,
        });
        const okRes = await app.request(
            "https://hsin19.com/api/session",
            {
                headers: { "Cf-Access-Jwt-Assertion": validToken },
            },
            env,
        );
        expect(okRes.status).toBe(200);
        const session = (await okRes.json()) as SessionResponse;
        expect(session.email).toBe("owner@example.com");
        expect(session.authMode).toBe("cloudflare-access");
        expect(session.integrations).toEqual({ github: true, grafana: false, workspace: false });

        const wrongAudToken = await signJwt({
            iss: `https://${TEAM_DOMAIN}`,
            aud: ["other-aud"],
            email: "owner@example.com",
            exp: nowSeconds + 3600,
        });
        const wrongAudRes = await app.request(
            "https://hsin19.com/api/session",
            {
                headers: { "Cf-Access-Jwt-Assertion": wrongAudToken },
            },
            env,
        );
        expect(wrongAudRes.status).toBe(401);

        const expiredToken = await signJwt({
            iss: `https://${TEAM_DOMAIN}`,
            aud: [ACCESS_AUD],
            email: "owner@example.com",
            exp: nowSeconds - 300,
        });
        const expiredRes = await app.request(
            "https://hsin19.com/api/session",
            {
                headers: { "Cf-Access-Jwt-Assertion": expiredToken },
            },
            env,
        );
        expect(expiredRes.status).toBe(401);

        // Tampering with the payload breaks RS256 verification.
        const [hdr, , sig] = validToken.split(".");
        const tamperedPayload = encodeJsonSegment({
            iss: `https://${TEAM_DOMAIN}`,
            aud: [ACCESS_AUD],
            email: "attacker@example.com",
            exp: nowSeconds + 3600,
        });
        const tamperedRes = await app.request(
            "https://hsin19.com/api/session",
            {
                headers: { "Cf-Access-Jwt-Assertion": `${hdr}.${tamperedPayload}.${sig}` },
            },
            env,
        );
        expect(tamperedRes.status).toBe(401);
    });

    it("filters GitHub repositories to 6 months, uses totalCount, handles missing branches, and caches via public s-maxage", async () => {
        let graphqlCalls = 0;
        const fakeFetch: typeof fetch = async (input) => {
            const url =
                typeof input === "string"
                    ? input
                    : input instanceof URL
                      ? input.toString()
                      : input.url;
            if (url === "https://api.github.com/graphql") {
                graphqlCalls += 1;
                return Response.json({
                    data: {
                        user: {
                            repositories: {
                                nodes: [
                                    {
                                        name: "finchie",
                                        url: "https://github.com/hsin19/finchie",
                                        isPrivate: false,
                                        pushedAt: "2026-12-10T08:00:00Z",
                                        pullRequests: {
                                            totalCount: 30,
                                            nodes: [
                                                {
                                                    id: "pr-human",
                                                    number: 42,
                                                    title: "Add bank parser",
                                                    url: "https://github.com/hsin19/finchie/pull/42",
                                                    isDraft: false,
                                                    updatedAt: "2026-12-12T10:00:00Z",
                                                    author: { login: "hsin19" },
                                                    commits: {
                                                        nodes: [
                                                            {
                                                                commit: {
                                                                    statusCheckRollup: {
                                                                        state: "SUCCESS",
                                                                    },
                                                                },
                                                            },
                                                        ],
                                                    },
                                                },
                                                {
                                                    id: "pr-bot",
                                                    number: 43,
                                                    title: "Bump vite from 8.4.0 to 8.4.2",
                                                    url: "https://github.com/hsin19/finchie/pull/43",
                                                    isDraft: false,
                                                    updatedAt: "2026-12-13T01:00:00Z",
                                                    author: { login: "dependabot" },
                                                    commits: {
                                                        nodes: [
                                                            {
                                                                commit: {
                                                                    statusCheckRollup: {
                                                                        state: "FAILURE",
                                                                    },
                                                                },
                                                            },
                                                        ],
                                                    },
                                                },
                                            ],
                                        },
                                        issues: {
                                            totalCount: 28,
                                            nodes: [
                                                {
                                                    id: "iss-1",
                                                    number: 12,
                                                    title: "Investigate OCR edge case",
                                                    url: "https://github.com/hsin19/finchie/issues/12",
                                                    updatedAt: "2026-12-11T09:00:00Z",
                                                    comments: { totalCount: 2 },
                                                    labels: { nodes: [{ name: "bug" }] },
                                                },
                                            ],
                                        },
                                    },
                                    {
                                        // Older than 180 days: must be excluded from active overview.
                                        name: "old-repo",
                                        url: "https://github.com/hsin19/old-repo",
                                        isPrivate: false,
                                        pushedAt: "2026-01-01T00:00:00Z",
                                        pullRequests: { totalCount: 1, nodes: [] },
                                        issues: { totalCount: 0, nodes: [] },
                                    },
                                ],
                            },
                        },
                    },
                });
            }

            if (url.startsWith("https://api.github.com/repos/hsin19/finchie/actions/runs")) {
                return Response.json({
                    workflow_runs: [
                        {
                            id: 9001,
                            name: "CI",
                            display_title: "fix: parser edge case",
                            head_branch: null,
                            event: "push",
                            html_url: "https://github.com/hsin19/finchie/actions/runs/9001",
                            updated_at: "2026-12-13T09:00:00Z",
                            conclusion: "failure",
                        },
                    ],
                });
            }

            return new Response("Unexpected fetch: " + url, { status: 500 });
        };

        const cache = createMemoryCache();
        const app = createApp({ fetchImpl: fakeFetch, nowMs: () => FIXED_NOW_MS, cache });
        const env: WorkerEnv = {
            DEV_AUTH_BYPASS: "true",
            GITHUB_OWNER: "hsin19",
            GITHUB_TOKEN: "ghp_fake",
        };

        const firstRes = await app.request("http://localhost/api/github/overview", {}, env);
        expect(firstRes.status).toBe(200);
        expect(firstRes.headers.get("Cache-Control")).toBe("private, max-age=60");
        const body = (await firstRes.json()) as GitHubOverviewResponse;

        expect(body.status).toBe("ok");
        expect(body.activeRepos.map((r) => r.name)).toEqual(["finchie"]);
        expect(body.activeRepos[0]?.openPrCount).toBe(30);
        expect(body.activeRepos[0]?.openIssueCount).toBe(28);
        expect(body.totalOpenPrs).toBe(30);
        expect(body.totalOpenIssues).toBe(28);
        expect(body.pullRequests.find((p) => p.id === "pr-bot")?.isDependabot).toBe(true);
        expect(body.failedRuns[0]?.branch).toBe("—");
        expect(graphqlCalls).toBe(1);

        // Allow microtask queue for background cache.put to settle.
        await Promise.resolve();
        expect(
            cache.storedHeaders.get("https://cache.internal/api/github/overview?owner=hsin19"),
        ).toBe("public, s-maxage=60");

        // Second request serves from cache without hitting GitHub again.
        const cachedRes = await app.request("http://localhost/api/github/overview", {}, env);
        expect(cachedRes.status).toBe(200);
        expect(cachedRes.headers.get("Cache-Control")).toBe("private, max-age=60");
        expect(graphqlCalls).toBe(1);

        // ?refresh=1 bypasses cache and responds with no-store so browsers don't cache forced refreshes.
        const refreshedRes = await app.request(
            "http://localhost/api/github/overview?refresh=1",
            {},
            env,
        );
        expect(refreshedRes.status).toBe(200);
        expect(refreshedRes.headers.get("Cache-Control")).toBe("no-store");
        expect(graphqlCalls).toBe(2);

        // Cache put failures must never turn the endpoint into a 500.
        const failingCacheApp = createApp({
            fetchImpl: fakeFetch,
            nowMs: () => FIXED_NOW_MS,
            cache: createMemoryCache({ failPut: true }),
        });
        const resilientRes = await failingCacheApp.request(
            "http://localhost/api/github/overview",
            {},
            env,
        );
        expect(resilientRes.status).toBe(200);
    });

    it("derives Prometheus telemetry probe jobs from services.json, aggregates multi-series as degraded, flags missing samples, and rejects Prometheus error payloads", async () => {
        let capturedQuery = "";
        let returnErrorPayload = false;
        let returnNoSamples = false;
        const fakeFetch: typeof fetch = async (input) => {
            const url =
                typeof input === "string"
                    ? input
                    : input instanceof URL
                      ? input.toString()
                      : input.url;
            if (!url.startsWith("https://prom.example.com")) return new Response("ok");
            capturedQuery = decodeURIComponent(new URL(url).searchParams.get("query") ?? "");
            if (returnErrorPayload) {
                return Response.json({ status: "error", error: "bad_data: parse error" });
            }
            if (returnNoSamples) {
                return Response.json({ status: "success", data: { result: [] } });
            }
            return Response.json({
                status: "success",
                data: {
                    result: [
                        {
                            metric: { job: "finchie-health", instance: "a" },
                            value: [1700000000, "1"],
                        },
                        {
                            metric: { job: "finchie-health", instance: "b" },
                            value: [1700000000, "0"],
                        },
                        { metric: { job: "teams-gateway-health" }, value: [1700000000, "0"] },
                        { metric: { job: "macos" }, value: [1700000000, "1"] },
                    ],
                },
            });
        };

        const app = createApp({ fetchImpl: fakeFetch, nowMs: () => FIXED_NOW_MS });
        const env: WorkerEnv = {
            DEV_AUTH_BYPASS: "true",
            GRAFANA_PROM_URL: "https://prom.example.com",
            GRAFANA_PROM_USER: "12345",
            GRAFANA_READ_TOKEN: "glc_fake",
        };

        const res = await app.request("http://localhost/api/telemetry/overview", {}, env);
        expect(res.status).toBe(200);
        expect(capturedQuery).toBe(
            'probe_success{job=~"finchie-health|teams-gateway-health"} or target_info{job=~"macos|scout/scout"}',
        );

        const body = (await res.json()) as TelemetryOverviewResponse;
        expect(body.status).toBe("ok");
        expect(body.services.find((s) => s.id === "finchie")?.state).toBe("degraded");
        expect(body.services.find((s) => s.id === "teams-gateway")?.state).toBe("down");
        expect(body.services.find((s) => s.id === "homelab")?.state).toBe("online");
        expect(
            body.services.find((s) => s.id === "scout")?.state,
            "scout stopped pushing metrics",
        ).toBe("no-data");

        returnNoSamples = true;
        const silentRes = await app.request("http://localhost/api/telemetry/overview", {}, env);
        const silent = (await silentRes.json()) as TelemetryOverviewResponse;
        expect(silent.status).toBe("ok");
        expect(
            silent.services.find((s) => s.id === "finchie")?.state,
            "a probed service without samples must not look healthy",
        ).toBe("no-data");

        returnErrorPayload = true;
        const errRes = await app.request("http://localhost/api/telemetry/overview", {}, env);
        const errBody = (await errRes.json()) as TelemetryOverviewResponse;
        expect(errBody.status).toBe("error");
        expect(errBody.message).toContain("bad_data");
    });

    describe("metrics", () => {
        const env: WorkerEnv = {
            DEV_AUTH_BYPASS: "true",
            GRAFANA_PROM_URL: "https://prom.example.com",
            GRAFANA_PROM_USER: "12345",
            GRAFANA_READ_TOKEN: "glc_fake",
        };
        const now = Math.floor(FIXED_NOW_MS / 1000);
        const day = 86_400;
        const ranged = (values: Array<[number, number]>, metric = {}) => ({
            metric,
            values: values.map(([at, value]) => [at, String(value)]),
        });

        /** Answers each query with the series of the first entry whose key it contains; unmatched queries match nothing. */
        async function getMetrics(replies: Record<string, unknown[] | "fail">) {
            const queries: URLSearchParams[] = [];
            const fetchImpl: typeof fetch = async (input) => {
                const params = new URL(requestUrl(input)).searchParams;
                queries.push(params);
                const key = Object.keys(replies).find((part) =>
                    params.get("query")!.includes(part),
                );
                const reply = key === undefined ? [] : replies[key];
                if (reply === "fail") return new Response("bad gateway", { status: 502 });
                return Response.json({ status: "success", data: { result: reply } });
            };
            const app = createApp({ fetchImpl, nowMs: () => FIXED_NOW_MS });
            const res = await app.request("http://localhost/api/telemetry/metrics", {}, env);
            const body = (await res.json()) as MetricsResponse;
            return {
                res,
                body,
                queries,
                card: (id: string) => body.cards.find((card) => card.id === id),
            };
        }

        it("totals per-day buckets, splits cost by kind, and turns cards red at the homelab alert limits", async () => {
            const { res, body, queries, card } = await getMetrics({
                system_memory_utilization_ratio: [
                    ranged([
                        [now - 1800, 80],
                        [now, 96],
                    ]),
                ],
                system_filesystem_usage_bytes: [ranged([[now, 87]])],
                homelab_backup_last_success: [
                    { metric: { backup: "finchie" }, value: [now, "3"] },
                    { metric: { backup: "teams-gateway" }, value: [now, "30"] },
                ],
                scout_agent_cost_usd_total: [
                    ranged(
                        [
                            [now - day, 0.5],
                            [now, 0.25],
                        ],
                        { scout_kind: "schedule" },
                    ),
                    ranged([[now, 1]], { scout_kind: "chat" }),
                ],
                'status!="ok"': [ranged([[now, 2]])],
                river_work_count_total: [
                    ranged([
                        [now - day, 60],
                        [now, 70],
                    ]),
                ],
            });

            expect(body.status).toBe("ok");
            expect(res.headers.get("cache-control")).toBe("private, max-age=60");
            expect(card("memory")).toMatchObject({ value: 96, tone: "critical" });
            expect(card("disk")).toMatchObject({ value: 87, tone: "warn" });
            expect(card("backup"), "the oldest backup decides").toMatchObject({
                value: 30,
                tone: "critical",
                detail: "Teams Gateway 30h · Finchie 3h",
            });
            expect(card("finchie-jobs")).toMatchObject({
                value: 130,
                tone: "warn",
                detail: "2 failed attempts",
            });

            const cost = card("scout-cost");
            expect(cost).toMatchObject({ value: 1.75, detail: "chat $1.00 · schedule $0.75" });
            expect(
                cost?.trend?.points.map((point) => point.value),
                "quiet days stay as empty bars",
            ).toEqual([0, 0, 0, 0, 0, 0.5, 1.25]);
            const costQuery = queries.find((params) =>
                params.get("query")!.includes("scout_agent_cost"),
            )!;
            expect(
                costQuery.get("query"),
                "increase() drops the first cost after every scout restart",
            ).not.toContain("increase(");
            expect(costQuery.get("end")).toBe(String(now));
            const tunnelQuery = queries.find((params) =>
                params.get("query")!.includes("tunnel_total_requests"),
            )!;
            expect(tunnelQuery.get("step")).toBe("3600");
            expect(
                tunnelQuery.get("query"),
                "windows as long as the step lose growth between neighbouring buckets",
            ).toContain("[3660s]");
        });

        it("does not present stale or failed queries as current or zero", async () => {
            const { body, card } = await getMetrics({
                // The host went silent an hour ago: older points exist, but nothing at the end of the range.
                system_memory_utilization_ratio: [
                    ranged([
                        [now - 7200, 70],
                        [now - 3600, 71],
                    ]),
                ],
                'status!="ok"': "fail",
                river_work_count_total: [ranged([[now, 70]])],
            });
            expect(body.status).toBe("ok");
            expect(body.message).toContain("1 of 12 queries failed");
            expect(card("memory")?.value).toBeNull();
            expect(card("tunnel")?.value).toBeNull();
            expect(card("finchie-jobs")).toMatchObject({
                value: 70,
                tone: "normal",
                detail: "failed attempts unknown",
            });
        });

        it("reports an error when Grafana is down and unconfigured without credentials, neither of them cached", async () => {
            const { res, body } = await getMetrics({ "": "fail" });
            expect(body).toMatchObject({
                status: "error",
                message: "Grafana Prometheus returned HTTP 502",
                cards: [],
            });
            expect(res.headers.get("cache-control")).toBe("no-store");

            const bare = await createApp().request(
                "http://localhost/api/telemetry/metrics",
                {},
                { DEV_AUTH_BYPASS: "true" },
            );
            expect((await bare.json()) as MetricsResponse).toMatchObject({
                status: "unconfigured",
                cards: [],
            });
        });
    });

    it("checks public services at their healthUrl even when Grafana is not configured", async () => {
        let hop: () => Response = () => Response.json({ status: "ok" });
        const requested: string[] = [];
        const fakeFetch: typeof fetch = async (input) => {
            const url = requestUrl(input);
            requested.push(url);
            return url.startsWith("https://hop.hsin19.com")
                ? hop()
                : new Response("<!doctype html>");
        };
        const app = createApp({ fetchImpl: fakeFetch, nowMs: () => FIXED_NOW_MS });
        const stateOf = async (id: string) => {
            const res = await app.request(
                "http://localhost/api/telemetry/overview",
                {},
                { DEV_AUTH_BYPASS: "true" },
            );
            const body = (await res.json()) as TelemetryOverviewResponse;
            expect(body.status).toBe("unconfigured");
            return body.services.find((s) => s.id === id)?.state;
        };

        expect(await stateOf("hop")).toBe("online");
        expect(await stateOf("show-me-way")).toBe("online");
        expect(await stateOf("finchie"), "probed services are not requested directly").toBe(
            "standby",
        );
        expect(requested.every((url) => /^https:\/\/(hop|trip)\.hsin19\.com\//.test(url))).toBe(
            true,
        );

        hop = () => new Response("unavailable", { status: 503 });
        expect(await stateOf("hop")).toBe("down");
        hop = () => {
            throw new TypeError("network error");
        };
        expect(await stateOf("hop")).toBe("down");
        expect(await stateOf("show-me-way"), "one failing service does not affect the others").toBe(
            "online",
        );
    });

    it("fetches JWKS per request, so a request whose client went away cannot strand the others", async () => {
        const { publicJwk, signJwt } = await createSigningFixture();
        let markFirstFetchStarted!: () => void;
        const firstFetchStarted = new Promise<void>((resolve) => {
            markFirstFetchStarted = resolve;
        });
        let jwksFetches = 0;
        const fakeFetch: typeof fetch = async () => {
            jwksFetches += 1;
            if (jwksFetches === 1) {
                markFirstFetchStarted();
                // In workerd, a fetch owned by a request that has ended never settles for anyone else.
                return new Promise<Response>(() => {});
            }
            return Response.json({ keys: [publicJwk] });
        };

        const app = createApp({ fetchImpl: fakeFetch, nowMs: () => FIXED_NOW_MS });
        const accessEnv: WorkerEnv = {
            CF_ACCESS_TEAM_DOMAIN: TEAM_DOMAIN,
            CF_ACCESS_AUD: ACCESS_AUD,
        };
        const nowSeconds = Math.floor(FIXED_NOW_MS / 1000);
        const token = await signJwt({
            iss: `https://${TEAM_DOMAIN}`,
            aud: [ACCESS_AUD],
            email: "owner@example.com",
            exp: nowSeconds + 3600,
        });
        const headers = { "Cf-Access-Jwt-Assertion": token };

        void app.request("https://hsin19.com/api/session", { headers }, accessEnv);
        await firstFetchStarted;
        const second = app.request("https://hsin19.com/api/session", { headers }, accessEnv);

        let timer: ReturnType<typeof setTimeout> | undefined;
        const stranded = new Promise<never>((_, reject) => {
            timer = setTimeout(
                () =>
                    reject(
                        new Error(
                            "The second request awaited the first request's JWKS fetch. Workers drop promises across requests " +
                                "(handle_cross_request_promise_resolution): share cached data between requests, never in-flight I/O.",
                        ),
                    ),
                1_000,
            );
        });
        try {
            expect((await Promise.race([second, stranded])).status).toBe(200);
        } finally {
            clearTimeout(timer);
        }
    });

    it("throttles unknown-kid JWKS refreshes, rejects javascript: links, and returns JSON 429 on KV rate limits", async () => {
        const { publicJwk, signJwt } = await createSigningFixture();
        let nowMs = FIXED_NOW_MS;
        let jwksFetches = 0;

        const fakeFetch: typeof fetch = async () => {
            jwksFetches += 1;
            return Response.json({ keys: [publicJwk] });
        };

        const app = createApp({ fetchImpl: fakeFetch, nowMs: () => nowMs });
        const accessEnv: WorkerEnv = {
            CF_ACCESS_TEAM_DOMAIN: TEAM_DOMAIN,
            CF_ACCESS_AUD: ACCESS_AUD,
        };

        const unknownKidToken = await signJwt(
            {
                iss: `https://${TEAM_DOMAIN}`,
                aud: [ACCESS_AUD],
                email: "owner@example.com",
                exp: Math.floor(nowMs / 1000) + 3600,
            },
            "unknown-kid",
        );

        // First call populates JWKS, cooldown blocks immediate refetch on unknown kid.
        expect(
            (
                await app.request(
                    "https://hsin19.com/api/session",
                    { headers: { "Cf-Access-Jwt-Assertion": unknownKidToken } },
                    accessEnv,
                )
            ).status,
        ).toBe(401);
        expect(
            (
                await app.request(
                    "https://hsin19.com/api/session",
                    { headers: { "Cf-Access-Jwt-Assertion": unknownKidToken } },
                    accessEnv,
                )
            ).status,
        ).toBe(401);
        expect(jwksFetches).toBe(1);

        // After cooldown elapses (>30s), unknown kid triggers one refresh for key rotation.
        nowMs += 31_000;
        expect(
            (
                await app.request(
                    "https://hsin19.com/api/session",
                    { headers: { "Cf-Access-Jwt-Assertion": unknownKidToken } },
                    accessEnv,
                )
            ).status,
        ).toBe(401);
        expect(jwksFetches).toBe(2);

        // Reject unsafe javascript: bookmark links with 400.
        const rateLimitedKv: CloudflareKvBinding = {
            async get() {
                return null;
            },
            async put() {
                throw new Error("KV PUT failed: 429 Too Many Requests");
            },
        };
        const devEnv: WorkerEnv = { DEV_AUTH_BYPASS: "true", ADMIN_KV: rateLimitedKv };

        const xssRes = await app.request(
            "http://localhost/api/workspace/links",
            {
                method: "PUT",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify([
                    {
                        id: "bad",
                        label: "XSS",
                        href: "javascript:alert(1)",
                        createdAt: "2026-12-13T00:00:00Z",
                    },
                ]),
            },
            devEnv,
        );
        expect(xssRes.status).toBe(400);

        // KV rate-limit errors become JSON HTTP 429 instead of plain-text 500.
        const rateRes = await app.request(
            "http://localhost/api/workspace/note",
            {
                method: "PUT",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ content: "hi", updatedAt: "2026-12-13T00:00:00Z" }),
            },
            devEnv,
        );
        expect(rateRes.status).toBe(429);
        expect(rateRes.headers.get("content-type")).toContain("application/json");
    });

    it("degrades gracefully when secrets are unset and persists workspace items via WorkspaceStore and Cloudflare KV adapter", async () => {
        const kv = createFakeCloudflareKv();
        const app = createApp({
            fetchImpl: async () => new Response("ok"),
            nowMs: () => FIXED_NOW_MS,
        });
        const env: WorkerEnv = {
            DEV_AUTH_BYPASS: "true",
            ADMIN_KV: kv,
        };

        const ghRes = await app.request("http://localhost/api/github/overview", {}, env);
        expect(((await ghRes.json()) as GitHubOverviewResponse).status).toBe("unconfigured");

        const telRes = await app.request("http://localhost/api/telemetry/overview", {}, env);
        const tel = (await telRes.json()) as TelemetryOverviewResponse;
        expect(tel.status).toBe("unconfigured");
        expect(tel.services.length).toBeGreaterThan(0);

        const putLinks = await app.request(
            "http://localhost/api/workspace/links",
            {
                method: "PUT",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify([
                    {
                        id: "l1",
                        label: "Grafana",
                        href: "https://grafana.com",
                        createdAt: "2026-12-13T00:00:00Z",
                    },
                ]),
            },
            env,
        );
        expect(putLinks.status).toBe(200);

        const putNote = await app.request(
            "http://localhost/api/workspace/note",
            {
                method: "PUT",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    content: "Check alert rules",
                    updatedAt: "2026-12-13T00:00:00Z",
                }),
            },
            env,
        );
        expect(putNote.status).toBe(200);

        const wsRes = await app.request("http://localhost/api/workspace", {}, env);
        const ws = (await wsRes.json()) as WorkspaceResponse;
        expect(ws.storage).toBe("remote");
        expect(ws.quickLinks).toHaveLength(1);
        expect(ws.note.content).toBe("Check alert rules");

        // Swapping in a non-Cloudflare WorkspaceStore works without touching ADMIN_KV.
        const memoryApp = createApp({
            nowMs: () => FIXED_NOW_MS,
            workspaceStore: createMemoryWorkspaceStore({
                note: { content: "In-memory note", updatedAt: "2026-12-13T00:00:00Z" },
            }),
        });
        const memWsRes = await memoryApp.request(
            "http://localhost/api/workspace",
            {},
            { DEV_AUTH_BYPASS: "true" },
        );
        const memWs = (await memWsRes.json()) as WorkspaceResponse;
        expect(memWs.storage).toBe("remote");
        expect(memWs.note.content).toBe("In-memory note");
    });

    it("queries Loki logs by service and level with escaped LogQL, merges streams newest-first, and counts levels without the level filter", async () => {
        const loki = createLokiFake({
            labels: () =>
                Response.json({
                    status: "success",
                    data: ["postgres", "finchie-backend", "postgres", "name with spaces"],
                }),
            range: () =>
                Response.json({
                    status: "success",
                    data: {
                        resultType: "streams",
                        result: [
                            {
                                stream: {
                                    service_name: "finchie-backend",
                                    detected_level: "error",
                                },
                                values: [
                                    ["1765627170000000000", "db timeout"],
                                    ["1765627110000000000", "db timeout (retry)"],
                                ],
                            },
                            {
                                stream: { service_name: "postgres", detected_level: "warning" },
                                values: [["1765627140000000000", "checkpoints too frequent"]],
                            },
                            {
                                // No detected_level: counted as unknown, so it must also be shown as unknown.
                                stream: { service_name: "postgres", level: "error" },
                                values: [["1765627100000000000", "untagged line"]],
                            },
                        ],
                    },
                }),
            count: () =>
                Response.json({
                    status: "success",
                    data: {
                        result: [
                            { metric: { detected_level: "info" }, value: [1700000000, "30"] },
                            { metric: { detected_level: "error" }, value: [1700000000, "2"] },
                            { metric: { detected_level: "fatal" }, value: [1700000000, "1"] },
                            // Several raw values fold into one level: their counts add up rather than overwrite.
                            { metric: { detected_level: "WARNING" }, value: [1700000000, "4"] },
                            { metric: { detected_level: "warn" }, value: [1700000000, "1"] },
                            { metric: {}, value: [1700000000, "3"] },
                            { metric: { detected_level: "notice" }, value: [1700000000, "2"] },
                        ],
                    },
                }),
        });

        const app = createApp({ fetchImpl: loki.fetchImpl, nowMs: () => FIXED_NOW_MS });
        const unconfigured = await app.request(
            "http://localhost/api/telemetry/logs",
            {},
            { DEV_AUTH_BYPASS: "true" },
        );
        const unconfiguredBody = (await unconfigured.json()) as LogsResponse;
        expect(unconfiguredBody.status).toBe("unconfigured");
        expect(unconfiguredBody.levelCounts).toBeNull();
        expect(loki.calls).toHaveLength(0);

        const search = encodeURIComponent('say "hi" \\ bye');
        const res = await app.request(
            `http://localhost/api/telemetry/logs?service=finchie-backend&level=error,warn&range=6h&q=${search}`,
            {},
            LOKI_ENV,
        );
        expect(res.status).toBe(200);
        expect(res.headers.get("Cache-Control")).toBe("no-store");
        const body = (await res.json()) as LogsResponse;
        expect(body.status).toBe("ok");
        expect(body.message).toBeUndefined();
        expect(loki.calls.every((call) => call.auth === `Basic ${btoa("67890:glc_fake")}`)).toBe(
            true,
        );

        const rangeCall = loki.calls.find((call) => call.route === "range")!;
        expect(rangeCall.path).toBe("/loki/api/v1/query_range");
        expect(rangeCall.params.get("query")).toBe(
            '{service_name="finchie-backend"} |= "say \\"hi\\" \\\\ bye" | detected_level=~"(?i)(error|err|warn|warning)"',
        );
        expect(rangeCall.params.get("direction")).toBe("backward");
        expect(BigInt(rangeCall.params.get("end")!) - BigInt(rangeCall.params.get("start")!)).toBe(
            6n * 3600n * 1_000_000_000n,
        );
        expect(loki.lastQuery("count")).toBe(
            'sum by (detected_level) (count_over_time({service_name="finchie-backend"} |= "say \\"hi\\" \\\\ bye" | keep detected_level [6h]))',
        );

        // A name the API would reject as `service` is never offered back to the dropdown.
        expect(body.services).toEqual(["finchie-backend", "postgres"]);
        expect(body.levelCounts).toEqual([
            { level: "critical", count: 1 },
            { level: "error", count: 2 },
            { level: "warn", count: 5 },
            { level: "info", count: 30 },
            { level: "unknown", count: 5 },
        ]);
        expect(body.entries.map((entry) => [entry.service, entry.level, entry.line])).toEqual([
            ["finchie-backend", "error", "db timeout"],
            ["postgres", "warn", "checkpoints too frequent"],
            ["finchie-backend", "error", "db timeout (retry)"],
            ["postgres", "unknown", "untagged line"],
        ]);
        expect(new Set(body.entries.map((entry) => entry.id)).size).toBe(body.entries.length);

        await app.request("http://localhost/api/telemetry/logs?service=all", {}, LOKI_ENV);
        expect(loki.lastQuery("range")).toBe(
            '{service_name=~".+", service_name!~"integrations/db-o11y"}',
        );
    });

    it("narrows logs to a catalog service, gives Homelab whatever nobody else lists, and hides query statistics unless named", async () => {
        const loki = createLokiFake({
            labels: () =>
                Response.json({
                    status: "success",
                    data: ["finchie-backend", "integrations/db-o11y", "postgres"],
                }),
        });
        const app = createApp({ fetchImpl: loki.fetchImpl, nowMs: () => FIXED_NOW_MS });
        const request = async (params: string) => {
            const res = await app.request(
                `http://localhost/api/telemetry/logs?${params}`,
                {},
                LOKI_ENV,
            );
            return {
                status: res.status,
                hidden: ((await res.json()) as LogsResponse).hidden,
                query: loki.lastQuery("range"),
            };
        };

        const finchie = await request("serviceId=finchie");
        expect(finchie.query).toBe('{service_name=~"finchie-.*"}');
        expect(finchie.hidden).toEqual([]);
        expect((await request("serviceId=finchie&service=finchie-web")).query).toBe(
            '{service_name="finchie-web"}',
        );

        const homelab = await request("serviceId=homelab");
        expect(homelab.query).toMatch(
            /^\{service_name=~"\.\+", service_name!~"integrations\/db-o11y\|.*finchie-\.\*.*\|hop\|.*"\}$/,
        );
        expect(homelab.hidden).toEqual(["integrations/db-o11y"]);

        expect((await request("")).hidden).toEqual(["integrations/db-o11y"]);
        const named = await request("service=integrations/db-o11y");
        expect(named.query).toBe('{service_name="integrations/db-o11y"}');
        expect(named.hidden).toEqual([]);
    });

    it("folds Loki level aliases into level filters so a chip's count matches the lines it returns", async () => {
        const loki = createLokiFake({});
        const app = createApp({ fetchImpl: loki.fetchImpl, nowMs: () => FIXED_NOW_MS });
        const known = "critical|crit|fatal|panic|error|err|warn|warning|info|debug|trace";

        await app.request("http://localhost/api/telemetry/logs?level=critical", {}, LOKI_ENV);
        expect(loki.lastQuery("range")).toBe(
            '{service_name=~".+", service_name!~"integrations/db-o11y"} | detected_level=~"(?i)(critical|crit|fatal|panic)"',
        );

        // `unknown` also has to catch lines without any detected_level, which match as "".
        await app.request("http://localhost/api/telemetry/logs?level=unknown", {}, LOKI_ENV);
        expect(loki.lastQuery("range")).toBe(
            `{service_name=~".+", service_name!~"integrations/db-o11y"} | detected_level!~"(?i)(${known})"`,
        );

        await app.request("http://localhost/api/telemetry/logs?level=warn,unknown", {}, LOKI_ENV);
        expect(loki.lastQuery("range")).toBe(
            `{service_name=~".+", service_name!~"integrations/db-o11y"} | detected_level=~"(?i)(warn|warning)" or detected_level!~"(?i)(${known})"`,
        );

        // Every level selected is no filter at all.
        await app.request(
            "http://localhost/api/telemetry/logs?level=critical,error,warn,info,debug,trace,unknown",
            {},
            LOKI_ENV,
        );
        expect(loki.lastQuery("range")).toBe(
            '{service_name=~".+", service_name!~"integrations/db-o11y"}',
        );

        // Counts never carry the level filter.
        expect(loki.lastQuery("count")).toBe(
            'sum by (detected_level) (count_over_time({service_name=~".+", service_name!~"integrations/db-o11y"} | keep detected_level [1h]))',
        );
    });

    it("keeps a log row's id when newer lines push it down on refresh", async () => {
        const older: [string, string] = ["1765627100000000000", "db timeout"];
        let values: Array<[string, string]> = [older];
        const loki = createLokiFake({
            range: () =>
                Response.json({
                    status: "success",
                    data: {
                        resultType: "streams",
                        result: [
                            { stream: { service_name: "api", detected_level: "error" }, values },
                        ],
                    },
                }),
        });
        const app = createApp({ fetchImpl: loki.fetchImpl, nowMs: () => FIXED_NOW_MS });

        const first = (await (
            await app.request("http://localhost/api/telemetry/logs", {}, LOKI_ENV)
        ).json()) as LogsResponse;
        values = [["1765627170000000000", "db timeout"], older];
        const second = (await (
            await app.request("http://localhost/api/telemetry/logs", {}, LOKI_ENV)
        ).json()) as LogsResponse;

        expect(second.entries).toHaveLength(2);
        expect(second.entries[1]!.id).toBe(first.entries[0]!.id);
        expect(second.entries[0]!.id).not.toBe(first.entries[0]!.id);
    });

    it("still returns lines when the service list or level counts fail, and reports failed lines as an error status", async () => {
        const linesReply = () =>
            Response.json({
                status: "success",
                data: {
                    resultType: "streams",
                    result: [
                        {
                            stream: { service_name: "api", detected_level: "info" },
                            values: [["1765627100000000000", "ok"]],
                        },
                    ],
                },
            });
        const replies: LokiReplies = {
            range: linesReply,
            count: () => new Response("gateway timeout", { status: 504 }),
        };
        const loki = createLokiFake(replies);
        const app = createApp({ fetchImpl: loki.fetchImpl, nowMs: () => FIXED_NOW_MS });
        const get = async (env: WorkerEnv = LOKI_ENV) => {
            const res = await app.request("http://localhost/api/telemetry/logs", {}, env);
            expect(res.status).toBe(200);
            return (await res.json()) as LogsResponse;
        };

        const countsDown = await get();
        expect(countsDown.status).toBe("ok");
        expect(countsDown.entries.map((entry) => entry.line)).toEqual(["ok"]);
        expect(countsDown.levelCounts).toBeNull();
        expect(countsDown.message).toBe(
            "Level counts unavailable: Grafana Loki returned HTTP 504: gateway timeout",
        );

        replies.labels = () => Promise.reject(new TypeError("fetch failed"));
        const bothDown = await get();
        expect(bothDown.status).toBe("ok");
        expect(bothDown.services).toEqual([]);
        expect(bothDown.message).toBe(
            "Service list unavailable: Grafana Loki request failed: TypeError: fetch failed · Level counts unavailable: Grafana Loki returned HTTP 504: gateway timeout",
        );

        replies.range = () =>
            new Response("parse error at line 1, col 20: syntax error", { status: 400 });
        const badQuery = await get();
        expect(badQuery.status).toBe("error");
        expect(badQuery.entries).toEqual([]);
        expect(badQuery.levelCounts).toBeNull();
        expect(badQuery.message).toBe(
            "Grafana Loki returned HTTP 400: parse error at line 1, col 20: syntax error",
        );

        replies.range = () =>
            Response.json({ status: "error", error: "too many outstanding requests" });
        expect((await get()).message).toBe("Grafana Loki error: too many outstanding requests");

        replies.range = () =>
            Promise.reject(
                new DOMException("The operation was aborted due to timeout", "TimeoutError"),
            );
        const timedOut = await get();
        expect(timedOut.status).toBe("error");
        expect(timedOut.message).toContain("Grafana Loki request failed: TimeoutError");

        // btoa rejects non-Latin-1 credentials; that is a misconfiguration to report, not a 500.
        loki.calls.length = 0;
        const badCredentials = await get({ ...LOKI_ENV, GRAFANA_LOKI_USER: "ops\u2603" });
        expect(badCredentials.status).toBe("error");
        expect(loki.calls).toHaveLength(0);
    });

    it("rejects malformed logs filters before they reach LogQL and blanks control characters in search", async () => {
        const loki = createLokiFake({});
        const app = createApp({ fetchImpl: loki.fetchImpl, nowMs: () => FIXED_NOW_MS });

        const tooLong = "x".repeat(LOG_SEARCH_MAX_LENGTH + 1);
        for (const bad of [
            'service=x"} or {a=~".%2B',
            "service=name%20with%20spaces",
            "serviceId=nope",
            "serviceId=show-me-way",
            "level=verbose",
            "range=7d",
            `q=${tooLong}`,
        ]) {
            const rejected = await app.request(
                `http://localhost/api/telemetry/logs?${bad}`,
                {},
                LOKI_ENV,
            );
            expect(rejected.status, bad).toBe(400);
            expect(rejected.headers.get("Cache-Control")).toBe("no-store");
        }
        expect(loki.calls).toHaveLength(0);

        const longest = await app.request(
            `http://localhost/api/telemetry/logs?q=${"x".repeat(LOG_SEARCH_MAX_LENGTH)}`,
            {},
            LOKI_ENV,
        );
        expect(longest.status).toBe(200);

        await app.request(
            `http://localhost/api/telemetry/logs?q=${encodeURIComponent("a\nb\tc")}`,
            {},
            LOKI_ENV,
        );
        expect(loki.lastQuery("range")).toBe(
            '{service_name=~".+", service_name!~"integrations/db-o11y"} |= "a b c"',
        );
    });
});
