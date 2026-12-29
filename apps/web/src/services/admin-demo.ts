import { ownsLogs, services } from "@hsin19/content";
import {
    LOG_ENTRY_LIMIT,
    LOG_LEVELS,
    type LogEntry,
    type LogLevel,
    type LogRange,
    type MetricPoint,
    type QuickLink,
    type ScratchpadNote,
    type TelemetryServiceState,
} from "../contracts/admin.ts";
import type { AdminApi, ApiResult } from "./admin-api.ts";
import type { AdminStore } from "./admin-store.ts";

// What /demo shows: the admin page over made-up data, for looking at its design without signing in. Anyone can open it,
// so nothing here may come from the real services. It covers the states that are rare in real data on purpose.

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

/** Long enough to see the loading states. */
const REPLY_MS = 250;

/** Everything is dated back from here, so a refresh doesn't move it. */
const openedAt = Date.now();
const ago = (ms: number) => new Date(openedAt - ms).toISOString();
const now = () => new Date().toISOString();

const wait = () => new Promise<void>((resolve) => void setTimeout(resolve, REPLY_MS));

async function reply<T>(data: T): Promise<ApiResult<T>> {
    await wait();
    return { kind: "ok", data };
}

const STATES: { state: TelemetryServiceState; label: string }[] = [
    { state: "online", label: "ONLINE" },
    { state: "degraded", label: "DEGRADED" },
    { state: "down", label: "DOWN" },
    { state: "no-data", label: "NO DATA" },
];

/** Points that end at `openedAt`, swinging around `middle`. */
function wave(count: number, step: number, middle: number, swing: number): MetricPoint[] {
    return Array.from({ length: count }, (_, index) => ({
        at: ago((count - 1 - index) * step),
        value: Math.max(0, middle + swing * Math.sin(index * 0.7) * Math.cos(index * 0.23)),
    }));
}

/** Points that end at `last`, for a gauge whose card shows `last`. */
function climb(count: number, step: number, first: number, last: number): MetricPoint[] {
    return Array.from({ length: count }, (_, index) => ({
        at: ago((count - 1 - index) * step),
        value: first + ((last - first) * index) / (count - 1),
    }));
}

const sum = (points: MetricPoint[]) => points.reduce((total, point) => total + point.value, 0);

const cpu = wave(49, HOUR / 2, 34, 22);
const requests = wave(24, HOUR, 1_900, 1_600);
const agentCost = wave(7, DAY, 1.4, 1.1);
const jobs = wave(7, DAY, 160, 90);

const LONG_TITLE =
    "refactor: split the message pipeline into stages so that a slow consumer no longer holds back the delivery of everything queued behind it";

const pullRequest = (number: number, repo: string, title: string) => ({
    id: `pr-${number}`,
    number,
    repo,
    title,
    url: `https://example.com/${repo}/pull/${number}`,
    author: "octocat",
    isDraft: false,
    isDependabot: false,
    checkState: "success" as const,
    updatedAt: ago(number * 20 * MINUTE),
});

const issue = (number: number, repo: string, title: string, labels: string[]) => ({
    id: `issue-${number}`,
    number,
    repo,
    title,
    url: `https://example.com/${repo}/issues/${number}`,
    labels,
    comments: number % 5,
    updatedAt: ago(number * 5 * HOUR),
});

const failedRun = (id: number, repo: string, branch: string, title: string) => ({
    id,
    repo,
    workflowName: "Check",
    branch,
    event: "pull_request",
    title,
    url: `https://example.com/${repo}/actions/runs/${id}`,
    updatedAt: ago(id * 9 * HOUR),
});

const activeRepo = (name: string, index: number, openPrCount: number, openIssueCount: number) => ({
    name,
    url: `https://example.com/${name}`,
    isPrivate: index % 3 === 0,
    pushedAt: ago((index + 1) * 11 * HOUR),
    openPrCount,
    openIssueCount,
});

