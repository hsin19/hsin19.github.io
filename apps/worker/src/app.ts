import type { Stats } from "@hsin19/content";
import { Hono } from "hono";
import { type VerifiedIdentity, verifyAccessRequest } from "./auth.ts";
import type { SessionResponse } from "./contracts.ts";
import type { WorkerEnv } from "./env.ts";
import { fetchGitHubOverview } from "./github.ts";
import { fetchLogs, parseLogsQuery } from "./logs.ts";
import { fetchMetrics } from "./metrics.ts";
import { fetchStats } from "./stats.ts";
import { fetchTelemetryOverview } from "./telemetry.ts";

const GITHUB_CACHE_TTL_SECONDS = 60;
const METRICS_CACHE_TTL_SECONDS = 60;
const STATS_CACHE_TTL_SECONDS = 300;
/** Short, but not zero: anyone can ask, and Grafana should not get every one of those requests while it is failing. */
const INCOMPLETE_STATS_CACHE_TTL_SECONDS = 60;
const STATS_BROWSER_CACHE_TTL_SECONDS = 60;

interface AppVariables {
    identity: VerifiedIdentity;
}

export interface CacheLike {
    match(request: Request): Promise<Response | undefined>;
    put(request: Request, response: Response): Promise<void>;
}

export interface CreateAppOptions {
    fetchImpl?: typeof fetch;
    nowMs?: () => number;
    cache?: CacheLike;
}

function getDefaultCache(): CacheLike | null {
    if (typeof caches === "undefined") return null;
    const storage = caches as unknown as { default?: CacheLike };
    return storage.default ?? null;
}

function scheduleBackground(
    c: { executionCtx?: { waitUntil(promise: Promise<unknown>): void } },
    work: Promise<unknown>,
): void {
    const safe = work.catch(() => {});
    try {
        c.executionCtx?.waitUntil(safe);
    } catch {
        // Hono throws when accessing executionCtx outside a Cloudflare Worker runtime (e.g. Vitest).
    }
}

