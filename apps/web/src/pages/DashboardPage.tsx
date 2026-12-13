import {
    profile,
    services,
} from "@hsin19/content";
import { Link } from "@tanstack/react-router";
import {
    ArrowLeft,
    ArrowUpRight,
    Check,
    Command,
    Copy,
    Plus,
    RefreshCw,
    Trash2,
} from "lucide-react";
import {
    useEffect,
    useState,
} from "react";
import { GitHubIcon } from "../components/BrandIcons.tsx";
import LiveClock from "../components/LiveClock.tsx";
import { usePortal } from "../components/portal-context.tsx";
import SealMark from "../components/SealMark.tsx";
import type {
    BackendMode,
    QuickLink,
    ScratchpadNote,
    ServiceHealth,
} from "../contracts/dashboard.ts";
import { ICONS } from "../lib/icons.ts";
import { dashboardStore } from "../services/dashboard-store.ts";
import { healthProbe } from "../services/health-probe.ts";

function hostOf(href: string): string {
    try {
        return new URL(href).host.replace(/^www\./, "");
    } catch {
        return href;
    }
}

function normalizeUrl(raw: string): string | null {
    const trimmed = raw.trim();
    if (!trimmed) return null;
    const candidate = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
    try {
        return new URL(candidate).toString();
    } catch {
        return null;
    }
}

