import type {
    CheckState,
    GitHubActiveRepo,
    GitHubIssue,
    GitHubOverviewResponse,
    GitHubPullRequest,
} from "./contracts.ts";
import type { WorkerEnv } from "./env.ts";

const ACTIVE_WINDOW_DAYS = 180;
const GITHUB_FETCH_TIMEOUT_MS = 10_000;
const GITHUB_USER_AGENT = "hsin19-admin";
const UPDATES_WINDOW_DAYS = 30;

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

function emptyOverview(status: "unconfigured" | "error", message: string): GitHubOverviewResponse {
    return {
        status,
        windowDays: ACTIVE_WINDOW_DAYS,
        message,
        activeRepos: [],
        totalOpenPrs: 0,
        totalOpenIssues: 0,
        pullRequests: [],
        issues: [],
    };
}

function askGitHub(
    token: string,
    fetchImpl: typeof fetch,
    query: string,
    variables: Record<string, string>,
): Promise<Response> {
    return fetchImpl("https://api.github.com/graphql", {
        method: "POST",
        headers: {
            Authorization: `Bearer ${token}`,
            Accept: "application/vnd.github+json",
            "Content-Type": "application/json",
            "User-Agent": GITHUB_USER_AGENT,
        },
        body: JSON.stringify({ query, variables }),
        signal: AbortSignal.timeout(GITHUB_FETCH_TIMEOUT_MS),
    });
}

/**
 * How many of Dependabot's pull requests hsin19/actions merged in the last 30 days, private repositories included. Null
 * when unknown. It labels them, because GitHub names me as the one who merged, whether I did or the workflow.
 */
export async function countDependencyUpdates(
    env: WorkerEnv,
    options: { fetchImpl: typeof fetch; nowMs: number },
): Promise<number | null> {
    const token = env.GITHUB_TOKEN?.trim();
    if (!token) return null;
    const owner = env.GITHUB_OWNER?.trim() || "hsin19";
    const since = new Date(options.nowMs - UPDATES_WINDOW_DAYS * 86_400_000);
    const search = `user:${owner} author:app/dependabot is:pr is:merged label:auto-merged merged:>=${since.toISOString().slice(0, 10)}`;
    try {
        const res = await askGitHub(
            token,
            options.fetchImpl,
            "query Updates($search: String!) { search(type: ISSUE, first: 1, query: $search) { issueCount } }",
            { search },
        );
        if (!res.ok) return null;
        const body: { data?: { search?: { issueCount?: number } | null } | null } =
            await res.json();
        return body.data?.search?.issueCount ?? null;
    } catch {
        return null;
    }
}

export async function fetchGitHubOverview(
    env: WorkerEnv,
    options?: { fetchImpl?: typeof fetch; nowMs?: number },
): Promise<GitHubOverviewResponse> {
    const nowMs = options?.nowMs ?? Date.now();
    const owner = env.GITHUB_OWNER?.trim() || "hsin19";
    const token = env.GITHUB_TOKEN?.trim();

    if (!token) {
        return emptyOverview(
            "unconfigured",
            "Set GITHUB_TOKEN (read-only fine-grained PAT) via `pnpm --filter @hsin19/web exec cf workers secrets update GITHUB_TOKEN --worker hsin19 --type secret_text`.",
        );
    }

    const fetchImpl = options?.fetchImpl ?? fetch;
    let graphBody: GraphQlResponse;
    try {
        const res = await askGitHub(token, fetchImpl, ACTIVE_REPOS_QUERY, { owner });
        if (!res.ok) {
            return emptyOverview("error", `GitHub GraphQL returned HTTP ${res.status}`);
        }
        graphBody = await res.json();
    } catch (error) {
        return emptyOverview("error", `GitHub request failed: ${String(error)}`);
    }

    if (graphBody.errors && graphBody.errors.length > 0) {
        const detail = graphBody.errors.map((err) => err.message).join("; ");
        return emptyOverview("error", `GitHub GraphQL error: ${detail}`);
    }

    const cutoffMs = nowMs - ACTIVE_WINDOW_DAYS * 86_400_000;
    const rawNodes = graphBody.data?.user?.repositories?.nodes ?? [];
    const recentRepos = rawNodes.filter((repo): repo is GraphQlRepoNode & { pushedAt: string } => {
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
            pushedAt: repo.pushedAt,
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
                updatedAt: issue.updatedAt,
            });
        }
    }

    pullRequests.sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));
    issues.sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));

    return {
        status: "ok",
        windowDays: ACTIVE_WINDOW_DAYS,
        activeRepos,
        totalOpenPrs,
        totalOpenIssues,
        pullRequests,
        issues,
    };
}
