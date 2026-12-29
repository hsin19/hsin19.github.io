import type { ServiceItem } from "@hsin19/content";
import {
    AlertTriangle,
    ArrowUpRight,
    CircleDot,
    FolderGit2,
    GitPullRequest,
    Lock,
} from "lucide-react";
import { type ReactNode, useState } from "react";
import type { CheckState, GitHubOverviewResponse } from "../../contracts/admin.ts";
import { GitHubIcon } from "../BrandIcons.tsx";

interface DevelopmentPanelProps {
    overview: GitHubOverviewResponse | null;
    loading: boolean;
    offline: boolean;
    fetchError: string | null;
    /** Show only this service's repository; `null` shows all. */
    selected: ServiceItem | null;
}

function narrowToRepo(overview: GitHubOverviewResponse, repo: string): GitHubOverviewResponse {
    const activeRepos = overview.activeRepos.filter((item) => item.name === repo);
    const inRepo = (item: { repo: string }) => item.repo === repo;
    return {
        ...overview,
        activeRepos,
        totalOpenPrs: activeRepos.reduce((sum, item) => sum + item.openPrCount, 0),
        totalOpenIssues: activeRepos.reduce((sum, item) => sum + item.openIssueCount, 0),
        pullRequests: overview.pullRequests.filter(inRepo),
        issues: overview.issues.filter(inRepo),
        failedRuns: overview.failedRuns.filter(inRepo),
    };
}

function relativeTime(iso: string): string {
    const deltaMs = Date.now() - Date.parse(iso);
    if (!Number.isFinite(deltaMs) || deltaMs < 0) return "just now";
    const minutes = Math.floor(deltaMs / 60_000);
    if (minutes < 1) return "just now";
    if (minutes < 60) return `${minutes}m ago`;
    const hours = Math.floor(minutes / 60);
    if (hours < 24) return `${hours}h ago`;
    const days = Math.floor(hours / 24);
    if (days < 30) return `${days}d ago`;
    return `${Math.floor(days / 30)}mo ago`;
}

function checkDotClass(state: CheckState): string {
    if (state === "success") return "bg-signal";
    if (state === "failure") return "bg-seal";
    if (state === "pending") return "bg-amber-400";
    return "bg-white/25";
}

function checkLabel(state: CheckState): string {
    if (state === "success") return "CI passing";
    if (state === "failure") return "CI failing";
    if (state === "pending") return "CI pending";
    return "No checks";
}

function Stat({
    label,
    value,
    tone = "text-ink",
    children,
}: {
    label: string;
    value: number;
    tone?: string;
    children?: ReactNode;
}) {
    return (
        <div className="border border-white/[0.09] bg-surface p-4">
            <p className="font-mono text-[10px] tracking-[0.14em] text-ink-3 uppercase">{label}</p>
            <div className="mt-2 flex flex-wrap items-baseline gap-2">
                <p className={`font-sans text-2xl font-bold tabular-nums ${tone}`}>{value}</p>
                {children}
            </div>
        </div>
    );
}

