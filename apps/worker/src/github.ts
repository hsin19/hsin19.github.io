import type {
    CheckState,
    GitHubActiveRepo,
    GitHubFailedRun,
    GitHubIssue,
    GitHubOverviewResponse,
    GitHubPullRequest,
} from "./contracts.ts";
import type { WorkerEnv } from "./env.ts";

const ACTIVE_WINDOW_DAYS = 180;
const CI_LOOKBACK_DAYS = 7;
const MAX_REPOS_FOR_CI_SCAN = 20;
const GITHUB_FETCH_TIMEOUT_MS = 10_000;
const GITHUB_USER_AGENT = "hsin19-admin";

const ACTIVE_REPOS_QUERY = `
query ActiveRepos($owner: String!) {
  user(login: $owner) {
    repositories(
      first: 100
      ownerAffiliations: OWNER
      isArchived: false
      orderBy: { field: PUSHED_AT, direction: DESC }
    ) {
      nodes {
        name
        url
        isPrivate
        pushedAt
        pullRequests(states: OPEN, first: 25, orderBy: { field: UPDATED_AT, direction: DESC }) {
          totalCount
          nodes {
            id
            number
            title
            url
            isDraft
            updatedAt
            author {
              login
            }
            commits(last: 1) {
              nodes {
                commit {
                  statusCheckRollup {
                    state
                  }
                }
              }
            }
          }
        }
        issues(states: OPEN, first: 25, orderBy: { field: UPDATED_AT, direction: DESC }) {
          totalCount
          nodes {
            id
            number
            title
            url
            updatedAt
            comments {
              totalCount
            }
            labels(first: 5) {
              nodes {
                name
              }
            }
          }
        }
      }
    }
  }
}
`;

/** GitHub's answer is not checked on arrival, so everything the code can do without is marked as possibly missing. */
interface GraphQlConnection<T> {
    totalCount?: number;
    nodes?: Array<T | null> | null;
}

interface GraphQlPrNode {
    id: string;
    number: number;
    title: string;
    url: string;
    isDraft: boolean;
    updatedAt: string;
    author: { login?: string } | null;
    commits?: GraphQlConnection<{
        commit?: {
            statusCheckRollup?: { state?: string } | null;
        };
    }> | null;
}

interface GraphQlIssueNode {
    id: string;
    number: number;
    title: string;
    url: string;
    updatedAt: string;
    comments?: { totalCount?: number } | null;
    labels?: GraphQlConnection<{ name: string }> | null;
}

interface GraphQlRepoNode {
    name: string;
    url: string;
    isPrivate: boolean;
    pushedAt: string | null;
    pullRequests?: GraphQlConnection<GraphQlPrNode> | null;
    issues?: GraphQlConnection<GraphQlIssueNode> | null;
}

interface GraphQlResponse {
    data?: {
        user?: {
            repositories?: {
                nodes?: Array<GraphQlRepoNode | null>;
            };
        } | null;
    };
    errors?: Array<{ message: string }>;
}

interface ActionsRunsResponse {
    workflow_runs?: Array<{
        id: number;
        name?: string | null;
        display_title?: string | null;
        head_branch?: string | null;
        event?: string | null;
        html_url?: string;
        updated_at?: string;
        conclusion?: string | null;
    }>;
}

function mapCheckState(raw: string | undefined): CheckState {
    switch (raw) {
        case "SUCCESS":
            return "success";
        case "FAILURE":
        case "ERROR":
            return "failure";
        case "PENDING":
        case "EXPECTED":
            return "pending";
        default:
            return "neutral";
    }
}

function isDependabotAuthor(login: string): boolean {
    const normalized = login.toLowerCase();
    return (
        normalized === "dependabot" ||
        normalized === "dependabot[bot]" ||
        normalized === "app/dependabot"
    );
}

function formatUtcDate(ms: number): string {
    return new Date(ms).toISOString().slice(0, 10);
}

function emptyOverview(
    owner: string,
    fetchedAt: string,
    status: "unconfigured" | "error",
    message: string,
): GitHubOverviewResponse {
    return {
        status,
        owner,
        windowDays: ACTIVE_WINDOW_DAYS,
        fetchedAt,
        message,
        activeRepos: [],
        totalOpenPrs: 0,
        totalOpenIssues: 0,
        pullRequests: [],
        issues: [],
        failedRuns: [],
    };
}

