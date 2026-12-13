import {
    beforeEach,
    describe,
    expect,
    it,
} from "vitest";
import type { CloudflareKvBinding } from "../apps/worker/src/adapters/cloudflare-kv.ts";
import {
    type CacheLike,
    createApp,
} from "../apps/worker/src/app.ts";
import { clearJwksCache } from "../apps/worker/src/auth.ts";
import type {
    GitHubOverviewResponse,
    SessionResponse,
    TelemetryOverviewResponse,
    WorkspaceResponse,
} from "../apps/worker/src/contracts.ts";
import type { WorkerEnv } from "../apps/worker/src/env.ts";
import { createMemoryWorkspaceStore } from "../apps/worker/src/workspace.ts";

const TEAM_DOMAIN = "example-team.cloudflareaccess.com";
const ACCESS_AUD = "test-aud-tag-123";
const FIXED_NOW_MS = Date.parse("2026-12-13T12:00:00.000Z");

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
    const publicJwk = (await crypto.subtle.exportKey("jwk", pair.publicKey)) as JsonWebKey & { kid?: string; };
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

function createMemoryCache(options?: { failPut?: boolean; }): CacheLike & { storedHeaders: Map<string, string>; } {
    const entries = new Map<string, { body: string; status: number; headers: [string, string][]; }>();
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

beforeEach(() => {
    clearJwksCache();
});

describe("worker control-room API", () => {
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

        const fakeFetch: typeof fetch = async input => {
            const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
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
        const okRes = await app.request("https://hsin19.com/api/session", {
            headers: { "Cf-Access-Jwt-Assertion": validToken },
        }, env);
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
        const wrongAudRes = await app.request("https://hsin19.com/api/session", {
            headers: { "Cf-Access-Jwt-Assertion": wrongAudToken },
        }, env);
        expect(wrongAudRes.status).toBe(401);

        const expiredToken = await signJwt({
            iss: `https://${TEAM_DOMAIN}`,
            aud: [ACCESS_AUD],
            email: "owner@example.com",
            exp: nowSeconds - 300,
        });
        const expiredRes = await app.request("https://hsin19.com/api/session", {
            headers: { "Cf-Access-Jwt-Assertion": expiredToken },
        }, env);
        expect(expiredRes.status).toBe(401);

        // Tampering with the payload breaks RS256 verification.
        const [hdr, , sig] = validToken.split(".");
        const tamperedPayload = encodeJsonSegment({
            iss: `https://${TEAM_DOMAIN}`,
            aud: [ACCESS_AUD],
            email: "attacker@example.com",
            exp: nowSeconds + 3600,
        });
        const tamperedRes = await app.request("https://hsin19.com/api/session", {
            headers: { "Cf-Access-Jwt-Assertion": `${hdr}.${tamperedPayload}.${sig}` },
        }, env);
        expect(tamperedRes.status).toBe(401);
    });

    it("filters GitHub repositories to 6 months, uses totalCount, handles missing branches, and caches via public s-maxage", async () => {
        let graphqlCalls = 0;
        const fakeFetch: typeof fetch = async input => {
            const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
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
                                                        nodes: [{ commit: { statusCheckRollup: { state: "SUCCESS" } } }],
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
                                                        nodes: [{ commit: { statusCheckRollup: { state: "FAILURE" } } }],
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
        expect(body.activeRepos.map(r => r.name)).toEqual(["finchie"]);
        expect(body.activeRepos[0]?.openPrCount).toBe(30);
        expect(body.activeRepos[0]?.openIssueCount).toBe(28);
        expect(body.totalOpenPrs).toBe(30);
        expect(body.totalOpenIssues).toBe(28);
        expect(body.pullRequests.find(p => p.id === "pr-bot")?.isDependabot).toBe(true);
        expect(body.failedRuns[0]?.branch).toBe("—");
        expect(graphqlCalls).toBe(1);

        // Allow microtask queue for background cache.put to settle.
        await Promise.resolve();
        expect(cache.storedHeaders.get("https://cache.internal/api/github/overview?owner=hsin19")).toBe("public, s-maxage=60");

        // Second request serves from cache without hitting GitHub again.
        const cachedRes = await app.request("http://localhost/api/github/overview", {}, env);
        expect(cachedRes.status).toBe(200);
        expect(cachedRes.headers.get("Cache-Control")).toBe("private, max-age=60");
        expect(graphqlCalls).toBe(1);

        // ?refresh=1 bypasses cache and responds with no-store so browsers don't cache forced refreshes.
        const refreshedRes = await app.request("http://localhost/api/github/overview?refresh=1", {}, env);
        expect(refreshedRes.status).toBe(200);
        expect(refreshedRes.headers.get("Cache-Control")).toBe("no-store");
        expect(graphqlCalls).toBe(2);

        // Cache put failures must never turn the endpoint into a 500.
        const failingCacheApp = createApp({
            fetchImpl: fakeFetch,
            nowMs: () => FIXED_NOW_MS,
            cache: createMemoryCache({ failPut: true }),
        });
        const resilientRes = await failingCacheApp.request("http://localhost/api/github/overview", {}, env);
        expect(resilientRes.status).toBe(200);
    });

    it("derives Prometheus telemetry probe jobs from services.json, aggregates multi-series as degraded, and rejects Prometheus error payloads", async () => {
        let capturedQuery = "";
        let returnErrorPayload = false;
        const fakeFetch: typeof fetch = async input => {
            const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
            capturedQuery = decodeURIComponent(new URL(url).searchParams.get("query") ?? "");
            if (returnErrorPayload) {
                return Response.json({ status: "error", error: "bad_data: parse error" });
            }
            return Response.json({
                status: "success",
                data: {
                    result: [
                        { metric: { job: "finchie-health", instance: "a" }, value: [1700000000, "1"] },
                        { metric: { job: "finchie-health", instance: "b" }, value: [1700000000, "0"] },
                        { metric: { job: "teams-gateway-health" }, value: [1700000000, "0"] },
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
        expect(capturedQuery).toBe('probe_success{job=~"finchie-health|teams-gateway-health"}');

        const body = (await res.json()) as TelemetryOverviewResponse;
        expect(body.status).toBe("ok");
        expect(body.services.find(s => s.id === "finchie")?.state).toBe("degraded");
        expect(body.services.find(s => s.id === "teams-gateway")?.state).toBe("down");

        returnErrorPayload = true;
        const errRes = await app.request("http://localhost/api/telemetry/overview", {}, env);
        const errBody = (await errRes.json()) as TelemetryOverviewResponse;
        expect(errBody.status).toBe("error");
        expect(errBody.message).toContain("bad_data");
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

        const unknownKidToken = await signJwt({
            iss: `https://${TEAM_DOMAIN}`,
            aud: [ACCESS_AUD],
            email: "owner@example.com",
            exp: Math.floor(nowMs / 1000) + 3600,
        }, "unknown-kid");

        // First call populates JWKS, cooldown blocks immediate refetch on unknown kid.
        expect((await app.request("https://hsin19.com/api/session", { headers: { "Cf-Access-Jwt-Assertion": unknownKidToken } }, accessEnv)).status).toBe(401);
        expect((await app.request("https://hsin19.com/api/session", { headers: { "Cf-Access-Jwt-Assertion": unknownKidToken } }, accessEnv)).status).toBe(401);
        expect(jwksFetches).toBe(1);

        // After cooldown elapses (>30s), unknown kid triggers one refresh for key rotation.
        nowMs += 31_000;
        expect((await app.request("https://hsin19.com/api/session", { headers: { "Cf-Access-Jwt-Assertion": unknownKidToken } }, accessEnv)).status).toBe(401);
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
        const devEnv: WorkerEnv = { DEV_AUTH_BYPASS: "true", DASHBOARD_KV: rateLimitedKv };

        const xssRes = await app.request("http://localhost/api/workspace/links", {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify([
                { id: "bad", label: "XSS", href: "javascript:alert(1)", createdAt: "2026-12-13T00:00:00Z" },
            ]),
        }, devEnv);
        expect(xssRes.status).toBe(400);

        // KV rate-limit errors become JSON HTTP 429 instead of plain-text 500.
        const rateRes = await app.request("http://localhost/api/workspace/note", {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ content: "hi", updatedAt: "2026-12-13T00:00:00Z" }),
        }, devEnv);
        expect(rateRes.status).toBe(429);
        expect(rateRes.headers.get("content-type")).toContain("application/json");
    });

    it("degrades gracefully when secrets are unset and persists workspace items via WorkspaceStore and Cloudflare KV adapter", async () => {
        const kv = createFakeCloudflareKv();
        const app = createApp({ nowMs: () => FIXED_NOW_MS });
        const env: WorkerEnv = {
            DEV_AUTH_BYPASS: "true",
            DASHBOARD_KV: kv,
        };

        const ghRes = await app.request("http://localhost/api/github/overview", {}, env);
        expect(((await ghRes.json()) as GitHubOverviewResponse).status).toBe("unconfigured");

        const telRes = await app.request("http://localhost/api/telemetry/overview", {}, env);
        const tel = (await telRes.json()) as TelemetryOverviewResponse;
        expect(tel.status).toBe("unconfigured");
        expect(tel.services.length).toBeGreaterThan(0);

        const putLinks = await app.request("http://localhost/api/workspace/links", {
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
        }, env);
        expect(putLinks.status).toBe(200);

        const putNote = await app.request("http://localhost/api/workspace/note", {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ content: "Check alert rules", updatedAt: "2026-12-13T00:00:00Z" }),
        }, env);
        expect(putNote.status).toBe(200);

        const wsRes = await app.request("http://localhost/api/workspace", {}, env);
        const ws = (await wsRes.json()) as WorkspaceResponse;
        expect(ws.storage).toBe("remote");
        expect(ws.quickLinks).toHaveLength(1);
        expect(ws.note.content).toBe("Check alert rules");

        // Swapping in a non-Cloudflare WorkspaceStore works without touching DASHBOARD_KV.
        const memoryApp = createApp({
            nowMs: () => FIXED_NOW_MS,
            workspaceStore: createMemoryWorkspaceStore({
                note: { content: "In-memory note", updatedAt: "2026-12-13T00:00:00Z" },
            }),
        });
        const memWsRes = await memoryApp.request("http://localhost/api/workspace", {}, { DEV_AUTH_BYPASS: "true" });
        const memWs = (await memWsRes.json()) as WorkspaceResponse;
        expect(memWs.storage).toBe("remote");
        expect(memWs.note.content).toBe("In-memory note");
    });
});
