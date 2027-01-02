import type { StatName, Stats } from "@hsin19/content";

const NUMBER = new Intl.NumberFormat("en-US", { maximumFractionDigits: 1 });
const PLACEHOLDER = /\{(\w+)\}/g;

/** Null when one of the numbers in it is unknown. */
function fillIn(part: string, stats: Stats): string | null {
    const names = [...part.matchAll(PLACEHOLDER)].map(([, name]) => name as StatName);
    if (names.some((name) => stats[name] === undefined)) return null;
    return part.replace(PLACEHOLDER, (_, name: StatName) => NUMBER.format(stats[name] ?? 0));
}

interface ProjectStatusProps {
    /** `status` in projects.json. */
    parts: string[];
    /** Null while they are being looked up. */
    stats: Stats | null;
    /** What sets it apart from the text above it. */
    className: string;
}

/** How a project is doing right now, in one line. A span, because it is also part of a button. */
export default function ProjectStatus({ parts, stats, className }: ProjectStatusProps) {
    // Takes its place before the numbers are there, so that they don't push the buttons away from under a finger.
    const shown = parts.flatMap((part) =>
        stats ? (fillIn(part, stats) ?? []) : part.replace(PLACEHOLDER, "00"),
    );
    if (shown.length === 0) return null;
    return (
        <span
            className={`${className} block font-mono text-xs leading-relaxed text-white/85 transition-opacity duration-500 ${stats ? "" : "opacity-0"}`}
            aria-hidden={!stats}
        >
            <span className="mr-2.5 inline-flex items-center gap-1.5 tracking-[0.16em] text-signal uppercase">
                <span className="relative h-1.5 w-1.5" aria-hidden="true">
                    <span className="absolute inset-0 rounded-full bg-signal opacity-75 [animation-duration:2.8s] animate-ping" />
                    <span className="absolute inset-0 rounded-full bg-signal" />
                </span>
                <span>Live</span>
            </span>
            {/* Lines only break after a dot. */}
            {shown.map((text) => text.replaceAll(" ", "\u00a0")).join("\u00a0· ")}
        </span>
    );
}
