import type { ServiceItem } from "@hsin19/content";
import type { CheckState, GitHubOverviewResponse } from "@hsin19/worker/contracts";
import { ArrowUpRight, CircleDot, FolderGit2, GitPullRequest, Lock } from "lucide-react";
import { type ReactNode, useState } from "react";
import { GLASS, Notice, Panel, PILL } from "./Panel.tsx";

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
    if (state === "failure") return "bg-red-400";
    if (state === "pending") return "bg-amber-400";
    return "bg-white/35";
}

function checkLabel(state: CheckState): string {
    if (state === "success") return "CI passing";
    if (state === "failure") return "CI failing";
    if (state === "pending") return "CI pending";
    return "No checks";
}

function Stat({ label, value, children }: { label: string; value: number; children?: ReactNode }) {
    return (
        <div className={`p-3.5 sm:p-4 ${GLASS.plain}`}>
            <p className="text-[13px] text-white/75 sm:text-sm">{label}</p>
            <div className="mt-1.5 flex flex-wrap items-baseline gap-x-2">
                <p className="text-3xl font-semibold tracking-tight text-white">{value}</p>
                {children}
            </div>
        </div>
    );
}

function Code({ children }: { children: string }) {
    return (
        <code className="rounded-md bg-white/10 px-1.5 py-0.5 font-mono text-xs text-white">
            {children}
        </code>
    );
}

function Tag({ children }: { children: string }) {
    return (
        <span className="rounded-full bg-white/10 px-2 py-0.5 text-[11px] text-white/70">
            {children}
        </span>
    );
}

function Count({ children }: { children: string }) {
    return <span className="text-xs text-white/55">{children}</span>;
}

function Empty({ children }: { children: ReactNode }) {
    return <p className="p-5 text-sm text-white/60">{children}</p>;
}

interface RowProps {
    url: string;
    title: string;
    at: string;
    /** The line above the title. */
    children: ReactNode;
}

