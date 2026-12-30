import type { ExperienceEntry } from "@hsin19/content";
import { X } from "lucide-react";
import { useEffect } from "react";
import { createPortal } from "react-dom";

interface ExperienceDrawerProps {
    entry: ExperienceEntry | null;
    onClose: () => void;
}

export default function ExperienceDrawer({ entry, onClose }: ExperienceDrawerProps) {
    useEffect(() => {
        if (!entry) return;
        const prevOverflow = document.documentElement.style.overflow;
        document.documentElement.style.overflow = "hidden";
        const onKeyDown = (event: KeyboardEvent) => {
            if (event.key === "Escape") onClose();
        };
        window.addEventListener("keydown", onKeyDown);
        return () => {
            document.documentElement.style.overflow = prevOverflow;
            window.removeEventListener("keydown", onKeyDown);
        };
    }, [entry, onClose]);

    if (!entry) return null;

    return createPortal(
        <div className="past-bars relative z-50">
            <div
                data-lenis-prevent
                className="fixed inset-x-0 -top-(--bleed-top) -bottom-(--bleed-bottom) flex justify-end overscroll-contain bg-sky-deep/50 backdrop-blur-[3px]"
                role="dialog"
                aria-modal="true"
                aria-label={entry.org}
                onClick={onClose}
            >
                <div
                    data-lenis-prevent
                    className="flex h-full w-full max-w-2xl flex-col overflow-y-auto overscroll-contain border-l border-white/18 bg-sky-deep/84 px-6 pt-[calc(1.5rem+var(--bleed-top))] pb-[calc(1.5rem+var(--bleed-bottom))] shadow-[0_0_80px_rgba(0,0,0,0.75)] backdrop-blur-2xl sm:px-8 sm:pt-[calc(2rem+var(--bleed-top))] sm:pb-[calc(2rem+var(--bleed-bottom))]"
                    onClick={(event) => event.stopPropagation()}
                >
                    <div className="flex items-start justify-between gap-4 border-b border-white/12 pb-5">
                        <div>
                            <p className="font-mono text-xs tracking-[0.18em] text-aether uppercase">
                                {entry.group ? `${entry.group} · ` : ""}
                                {entry.start} — {entry.end ?? "Present"}
                            </p>
                            <h3 className="mt-2 font-sans text-2xl font-semibold tracking-tight text-white sm:text-3xl">
                                {entry.org}
                            </h3>
                            <p className="mt-1.5 font-mono text-xs text-white/80">
                                {entry.role}
                                {entry.location ? ` · ${entry.location}` : ""}
                            </p>
                        </div>

                        <button
                            type="button"
                            onClick={onClose}
                            aria-label="Close details"
                            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-white/20 text-white/75 transition-colors hover:border-white/50 hover:text-white"
                        >
                            <X className="h-4 w-4" />
                        </button>
                    </div>

                    <div className="mt-6 space-y-6">
                        <p className="text-base leading-relaxed font-medium text-white/95">
                            {entry.summary}
                        </p>

                        {entry.highlights && entry.highlights.length > 0 && (
                            <ul className="space-y-3 text-sm leading-relaxed text-white/85">
                                {entry.highlights.map((highlight) => (
                                    <li key={highlight} className="flex gap-2.5">
                                        <span
                                            className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-aether"
                                            aria-hidden="true"
                                        />
                                        <span>{highlight}</span>
                                    </li>
                                ))}
                            </ul>
                        )}

                        {entry.stack && entry.stack.length > 0 && (
                            <div className="flex flex-wrap gap-2 border-t border-white/12 pt-5">
                                {entry.stack.map((tech) => (
                                    <span
                                        key={tech}
                                        className="rounded-full border border-white/15 bg-white/[0.05] px-3 py-1 font-mono text-xs tracking-[0.06em] text-white/80 uppercase"
                                    >
                                        {tech}
                                    </span>
                                ))}
                            </div>
                        )}

                        {import.meta.env.DEV && entry.todo && (
                            <p className="border-t border-dashed border-seal/40 pt-3 font-mono text-xs text-seal">
                                DEV TODO: {entry.todo}
                            </p>
                        )}
                    </div>
                </div>
            </div>
        </div>,
        document.body,
    );
}
