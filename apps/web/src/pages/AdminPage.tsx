import { profile, services } from "@hsin19/content";
import type {
    GitHubOverviewResponse,
    SessionResponse,
    TelemetryOverviewResponse,
} from "@hsin19/worker/contracts";
import { Link } from "@tanstack/react-router";
import {
    Activity,
    Command,
    GitPullRequest,
    Lock,
    RefreshCw,
    ScrollText,
    ShieldCheck,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import DevelopmentPanel from "../components/admin/DevelopmentPanel.tsx";
import LogsPanel from "../components/admin/LogsPanel.tsx";
import MetricsPanel from "../components/admin/MetricsPanel.tsx";
import { PILL } from "../components/admin/Panel.tsx";
import ServiceStrip from "../components/admin/ServiceStrip.tsx";
import CrestMark from "../components/CrestMark.tsx";
import SectionLabel from "../components/home/SectionLabel.tsx";
import LiveClock from "../components/LiveClock.tsx";
import { useOpenPortal } from "../components/portal-context.tsx";
import SealMark from "../components/SealMark.tsx";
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
    const openPortal = useOpenPortal();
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

    const panelSession =
        authState === "authenticated" ? "ready" : authState === "loading" ? "checking" : "offline";

    const visitor = {
        loading: { dot: "bg-white/35", text: "Checking the session…" },
        offline: { dot: "bg-amber-400", text: "Local preview" },
        unauthenticated: null,
        authenticated: session && {
            dot: demo ? "bg-amber-400" : "bg-signal",
            text: demo
                ? "Sample data: none of this is real."
                : session.authMode === "cloudflare-access"
                  ? session.email
                  : `${session.email} · Local dev bypass`,
        },
    }[authState];

    return (
        <div className="relative min-h-[100svh] bg-void text-white">
            <NightWorld className="h-[max(30rem,50vw)]" />

            <header className="sticky top-0 z-30 border-b border-white/10 bg-void/30 backdrop-blur-lg">
                <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-4 px-5 sm:px-8">
                    <Link
                        to="/"
                        className="group inline-flex items-center gap-2.5 font-mono text-xs font-medium tracking-[0.18em] uppercase transition-opacity hover:opacity-90"
                    >
                        <CrestMark className="h-7 w-7 transition-transform duration-300 group-hover:scale-105" />
                        <span>{profile.handle}</span>
                        <span className="sr-only">home page</span>
                    </Link>

                    <div className="flex items-center gap-2">
                        {authState !== "unauthenticated" && (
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
                        )}
                        <button
                            type="button"
                            onClick={openPortal}
                            aria-label="Open portal"
                            className={PILL}
                        >
                            <Command className="h-3 w-3 text-aether" />
                            <span>K</span>
                        </button>
                    </div>
                </div>
            </header>

            <main className="relative mx-auto max-w-7xl px-5 pt-9 pb-16 sm:px-8 sm:pt-12">
                <SectionLabel>
                    <LiveClock timezone={profile.timezone} showDate />
                </SectionLabel>
                <h1 className="hero-text-shadow mt-2.5 flex items-end gap-4 font-display text-4xl font-semibold tracking-[0.03em] sm:text-6xl">
                    Admin
                    {/* Signed the way a painting is. */}
                    <SealMark className="mb-1.5 h-6 w-6 sm:mb-2.5 sm:h-8 sm:w-8" decorative />
                </h1>
                {visitor && (
                    <p className="hero-sub-shadow mt-3 flex items-center gap-2 text-sm text-white/85">
                        <span
                            className={`h-1.5 w-1.5 rounded-full ${visitor.dot}`}
                            aria-hidden="true"
                        />
                        <span>{visitor.text}</span>
                    </p>
                )}

                {authState === "unauthenticated" ? (
                    <section className="world-glass mt-10 max-w-lg rounded-2xl border border-white/20 p-6 sm:p-8">
                        <Lock className="h-5 w-5 text-aether" aria-hidden="true" />
                        <h2 className="mt-4 text-2xl font-semibold tracking-tight">
                            Sign in required
                        </h2>
                        <p className="mt-2 text-sm leading-relaxed text-white/80">
                            This page and its APIs are protected by Cloudflare Access. Sign in with
                            an authorized account to continue.
                        </p>
                        {authReason && <p className="mt-3 text-xs text-white/60">{authReason}</p>}
                        {/* Nobody can sign in on a preview, whose address Cloudflare Access does not cover. */}
                        {window.location.origin !== profile.website && (
                            <p className="mt-3 text-sm text-white/80">
                                This is not the real site, so signing in does not work here.{" "}
                                <Link to="/demo" className="text-aether hover:underline">
                                    See the demo
                                </Link>
                            </p>
                        )}
                        <button
                            type="button"
                            onClick={() => window.location.assign("/admin")}
                            className="mt-6 inline-flex items-center gap-2 rounded-full bg-white px-5 py-2.5 text-sm font-medium text-sky-deep transition-colors hover:bg-aether"
                        >
                            <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                            <span>Sign in with Cloudflare Access</span>
                        </button>
                    </section>
                ) : (
                    <>
                        <div className="mt-8 sm:mt-10">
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
                        </div>

                        <div
                            role="tablist"
                            aria-label="Admin sections"
                            className="mt-8 mb-6 flex w-fit rounded-full border border-white/12 bg-white/[0.06] p-1 max-sm:w-full"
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
                                    className={`inline-flex items-center justify-center gap-2 rounded-full px-4 py-2 font-mono text-xs tracking-[0.1em] uppercase transition-colors max-sm:grow max-sm:px-2 ${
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
                    </>
                )}
            </main>
        </div>
    );
}