export function createApp(options?: CreateAppOptions) {
    const app = new Hono<{ Bindings: WorkerEnv; Variables: AppVariables }>();
    const nowMs = options?.nowMs ?? (() => Date.now());

    // Ensure every unhandled API exception still returns JSON so clients can parse error details.
    app.onError((_error, c) => {
        return c.json({ error: "Internal server error" }, 500, { "Cache-Control": "no-store" });
    });

    // Public liveness probe outside /api/* so Cloudflare Access can gate 100% of /api/* cleanly.
    app.get("/healthz", (c) => {
        return c.json({ ok: true, service: "hsin19" }, 200, { "Cache-Control": "no-store" });
    });

    // For the visitors of the home page, so it is outside /api/* like /healthz.
    app.get("/stats.json", async (c) => {
        const edgeCache = options?.cache ?? getDefaultCache();
        const cacheKey = new Request("https://cache.internal/stats.json");
        // Also for a hit, whose own header won't do: there Cloudflare puts in the zone's time for browsers, four hours.
        const headers = { "Cache-Control": `public, max-age=${STATS_BROWSER_CACHE_TTL_SECONDS}` };
        const hit = await edgeCache?.match(cacheKey).catch(() => undefined);
        if (hit) return c.json(await hit.json<Stats>(), 200, headers);

        const { stats, complete } = await fetchStats(c.env, {
            fetchImpl: options?.fetchImpl,
            nowMs: nowMs(),
        });
        const maxAge = complete ? STATS_CACHE_TTL_SECONDS : INCOMPLETE_STATS_CACHE_TTL_SECONDS;
        if (edgeCache) {
            const kept = c.json(stats, 200, { "Cache-Control": `public, s-maxage=${maxAge}` });
            scheduleBackground(c, edgeCache.put(cacheKey, kept));
        }
        return c.json(stats, 200, headers);
    });

    // Every /api/* route requires a verified Cloudflare Access JWT.
    app.use("/api/*", async (c, next) => {
        const result = await verifyAccessRequest(c.req.raw, c.env, {
            fetchImpl: options?.fetchImpl,
            nowSeconds: Math.floor(nowMs() / 1000),
        });
        if (!result.ok) {
            return c.json({ error: result.reason }, 401, { "Cache-Control": "no-store" });
        }
        c.set("identity", result.identity);
        await next();
    });

    // Where the sign-in button leads. Cloudflare Access stops whoever is not signed in on the way, and sends them on to here afterwards.
    app.get("/api/login", (c) => {
        c.header("Cache-Control", "no-store");
        return c.redirect("/admin");
    });

    app.get("/api/session", (c) => {
        const identity = c.get("identity");
        const body: SessionResponse = {
            email: identity.email,
            authMode: identity.authMode,
        };
        return c.json(body, 200, { "Cache-Control": "no-store" });
    });

    app.get("/api/github/overview", async (c) => {
        const forceRefresh = c.req.query("refresh") === "1";
        const edgeCache = options?.cache ?? getDefaultCache();
        const owner = c.env.GITHUB_OWNER?.trim() || "hsin19";
        const cacheKey = new Request(
            `https://cache.internal/api/github/overview?owner=${encodeURIComponent(owner)}`,
        );

        if (!forceRefresh && edgeCache) {
            try {
                const hit = await edgeCache.match(cacheKey);
                if (hit) {
                    const headers = new Headers(hit.headers);
                    headers.set("Cache-Control", `private, max-age=${GITHUB_CACHE_TTL_SECONDS}`);
                    return new Response(hit.body, { status: hit.status, headers });
                }
            } catch {
                // Treat cache read failures as cache misses so the endpoint still succeeds.
            }
        }

        const data = await fetchGitHubOverview(c.env, {
            fetchImpl: options?.fetchImpl,
            nowMs: nowMs(),
        });
        const payload = JSON.stringify(data);

        if (data.status === "ok" && edgeCache) {
            // Cloudflare Cache API refuses responses marked `private`; store as `public, s-maxage`
            // internally while returning `private` (or `no-store` on forced refresh) to the browser.
            const cacheable = new Response(payload, {
                status: 200,
                headers: {
                    "Content-Type": "application/json; charset=utf-8",
                    "Cache-Control": `public, s-maxage=${GITHUB_CACHE_TTL_SECONDS}`,
                },
            });
            scheduleBackground(c, edgeCache.put(cacheKey, cacheable));
        }

        const browserCacheControl =
            data.status === "ok" && !forceRefresh
                ? `private, max-age=${GITHUB_CACHE_TTL_SECONDS}`
                : "no-store";

        return new Response(payload, {
            status: 200,
            headers: {
                "Content-Type": "application/json; charset=utf-8",
                "Cache-Control": browserCacheControl,
            },
        });
    });

    app.get("/api/telemetry/overview", async (c) => {
        const data = await fetchTelemetryOverview(c.env, { fetchImpl: options?.fetchImpl });
        return c.json(data, 200, { "Cache-Control": "no-store" });
    });

    app.get("/api/telemetry/metrics", async (c) => {
        const data = await fetchMetrics(c.env, {
            fetchImpl: options?.fetchImpl,
            nowMs: nowMs(),
        });
        // Browser cache only: it spares a dozen Grafana queries each time the Metrics tab is reopened.
        const cacheControl =
            data.status === "ok" ? `private, max-age=${METRICS_CACHE_TTL_SECONDS}` : "no-store";
        return c.json(data, 200, { "Cache-Control": cacheControl });
    });

    app.get("/api/telemetry/logs", async (c) => {
        const parsed = parseLogsQuery({
            serviceId: c.req.query("serviceId"),
            service: c.req.query("service"),
            level: c.req.query("level"),
            range: c.req.query("range"),
            q: c.req.query("q"),
        });
        if (!parsed.ok) {
            return c.json({ error: parsed.error }, 400, { "Cache-Control": "no-store" });
        }
        const data = await fetchLogs(c.env, parsed.query, {
            fetchImpl: options?.fetchImpl,
            nowMs: nowMs(),
        });
        return c.json(data, 200, { "Cache-Control": "no-store" });
    });

    app.all("/api/*", (c) => c.json({ error: "Not found" }, 404, { "Cache-Control": "no-store" }));

    return app;
}
