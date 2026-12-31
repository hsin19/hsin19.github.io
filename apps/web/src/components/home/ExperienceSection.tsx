import { experience, type ExperienceEntry, site } from "@hsin19/content";
import { ArrowRight } from "lucide-react";
import { Fragment, useEffect, useRef, useState } from "react";
import { useMediaQuery } from "../../lib/use-media-query.ts";
import { useMotion } from "../../lib/use-motion.ts";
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

function ExperienceRow({
    item,
    current,
    expanded,
    onSelect,
}: {
    item: ExperienceEntry;
    current: boolean;
    /** Its details are open beside the list. */
    expanded: boolean;
    onSelect: (entry: ExperienceEntry) => void;
}) {
    const hasDetails = item.highlights !== undefined && item.highlights.length > 0;
    const className = `path-entry world-glass group relative block w-full rounded-xl border p-4 text-left transition-colors sm:p-5 ${
        item.draft
            ? "border-dashed border-seal/60"
            : expanded
              ? "border-aether/80"
              : hasDetails
                ? "border-white/18 hover:border-white/40"
                : "border-white/18"
    }`;

    const content = (
        <>
            {/* Card has 1px left border, so its padding-box sits at 29px (pl-7) / 41px (sm:pl-10); 11px dot at -29/-41 centers at 5.5px on the left-[5px] w-px spine. */}
            <span
                data-timeline-marker
                className={`absolute top-6 -left-[29px] h-[11px] w-[11px] rounded-full border sm:-left-[41px] ${
                    current
                        ? "border-aether bg-aether shadow-[0_0_14px_rgba(98,229,255,0.85)]"
                        : item.kind === "education"
                          ? "border-white/50 bg-sky-deep"
                          : "border-aether/80 bg-sky-deep"
                }`}
                aria-hidden="true"
            />

            <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                <h3
                    data-heading
                    className="font-sans text-lg font-semibold tracking-tight text-white sm:text-xl"
                >
                    {item.org}
                </h3>
                <span className="font-mono text-xs tracking-[0.08em] text-aether uppercase">
                    {item.start} — {item.end ?? "Present"}
                </span>
            </div>

            <div className="mt-1 flex items-center justify-between gap-3">
                <p className="font-mono text-xs text-white/90">
                    {item.role}
                    {item.location ? ` · ${item.location}` : ""}
                </p>
                {hasDetails && (
                    <ArrowRight
                        className={`h-3.5 w-3.5 shrink-0 transition-all duration-200 group-hover:translate-x-0.5 group-hover:text-aether ${
                            expanded ? "translate-x-0.5 text-aether" : "text-white/45"
                        }`}
                        aria-hidden="true"
                    />
                )}
            </div>

            {/* All there is to say. A degree already says it in its title. */}
            {!hasDetails && item.kind === "work" && (
                <p className="mt-2.5 text-sm leading-relaxed text-white/85">{item.summary}</p>
            )}

            {import.meta.env.DEV && item.todo && (
                <p className="mt-2.5 border-t border-dashed border-seal/40 pt-2 font-mono text-xs text-seal">
                    DEV TODO: {item.todo}
                </p>
            )}
        </>
    );

    const id = `experience-${item.id}`;
    if (!hasDetails) {
        return (
            <div id={id} className={className}>
                {content}
            </div>
        );
    }
    return (
        <button
            id={id}
            type="button"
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
        <div className="relative flex items-center gap-2 py-2.5 pl-1 font-mono text-xs tracking-[0.14em] text-white/75 uppercase">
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
    /** The last one chosen, also while its details close. */
    const [selected, setSelected] = useState<ExperienceEntry | null>(null);
    const [open, setOpen] = useState(false);
    const besideList = useMediaQuery(BESIDE_LIST);

    const visibleEntries = import.meta.env.DEV
        ? experience
        : experience.filter((item) => !item.draft);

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

        const items = gsap.utils.toArray<HTMLElement>(".path-entry");
        for (const item of items) {
            if (item.getBoundingClientRect().top <= window.innerHeight * 0.95) continue;
            gsap.from(item, {
                y: 22,
                opacity: 0,
                duration: 0.65,
                ease: "power3.out",
                clearProps: "transform,opacity",
                scrollTrigger: {
                    trigger: item,
                    start: "top 90%",
                    once: true,
                },
            });
        }
    });

    const select = (entry: ExperienceEntry) => {
        setOpen(!(open && entry === selected));
        setSelected(entry);
    };
    const close = () => setOpen(false);

    // The list scrolls away and the details beside it don't, so they close when the visitor turns to another page.
    useEffect(() => {
        if (!open || !besideList) return;
        const onScroll = () => {
            if (!sectionRef.current) return;
            const { top, bottom, height } = sectionRef.current.getBoundingClientRect();
            const screen = window.innerHeight;
            if (top > screen * 0.1 || bottom < Math.min(screen, height) * 0.9) setOpen(false);
        };
        window.addEventListener("scroll", onScroll, { passive: true });
        return () => window.removeEventListener("scroll", onScroll);
    }, [open, besideList]);

    return (
        // Lets the pointer through to the details, which lie under it.
        <section
            id="path"
            ref={sectionRef}
            className="pointer-events-none relative overflow-x-clip py-24 sm:py-36"
        >
            <div className="mx-auto max-w-7xl px-5 sm:px-8">
                {/* Anchored on the left sky flank so the colossal spiraled trunk stays open on the right. */}
                <div className="path-list pointer-events-auto max-w-xl">
                    <div className="relative isolate mb-10">
                        <div
                            className="section-scrim pointer-events-none absolute -inset-x-24 -inset-y-20 -z-10 sm:-inset-x-36 sm:-inset-y-28"
                            aria-hidden="true"
                        />
                        <SectionLabel>Path</SectionLabel>
                        <h2 className="hero-text-shadow mt-2.5 font-display text-3xl font-semibold tracking-[0.03em] text-white sm:text-5xl">
                            {site.experience.title}
                        </h2>
                    </div>

                    <ol ref={listRef} className="relative space-y-4 pl-7 sm:pl-10">
                        <span
                            className="pointer-events-none absolute top-2 bottom-2 left-[5px] w-px bg-white/25"
                            aria-hidden="true"
                        />
                        <span
                            className="path-spine-fill pointer-events-none absolute top-2 bottom-2 left-[5px] w-px origin-top bg-aether"
                            aria-hidden="true"
                        />

                        {toBlocks(visibleEntries).map((block) => {
                            const [newest] = block.entries;
                            const oldest = block.entries.at(-1);
                            if (!newest || !oldest) return null;

                            if (block.entries.length === 1) {
                                return (
                                    <li key={newest.id}>
                                        <ExperienceRow
                                            item={newest}
                                            current={newest === visibleEntries[0]}
                                            expanded={besideList && open && newest === selected}
                                            onSelect={select}
                                        />
                                    </li>
                                );
                            }

                            return (
                                <li key={newest.id}>
                                    <div className="hero-text-shadow mb-2 flex flex-wrap items-baseline justify-between gap-2 font-mono text-xs tracking-[0.16em] uppercase">
                                        <span className="text-white">{block.group}</span>
                                        <span className="text-white/70">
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
                                                current={item === visibleEntries[0]}
                                                expanded={besideList && open && item === selected}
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
                <ExperiencePanel entry={selected} open={open} onClose={close} />
            ) : (
                open && selected && <ExperienceDialog entry={selected} onClose={close} />
            )}
        </section>
    );
}