/** One pull request or issue. */
function Row({ url, title, at, children }: RowProps) {
    return (
        <li>
            <a
                href={url}
                target="_blank"
                rel="noopener noreferrer"
                className="group flex items-start justify-between gap-3 px-4 py-3 transition-colors hover:bg-white/[0.06] sm:px-5"
            >
                <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-white/70">
                        {children}
                    </div>
                    <p className="truncate text-sm text-white">{title}</p>
                </div>
                <div className="flex shrink-0 items-center gap-2 text-xs text-white/55">
                    <span>{relativeTime(at)}</span>
                    <ArrowUpRight className="h-3.5 w-3.5 transition-colors group-hover:text-aether" />
                </div>
            </a>
        </li>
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
            <Notice title="GitHub Dev Overview — Local Preview">
                The Worker API is unavailable in this session. Start <Code>pnpm dev</Code> with{" "}
                <Code>apps/web/.dev.vars</Code> or deploy to Cloudflare Workers to load open PRs and
                issues across repositories pushed in the last 6 months.
            </Notice>
        );
    }

    if (loading && !overview) {
        return <Notice>Loading GitHub repositories, pull requests, and issues...</Notice>;
    }

    if (fetchError && !overview) {
        return (
            <Notice title="GitHub Request Failed" failed>
                {fetchError}
            </Notice>
        );
    }

    if (!overview || overview.status !== "ok") {
        const isError = overview?.status === "error";
        return (
            <div className="space-y-4">
                {fetchError && <Notice failed>Refresh failed: {fetchError}</Notice>}
                <Notice
                    title={
                        isError ? "GitHub Integration Error" : "GitHub Integration Not Configured"
                    }
                    failed={isError}
                >
                    {overview?.message ??
                        "Set GITHUB_TOKEN on the Worker to enable GitHub tracking."}
                </Notice>
            </div>
        );
    }

    const dependabotCount = overview.pullRequests.filter((pr) => pr.isDependabot).length;
    const visiblePrs = showDependabot
        ? overview.pullRequests
        : overview.pullRequests.filter((pr) => !pr.isDependabot);

    return (
        <div className="space-y-4">
            {fetchError && (
                <Notice failed>Refresh failed: {fetchError} (showing last loaded snapshot)</Notice>
            )}
            <div className="grid grid-cols-3 gap-2 sm:gap-3">
                <Stat label="Active repos" value={overview.activeRepos.length} />
                <Stat label="Open PRs" value={overview.totalOpenPrs}>
                    <span className="text-[11px] text-white/60 sm:text-xs">
                        {overview.totalOpenPrs > overview.pullRequests.length &&
                            `top ${overview.pullRequests.length}: `}
                        {overview.pullRequests.length - dependabotCount} human · {dependabotCount}{" "}
                        bot
                    </span>
                </Stat>
                <Stat label="Open issues" value={overview.totalOpenIssues} />
            </div>
            {/* grid-cols-1 is minmax(0, 1fr): without it the mobile column grows to the longest title and truncate never applies. */}
            <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-12">
                <div className="lg:col-span-7">
                    <Panel
                        id="pull-requests"
                        title="Open Pull Requests"
                        icon={GitPullRequest}
                        aside={
                            dependabotCount > 0 && (
                                <button
                                    type="button"
                                    aria-pressed={showDependabot}
                                    onClick={() => setShowDependabot((prev) => !prev)}
                                    className={PILL}
                                >
                                    {showDependabot
                                        ? `Hide Dependabot (${dependabotCount})`
                                        : `Show Dependabot (${dependabotCount})`}
                                </button>
                            )
                        }
                    >
                        {visiblePrs.length === 0 ? (
                            <Empty>
                                {overview.pullRequests.length > 0
                                    ? `No human pull requests open (${dependabotCount} Dependabot PRs hidden).`
                                    : `No open pull requests ${where}.`}
                            </Empty>
                        ) : (
                            <ul className="divide-y divide-white/[0.08]">
                                {visiblePrs.map((pr) => (
                                    <Row
                                        key={pr.id}
                                        url={pr.url}
                                        at={pr.updatedAt}
                                        title={pr.title}
                                    >
                                        <span
                                            className={`h-2 w-2 rounded-full ${checkDotClass(pr.checkState)}`}
                                            title={checkLabel(pr.checkState)}
                                            aria-hidden="true"
                                        />
                                        <span className="sr-only">{checkLabel(pr.checkState)}</span>
                                        <span>
                                            {pr.repo}#{pr.number}
                                        </span>
                                        {pr.isDraft && <Tag>Draft</Tag>}
                                        {pr.isDependabot && <Tag>Dependabot</Tag>}
                                        <span className="text-white/50">@{pr.author}</span>
                                    </Row>
                                ))}
                            </ul>
                        )}
                    </Panel>
                </div>

                <div className="space-y-4 lg:col-span-5">
                    <Panel
                        id="issues"
                        title="Open Issues"
                        icon={CircleDot}
                        aside={
                            <Count>
                                {overview.totalOpenIssues > overview.issues.length
                                    ? `showing ${overview.issues.length} of ${overview.totalOpenIssues}`
                                    : `${overview.issues.length} open`}
                            </Count>
                        }
                    >
                        {overview.issues.length === 0 ? (
                            <Empty>No open issues {where}.</Empty>
                        ) : (
                            <ul className="divide-y divide-white/[0.08]">
                                {overview.issues.map((issue) => (
                                    <Row
                                        key={issue.id}
                                        url={issue.url}
                                        at={issue.updatedAt}
                                        title={issue.title}
                                    >
                                        <span>
                                            {issue.repo}#{issue.number}
                                        </span>
                                        {issue.labels.map((label) => (
                                            <Tag key={label}>{label}</Tag>
                                        ))}
                                    </Row>
                                ))}
                            </ul>
                        )}
                    </Panel>

                    <Panel
                        id="repos"
                        title="Active Repos"
                        icon={FolderGit2}
                        aside={<Count>{`last ${overview.windowDays} days`}</Count>}
                    >
                        {overview.activeRepos.length === 0 ? (
                            <Empty>
                                No non-archived repositories pushed in the last{" "}
                                {overview.windowDays} days.
                            </Empty>
                        ) : (
                            <ul className="divide-y divide-white/[0.08]">
                                {overview.activeRepos.map((repo) => (
                                    <li key={repo.name}>
                                        <a
                                            href={repo.url}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            className="flex items-center justify-between gap-3 px-4 py-2.5 transition-colors hover:bg-white/[0.06] sm:px-5"
                                        >
                                            <span className="flex min-w-0 items-center gap-2 text-sm text-white">
                                                <span className="truncate">{repo.name}</span>
                                                {repo.isPrivate && (
                                                    <Lock
                                                        className="h-3 w-3 shrink-0 text-white/45"
                                                        aria-hidden="true"
                                                    />
                                                )}
                                            </span>
                                            <span className="flex shrink-0 items-center gap-3 text-xs text-white/55">
                                                {repo.openPrCount > 0 && (
                                                    <span className="text-white/90">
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
                    </Panel>
                </div>
            </div>
        </div>
    );
}
