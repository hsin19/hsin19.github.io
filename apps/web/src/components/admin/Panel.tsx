import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

/** Every box on the admin page, by what it has to say. What is behind them never moves, so they do without a blur. */
export const GLASS = {
    plain: "rounded-2xl border border-white/12 bg-[#8fc1f5]/[0.09]",
    selected: "rounded-2xl border border-aether/70 bg-aether/15",
    warn: "rounded-2xl border border-amber-400/60 bg-[#8fc1f5]/[0.09]",
    failed: "rounded-2xl border border-red-400/65 bg-[#8fc1f5]/[0.09]",
};

export const PILL =
    "inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/[0.07] px-3.5 py-1.5 font-mono text-xs text-white/90 transition-colors hover:border-white/45 hover:text-white disabled:cursor-not-allowed disabled:opacity-50";

interface PanelProps {
    id: string;
    title: string;
    icon: LucideIcon;
    /** Right end of the title bar. */
    aside?: ReactNode;
    detail?: ReactNode;
    failed?: boolean;
    children: ReactNode;
}

/** A box with a title bar, for lists. */
export function Panel({ id, title, icon: Icon, aside, detail, failed, children }: PanelProps) {
    return (
        <section
            aria-labelledby={`${id}-heading`}
            className={`overflow-hidden ${failed ? GLASS.failed : GLASS.plain}`}
        >
            <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-white/10 px-4 py-3 sm:px-5">
                <div className="flex items-start gap-3">
                    <Icon
                        className={`h-4 w-4 shrink-0 ${failed ? "text-red-400" : "text-aether"}`}
                        aria-hidden="true"
                    />
                    <div>
                        <h2
                            id={`${id}-heading`}
                            className="font-mono text-xs font-medium tracking-[0.16em] text-white uppercase"
                        >
                            {title}
                        </h2>
                        {detail && <p className="mt-1 text-xs text-white/55">{detail}</p>}
                    </div>
                </div>
                {aside}
            </div>
            {children}
        </section>
    );
}

/** Says why there is nothing to show. */
export function Notice({
    title,
    failed,
    children,
}: {
    title?: string;
    failed?: boolean;
    children: ReactNode;
}) {
    return (
        <div className={`p-5 text-sm leading-relaxed ${failed ? GLASS.failed : GLASS.plain}`}>
            {title && (
                <h2 className="mb-1.5 font-mono text-xs font-medium tracking-[0.16em] text-white uppercase">
                    {title}
                </h2>
            )}
            <div className="max-w-2xl text-white/70">{children}</div>
        </div>
    );
}

const SOURCE_DOT = { live: "bg-signal", failed: "bg-red-400", waiting: "bg-white/35" };

/** Where a panel has its data from, and whether that works. */
export function SourceState({
    state,
    children,
}: {
    state: keyof typeof SOURCE_DOT;
    children: string;
}) {
    return (
        <span className="inline-flex items-center gap-2 font-mono text-[11px] tracking-[0.1em] text-white/70 uppercase">
            <span className={`h-1.5 w-1.5 rounded-full ${SOURCE_DOT[state]}`} aria-hidden="true" />
            <span>{children}</span>
        </span>
    );
}
