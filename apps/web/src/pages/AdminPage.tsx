import { profile, services, site } from "@hsin19/content";
import type {
    GitHubOverviewResponse,
    SessionResponse,
    TelemetryOverviewResponse,
} from "@hsin19/worker/contracts";
import { Link } from "@tanstack/react-router";
import { Activity, GitPullRequest, RefreshCw, ScrollText } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import DevelopmentPanel from "../components/admin/DevelopmentPanel.tsx";
import LogsPanel from "../components/admin/LogsPanel.tsx";
import MetricsPanel from "../components/admin/MetricsPanel.tsx";
import ServiceStrip from "../components/admin/ServiceStrip.tsx";
import HomeLink from "../components/HomeLink.tsx";
import LiveClock from "../components/LiveClock.tsx";
import NightPage, { NIGHT_ACTION } from "../components/NightPage.tsx";
import PortalButton, { PILL } from "../components/PortalButton.tsx";
import { type AdminApi, adminApi } from "../services/admin-api.ts";
import NightWorld from "../stage/NightWorld.tsx";

const TABS = [
    { id: "metrics", label: "Metrics", icon: Activity },
    { id: "development", label: "Development", icon: GitPullRequest },
    { id: "logs", label: "Logs", icon: ScrollText },
] as const;

type AdminTab = (typeof TABS)[number]["id"];
type AuthState = "loading" | "authenticated" | "unauthenticated" | "offline";

interface AdminPageProps {
    /** Stands in for the real API, on /demo. */
    demo?: AdminApi;
}

