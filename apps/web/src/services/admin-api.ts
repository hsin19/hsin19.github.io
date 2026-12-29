import type {
    GitHubOverviewResponse,
    LogsQuery,
    LogsResponse,
    MetricsResponse,
    QuickLink,
    ScratchpadNote,
    SessionResponse,
    TelemetryOverviewResponse,
    WorkspaceResponse,
} from "../contracts/admin.ts";

export type SessionProbeResult =
    | { kind: "authenticated"; session: SessionResponse }
    | { kind: "unauthenticated"; reason: string }
    | { kind: "offline" };

export type ApiResult<T> =
    | { kind: "ok"; data: T }
    | { kind: "unauthenticated"; reason: string }
    | { kind: "error"; message: string };

export type SaveResult = { ok: true } | { ok: false; unauthenticated?: boolean; error: string };

function isJsonResponse(response: Response): boolean {
    const contentType = response.headers.get("content-type") ?? "";
    return contentType.toLowerCase().includes("application/json");
}

async function readErrorMessage(response: Response, fallback: string): Promise<string> {
    if (isJsonResponse(response)) {
        try {
            const body = (await response.json()) as { error?: string };
            if (body.error) return body.error;
        } catch {
            // Fall through to status-based fallback.
        }
    }
    return fallback;
}

async function fetchApiJson<T>(
    url: string,
    options?: { noStore?: boolean; cache?: RequestCache },
): Promise<ApiResult<T>> {
    try {
        const response = await fetch(url, {
            credentials: "same-origin",
            redirect: "manual",
            cache: options?.cache ?? (options?.noStore ? "no-store" : "default"),
            headers: { Accept: "application/json" },
        });

        if (
            response.type === "opaqueredirect" ||
            (response.status >= 300 && response.status < 400)
        ) {
            return { kind: "unauthenticated", reason: "Cloudflare Access session expired" };
        }
        if (response.status === 401 || response.status === 403) {
            const reason = await readErrorMessage(response, "Authentication required");
            return { kind: "unauthenticated", reason };
        }
        if (!response.ok) {
            const message = await readErrorMessage(
                response,
                `Request failed (HTTP ${response.status})`,
            );
            return { kind: "error", message };
        }
        if (!isJsonResponse(response)) {
            return { kind: "error", message: "Unexpected non-JSON response from API" };
        }
        const data = (await response.json()) as T;
        return { kind: "ok", data };
    } catch {
        return { kind: "error", message: "Network request failed" };
    }
}

export async function fetchSession(): Promise<SessionProbeResult> {
    try {
        // Avoid transparently following Cloudflare Access HTML login redirects on XHR.
        const response = await fetch("/api/session", {
            credentials: "same-origin",
            redirect: "manual",
            cache: "no-store",
            headers: { Accept: "application/json" },
        });

        if (
            response.type === "opaqueredirect" ||
            (response.status >= 300 && response.status < 400)
        ) {
            return { kind: "unauthenticated", reason: "Cloudflare Access sign-in required" };
        }

        if (response.status === 401 || response.status === 403) {
            const reason = await readErrorMessage(response, "Authentication required");
            return { kind: "unauthenticated", reason };
        }

        if (response.ok && isJsonResponse(response)) {
            const session = (await response.json()) as SessionResponse;
            return { kind: "authenticated", session };
        }

        // Static preview servers return SPA HTML (text/html) for unknown /api/* routes.
        return { kind: "offline" };
    } catch {
        return { kind: "offline" };
    }
}

export function fetchGitHubOverview(
    forceRefresh = false,
): Promise<ApiResult<GitHubOverviewResponse>> {
    const url = forceRefresh ? "/api/github/overview?refresh=1" : "/api/github/overview";
    return fetchApiJson<GitHubOverviewResponse>(url, { noStore: forceRefresh });
}

export function fetchTelemetryOverview(): Promise<ApiResult<TelemetryOverviewResponse>> {
    return fetchApiJson<TelemetryOverviewResponse>("/api/telemetry/overview", { noStore: true });
}

/** `force` skips the browser cache and replaces what it holds. */
export function fetchMetrics(force: boolean): Promise<ApiResult<MetricsResponse>> {
    return fetchApiJson<MetricsResponse>("/api/telemetry/metrics", {
        cache: force ? "reload" : "default",
    });
}

export function fetchLogs(filter: LogsQuery): Promise<ApiResult<LogsResponse>> {
    const params = new URLSearchParams({ range: filter.range });
    if (filter.serviceId) params.set("serviceId", filter.serviceId);
    if (filter.service) params.set("service", filter.service);
    if (filter.levels.length > 0) params.set("level", filter.levels.join(","));
    if (filter.search.trim()) params.set("q", filter.search.trim());
    return fetchApiJson<LogsResponse>(`/api/telemetry/logs?${params.toString()}`, {
        noStore: true,
    });
}

export function fetchRemoteWorkspace(): Promise<ApiResult<WorkspaceResponse>> {
    return fetchApiJson<WorkspaceResponse>("/api/workspace", { noStore: true });
}

async function putWorkspace(
    url: string,
    payload: unknown,
    options?: { keepalive?: boolean },
): Promise<SaveResult> {
    try {
        const response = await fetch(url, {
            method: "PUT",
            credentials: "same-origin",
            redirect: "manual",
            keepalive: options?.keepalive,
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload),
        });
        if (
            response.type === "opaqueredirect" ||
            (response.status >= 300 && response.status < 400) ||
            response.status === 401 ||
            response.status === 403
        ) {
            return {
                ok: false,
                unauthenticated: true,
                error: "Session expired — sign in again to save",
            };
        }
        if (response.status === 429) {
            return { ok: false, error: "Rate limited (HTTP 429) — retry shortly" };
        }
        if (!response.ok) {
            const error = await readErrorMessage(response, `Save failed (HTTP ${response.status})`);
            return { ok: false, error };
        }
        return { ok: true };
    } catch {
        return { ok: false, error: "Network error — changes not saved remotely" };
    }
}

export function saveRemoteLinks(
    links: QuickLink[],
    options?: { keepalive?: boolean },
): Promise<SaveResult> {
    return putWorkspace("/api/workspace/links", links, options);
}

export function saveRemoteNote(
    note: ScratchpadNote,
    options?: { keepalive?: boolean },
): Promise<SaveResult> {
    return putWorkspace("/api/workspace/note", note, options);
}

export const adminApi = {
    fetchSession,
    fetchGitHubOverview,
    fetchTelemetryOverview,
    fetchMetrics,
    fetchLogs,
    fetchRemoteWorkspace,
    saveRemoteLinks,
    saveRemoteNote,
};
export type AdminApi = typeof adminApi;