export async function fetchGitHubOverview(
    env: WorkerEnv,
    options?: { fetchImpl?: typeof fetch; nowMs?: number },
): Promise<GitHubOverviewResponse> {
    const nowMs = options?.nowMs ?? Date.now();
    const fetchedAt = new Date(nowMs).toISOString();
    const owner = env.GITHUB_OWNER?.trim() || "hsin19";
    const token = env.GITHUB_TOKEN?.trim();

    if (!token) {
        return emptyOverview(
            owner,
            fetchedAt,
            "unconfigured",
            "Set GITHUB_TOKEN (read-only fine-grained PAT) via `pnpm --filter @hsin19/web exec cf workers secrets update GITHUB_TOKEN --worker hsin19 --type secret_text`.",
        );
    }

    const fetchImpl = options?.fetchImpl ?? fetch;
    const headers: Record<string, string> = {
        Authorization: `Bearer ${token}`,
        Accept: "application/vnd.github+json",
        "User-Agent": GITHUB_USER_AGENT,
        "X-GitHub-Api-Version": "2022-11-28",
    };

    let graphBody: GraphQlResponse;
    try {
        const res = await fetchImpl("https://api.github.com/graphql", {
            method: "POST",
            headers: { ...headers, "Content-Type": "application/json" },
            body: JSON.stringify({ query: ACTIVE_REPOS_QUERY, variables: { owner } }),
            signal: AbortSignal.timeout(GITHUB_FETCH_TIMEOUT_MS),
        });
        if (!res.ok) {
            return emptyOverview(
                owner,
                fetchedAt,
                "error",
                `GitHub GraphQL returned HTTP ${res.status}`,
            );
        }
        graphBody = await res.json();
    } catch (error) {
        return emptyOverview(owner, fetchedAt, "error", `GitHub request failed: ${String(error)}`);
    }

    if (graphBody.errors && graphBody.errors.length > 0) {
        const detail = graphBody.errors.map((err) => err.message).join("; ");
        return emptyOverview(owner, fetchedAt, "error", `GitHub GraphQL error: ${detail}`);
    }

    const cutoffMs = nowMs - ACTIVE_WINDOW_DAYS * 86_400_000;
    const rawNodes = graphBody.data?.user?.repositories?.nodes ?? [];
    const recentRepos = rawNodes.filter((repo): repo is GraphQlRepoNode => {
        if (!repo || !repo.pushedAt) return false;
        const pushedMs = Date.parse(repo.pushedAt);
        return Number.isFinite(pushedMs) && pushedMs >= cutoffMs;
    });

    const activeRepos: GitHubActiveRepo[] = [];
    const pullRequests: GitHubPullRequest[] = [];
    const issues: GitHubIssue[] = [];
    let totalOpenPrs = 0;
    let totalOpenIssues = 0;

    for (const repo of recentRepos) {
        const repoPrs = (repo.pullRequests?.nodes ?? []).filter(
            (pr): pr is GraphQlPrNode => pr !== null,
        );
        const repoIssues = (repo.issues?.nodes ?? []).filter(
            (issue): issue is GraphQlIssueNode => issue !== null,
        );
        const openPrCount = repo.pullRequests?.totalCount ?? repoPrs.length;
        const openIssueCount = repo.issues?.totalCount ?? repoIssues.length;
        totalOpenPrs += openPrCount;
        totalOpenIssues += openIssueCount;

        activeRepos.push({
            name: repo.name,
            url: repo.url,
            isPrivate: repo.isPrivate,
            pushedAt: repo.pushedAt ?? fetchedAt,
            openPrCount,
            openIssueCount,
        });

        for (const pr of repoPrs) {
            const author = pr.author?.login ?? "unknown";
            const rollupState = pr.commits?.nodes?.[0]?.commit?.statusCheckRollup?.state;
            pullRequests.push({
                id: pr.id,
                number: pr.number,
                repo: repo.name,
                title: pr.title,
                url: pr.url,
                author,
                isDraft: pr.isDraft,
                isDependabot: isDependabotAuthor(author),
                checkState: mapCheckState(rollupState),
                updatedAt: pr.updatedAt,
            });
        }

        for (const issue of repoIssues) {
            const labels = (issue.labels?.nodes ?? [])
                .filter(
                    (label): label is { name: string } =>
                        label !== null && typeof label.name === "string",
                )
                .map((label) => label.name);
            issues.push({
                id: issue.id,
                number: issue.number,
                repo: repo.name,
                title: issue.title,
                url: issue.url,
                labels,
                comments: issue.comments?.totalCount ?? 0,
                updatedAt: issue.updatedAt,
            });
        }
    }

    const ciSinceDate = formatUtcDate(nowMs - CI_LOOKBACK_DAYS * 86_400_000);
    const reposToScan = recentRepos.slice(0, MAX_REPOS_FOR_CI_SCAN);
    const ciResults = await Promise.allSettled(
        reposToScan.map(async (repo) => {
            const url = `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo.name)}/actions/runs?status=failure&per_page=5&created=%3E%3D${ciSinceDate}`;
            const res = await fetchImpl(url, {
                headers,
                signal: AbortSignal.timeout(GITHUB_FETCH_TIMEOUT_MS),
            });
            if (!res.ok) {
                throw new Error(`HTTP ${res.status}`);
            }
            const body: ActionsRunsResponse = await res.json();
            const runs = body.workflow_runs ?? [];
            return runs
                .filter((run) => run.conclusion === "failure" && run.html_url)
                .map<GitHubFailedRun>((run) => ({
                    id: run.id,
                    repo: repo.name,
                    workflowName: run.name || "Workflow",
                    branch: run.head_branch || "—",
                    event: run.event || "push",
                    title: run.display_title || run.name || "Failed run",
                    url: run.html_url ?? repo.url,
                    updatedAt: run.updated_at ?? fetchedAt,
                }));
        }),
    );

    const failedRuns: GitHubFailedRun[] = [];
    let failedCiScans = 0;
    for (const result of ciResults) {
        if (result.status === "fulfilled") {
            failedRuns.push(...result.value);
        } else {
            failedCiScans += 1;
        }
    }

    const ciScanWarning =
        failedCiScans > 0
            ? `Actions scan failed for ${failedCiScans} of ${reposToScan.length} repositories (check PAT Actions: Read permission or rate limits).`
            : undefined;

    pullRequests.sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));
    issues.sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));
    failedRuns.sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));

    return {
        status: "ok",
        owner,
        windowDays: ACTIVE_WINDOW_DAYS,
        fetchedAt,
        ...(ciScanWarning ? { ciScanWarning } : {}),
        activeRepos,
        totalOpenPrs,
        totalOpenIssues,
        pullRequests,
        issues,
        failedRuns,
    };
}
