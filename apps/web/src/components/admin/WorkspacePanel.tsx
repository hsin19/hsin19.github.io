import { ArrowUpRight, Check, Copy, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import type { QuickLink, ScratchpadNote } from "../../contracts/admin.ts";
import { getClipboard } from "../../lib/browser-apis.ts";

export type NoteSaveStatus = "idle" | "dirty" | "saving" | "saved" | "error";

interface WorkspacePanelProps {
    storageLabel: string;
    loading: boolean;
    loadError: string | null;
    links: QuickLink[];
    note: ScratchpadNote;
    noteSaveStatus: NoteSaveStatus;
    noteSaveError: string | null;
    linksSaveError: string | null;
    onSaveLinks: (links: QuickLink[]) => void;
    onSaveNote: (note: ScratchpadNote) => void;
    onRetryNote: () => void;
    onRetryLinks: () => void;
    onRetryLoad: () => void;
}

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

function formatSavedTime(iso: string): string | null {
    const ms = Date.parse(iso);
    if (!Number.isFinite(ms)) return null;
    return new Date(ms).toLocaleTimeString("en-GB", { hour12: false });
}

export default function WorkspacePanel({
    storageLabel,
    loading,
    loadError,
    links,
    note,
    noteSaveStatus,
    noteSaveError,
    linksSaveError,
    onSaveLinks,
    onSaveNote,
    onRetryNote,
    onRetryLinks,
    onRetryLoad,
}: WorkspacePanelProps) {
    const [showAdd, setShowAdd] = useState(false);
    const [newLabel, setNewLabel] = useState("");
    const [newHref, setNewHref] = useState("");
    const [newGroup, setNewGroup] = useState("");
    const [formError, setFormError] = useState("");
    const [copiedNote, setCopiedNote] = useState(false);

    const handleAddLink = (event: React.SubmitEvent<HTMLFormElement>) => {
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
        onSaveLinks([created, ...links]);
        setNewLabel("");
        setNewHref("");
        setNewGroup("");
        setFormError("");
        setShowAdd(false);
    };

    const handleRemoveLink = (id: string) => {
        onSaveLinks(links.filter((item) => item.id !== id));
    };

    const handleNoteChange = (content: string) => {
        onSaveNote({
            content,
            updatedAt: new Date().toISOString(),
        });
    };

    const handleCopyNote = async () => {
        const clipboard = getClipboard();
        if (!clipboard?.writeText) return;
        try {
            await clipboard.writeText(note.content);
            setCopiedNote(true);
            window.setTimeout(() => setCopiedNote(false), 1400);
        } catch {
            // Clipboard permission denied; leave button un-toggled.
        }
    };

    const lineCount = note.content ? note.content.split("\n").length : 0;
    const savedTime = note.updatedAt ? formatSavedTime(note.updatedAt) : null;

    if (loading) {
        return (
            <section className="border border-white/[0.09] bg-surface p-6 font-mono text-xs text-ink-3">
                Loading synced workspace...
            </section>
        );
    }

    if (loadError) {
        return (
            <section className="flex flex-wrap items-center justify-between gap-4 border border-seal/40 bg-surface p-6 font-mono text-xs">
                <div className="space-y-1">
                    <p className="tracking-[0.12em] text-ink uppercase">
                        Failed to load synced workspace
                    </p>
                    <p className="text-seal">{loadError}</p>
                </div>
                <button
                    type="button"
                    onClick={onRetryLoad}
                    className="border border-seal/60 px-3 py-1.5 text-[11px] tracking-[0.1em] text-seal uppercase transition-colors hover:bg-seal hover:text-void"
                >
                    Retry Load
                </button>
            </section>
        );
    }

    return (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <section className="border border-white/[0.09] bg-surface lg:col-span-7">
                <div className="flex items-center justify-between border-b border-white/[0.08] px-4 py-3">
                    <div>
                        <h2 className="font-mono text-xs font-medium tracking-[0.16em] text-ink uppercase">
                            Quick Links
                        </h2>
                        <p className="mt-0.5 font-mono text-[11px] text-ink-3">
                            Personal bookmarks · {storageLabel}
                        </p>
                    </div>
                    <button
                        type="button"
                        onClick={() => {
                            setShowAdd((prev) => !prev);
                            setFormError("");
                        }}
                        className="inline-flex items-center gap-1 border border-white/15 bg-void px-2.5 py-1 font-mono text-[10px] tracking-[0.12em] text-ink uppercase transition-colors hover:border-signal/60 hover:text-signal"
                    >
                        <Plus className="h-3 w-3" />
                        <span>{showAdd ? "Cancel" : "Add"}</span>
                    </button>
                </div>

                {linksSaveError && (
                    <div className="flex items-center justify-between gap-2 border-b border-seal/40 bg-void/80 px-4 py-2 font-mono text-[11px] text-seal">
                        <span>{linksSaveError}</span>
                        <button
                            type="button"
                            onClick={onRetryLinks}
                            className="shrink-0 border border-seal/60 px-2 py-0.5 text-[10px] tracking-[0.1em] uppercase transition-colors hover:bg-seal hover:text-void"
                        >
                            Retry
                        </button>
                    </div>
                )}

                {showAdd && (
                    <form
                        onSubmit={handleAddLink}
                        className="space-y-3 border-b border-white/[0.08] bg-void/60 p-4"
                    >
                        <div className="grid gap-2.5 sm:grid-cols-3">
                            <input
                                type="text"
                                aria-label="Bookmark label"
                                value={newLabel}
                                onChange={(event) => setNewLabel(event.target.value)}
                                placeholder="Label (e.g. Grafana)"
                                className="border border-white/12 bg-surface px-3 py-2 font-mono text-xs text-ink placeholder:text-ink-3 focus:border-signal focus:outline-none"
                            />
                            <input
                                type="text"
                                aria-label="Bookmark URL"
                                value={newHref}
                                onChange={(event) => setNewHref(event.target.value)}
                                placeholder="https://..."
                                className="border border-white/12 bg-surface px-3 py-2 font-mono text-xs text-ink placeholder:text-ink-3 focus:border-signal focus:outline-none"
                            />
                            <input
                                type="text"
                                aria-label="Bookmark tag"
                                value={newGroup}
                                onChange={(event) => setNewGroup(event.target.value)}
                                placeholder="Tag (optional)"
                                className="border border-white/12 bg-surface px-3 py-2 font-mono text-xs text-ink placeholder:text-ink-3 focus:border-signal focus:outline-none"
                            />
                        </div>
                        {formError && (
                            <p className="font-mono text-[11px] text-seal">{formError}</p>
                        )}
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
                        {links.map((item) => (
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

            <section className="flex flex-col border border-white/[0.09] bg-surface lg:col-span-5">
                <div className="flex items-center justify-between border-b border-white/[0.08] px-4 py-3">
                    <div>
                        <h2 className="font-mono text-xs font-medium tracking-[0.16em] text-ink uppercase">
                            Scratchpad
                        </h2>
                        <p className="mt-0.5 font-mono text-[11px] text-ink-3">
                            {noteSaveStatus === "dirty" ? (
                                "Unsaved changes..."
                            ) : noteSaveStatus === "saving" ? (
                                "Saving..."
                            ) : noteSaveStatus === "error" ? (
                                <span className="text-seal">{noteSaveError ?? "Save failed"}</span>
                            ) : savedTime ? (
                                `Saved ${savedTime}`
                            ) : (
                                "Auto-saves while typing"
                            )}
                        </p>
                    </div>
                    <div className="flex items-center gap-1.5">
                        {noteSaveStatus === "error" && (
                            <button
                                type="button"
                                onClick={onRetryNote}
                                className="border border-seal/60 px-2 py-1 font-mono text-[10px] tracking-[0.1em] text-seal uppercase transition-colors hover:bg-seal hover:text-void"
                            >
                                Retry
                            </button>
                        )}
                        <button
                            type="button"
                            onClick={() => void handleCopyNote()}
                            className="inline-flex items-center gap-1 border border-white/12 px-2 py-1 font-mono text-[10px] tracking-[0.1em] text-ink-2 uppercase transition-colors hover:border-white/30 hover:text-ink"
                        >
                            {copiedNote ? (
                                <Check className="h-3 w-3 text-signal" />
                            ) : (
                                <Copy className="h-3 w-3" />
                            )}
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
                    onChange={(event) => handleNoteChange(event.target.value)}
                    spellCheck={false}
                    aria-label="Personal scratchpad"
                    className="min-h-[320px] w-full resize-y bg-void/50 p-4 font-mono text-xs leading-relaxed text-ink placeholder:text-ink-3 focus:outline-none"
                    placeholder="Quick notes, snippets, homelab commands..."
                />

                <div className="flex items-center justify-between border-t border-white/[0.08] px-4 py-2 font-mono text-[10px] tracking-[0.1em] text-ink-3 uppercase">
                    <span>
                        {lineCount} LINES · {note.content.length} CHARS
                    </span>
                    <span>PLAIN / MD</span>
                </div>
            </section>
        </div>
    );
}