const LOG_SAMPLES: { service: string; level: LogLevel; line: string }[] = [
    {
        service: "teams-gateway",
        level: "info",
        line: "Delivered message to 3 subscribers in 48 ms",
    },
    { service: "finchie-backend", level: "info", line: "job=import-statement status=ok rows=42" },
    { service: "hop", level: "debug", line: "Cache hit for short link /demo" },
    {
        service: "finchie-backend",
        level: "warn",
        line: "Exchange rate is 26 hours old, using the last known value",
    },
    { service: "cloudflared", level: "info", line: "Registered tunnel connection connIndex=2" },
    {
        service: "teams-gateway",
        level: "error",
        line: [
            "Push to subscriber failed after 5 attempts",
            "System.TimeoutException: The operation has timed out.",
            "   at Gateway.Push.Sender.SendAsync(Message message)",
            "   at Gateway.Push.Dispatcher.RunAsync(CancellationToken token)",
        ].join("\n"),
    },
    { service: "scout", level: "trace", line: "span=plan-reply duration=812ms" },
    { service: "scout", level: "info", line: "Answered in thread, cost=$0.04" },
    {
        service: "cloudflared",
        level: "unknown",
        line: JSON.stringify({
            request: "sample",
            path: "/a/very/long/path/that/has/no/spaces/to/break/at".repeat(4),
        }),
    },
    { service: "work-digest", level: "debug", line: "Nothing new since the last run" },
    { service: "finchie-backend", level: "critical", line: "Backup volume is out of space" },
];

/** Newest first, and further apart the older they are, so that every time range has some and a longer one has more. */
const LOG_ENTRIES: LogEntry[] = Array.from({ length: 330 }, (_, index) => {
    const sample = LOG_SAMPLES[index % LOG_SAMPLES.length] as (typeof LOG_SAMPLES)[number];
    return { id: `demo-${index}`, timestamp: ago(index * 8_000 + index ** 2 * 750), ...sample };
});

const RANGE_MS: Record<LogRange, number> = {
    "15m": 15 * MINUTE,
    "1h": HOUR,
    "6h": 6 * HOUR,
    "24h": DAY,
};

let quickLinks: QuickLink[] = [
    ["Dashboards", "https://example.com/dashboards", "Infra"],
    ["A bookmark whose name is much longer than the tile it has to fit in", "https://example.com"],
    ["Reading list", "https://example.com/reading", "Personal"],
].map(([label = "", href = "", group], index) => ({
    id: `demo-${index}`,
    label,
    href,
    group,
    createdAt: ago(DAY),
}));

let note: ScratchpadNote = {
    content:
        "// Sample note\n- Type anything: it is gone after a reload\n- Check the backup volume\n",
    updatedAt: ago(3 * HOUR),
};

