import { experience, type ExperienceEntry, site } from "@hsin19/content";
import { Plus } from "lucide-react";
import { Fragment, useEffect, useRef, useState } from "react";
import { useFadeAtTop } from "../../lib/use-fade-at-top.ts";
import { useMediaQuery } from "../../lib/use-media-query.ts";
import { riseIntoView, useMotion } from "../../lib/use-motion.ts";
import { ExperienceDialog, ExperiencePanel } from "./ExperienceDetails.tsx";
import SectionLabel from "./SectionLabel.tsx";

/** From here on there is room for the details beside the list. Without motion there is no picture for them to lie on. */
const BESIDE_LIST =
    "(orientation: landscape) and (min-width: 80rem) and (prefers-reduced-motion: no-preference)";

interface TimelineBlock {
    group?: string;
    entries: ExperienceEntry[];
}

function toBlocks(entries: ExperienceEntry[]): TimelineBlock[] {
    const blocks: TimelineBlock[] = [];
    for (const item of entries) {
        const last = blocks.at(-1);
        if (item.group !== undefined && last?.group === item.group) {
            last.entries.push(item);
        } else {
            blocks.push({ group: item.group, entries: [item] });
        }
    }
    return blocks;
}

/** Recent core roles carry the narrative; earlier roles and education sit compactly below. */
const isPrimary = (entry: ExperienceEntry) =>
    entry.kind === "work" && (entry.highlights?.length ?? 0) >= 3;

function ExperienceRow({
    item,
    current,
    primary,
    expanded,
    onSelect,
}: {
    item: ExperienceEntry;
    current: boolean;
    primary: boolean;
    /** Its details are open beside the list. */
    expanded: boolean;
    onSelect: (entry: ExperienceEntry) => void;
}) {
    const hasDetails = item.highlights !== undefined && item.highlights.length > 0;
    const className = `path-entry world-glass group relative block w-full rounded-xl border text-left transition-colors ${
        primary ? "px-4 py-3.5 sm:px-5 sm:py-4" : "px-4 py-2.5 sm:px-5 sm:py-3"
    } ${
        expanded
            ? "border-aether/80"
            : hasDetails
              ? "border-white/18 hover:border-white/40"
              : "border-white/18"
    }`;

    const content = (
        <>
            {/* Row has 1px left border, so its padding-box sits at 29px (pl-7) / 41px (sm:pl-10); 11px dot at -29/-41 and 9px dot at -28/-40 both center at 5.5px on the left-[5px] w-px spine. */}
            <span
                data-timeline-marker
                className={`absolute rounded-full border transition-colors ${
                    primary
                        ? "top-5 -left-[29px] h-[11px] w-[11px] sm:top-6 sm:-left-[41px]"
                        : "top-4 -left-[28px] h-[9px] w-[9px] sm:top-4.5 sm:-left-[40px]"
                } ${
                    current || expanded
                        ? "border-aether bg-aether shadow-[0_0_14px_rgba(98,229,255,0.85)]"
                        : item.kind === "education"
                          ? "border-white/45 bg-sky-deep"
                          : primary
                            ? "border-aether/80 bg-sky-deep"
                            : "border-white/55 bg-sky-deep"
                }`}
                aria-hidden="true"
            />

            <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
                <h3
                    data-heading
                    className={`font-sans tracking-tight transition-colors ${
                        primary
                            ? "text-lg font-semibold text-white sm:text-xl"
                            : "text-[15px] font-medium text-white/85 group-hover:text-white sm:text-base"
                    }`}
                >
                    {item.org}
                </h3>
                <span
                    className={`font-mono text-xs tracking-[0.08em] uppercase ${
                        primary || expanded ? "text-aether" : "text-white/55"
                    }`}
                >
                    {item.start} — {item.end ?? "Present"}
                </span>
            </div>

            <div className="mt-0.5 flex items-center justify-between gap-3">
                <p className={`font-mono text-xs ${primary ? "text-white/85" : "text-white/65"}`}>
                    {item.role}
                    {item.location ? ` · ${item.location}` : ""}
                </p>
                {hasDetails && (
                    // Turned, it is the cross that closes: a click on the open one does.
                    <Plus
                        className={`h-3.5 w-3.5 shrink-0 transition-all duration-200 group-hover:text-aether ${
                            expanded ? "rotate-45 text-aether" : "text-white/55"
                        }`}
                        aria-hidden="true"
                    />
                )}
            </div>

            {/* Primary roles show their summary upfront so visitors don't have to click to see scope; non-expandable work rows show all there is to say. */}
            {primary && (
                <p className="mt-2 text-sm leading-relaxed text-white/75">{item.summary}</p>
            )}
            {!hasDetails && item.kind === "work" && (
                <p className="mt-1.5 text-xs leading-relaxed text-white/70">{item.summary}</p>
            )}
        </>
    );

    const id = `experience-${item.id}`;
    if (!hasDetails) {
        return (
            <div id={id} data-fades-at-top className={className}>
                {content}
            </div>
        );
    }
    return (
        <button
            id={id}
            type="button"
            data-fades-at-top
            data-interactive=""
            data-expanded={expanded || undefined}
            aria-expanded={expanded}
            onClick={() => onSelect(item)}
            className={className}
        >
            {content}
        </button>
    );
}