export default function DashboardPage() {
    const { openPortal } = usePortal();
    const [mode, setMode] = useState<BackendMode>("local");
    const [links, setLinks] = useState<QuickLink[]>([]);
    const [note, setNote] = useState<ScratchpadNote>({ content: "", updatedAt: "" });
    const [health, setHealth] = useState<Record<string, ServiceHealth>>({});
    const [probing, setProbing] = useState(false);

    const [showAdd, setShowAdd] = useState(false);
    const [newLabel, setNewLabel] = useState("");
    const [newHref, setNewHref] = useState("");
    const [newGroup, setNewGroup] = useState("");
    const [formError, setFormError] = useState("");
    const [copiedNote, setCopiedNote] = useState(false);

    const runProbe = async () => {
        setProbing(true);
        const results = await healthProbe.checkAll(services);
        setHealth(results);
        setProbing(false);
    };

    useEffect(() => {
        let active = true;
        void dashboardStore.load().then(snapshot => {
            if (!active) return;
            setMode(snapshot.mode);
            setLinks(snapshot.quickLinks);
            setNote(snapshot.note);
        });
        void healthProbe.checkAll(services).then(results => {
            if (!active) return;
            setHealth(results);
        });
        return () => {
            active = false;
        };
    }, []);

    const handleAddLink = (event: React.FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        const label = newLabel.trim();
        const href = normalizeUrl(newHref);
        if (!label || !href) {
            setFormError("Provide both a label and a valid URL.");
            return;
        }
        const created: QuickLink = {
            id: crypto.randomUUID(),
            label,
            href,
            group: newGroup.trim() || undefined,
            createdAt: new Date().toISOString(),
        };
        const updated = [created, ...links];
        setLinks(updated);
        void dashboardStore.saveQuickLinks(updated);
        setNewLabel("");
        setNewHref("");
        setNewGroup("");
        setFormError("");
        setShowAdd(false);
    };

    const handleRemoveLink = (id: string) => {
        const updated = links.filter(item => item.id !== id);
        setLinks(updated);
        void dashboardStore.saveQuickLinks(updated);
    };

    const handleNoteChange = (content: string) => {
        const next: ScratchpadNote = {
            content,
            updatedAt: new Date().toISOString(),
        };
        setNote(next);
        void dashboardStore.saveNote(next);
    };

    const handleCopyNote = () => {
        void navigator.clipboard?.writeText(note.content);
        setCopiedNote(true);
        window.setTimeout(() => setCopiedNote(false), 1400);
    };

    const lineCount = note.content ? note.content.split("\n").length : 0;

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
                            <span>Public</span>
                        </Link>
                        <span className="h-3.5 w-px bg-white/12" aria-hidden="true" />
                        <div className="flex items-center gap-2 font-mono text-xs tracking-[0.12em] uppercase">
                            <SealMark className="h-3.5 w-3.5" decorative />
                            <span className="text-ink">DESK</span>
                            <span className="hidden text-ink-3 sm:inline">// CONTROL ROOM</span>
                        </div>
                    </div>

                    <div className="hidden items-center gap-3 font-mono text-[11px] text-ink-2 md:flex">
                        <LiveClock timezone={profile.timezone} showDate />
                        <span className="text-white/20">|</span>
                        <span className="inline-flex items-center gap-1.5 border border-white/10 bg-surface px-2 py-0.5 text-[10px] tracking-[0.12em] text-ink-2 uppercase">
                            <span className="h-1.5 w-1.5 rounded-full bg-signal" aria-hidden="true" />
                            <span>STORE: {mode}</span>
                        </span>
                    </div>

                    <button
                        type="button"
                        onClick={openPortal}
                        className="inline-flex items-center gap-1.5 border border-white/12 bg-surface px-2.5 py-1 font-mono text-[11px] text-ink-2 transition-colors hover:border-white/30 hover:text-ink"
                    >
                        <Command className="h-3 w-3 text-signal" />
                        <span>K</span>
                    </button>
                </div>
            </header>

            <main className="mx-auto max-w-7xl px-5 py-8 sm:px-8 sm:py-10">
                <div className="grid gap-6 lg:grid-cols-12">
                    <div className="space-y-6 lg:col-span-7">
                        <section className="border border-white/[0.09] bg-surface">
                            <div className="flex items-center justify-between border-b border-white/[0.08] px-4 py-3">
                                <div>
                                    <h1 className="font-mono text-xs font-medium tracking-[0.16em] text-ink uppercase">
                                        Service Launcher
                                    </h1>
                                    <p className="mt-0.5 font-mono text-[11px] text-ink-3">
                                        Live public apps, edge utilities, and homelab services
                                    </p>
                                </div>
                                <button
                                    type="button"
                                    onClick={() => void runProbe()}
                                    className="inline-flex items-center gap-1.5 border border-white/12 px-2.5 py-1 font-mono text-[10px] tracking-[0.12em] text-ink-2 uppercase transition-colors hover:border-white/30 hover:text-ink"
                                >
                                    <RefreshCw className={`h-3 w-3 ${probing ? "animate-spin text-signal" : ""}`} />
                                    <span>Probe</span>
                                </button>
                            </div>

                            <ul className="grid divide-y divide-white/[0.07] sm:grid-cols-2 sm:divide-y-0">
                                {services.map(service => {
                                    const status = health[service.id];
                                    const dotClass = status?.state === "standby"
                                        ? "bg-amber-400"
                                        : status?.state === "unreachable"
                                        ? "bg-seal"
                                        : "bg-signal";

                                    return (
                                        <li
                                            key={service.id}
                                            className="border-white/[0.07] sm:border-r sm:border-b sm:[&:nth-child(2n)]:border-r-0"
                                        >
                                            <a
                                                href={service.href}
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                className="group flex h-full flex-col justify-between gap-4 p-4 transition-colors hover:bg-surface-hover"
                                            >
                                                <div className="flex items-start justify-between gap-3">
                                                    <div className="flex items-center gap-3">
                                                        <span className="flex h-9 w-9 shrink-0 items-center justify-center border border-white/10 bg-void p-1.5">
                                                            {service.icon ? (
                                                                <img
                                                                    src={ICONS[service.icon]}
                                                                    alt=""
                                                                    className="h-full w-full object-contain"
                                                                />
                                                            ) : service.id === "github" ? <GitHubIcon className="h-4 w-4 text-ink" /> : (
                                                                <span className="font-mono text-xs text-ink">
                                                                    {service.name.slice(0, 2).toUpperCase()}
                                                                </span>
                                                            )}
                                                        </span>
                                                        <div>
                                                            <span className="block text-sm font-medium text-ink">
                                                                {service.name}
                                                            </span>
                                                            <span className="block text-xs text-ink-2">
                                                                {service.note}
                                                            </span>
                                                        </div>
                                                    </div>
                                                    <ArrowUpRight className="h-4 w-4 shrink-0 text-ink-3 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-signal" />
                                                </div>

                                                <div className="flex items-center justify-between gap-2 font-mono text-[10px] tracking-[0.08em] text-ink-3">
                                                    <span className="truncate">{hostOf(service.href)}</span>
                                                    <span className="inline-flex shrink-0 items-center gap-1.5 uppercase">
                                                        <span className={`h-1.5 w-1.5 rounded-full ${dotClass}`} />
                                                        <span>{status?.label ?? service.scope}</span>
                                                    </span>
                                                </div>
                                            </a>
                                        </li>
                                    );
                                })}
                            </ul>
                        </section>

                        <section className="border border-white/[0.09] bg-surface">
                            <div className="flex items-center justify-between border-b border-white/[0.08] px-4 py-3">
                                <div>
                                    <h2 className="font-mono text-xs font-medium tracking-[0.16em] text-ink uppercase">
                                        Quick Links
                                    </h2>
                                    <p className="mt-0.5 font-mono text-[11px] text-ink-3">
                                        Personal bookmarks persisted via DashboardStore
                                    </p>
                                </div>
                                <button
                                    type="button"
                                    onClick={() => {
                                        setShowAdd(prev => !prev);
                                        setFormError("");
                                    }}
                                    className="inline-flex items-center gap-1 border border-white/15 bg-void px-2.5 py-1 font-mono text-[10px] tracking-[0.12em] text-ink uppercase transition-colors hover:border-signal/60 hover:text-signal"
                                >
                                    <Plus className="h-3 w-3" />
                                    <span>{showAdd ? "Cancel" : "Add"}</span>
                                </button>
                            </div>

                            {showAdd && (
                                <form onSubmit={handleAddLink} className="space-y-3 border-b border-white/[0.08] bg-void/60 p-4">
                                    <div className="grid gap-2.5 sm:grid-cols-3">
                                        <input
                                            type="text"
                                            value={newLabel}
                                            onChange={event => setNewLabel(event.target.value)}
                                            placeholder="Label (e.g. Proxmox)"
                                            className="border border-white/12 bg-surface px-3 py-2 font-mono text-xs text-ink placeholder:text-ink-3 focus:border-signal focus:outline-none"
                                        />
                                        <input
                                            type="text"
                                            value={newHref}
                                            onChange={event => setNewHref(event.target.value)}
                                            placeholder="https://..."
                                            className="border border-white/12 bg-surface px-3 py-2 font-mono text-xs text-ink placeholder:text-ink-3 focus:border-signal focus:outline-none"
                                        />
                                        <input
                                            type="text"
                                            value={newGroup}
                                            onChange={event => setNewGroup(event.target.value)}
                                            placeholder="Tag (optional)"
                                            className="border border-white/12 bg-surface px-3 py-2 font-mono text-xs text-ink placeholder:text-ink-3 focus:border-signal focus:outline-none"
                                        />
                                    </div>
                                    {formError && <p className="font-mono text-[11px] text-seal">{formError}</p>}
                                    <div className="flex justify-end">
                                        <button
                                            type="submit"
                                            className="border border-signal bg-signal px-4 py-1.5 font-mono text-[11px] font-medium tracking-[0.1em] text-void uppercase transition-opacity hover:opacity-90"
                                        >
                                            Save Bookmark
                                        </button>
                                    </div>
                                </form>
                            )}

                            {links.length === 0 ? (
                                <p className="p-6 text-center font-mono text-xs text-ink-3">
                                    No personal bookmarks yet. Click &ldquo;Add&rdquo; to pin a shortcut.
                                </p>
                            ) : (
                                <ul className="divide-y divide-white/[0.07]">
                                    {links.map(item => (
                                        <li
                                            key={item.id}
                                            className="group flex items-center justify-between gap-3 px-4 py-3 transition-colors hover:bg-surface-hover"
                                        >
                                            <a
                                                href={item.href}
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                className="flex min-w-0 flex-1 items-center gap-3"
                                            >
                                                <span className="truncate text-sm font-medium text-ink">
                                                    {item.label}
                                                </span>
                                                {item.group && (
                                                    <span className="border border-white/10 px-1.5 py-0.5 font-mono text-[9px] tracking-[0.12em] text-ink-3 uppercase">
                                                        {item.group}
                                                    </span>
                                                )}
                                                <span className="hidden truncate font-mono text-[11px] text-ink-3 sm:inline">
                                                    {hostOf(item.href)}
                                                </span>
                                                <ArrowUpRight className="ml-auto h-3.5 w-3.5 shrink-0 text-ink-3 group-hover:text-signal" />
                                            </a>
                                            <button
                                                type="button"
                                                onClick={() => handleRemoveLink(item.id)}
                                                aria-label={`Remove ${item.label}`}
                                                className="p-1 text-ink-3 opacity-60 transition-colors hover:text-seal hover:opacity-100"
                                            >
                                                <Trash2 className="h-3.5 w-3.5" />
                                            </button>
                                        </li>
                                    ))}
                                </ul>
                            )}
                        </section>
                    </div>

                    <div className="space-y-6 lg:col-span-5">
                        <section className="flex flex-col border border-white/[0.09] bg-surface">
                            <div className="flex items-center justify-between border-b border-white/[0.08] px-4 py-3">
                                <div>
                                    <h2 className="font-mono text-xs font-medium tracking-[0.16em] text-ink uppercase">
                                        Scratchpad
                                    </h2>
                                    <p className="mt-0.5 font-mono text-[11px] text-ink-3">
                                        {note.updatedAt
                                            ? `Saved ${new Date(note.updatedAt).toLocaleTimeString("en-GB", { hour12: false })}`
                                            : "Auto-saves on every keystroke"}
                                    </p>
                                </div>
                                <div className="flex items-center gap-1.5">
                                    <button
                                        type="button"
                                        onClick={handleCopyNote}
                                        className="inline-flex items-center gap-1 border border-white/12 px-2 py-1 font-mono text-[10px] tracking-[0.1em] text-ink-2 uppercase transition-colors hover:border-white/30 hover:text-ink"
                                    >
                                        {copiedNote ? <Check className="h-3 w-3 text-signal" /> : <Copy className="h-3 w-3" />}
                                        <span>{copiedNote ? "Copied" : "Copy"}</span>
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => handleNoteChange("")}
                                        className="border border-white/12 px-2 py-1 font-mono text-[10px] tracking-[0.1em] text-ink-3 uppercase transition-colors hover:border-seal/50 hover:text-seal"
                                    >
                                        Clear
                                    </button>
                                </div>
                            </div>

                            <textarea
                                value={note.content}
                                onChange={event => handleNoteChange(event.target.value)}
                                spellCheck={false}
                                aria-label="Personal scratchpad"
                                className="min-h-[320px] w-full resize-y bg-void/50 p-4 font-mono text-xs leading-relaxed text-ink placeholder:text-ink-3 focus:outline-none"
                                placeholder="Quick notes, snippets, homelab commands..."
                            />

                            <div className="flex items-center justify-between border-t border-white/[0.08] px-4 py-2 font-mono text-[10px] tracking-[0.1em] text-ink-3 uppercase">
                                <span>{lineCount} LINES · {note.content.length} CHARS</span>
                                <span>PLAIN / MD</span>
                            </div>
                        </section>

                        <section className="border border-white/[0.09] bg-surface p-4 font-mono text-[11px]">
                            <p className="text-[10px] tracking-[0.18em] text-ink-3 uppercase">Architecture Seams</p>
                            <dl className="mt-3 space-y-2.5 text-ink-2">
                                <div className="flex items-center justify-between gap-2 border-b border-white/[0.06] pb-2">
                                    <dt className="text-ink-3">CONTENT SSOT</dt>
                                    <dd className="text-ink">@hsin19/content (JSON)</dd>
                                </div>
                                <div className="flex items-center justify-between gap-2 border-b border-white/[0.06] pb-2">
                                    <dt className="text-ink-3">STORAGE ADAPTER</dt>
                                    <dd className="text-signal">LocalStorage → API Ready</dd>
                                </div>
                                <div className="flex items-center justify-between gap-2">
                                    <dt className="text-ink-3">REMOTE TARGETS</dt>
                                    <dd className="text-ink-2">CF Workers · Homelab Tunnel</dd>
                                </div>
                            </dl>
                        </section>
                    </div>
                </div>
            </main>
        </div>
    );
}