export default function DevelopmentPanel({
    overview: fullOverview,
    loading,
    offline,
    fetchError,
    selected,
}: DevelopmentPanelProps) {
    const overview =
        fullOverview && selected ? narrowToRepo(fullOverview, selected.repo) : fullOverview;
    const where = selected ? `in ${selected.repo}` : "across active repositories";
    const [showDependabot, setShowDependabot] = useState(false);

    if (offline) {
        return (
            <section className="border border-white/[0.09] bg-surface p-6">
                <div className="flex items-start gap-3">
                    <GitHubIcon className="mt-0.5 h-5 w-5 shrink-0 text-ink-2" />
                    <div className="space-y-1.5">
                        <h2 className="font-mono text-xs font-medium tracking-[0.16em] text-ink uppercase">
                            GitHub Dev Overview — Local Preview
                        </h2>
                        <p className="max-w-2xl text-xs leading-relaxed text-ink-2">
                            The Worker API is unavailable in this session. Start{" "}
                            <code className="border border-white/10 bg-void px-1.5 py-0.5 font-mono text-[11px] text-ink">
                                pnpm dev
                            </code>{" "}
                            with{" "}
                            <code className="border border-white/10 bg-void px-1.5 py-0.5 font-mono text-[11px] text-ink">
                                apps/web/.dev.vars
                            </code>{" "}
                            or deploy to Cloudflare Workers to load open PRs, issues, and failed CI
                            runs across repositories pushed in the last 6 months.
                        </p>
                    </div>
                </div>
            </section>
        );
    }

    if (loading && !overview) {
        return (
            <section className="border border-white/[0.09] bg-surface p-6 font-mono text-xs text-ink-3">
                Loading GitHub repositories, pull requests, issues, and CI runs...
            </section>
        );
    }

    if (fetchError && !overview) {
        return (
            <section className="border border-seal/40 bg-surface p-6">
                <div className="flex items-start gap-3">
                    <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-seal" />
                    <div className="space-y-1.5">
                        <h2 className="font-mono text-xs font-medium tracking-[0.16em] text-ink uppercase">
                            GitHub Request Failed
                        </h2>
                        <p className="max-w-2xl font-mono text-xs leading-relaxed text-ink-2">
                            {fetchError}
                        </p>
                    </div>
                </div>
            </section>
        );
    }

    if (!overview || overview.status !== "ok") {
        const isError = overview?.status === "error";
        return (
            <div className="space-y-4">
                {fetchError && (
                    <div className="border border-seal/40 bg-surface px-4 py-2.5 font-mono text-xs text-seal">
                        Refresh failed: {fetchError}
                    </div>
                )}
                <section className="border border-white/[0.09] bg-surface p-6">
                    <div className="flex items-start gap-3">
                        <GitHubIcon
                            className={`mt-0.5 h-5 w-5 shrink-0 ${isError ? "text-seal" : "text-amber-400"}`}
                        />
                        <div className="space-y-1.5">
                            <h2 className="font-mono text-xs font-medium tracking-[0.16em] text-ink uppercase">
                                {isError
                                    ? "GitHub Integration Error"
                                    : "GitHub Integration Not Configured"}
                            </h2>
                            <p className="max-w-2xl font-mono text-xs leading-relaxed text-ink-2">
                                {overview?.message ??
                                    "Set GITHUB_TOKEN on the Worker to enable GitHub tracking."}
                            </p>
                        </div>
                    </div>
                </section>
            </div>
        );
    }

    const dependabotCount = overview.pullRequests.filter((pr) => pr.isDependabot).length;
    const visiblePrs = showDependabot
        ? overview.pullRequests
        : overview.pullRequests.filter((pr) => !pr.isDependabot);

    return (
        <div className="space-y-6">
            {fetchError && (
                <div className="border border-seal/40 bg-surface px-4 py-2.5 font-mono text-xs text-seal">
                    Refresh failed: {fetchError} (showing last loaded snapshot)
                </div>
            )}
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                <Stat label="Active Repos (6m)" value={overview.activeRepos.length} />
                <Stat
                    label="Failed CI (7d)"
                    value={overview.failedRuns.length}
                    tone={overview.failedRuns.length > 0 ? "text-seal" : "text-signal"}
                />
                <Stat label="Open PRs" value={overview.totalOpenPrs}>
                    <span className="font-mono text-[10px] text-ink-3">
                        {overview.totalOpenPrs > overview.pullRequests.length &&
                            `top ${overview.pullRequests.length}: `}
                        {overview.pullRequests.length - dependabotCount} human · {dependabotCount}{" "}
                        bot
                    </span>
                </Stat>
                <Stat label="Open Issues" value={overview.totalOpenIssues} />
            </div>
            {/* grid-cols-1 is minmax(0, 1fr): without it the mobile column grows to the longest title and truncate never applies. */}
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
                <div className="space-y-6 lg:col-span-7">
                    <section className="border border-white/[0.09] bg-surface">
                        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.08] px-4 py-3">
                            <div className="flex items-center gap-2">
                                <AlertTriangle
                                    className={`h-3.5 w-3.5 ${overview.failedRuns.length > 0 ? "text-seal" : "text-signal"}`}
                                />
                                <h2 className="font-mono text-xs font-medium tracking-[0.16em] text-ink uppercase">
                                    Failed CI Runs (7d)
                                </h2>
                            </div>
                            <span className="font-mono text-[11px] text-ink-3">
                                {overview.failedRuns.length} failed
                            </span>
                        </div>

                        {overview.ciScanWarning && (
                            <p className="border-b border-amber-400/30 bg-void/60 px-4 py-2 font-mono text-[11px] text-amber-300">
                                {overview.ciScanWarning}
                            </p>
                        )}

                        {overview.failedRuns.length === 0 ? (
                            <p
                                className={`p-5 font-mono text-xs ${overview.ciScanWarning ? "text-ink-3" : "text-signal/90"}`}
                            >
                                {overview.ciScanWarning
                                    ? "No failed runs recorded from the repositories that responded."
                                    : "All scanned workflows green over the last 7 days."}
                            </p>
                        ) : (
                            <ul className="divide-y divide-white/[0.07]">
                                {overview.failedRuns.map((run) => (
                                    <li key={run.id}>
                                        <a
                                            href={run.url}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            className="group flex items-start justify-between gap-3 px-4 py-3 transition-colors hover:bg-surface-hover"
                                        >
                                            <div className="min-w-0 space-y-1">
                                                <div className="flex flex-wrap items-center gap-2 font-mono text-[11px]">
                                                    <span className="text-seal">{run.repo}</span>
                                                    <span className="text-white/20">/</span>
                                                    <span className="text-ink-2">
                                                        {run.workflowName}
                                                    </span>
                                                    <span
                                                        className="max-w-full truncate border border-white/10 bg-void px-1.5 py-0.5 text-[10px] text-ink-3"
                                                        title={run.branch}
                                                    >
                                                        {run.branch}
                                                    </span>
                                                </div>
                                                <p className="truncate text-sm text-ink">
                                                    {run.title}
                                                </p>
                                            </div>
                                            <div className="flex shrink-0 items-center gap-2 font-mono text-[11px] text-ink-3">
                                                <span>{relativeTime(run.updatedAt)}</span>
                                                <ArrowUpRight className="h-3.5 w-3.5 transition-colors group-hover:text-signal" />
                                            </div>
                                        </a>
                                    </li>
                                ))}
                            </ul>
                        )}
                    </section>

                    <section className="border border-white/[0.09] bg-surface">
                        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.08] px-4 py-3">
                            <div className="flex items-center gap-2">
                                <GitPullRequest className="h-3.5 w-3.5 text-signal" />
                                <h2 className="font-mono text-xs font-medium tracking-[0.16em] text-ink uppercase">
                                    Open Pull Requests
                                </h2>
                            </div>
                            {dependabotCount > 0 && (
                                <button
                                    type="button"
                                    aria-pressed={showDependabot}
                                    onClick={() => setShowDependabot((prev) => !prev)}
                                    className="border border-white/12 bg-void px-2.5 py-1 font-mono text-[10px] tracking-[0.1em] text-ink-2 uppercase transition-colors hover:border-white/30 hover:text-ink"
                                >
                                    {showDependabot
                                        ? `Hide Dependabot (${dependabotCount})`
                                        : `Show Dependabot (${dependabotCount})`}
                                </button>
                            )}
                        </div>

                        {visiblePrs.length === 0 ? (
                            <p className="p-5 font-mono text-xs text-ink-3">
                                {overview.pullRequests.length > 0
                                    ? `No human pull requests open (${dependabotCount} Dependabot PRs hidden).`
                                    : `No open pull requests ${where}.`}
                            </p>
                        ) : (
                            <ul className="divide-y divide-white/[0.07]">
                                {visiblePrs.map((pr) => (
                                    <li key={pr.id}>
                                        <a
                                            href={pr.url}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            className="group flex items-start justify-between gap-3 px-4 py-3 transition-colors hover:bg-surface-hover"
                                        >
                                            <div className="min-w-0 space-y-1">
                                                <div className="flex flex-wrap items-center gap-2 font-mono text-[11px]">
                                                    <span
                                                        className={`h-2 w-2 rounded-full ${checkDotClass(pr.checkState)}`}
                                                        title={checkLabel(pr.checkState)}
                                                        aria-hidden="true"
                                                    />
                                                    <span className="sr-only">
                                                        {checkLabel(pr.checkState)}
                                                    </span>
                                                    <span className="text-ink-2">
                                                        {pr.repo}#{pr.number}
                                                    </span>
                                                    {pr.isDraft && (
                                                        <span className="border border-white/10 px-1.5 py-0.5 text-[9px] text-ink-3 uppercase">
                                                            Draft
                                                        </span>
                                                    )}
                                                    {pr.isDependabot && (
                                                        <span className="border border-white/10 px-1.5 py-0.5 text-[9px] text-ink-3 uppercase">
                                                            Dependabot
                                                        </span>
                                                    )}
                                                    <span className="text-ink-3">@{pr.author}</span>
                                                </div>
                                                <p className="truncate text-sm text-ink">
                                                    {pr.title}
                                                </p>
                                            </div>
                                            <div className="flex shrink-0 items-center gap-2 font-mono text-[11px] text-ink-3">
                                                <span>{relativeTime(pr.updatedAt)}</span>
                                                <ArrowUpRight className="h-3.5 w-3.5 transition-colors group-hover:text-signal" />
                                            </div>
                                        </a>
                                    </li>
                                ))}
                            </ul>
                        )}
                    </section>
                </div>

                <div className="space-y-6 lg:col-span-5">
                    <section className="border border-white/[0.09] bg-surface">
                        <div className="flex items-center justify-between border-b border-white/[0.08] px-4 py-3">
                            <div className="flex items-center gap-2">
                                <CircleDot className="h-3.5 w-3.5 text-signal" />
                                <h2 className="font-mono text-xs font-medium tracking-[0.16em] text-ink uppercase">
                                    Open Issues
                                </h2>
                            </div>
                            <span className="font-mono text-[11px] text-ink-3">
                                {overview.totalOpenIssues > overview.issues.length
                                    ? `showing ${overview.issues.length} of ${overview.totalOpenIssues}`
                                    : `${overview.issues.length} open`}
                            </span>
                        </div>

                        {overview.issues.length === 0 ? (
                            <p className="p-5 font-mono text-xs text-ink-3">
                                No open issues {where}.
                            </p>
                        ) : (
                            <ul className="divide-y divide-white/[0.07]">
                                {overview.issues.map((issue) => (
                                    <li key={issue.id}>
                                        <a
                                            href={issue.url}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            className="group flex items-start justify-between gap-3 px-4 py-3 transition-colors hover:bg-surface-hover"
                                        >
                                            <div className="min-w-0 space-y-1.5">
                                                <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] text-ink-3">
                                                    <span className="text-ink-2">
                                                        {issue.repo}#{issue.number}
                                                    </span>
                                                    {issue.labels.map((label) => (
                                                        <span
                                                            key={label}
                                                            className="border border-white/10 bg-void px-1.5 py-0.5 text-[9px] text-ink-3"
                                                        >
                                                            {label}
                                                        </span>
                                                    ))}
                                                </div>
                                                <p className="truncate text-sm text-ink">
                                                    {issue.title}
                                                </p>
                                            </div>
                                            <div className="flex shrink-0 items-center gap-2 font-mono text-[11px] text-ink-3">
                                                <span>{relativeTime(issue.updatedAt)}</span>
                                                <ArrowUpRight className="h-3.5 w-3.5 transition-colors group-hover:text-signal" />
                                            </div>
                                        </a>
                                    </li>
                                ))}
                            </ul>
                        )}
                    </section>

                    <section className="border border-white/[0.09] bg-surface">
                        <div className="flex items-center justify-between border-b border-white/[0.08] px-4 py-3">
                            <div className="flex items-center gap-2">
                                <FolderGit2 className="h-3.5 w-3.5 text-ink-2" />
                                <h2 className="font-mono text-xs font-medium tracking-[0.16em] text-ink uppercase">
                                    Active Repos ({overview.windowDays}d)
                                </h2>
                            </div>
                            <span className="font-mono text-[11px] text-ink-3">
                                {overview.activeRepos.length}{" "}
                                {overview.activeRepos.length === 1 ? "repo" : "repos"}
                            </span>
                        </div>

                        {overview.activeRepos.length === 0 ? (
                            <p className="p-5 font-mono text-xs text-ink-3">
                                No non-archived repositories pushed in the last{" "}
                                {overview.windowDays} days.
                            </p>
                        ) : (
                            <ul className="divide-y divide-white/[0.07]">
                                {overview.activeRepos.map((repo) => (
                                    <li key={repo.name}>
                                        <a
                                            href={repo.url}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            className="group flex items-center justify-between gap-3 px-4 py-2.5 transition-colors hover:bg-surface-hover"
                                        >
                                            <span className="flex min-w-0 items-center gap-2 text-sm text-ink">
                                                {repo.isPrivate && (
                                                    <Lock
                                                        className="h-3 w-3 shrink-0 text-ink-3"
                                                        aria-hidden="true"
                                                    />
                                                )}
                                                <span className="truncate font-mono text-xs">
                                                    {repo.name}
                                                </span>
                                            </span>
                                            <span className="flex shrink-0 items-center gap-3 font-mono text-[10px] text-ink-3">
                                                {repo.openPrCount > 0 && (
                                                    <span className="text-signal">
                                                        {repo.openPrCount} PR
                                                    </span>
                                                )}
                                                {repo.openIssueCount > 0 && (
                                                    <span>{repo.openIssueCount} ISS</span>
                                                )}
                                                <span>{relativeTime(repo.pushedAt)}</span>
                                            </span>
                                        </a>
                                    </li>
                                ))}
                            </ul>
                        )}
                    </section>
                </div>
            </div>
        </div>
    );
}
