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
    /** `featured.status` in projects.json. */
    parts: string[];
    /** Null while they are being looked up. */
    stats: Stats | null;
}

/** How a project is doing right now, as the last line of its card. */
export default function ProjectStatus({ parts, stats }: ProjectStatusProps) {
    // Takes its place before the numbers are there, so that they don't push the buttons away from under a finger.
    const shown = parts.flatMap((part) =>
        stats ? (fillIn(part, stats) ?? []) : part.replace(PLACEHOLDER, "00"),
    );
    if (shown.length === 0) return null;
    return (
        <p
            className={`mt-6 border-t border-white/12 pt-4 font-mono text-xs leading-relaxed text-white/85 transition-opacity duration-500 ${stats ? "" : "opacity-0"}`}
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
        </p>
    );
}