export default function AdminPage({ demo }: AdminPageProps) {
    const [tab, setTab] = useState<AdminTab>("metrics");
    const [selectedServiceId, setSelectedServiceId] = useState<string | null>(null);
    const selectedService = services.find((service) => service.id === selectedServiceId) ?? null;
    const [authState, setAuthState] = useState<AuthState>("loading");
    const [authReason, setAuthReason] = useState("");
    const [session, setSession] = useState<SessionResponse | null>(null);

    const [github, setGithub] = useState<GitHubOverviewResponse | null>(null);
    const [githubError, setGithubError] = useState<string | null>(null);
    const [telemetry, setTelemetry] = useState<TelemetryOverviewResponse | null>(null);
    const [telemetryError, setTelemetryError] = useState<string | null>(null);
    const [cloudLoading, setCloudLoading] = useState(false);
    const [refreshCount, setRefreshCount] = useState(0);

    const api = demo ?? adminApi;
    const apiRef = useRef(api);
    const refreshIdRef = useRef(0);

    const requireSignIn = (reason: string) => {
        setAuthState("unauthenticated");
        setAuthReason(reason);
    };

    const loadCloudData = async (forceRefresh: boolean) => {
        const requestId = ++refreshIdRef.current;
        const isStale = () => refreshIdRef.current !== requestId;
        const loadGitHub = async () => {
            const res = await apiRef.current.fetchGitHubOverview(forceRefresh);
            if (isStale()) return;
            if (res.kind === "unauthenticated") {
                requireSignIn(res.reason);
                return;
            }
            if (res.kind === "error") {
                setGithubError(res.message);
                return;
            }
            if (res.data.status === "error") {
                setGithub((prev) => {
                    if (prev?.status === "ok") {
                        setGithubError(res.data.message ?? "GitHub refresh failed");
                        return prev;
                    }
                    setGithubError(null);
                    return res.data;
                });
                return;
            }
            setGithub(res.data);
            setGithubError(null);
        };

        const loadTelemetry = async () => {
            const res = await apiRef.current.fetchTelemetryOverview();
            if (isStale()) return;
            if (res.kind === "unauthenticated") {
                requireSignIn(res.reason);
                return;
            }
            if (res.kind === "error") {
                setTelemetryError(res.message);
                return;
            }
            setTelemetry(res.data);
            setTelemetryError(null);
        };

        setCloudLoading(true);
        try {
            // Each result renders on arrival: GitHub takes seconds and must not hold back service status.
            await Promise.all([loadGitHub(), loadTelemetry()]);
        } finally {
            if (!isStale()) setCloudLoading(false);
        }
    };

    useEffect(() => {
        let active = true;

        const bootstrap = async () => {
            const result = await apiRef.current.fetchSession();
            if (!active) return;
            if (result.kind === "unauthenticated") {
                requireSignIn(result.reason);
                return;
            }
            if (result.kind === "offline") {
                setAuthState("offline");
                return;
            }

            // Loading starts in the same batch as authenticated, so that no panel flashes the wrong state.
            setSession(result.session);
            setCloudLoading(true);
            setAuthState("authenticated");
            await loadCloudData(false);
        };

        void bootstrap();
        return () => {
            active = false;
            // Answers still on their way belong to a page that is gone.
            refreshIdRef.current += 1;
        };
    }, []);

    const handleRefresh = () => {
        setRefreshCount((count) => count + 1);
        void loadCloudData(true);
    };

    if (authState === "unauthenticated") {
        return (
            <NightPage
                label="Admin · Sign in required"
                title={site.signIn.title}
                text={site.signIn.text}
            >
                {/* Nobody can sign in on a preview, whose address Cloudflare Access does not cover. */}
                {window.location.origin === profile.website ? (
                    <>
                        <a href="/api/login" className={NIGHT_ACTION}>
                            Sign in with Cloudflare Access
                        </a>
                        {authReason && <p className="mt-5 text-xs text-white/60">{authReason}</p>}
                        <p className="mt-5 text-sm text-white/85">
                            Just looking around?{" "}
                            <Link to="/demo" className="text-aether hover:underline">
                                See the demo
                            </Link>
                            .
                        </p>
                    </>
                ) : (
                    <Link to="/demo" className={NIGHT_ACTION}>
                        See the demo
                    </Link>
                )}
            </NightPage>
        );
    }

    const panelSession =
        authState === "authenticated" ? "ready" : authState === "loading" ? "checking" : "offline";

    const sampleData = (
        <>
            Sample data<span className="max-md:hidden">: none of this is real.</span>
        </>
    );
    const visitor = {
        loading: { dot: "bg-white/35", text: "Checking the session…" },
        offline: { dot: "bg-amber-400", text: "Local preview" },
        authenticated: session && {
            dot: demo ? "bg-amber-400" : "bg-signal",
            text: demo
                ? sampleData
                : session.authMode === "cloudflare-access"
                  ? session.email
                  : `${session.email} · Local dev bypass`,
        },
    }[authState];

    return (
        <div className="relative min-h-[100svh] bg-void text-white">
            <NightWorld className="h-[max(26rem,40vw)]" />

            <header className="sticky top-0 z-30 border-b border-white/10 bg-void/30 backdrop-blur-lg">
                <div className="mx-auto flex h-12 max-w-7xl items-center gap-3 px-5 sm:gap-4 sm:px-8">
                    <HomeLink />
                    <h1 className="shrink-0 border-l border-white/20 pl-3 font-display text-lg font-semibold tracking-[0.03em] sm:pl-4">
                        Admin
                    </h1>
                    {visitor && (
                        <p className="flex min-w-0 items-center gap-2 text-xs text-white/75">
                            <span
                                className={`h-1.5 w-1.5 shrink-0 rounded-full ${visitor.dot}`}
                                aria-hidden="true"
                            />
                            <span className="truncate">{visitor.text}</span>
                        </p>
                    )}

                    <div className="ml-auto flex shrink-0 items-center gap-2">
                        <LiveClock
                            timezone={profile.timezone}
                            showDate
                            className="mr-2 text-xs text-white/60 max-lg:hidden"
                        />
                        <button
                            type="button"
                            disabled={authState !== "authenticated" || cloudLoading}
                            onClick={handleRefresh}
                            aria-label="Refresh data"
                            className={PILL}
                        >
                            <RefreshCw
                                className={`h-3 w-3 text-aether ${cloudLoading ? "animate-spin" : ""}`}
                            />
                            <span className="max-sm:hidden">Refresh</span>
                        </button>
                        <PortalButton />
                    </div>
                </div>
            </header>

            <main className="relative mx-auto max-w-7xl px-5 py-4 sm:px-8">
                <ServiceStrip
                    telemetry={telemetry}
                    error={
                        telemetryError ??
                        (telemetry?.status === "error"
                            ? (telemetry.message ?? "Grafana request failed")
                            : null)
                    }
                    selectedId={selectedServiceId}
                    onSelect={setSelectedServiceId}
                />

                <div
                    role="tablist"
                    aria-label="Admin sections"
                    className="my-4 flex w-fit rounded-full border border-white/12 bg-white/[0.06] p-1 max-sm:w-full"
                >
                    {TABS.map(({ id, label, icon: Icon }) => (
                        <button
                            key={id}
                            id={`tab-${id}`}
                            type="button"
                            role="tab"
                            aria-selected={tab === id}
                            aria-controls={`panel-${id}`}
                            onClick={() => setTab(id)}
                            className={`inline-flex items-center justify-center gap-2 rounded-full px-4 py-1.5 font-mono text-xs tracking-[0.1em] uppercase transition-colors max-sm:grow max-sm:px-2 ${
                                tab === id
                                    ? "bg-white/15 text-white"
                                    : "text-white/65 hover:text-white"
                            }`}
                        >
                            <Icon
                                className={`h-3.5 w-3.5 max-sm:hidden ${tab === id ? "text-aether" : ""}`}
                                aria-hidden="true"
                            />
                            <span>{label}</span>
                        </button>
                    ))}
                </div>

                <div
                    role="tabpanel"
                    id={`panel-${tab}`}
                    aria-labelledby={`tab-${tab}`}
                    className="relative"
                >
                    {tab === "metrics" && (
                        <MetricsPanel
                            fetchMetrics={api.fetchMetrics}
                            session={panelSession}
                            refreshCount={refreshCount}
                            selected={selectedService}
                            onUnauthenticated={requireSignIn}
                        />
                    )}

                    {tab === "development" && (
                        <DevelopmentPanel
                            overview={github}
                            loading={authState === "loading" || cloudLoading}
                            offline={authState === "offline"}
                            fetchError={githubError}
                            selected={selectedService}
                        />
                    )}

                    {tab === "logs" && (
                        <LogsPanel
                            fetchLogs={api.fetchLogs}
                            session={panelSession}
                            selected={selectedService}
                            onUnauthenticated={requireSignIn}
                        />
                    )}
                </div>
            </main>
        </div>
    );
}
