import { profile, services } from "@hsin19/content";
import { Link } from "@tanstack/react-router";
import {
    Activity,
    ArrowLeft,
    Bookmark,
    Command,
    GitPullRequest,
    Lock,
    RefreshCw,
    ScrollText,
    ShieldCheck,
} from "lucide-react";
import { type RefObject, useEffect, useRef, useState } from "react";
import DevelopmentPanel from "../components/admin/DevelopmentPanel.tsx";
import LogsPanel from "../components/admin/LogsPanel.tsx";
import MetricsPanel from "../components/admin/MetricsPanel.tsx";
import ServiceStrip from "../components/admin/ServiceStrip.tsx";
import WorkspacePanel, { type NoteSaveStatus } from "../components/admin/WorkspacePanel.tsx";
import LiveClock from "../components/LiveClock.tsx";
import { usePortal } from "../components/portal-context.tsx";
import SealMark from "../components/SealMark.tsx";
import type {
    GitHubOverviewResponse,
    QuickLink,
    ScratchpadNote,
    ServiceHealth,
    SessionResponse,
    TelemetryOverviewResponse,
} from "../contracts/admin.ts";
import { type AdminApi, adminApi } from "../services/admin-api.ts";
import { type AdminStore, adminStore } from "../services/admin-store.ts";
import { healthProbe } from "../services/health-probe.ts";

const TABS = [
    { id: "metrics", label: "Metrics", icon: Activity, byService: true },
    { id: "development", label: "Development", icon: GitPullRequest, byService: true },
    { id: "logs", label: "Logs", icon: ScrollText, byService: true },
    { id: "workspace", label: "Workspace", icon: Bookmark, byService: false },
] as const;

type AdminTab = (typeof TABS)[number]["id"];
type AuthState = "loading" | "authenticated" | "unauthenticated" | "offline";

// Debounce remote note saves to avoid hitting per-key write rate limits (e.g. 1/sec on KV).
const REMOTE_NOTE_DEBOUNCE_MS = 1500;

function isNewerIso(candidate: string, baseline: string): boolean {
    const a = Date.parse(candidate);
    if (!Number.isFinite(a)) return false;
    const b = Date.parse(baseline);
    return !Number.isFinite(b) || a > b;
}

/**
 * Whether nothing is queued right now. A function, because after `queue.current = null` TypeScript takes the null
 * for granted, even past an `await` during which the next edit was queued.
 */
const isEmpty = (queue: RefObject<unknown>) => queue.current === null;

interface AdminPageProps {
    /** Stands in for the real API and browser storage, on /demo. */
    demo?: { api: AdminApi; store: AdminStore };
}