const api: AdminApi = {
    fetchSession: async () => {
        await wait();
        return {
            kind: "authenticated",
            session: {
                email: "demo@example.com",
                authMode: "cloudflare-access",
                integrations: { github: true, grafana: true, workspace: true },
                checkedAt: now(),
            },
        };
    },

    fetchGitHubOverview: () =>
        reply({
            status: "ok",
            owner: "octocat",
            windowDays: 180,
            fetchedAt: now(),
            ciScanWarning: "1 of 5 repositories did not respond, so its failed runs are missing.",
            activeRepos: [
                activeRepo("teams-gateway", 0, 2, 1),
                activeRepo("finchie", 1, 2, 2),
                activeRepo("hop", 2, 1, 0),
                activeRepo("homelab", 3, 1, 1),
                activeRepo("show-me-way", 4, 0, 0),
            ],
            totalOpenPrs: 6,
            totalOpenIssues: 4,
            pullRequests: [
                pullRequest(3, "teams-gateway", LONG_TITLE),
                {
                    ...pullRequest(12, "finchie", "feat: import statements from a second bank"),
                    isDraft: true,
                    checkState: "pending",
                },
                {
                    ...pullRequest(31, "hop", "fix: expire links at the end of the day"),
                    checkState: "failure",
                },
                {
                    ...pullRequest(58, "homelab", "docs: how to restore a backup"),
                    checkState: "neutral",
                },
                {
                    ...pullRequest(64, "finchie", "chore(deps): bump the non-major group"),
                    author: "dependabot[bot]",
                    isDependabot: true,
                },
                {
                    ...pullRequest(77, "teams-gateway", "chore(deps): bump the test group"),
                    author: "dependabot[bot]",
                    isDependabot: true,
                    checkState: "failure",
                },
            ],
            issues: [
                issue(7, "finchie", "Totals are off by one day around midnight", ["bug"]),
                issue(15, "homelab", "Alert before the disk is full", ["enhancement", "ops"]),
                issue(21, "teams-gateway", LONG_TITLE, [
                    "enhancement",
                    "performance",
                    "help wanted",
                ]),
                issue(40, "finchie", "Dark mode for charts", []),
            ],
            failedRuns: [
                failedRun(1, "hop", "fix/expire-links", "fix: expire links at the end of the day"),
                failedRun(
                    4,
                    "teams-gateway",
                    "dependabot/nuget/a-branch-name-that-does-not-fit-on-one-line",
                    LONG_TITLE,
                ),
            ],
        }),

    fetchTelemetryOverview: () =>
        reply({
            status: "ok",
            fetchedAt: now(),
            services: services.map(({ id, name, note: about, href, scope }, index) => ({
                id,
                name,
                note: about,
                href,
                scope,
                ...(STATES[index % STATES.length] as (typeof STATES)[number]),
            })),
        }),

    fetchMetrics: () =>
        reply({
            status: "ok",
            fetchedAt: now(),
            cards: [
                {
                    id: "memory",
                    serviceId: "homelab",
                    label: "Memory",
                    unit: "percent",
                    value: 87,
                    detail: "Alerts above 90%",
                    tone: "warn",
                    trend: { kind: "line", window: "24h", points: climb(49, HOUR / 2, 61, 87) },
                },
                {
                    id: "disk",
                    serviceId: "homelab",
                    label: "Disk",
                    unit: "percent",
                    value: 94,
                    detail: "Alerts above 90%",
                    tone: "critical",
                    trend: { kind: "line", window: "7d", points: climb(29, 6 * HOUR, 72, 94) },
                },
                {
                    id: "cpu",
                    serviceId: "homelab",
                    label: "CPU",
                    unit: "percent",
                    value: cpu.at(-1)?.value ?? null,
                    detail: "Up 41 days",
                    tone: "normal",
                    trend: { kind: "line", window: "24h", points: cpu },
                },
                {
                    id: "backup",
                    serviceId: "homelab",
                    label: "Last backup",
                    unit: "hours-ago",
                    value: 9,
                    detail: "Finchie 9h · Teams Gateway 3h",
                    tone: "normal",
                },
                {
                    id: "tunnel",
                    serviceId: "homelab",
                    label: "Requests",
                    unit: "count",
                    value: sum(requests),
                    detail: "via tunnel · 12 errors",
                    tone: "normal",
                    trend: { kind: "bars", window: "24h", points: requests },
                },
                {
                    id: "scout-cost",
                    serviceId: "scout",
                    label: "Agent cost",
                    unit: "usd",
                    value: sum(agentCost),
                    detail: `chat $${(sum(agentCost) * 0.7).toFixed(2)} · digest $${(sum(agentCost) * 0.3).toFixed(2)}`,
                    tone: "normal",
                    trend: { kind: "bars", window: "7d", points: agentCost },
                },
                {
                    id: "teams-messages",
                    serviceId: "teams-gateway",
                    label: "Messages",
                    unit: "count",
                    value: null,
                    detail: "",
                    tone: "normal",
                    trend: { kind: "bars", window: "7d", points: [] },
                },
                {
                    id: "finchie-jobs",
                    serviceId: "finchie",
                    label: "Jobs",
                    unit: "count",
                    value: sum(jobs),
                    detail: "3 failed attempts",
                    tone: "warn",
                    trend: { kind: "bars", window: "7d", points: jobs },
                },
            ],
        }),

    fetchLogs: ({ serviceId, service, levels, range, search }) => {
        const inRange = LOG_ENTRIES.filter(
            ({ timestamp }) => Date.parse(timestamp) >= openedAt - RANGE_MS[range],
        );
        const owner = services.find(({ id }) => id === serviceId);
        const matching = inRange.filter(
            (entry) =>
                (service ? entry.service === service : !owner || ownsLogs(owner, entry.service)) &&
                entry.line.toLowerCase().includes(search.trim().toLowerCase()),
        );
        return reply({
            status: "ok",
            fetchedAt: now(),
            range,
            limit: LOG_ENTRY_LIMIT,
            services: [...new Set(inRange.map((entry) => entry.service))].sort((a, b) =>
                a.localeCompare(b),
            ),
            hidden: [],
            levelCounts: LOG_LEVELS.map((level) => ({
                level,
                count: matching.filter((entry) => entry.level === level).length,
            })).filter(({ count }) => count > 0),
            entries: matching
                .filter(({ level }) => levels.length === 0 || levels.includes(level))
                .slice(0, LOG_ENTRY_LIMIT),
        });
    },

    fetchRemoteWorkspace: () => reply({ storage: "remote", quickLinks, note }),
    saveRemoteLinks: async (links) => {
        await wait();
        quickLinks = links;
        return { ok: true };
    },
    saveRemoteNote: async (updated) => {
        await wait();
        note = updated;
        return { ok: true };
    },
};

/** Keeps nothing: the real store shares its browser storage with /admin, and there it can hold the only copy. */
const store: AdminStore = {
    mode: "local",
    load: () =>
        Promise.resolve({
            mode: "local",
            quickLinks: [],
            note: { content: "", updatedAt: "" },
        }),
    saveQuickLinks: () => Promise.resolve(),
    saveNote: () => Promise.resolve(),
};

export const adminDemo = { api, store };