function TransferMark({ to }: { to: ExperienceEntry }) {
    return (
        <div
            data-fades-at-top
            className="relative flex items-center gap-2 py-2 pl-4 font-mono text-xs tracking-[0.14em] text-white/70 uppercase sm:pl-5"
        >
            {/* Transfer row has no border (padding-box at 28px / 40px); 9px diamond at -27/-39 centers at 5.5px on the spine. */}
            <span
                data-timeline-marker
                className="absolute top-1/2 -left-[27px] h-[9px] w-[9px] -translate-y-1/2 rotate-45 border border-aether/80 bg-sky-deep sm:-left-[39px]"
                aria-hidden="true"
            />
            <span className="text-aether">↑</span>
            <span>Intra-group transfer · {to.start}</span>
        </div>
    );
}

export default function ExperienceSection() {
    const sectionRef = useRef<HTMLElement>(null);
    const listRef = useRef<HTMLOListElement>(null);
    const defaultEntry = experience.find((entry) => (entry.highlights?.length ?? 0) > 0) ?? null;
    /** Shown beside the list on wide landscape screens; defaults to the current role on arrival. */
    const [panelEntry, setPanelEntry] = useState<ExperienceEntry | null>(defaultEntry);
    const [panelDismissed, setPanelDismissed] = useState(false);
    const [inView, setInView] = useState(false);
    /** Modal details for screens without room beside the list. */
    const [dialogEntry, setDialogEntry] = useState<ExperienceEntry | null>(null);
    const besideList = useMediaQuery(BESIDE_LIST);

    useFadeAtTop(sectionRef);

    useMotion(sectionRef, (gsap) => {
        if (!listRef.current) return;

        gsap.fromTo(
            ".path-spine-fill",
            { scaleY: 0 },
            {
                scaleY: 1,
                ease: "none",
                scrollTrigger: {
                    trigger: listRef.current,
                    start: "top 68%",
                    end: "bottom 75%",
                    scrub: true,
                },
            },
        );

        riseIntoView(gsap, gsap.utils.toArray<HTMLElement>(".path-entry"));
    });

    // Opens the side panel automatically once the visitor lands on #path, and closes it as they leave for another page.
    useEffect(() => {
        if (!besideList) return;
        const update = () => {
            if (!sectionRef.current) return;
            const { top, bottom, height } = sectionRef.current.getBoundingClientRect();
            const screen = window.innerHeight;
            const visible = top <= screen * 0.1 && bottom >= Math.min(screen, height) * 0.9;
            setInView(visible);
            if (!visible) setPanelDismissed(false);
        };
        update();
        window.addEventListener("scroll", update, { passive: true });
        window.addEventListener("resize", update, { passive: true });
        return () => {
            window.removeEventListener("scroll", update);
            window.removeEventListener("resize", update);
        };
    }, [besideList]);

    const panelOpen = besideList && inView && !panelDismissed && panelEntry !== null;

    const select = (entry: ExperienceEntry) => {
        if (besideList) {
            if (panelOpen && entry === panelEntry) {
                setPanelDismissed(true);
            } else {
                setPanelEntry(entry);
                setPanelDismissed(false);
                setInView(true);
            }
            return;
        }
        setDialogEntry((prev) => (prev === entry ? null : entry));
    };

    const blocks = toBlocks(experience);
    const firstEarlierIndex = blocks.findIndex(
        (block) => !block.entries.some((entry) => isPrimary(entry)),
    );

    return (
        // Lets the pointer through to the details, which lie under it.
        <section
            id="path"
            data-side="path"
            ref={sectionRef}
            className="pointer-events-none relative overflow-x-clip pt-24 pb-20 sm:pt-[clamp(4.5rem,11svh,6.5rem)] sm:pb-28"
        >
            <div className="mx-auto max-w-7xl px-5 sm:px-8">
                {/* Anchored on the left sky flank so the colossal spiraled trunk stays open beside it. */}
                <div className="path-list pointer-events-auto max-w-lg">
                    <div className="relative isolate mb-8">
                        <div
                            className="section-scrim pointer-events-none absolute -inset-x-24 -inset-y-20 -z-10 sm:-inset-x-36 sm:-inset-y-28"
                            aria-hidden="true"
                        />
                        {/* Without the scrim, whose end would show as an edge across the sky. */}
                        <div data-fades-at-top>
                            <SectionLabel>Path</SectionLabel>
                            <h2 className="hero-text-shadow mt-2.5 font-display text-3xl font-semibold tracking-[0.03em] text-white sm:text-5xl">
                                {site.experience.title}
                            </h2>
                            <p className="hero-sub-shadow mt-3 max-w-md text-sm leading-relaxed text-white/80 sm:text-[15px]">
                                {site.experience.intro}
                            </p>
                        </div>
                    </div>

                    <ol ref={listRef} className="relative space-y-2.5 pl-7 sm:pl-10">
                        <span
                            data-fades-at-top
                            className="pointer-events-none absolute top-2 bottom-2 left-[5px] w-px bg-white/25"
                            aria-hidden="true"
                        >
                            <span className="path-spine-fill absolute inset-0 origin-top bg-aether" />
                        </span>

                        {blocks.map((block, blockIndex) => {
                            const [newest] = block.entries;
                            const oldest = block.entries.at(-1);
                            if (!newest || !oldest) return null;
                            const startsEarlier = blockIndex === firstEarlierIndex;

                            if (block.entries.length === 1) {
                                return (
                                    <li key={newest.id} className={startsEarlier ? "pt-4" : ""}>
                                        {startsEarlier && (
                                            <p
                                                data-fades-at-top
                                                className="mb-2 px-4 font-mono text-[11px] tracking-[0.18em] text-white/50 uppercase sm:px-5"
                                            >
                                                Earlier
                                            </p>
                                        )}
                                        <ExperienceRow
                                            item={newest}
                                            current={newest === experience[0]}
                                            primary={isPrimary(newest)}
                                            expanded={panelOpen && newest === panelEntry}
                                            onSelect={select}
                                        />
                                    </li>
                                );
                            }

                            return (
                                <li key={newest.id} className={startsEarlier ? "pt-4" : ""}>
                                    <div
                                        data-fades-at-top
                                        className="hero-text-shadow mb-1.5 flex flex-wrap items-baseline justify-between gap-2 px-4 font-mono text-xs tracking-[0.16em] uppercase sm:px-5"
                                    >
                                        <span className="text-sunlit">{block.group}</span>
                                        <span className="text-white/65">
                                            {oldest.start} — {newest.end ?? "Present"}
                                        </span>
                                    </div>
                                    {block.entries.map((item, index) => (
                                        <Fragment key={item.id}>
                                            {index > 0 && (
                                                <TransferMark
                                                    to={block.entries[index - 1] ?? item}
                                                />
                                            )}
                                            <ExperienceRow
                                                item={item}
                                                current={item === experience[0]}
                                                primary={isPrimary(item)}
                                                expanded={panelOpen && item === panelEntry}
                                                onSelect={select}
                                            />
                                        </Fragment>
                                    ))}
                                </li>
                            );
                        })}
                    </ol>
                </div>
            </div>

            {besideList ? (
                <ExperiencePanel
                    entry={panelEntry}
                    open={panelOpen}
                    onClose={() => setPanelDismissed(true)}
                />
            ) : (
                dialogEntry && (
                    <ExperienceDialog entry={dialogEntry} onClose={() => setDialogEntry(null)} />
                )
            )}
        </section>
    );
}