export default function AdminPage({ demo }: AdminPageProps) {
    const { openPortal } = usePortal();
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
    const [localHealth, setLocalHealth] = useState<Record<string, ServiceHealth>>({});
    const [cloudLoading, setCloudLoading] = useState(false);
    const [refreshCount, setRefreshCount] = useState(0);

    const [links, setLinks] = useState<QuickLink[]>([]);
    const [note, setNote] = useState<ScratchpadNote>({ content: "", updatedAt: "" });
    const [usingRemoteStore, setUsingRemoteStore] = useState(false);
    const [workspaceLoading, setWorkspaceLoading] = useState(false);
    const [workspaceLoadError, setWorkspaceLoadError] = useState<string | null>(null);
    const [noteSaveStatus, setNoteSaveStatus] = useState<NoteSaveStatus>("idle");
    const [noteSaveError, setNoteSaveError] = useState<string | null>(null);
    const [linksSaveError, setLinksSaveError] = useState<string | null>(null);

    const backendRef = useRef(demo ?? { api: adminApi, store: adminStore });
    const mountedRef = useRef(true);
    const usingRemoteRef = useRef(false);
    const refreshIdRef = useRef(0);
    const localNoteBackupRef = useRef<ScratchpadNote>({ content: "", updatedAt: "" });

    // Serialized note write queue (debounce -> queuedNoteRef -> single in-flight PUT).
    const noteTimerRef = useRef<number | null>(null);

    // Match the dark control room chrome in Safari/mobile browsers while leaving the home page sky-tinted.
    useEffect(() => {
        const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
        if (!meta) return;
        const previous = meta.content;
        meta.content = "#060708";
        return () => {
            meta.content = previous;
        };
    }, []);
    const noteGenRef = useRef(0);
    const noteInFlightRef = useRef(false);
    const queuedNoteRef = useRef<{ note: ScratchpadNote; gen: number } | null>(null);
    const latestNoteRef = useRef<ScratchpadNote>({ content: "", updatedAt: "" });

    // Serialized links write queue (latest snapshot always wins; never overlaps PUTs).
    const linksInFlightRef = useRef(false);
    const queuedLinksRef = useRef<QuickLink[] | null>(null);
    const latestLinksRef = useRef<QuickLink[]>([]);

    const drainNoteQueue = async () => {
        if (noteInFlightRef.current) return;
        noteInFlightRef.current = true;
        try {
            while (queuedNoteRef.current !== null) {
                const { note: next, gen } = queuedNoteRef.current;
                queuedNoteRef.current = null;
                if (mountedRef.current) {
                    setNoteSaveStatus("saving");
                    setNoteSaveError(null);
                }
                const result = await backendRef.current.api.saveRemoteNote(next);
                if (!mountedRef.current) return;

                if (result.ok) {
                    if (isEmpty(queuedNoteRef) && noteGenRef.current === gen) {
                        setNoteSaveStatus("saved");
                    }
                    continue;
                }
                if (result.unauthenticated) {
                    setAuthState("unauthenticated");
                    setAuthReason(result.error);
                    return;
                }
                if (isEmpty(queuedNoteRef) && noteGenRef.current === gen) {
                    setNoteSaveStatus("error");
                    setNoteSaveError(result.error);
                    return;
                }
            }
        } finally {
            noteInFlightRef.current = false;
        }
    };

    const drainLinksQueue = async () => {
        if (linksInFlightRef.current) return;
        linksInFlightRef.current = true;
        try {
            while (queuedLinksRef.current !== null) {
                const next = queuedLinksRef.current;
                queuedLinksRef.current = null;
                const result = await backendRef.current.api.saveRemoteLinks(next);
                if (!mountedRef.current) return;

                if (result.ok) {
                    if (isEmpty(queuedLinksRef)) {
                        setLinksSaveError(null);
                    }
                    continue;
                }
                if (result.unauthenticated) {
                    setAuthState("unauthenticated");
                    setAuthReason(result.error);
                    return;
                }
                if (isEmpty(queuedLinksRef)) {
                    setLinksSaveError(result.error);
                    return;
                }
            }
        } finally {
            linksInFlightRef.current = false;
        }
    };

    const loadRemoteWorkspace = async () => {
        setWorkspaceLoading(true);
        setWorkspaceLoadError(null);
        const wsRes = await backendRef.current.api.fetchRemoteWorkspace();
        if (!mountedRef.current) return;

        if (wsRes.kind === "unauthenticated") {
            setWorkspaceLoading(false);
            setAuthState("unauthenticated");
            setAuthReason(wsRes.reason);
            return;
        }
        if (wsRes.kind === "error") {
            setWorkspaceLoadError(wsRes.message);
            setWorkspaceLoading(false);
            return;
        }

        if (wsRes.data.storage === "remote") {
            usingRemoteRef.current = true;
            setUsingRemoteStore(true);
            setLinks(wsRes.data.quickLinks);
            latestLinksRef.current = wsRes.data.quickLinks;

            // Recover a newer local draft if the previous session expired before syncing.
            const localBackup = localNoteBackupRef.current;
            if (
                localBackup.updatedAt &&
                localBackup.content !== wsRes.data.note.content &&
                isNewerIso(localBackup.updatedAt, wsRes.data.note.updatedAt)
            ) {
                setNote(localBackup);
                latestNoteRef.current = localBackup;
                const gen = ++noteGenRef.current;
                queuedNoteRef.current = { note: localBackup, gen };
                setNoteSaveStatus("dirty");
                void drainNoteQueue();
            } else {
                setNote(wsRes.data.note);
                latestNoteRef.current = wsRes.data.note;
            }
        }
        setWorkspaceLoading(false);
    };

    const requireSignIn = (reason: string) => {
        setAuthState("unauthenticated");
        setAuthReason(reason);
    };

    const loadCloudData = async (forceRefresh: boolean) => {
        const requestId = ++refreshIdRef.current;
        const isStale = () => !mountedRef.current || refreshIdRef.current !== requestId;
        const loadGitHub = async () => {
            const res = await backendRef.current.api.fetchGitHubOverview(forceRefresh);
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
            const res = await backendRef.current.api.fetchTelemetryOverview();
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
        mountedRef.current = true;
        let active = true;

        const flushPendingOnLeave = (event?: PageTransitionEvent) => {
            let flushedNote = false;
            if (noteTimerRef.current !== null) {
                window.clearTimeout(noteTimerRef.current);
                noteTimerRef.current = null;
            }
            if (usingRemoteRef.current && queuedNoteRef.current !== null) {
                const pending = queuedNoteRef.current.note;
                queuedNoteRef.current = null;
                flushedNote = true;
                void backendRef.current.api.saveRemoteNote(pending, { keepalive: true });
            }
            if (usingRemoteRef.current && queuedLinksRef.current !== null) {
                const pendingLinks = queuedLinksRef.current;
                queuedLinksRef.current = null;
                void backendRef.current.api.saveRemoteLinks(pendingLinks, { keepalive: true });
            }
            if (flushedNote && event?.persisted && mountedRef.current) {
                setNoteSaveStatus("saved");
            }
        };

        window.addEventListener("pagehide", flushPendingOnLeave);

        const bootstrap = async () => {
            const [localSnapshot, staticHealth, sessionResult] = await Promise.all([
                backendRef.current.store.load(),
                healthProbe.checkAll(services),
                backendRef.current.api.fetchSession(),
            ]);
            if (!active) return;

            setLinks(localSnapshot.quickLinks);
            latestLinksRef.current = localSnapshot.quickLinks;
            setNote(localSnapshot.note);
            latestNoteRef.current = localSnapshot.note;
            localNoteBackupRef.current = localSnapshot.note;
            setLocalHealth(staticHealth);

            if (sessionResult.kind === "unauthenticated") {
                setAuthState("unauthenticated");
                setAuthReason(sessionResult.reason);
                return;
            }

            if (sessionResult.kind === "offline") {
                setAuthState("offline");
                return;
            }

            const hasRemoteWorkspace = sessionResult.session.integrations.workspace;
            // Mark loading states true in the same batch as authenticated so neither panel flashes wrong state.
            setSession(sessionResult.session);
            setCloudLoading(true);
            setWorkspaceLoading(hasRemoteWorkspace);
            setAuthState("authenticated");

            if (hasRemoteWorkspace) {
                void loadRemoteWorkspace();
            }

            await loadCloudData(false);
        };

        void bootstrap();
        return () => {
            active = false;
            mountedRef.current = false;
            window.removeEventListener("pagehide", flushPendingOnLeave);
            flushPendingOnLeave();
        };
    }, []);

    const handleRefresh = async () => {
        if (authState === "loading" || cloudLoading) return;
        if (authState === "authenticated") {
            setRefreshCount((count) => count + 1);
            await loadCloudData(true);
            return;
        }
        setCloudLoading(true);
        const results = await healthProbe.checkAll(services);
        if (mountedRef.current) {
            setLocalHealth(results);
            setCloudLoading(false);
        }
    };

    const handleSaveLinks = (updated: QuickLink[]) => {
        setLinks(updated);
        latestLinksRef.current = updated;
        setLinksSaveError(null);
        void backendRef.current.store.saveQuickLinks(updated);
        if (usingRemoteStore) {
            queuedLinksRef.current = updated;
            void drainLinksQueue();
        }
    };

    const handleRetryLinks = () => {
        if (!usingRemoteStore) return;
        setLinksSaveError(null);
        queuedLinksRef.current = queuedLinksRef.current ?? latestLinksRef.current;
        void drainLinksQueue();
    };

    const handleSaveNote = (updated: ScratchpadNote) => {
        setNote(updated);
        latestNoteRef.current = updated;
        localNoteBackupRef.current = updated;
        void backendRef.current.store.saveNote(updated);
        if (!usingRemoteStore) {
            setNoteSaveStatus("saved");
            return;
        }

        const gen = ++noteGenRef.current;
        queuedNoteRef.current = { note: updated, gen };
        setNoteSaveStatus("dirty");
        setNoteSaveError(null);
        if (noteTimerRef.current !== null) {
            window.clearTimeout(noteTimerRef.current);
        }
        noteTimerRef.current = window.setTimeout(() => {
            noteTimerRef.current = null;
            void drainNoteQueue();
        }, REMOTE_NOTE_DEBOUNCE_MS);
    };

    const handleRetryNote = () => {
        if (!usingRemoteStore) return;
        const gen = ++noteGenRef.current;
        queuedNoteRef.current = { note: latestNoteRef.current, gen };
        setNoteSaveError(null);
        void drainNoteQueue();
    };

    const api = demo?.api ?? adminApi;
    const panelSession =
        authState === "authenticated" ? "ready" : authState === "loading" ? "checking" : "offline";

    return (
        <div className="min-h-[100svh] bg-void text-ink">
            <header className="sticky top-0 z-30 border-b border-white/[0.08] bg-void/90 backdrop-blur-md">
                <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-4 px-5 sm:px-8">
                    <div className="flex items-center gap-3">
                        <Link
                            to="/"
                            className="inline-flex items-center gap-1.5 border border-white/12 px-2.5 py-1 font-mono text-[11px] tracking-[0.08em] text-ink-2 uppercase transition-colors hover:border-white/30 hover:text-ink"
                        >
                            <ArrowLeft className="h-3.5 w-3.5" />
                            <span>Home</span>
                        </Link>
                        <span className="h-3.5 w-px bg-white/12" aria-hidden="true" />
                        <h1 className="flex items-center gap-2 font-mono text-xs font-normal tracking-[0.12em] uppercase">
                            <SealMark className="h-3.5 w-3.5" decorative />
                            <span className="text-ink">Admin</span>
                        </h1>
                    </div>

                    <div className="hidden items-center gap-3 font-mono text-[11px] text-ink-2 md:flex">
                        <LiveClock timezone={profile.timezone} showDate />
                        <span className="text-white/20">|</span>
                        <span className="inline-flex items-center gap-1.5 border border-white/10 bg-surface px-2 py-0.5 text-[10px] tracking-[0.1em] text-ink-2">
                            <span
                                className={`h-1.5 w-1.5 rounded-full ${
                                    authState === "authenticated" && !demo
                                        ? "bg-signal"
                                        : authState === "unauthenticated"
                                          ? "bg-seal"
                                          : "bg-amber-400"
                                }`}
                                aria-hidden="true"
                            />
                            <span>
                                {authState === "authenticated" && session
                                    ? demo
                                        ? "SAMPLE DATA"
                                        : session.email
                                    : authState === "unauthenticated"
                                      ? "SIGN IN REQUIRED"
                                      : authState === "offline"
                                        ? "LOCAL PREVIEW"
                                        : "CHECKING..."}
                            </span>
                        </span>
                    </div>

                    <div className="flex items-center gap-2">
                        {authState !== "unauthenticated" && (
                            <button
                                type="button"
                                disabled={authState === "loading" || cloudLoading}
                                onClick={() => void handleRefresh()}
                                aria-label="Refresh data"
                                className="inline-flex items-center gap-1.5 border border-white/12 bg-surface px-2.5 py-1 font-mono text-[11px] text-ink-2 transition-colors hover:border-white/30 hover:text-ink disabled:cursor-not-allowed disabled:opacity-50"
                            >
                                <RefreshCw
                                    className={`h-3 w-3 ${cloudLoading ? "animate-spin text-signal" : ""}`}
                                />
                                <span className="hidden sm:inline">Refresh</span>
                            </button>
                        )}
                        <button
                            type="button"
                            onClick={openPortal}
                            className="inline-flex items-center gap-1.5 border border-white/12 bg-surface px-2.5 py-1 font-mono text-[11px] text-ink-2 transition-colors hover:border-white/30 hover:text-ink"
                        >
                            <Command className="h-3 w-3 text-signal" />
                            <span>K</span>
                        </button>
                    </div>
                </div>
            </header>

            <main className="mx-auto max-w-7xl px-5 py-8 sm:px-8 sm:py-10">
                {authState === "unauthenticated" ? (
                    <section className="mx-auto max-w-lg border border-white/[0.1] bg-surface p-8 text-center">
                        <div className="mx-auto flex h-11 w-11 items-center justify-center border border-white/12 bg-void">
                            <Lock className="h-5 w-5 text-signal" />
                        </div>
                        <h2 className="mt-5 font-sans text-2xl font-bold tracking-tight text-ink">
                            Sign in required
                        </h2>
                        <p className="mt-2 text-sm leading-relaxed text-ink-2">
                            This page and its APIs are protected by Cloudflare Access. Sign in with
                            an authorized account to continue.
                        </p>
                        {authReason && (
                            <p className="mt-3 font-mono text-[11px] text-ink-3">{authReason}</p>
                        )}
                        {/* Nobody can sign in on a preview, whose address Cloudflare Access does not cover. */}
                        {window.location.origin !== profile.website && (
                            <p className="mt-3 text-sm text-ink-2">
                                This is not the real site, so signing in does not work here.{" "}
                                <Link to="/demo" className="text-signal hover:underline">
                                    See the demo
                                </Link>
                            </p>
                        )}
                        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
                            <button
                                type="button"
                                onClick={() => window.location.assign("/admin")}
                                className="inline-flex items-center gap-2 border border-ink bg-ink px-4 py-2 font-mono text-xs font-medium tracking-[0.08em] text-void uppercase transition-colors hover:border-signal hover:bg-signal"
                            >
                                <ShieldCheck className="h-3.5 w-3.5" />
                                <span>Sign in with Cloudflare Access</span>
                            </button>
                            <Link
                                to="/"
                                className="inline-flex items-center gap-1.5 border border-white/15 px-4 py-2 font-mono text-xs tracking-[0.08em] text-ink-2 uppercase transition-colors hover:border-white/35 hover:text-ink"
                            >
                                <span>Back to Home</span>
                            </Link>
                        </div>
                    </section>
                ) : (
                    <div className="space-y-6">
                        {session && (
                            <div className="flex flex-wrap items-center justify-between gap-3 border border-white/[0.08] bg-surface/60 px-4 py-2.5 font-mono text-[11px]">
                                {demo ? (
                                    <p className="text-amber-400">
                                        Sample data: none of this is real, and changes are gone
                                        after a reload.
                                    </p>
                                ) : (
                                    <div className="flex flex-wrap items-center gap-2 text-ink-2">
                                        <ShieldCheck className="h-3.5 w-3.5 text-signal" />
                                        <span className="text-ink">{session.email}</span>
                                        <span className="text-white/20">/</span>
                                        <span className="text-ink-3 uppercase">
                                            {session.authMode === "cloudflare-access"
                                                ? "Cloudflare Access"
                                                : "Local Dev Bypass"}
                                        </span>
                                    </div>
                                )}
                                <div className="flex flex-wrap items-center gap-2 text-[10px] tracking-[0.1em] uppercase">
                                    <span
                                        className={`border px-2 py-0.5 ${session.integrations.github ? "border-signal/40 text-signal" : "border-white/10 text-ink-3"}`}
                                    >
                                        GitHub {session.integrations.github ? "ON" : "OFF"}
                                    </span>
                                    <span
                                        className={`border px-2 py-0.5 ${session.integrations.grafana ? "border-signal/40 text-signal" : "border-white/10 text-ink-3"}`}
                                    >
                                        Grafana {session.integrations.grafana ? "ON" : "OFF"}
                                    </span>
                                    <span
                                        className={`border px-2 py-0.5 ${session.integrations.workspace ? "border-signal/40 text-signal" : "border-white/10 text-ink-3"}`}
                                    >
                                        Sync {session.integrations.workspace ? "ON" : "LOCAL"}
                                    </span>
                                </div>
                            </div>
                        )}

                        <ServiceStrip
                            telemetry={telemetry}
                            localHealth={localHealth}
                            error={
                                telemetryError ??
                                (telemetry?.status === "error"
                                    ? (telemetry.message ?? "Grafana request failed")
                                    : null)
                            }
                            selectedId={selectedServiceId}
                            onSelect={
                                TABS.some((item) => item.id === tab && item.byService)
                                    ? setSelectedServiceId
                                    : null
                            }
                        />

                        <div
                            role="tablist"
                            aria-label="Admin sections"
                            className="flex gap-2 overflow-x-auto border-b border-white/[0.08] pb-3"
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
                                    className={`inline-flex shrink-0 items-center gap-2 border px-3.5 py-2 font-mono text-xs tracking-[0.1em] uppercase -outline-offset-2 transition-colors ${
                                        tab === id
                                            ? "border-signal bg-signal/10 text-signal"
                                            : "border-white/10 text-ink-2 hover:border-white/25 hover:text-ink"
                                    }`}
                                >
                                    <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                                    <span>{label}</span>
                                </button>
                            ))}
                        </div>

                        <div role="tabpanel" id={`panel-${tab}`} aria-labelledby={`tab-${tab}`}>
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

                            {tab === "workspace" && (
                                <WorkspacePanel
                                    storageLabel={
                                        demo
                                            ? "Kept until reload"
                                            : usingRemoteStore
                                              ? "Synced remotely"
                                              : "Local browser storage"
                                    }
                                    loading={workspaceLoading}
                                    loadError={workspaceLoadError}
                                    links={links}
                                    note={note}
                                    noteSaveStatus={noteSaveStatus}
                                    noteSaveError={noteSaveError}
                                    linksSaveError={linksSaveError}
                                    onSaveLinks={handleSaveLinks}
                                    onSaveNote={handleSaveNote}
                                    onRetryNote={handleRetryNote}
                                    onRetryLinks={handleRetryLinks}
                                    onRetryLoad={() => void loadRemoteWorkspace()}
                                />
                            )}
                        </div>
                    </div>
                )}
            </main>
        </div>
    );
}
