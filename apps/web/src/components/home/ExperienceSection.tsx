import { useGSAP } from "@gsap/react";
import { experience, type ExperienceEntry, profile } from "@hsin19/content";
import gsap from "gsap";
import { Fragment, useRef } from "react";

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

function ExperienceCard({ item, current }: { item: ExperienceEntry; current: boolean }) {
    return (
        <div
            className={`path-entry relative border border-white/[0.08] bg-surface/65 p-5 sm:p-6 ${item.draft ? "border-dashed border-seal/60" : ""}`}
        >
            {/* Card has 1px left border, so its padding-box sits at 29px (pl-7) / 41px (sm:pl-10); 11px dot at -29/-41 centers at 5.5px on the left-[5px] w-px spine. */}
            <span
                data-timeline-marker
                className={`absolute top-6 -left-[29px] h-[11px] w-[11px] rounded-full border sm:-left-[41px] ${
                    current
                        ? "border-signal bg-signal shadow-[0_0_12px_rgba(61,220,132,0.7)]"
                        : item.kind === "education"
                          ? "border-white/40 bg-void"
                          : "border-signal/70 bg-void"
                }`}
                aria-hidden="true"
            />

            <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h3 className="font-display text-xl font-bold tracking-tight text-ink">
                    {item.org}
                </h3>
                <span className="font-mono text-[11px] tracking-[0.08em] text-ink-3 uppercase">
                    {item.start} — {item.end ?? "Present"}
                </span>
            </div>

            <p className="mt-1 font-mono text-xs text-signal/90">
                {item.role}
                {item.location ? ` · ${item.location}` : ""}
            </p>

            <p className="mt-3 text-sm leading-relaxed text-ink-2">{item.summary}</p>

            {item.highlights && item.highlights.length > 0 && (
                <ul className="mt-3.5 space-y-2 border-t border-white/[0.06] pt-3.5 text-[13px] leading-relaxed text-ink/85">
                    {item.highlights.map((highlight) => (
                        <li key={highlight} className="flex gap-2.5">
                            <span
                                className="mt-2 h-1 w-1 shrink-0 rounded-full bg-signal/80"
                                aria-hidden="true"
                            />
                            <span>{highlight}</span>
                        </li>
                    ))}
                </ul>
            )}

            {item.stack && item.stack.length > 0 && (
                <p className="mt-4 font-mono text-[11px] tracking-[0.06em] text-ink-3 uppercase">
                    {item.stack.join(" / ")}
                </p>
            )}

            {import.meta.env.DEV && item.todo && (
                <p className="mt-3 border-t border-dashed border-seal/40 pt-2.5 font-mono text-[11px] text-seal">
                    DEV TODO: {item.todo}
                </p>
            )}
        </div>
    );
}

function TransferMark({ to }: { to: ExperienceEntry }) {
    return (
        <div className="relative flex items-center gap-2 py-3 pl-1 font-mono text-[10px] tracking-[0.14em] text-ink-3 uppercase">
            {/* Transfer row has no border (padding-box at 28px / 40px); 9px diamond at -27/-39 centers at 5.5px on the spine. */}
            <span
                data-timeline-marker
                className="absolute top-1/2 -left-[27px] h-[9px] w-[9px] -translate-y-1/2 rotate-45 border border-signal/70 bg-void sm:-left-[39px]"
                aria-hidden="true"
            />
            <span className="text-signal/80">↑</span>
            <span>Intra-group transfer · {to.start}</span>
        </div>
    );
}

export default function ExperienceSection() {
    const sectionRef = useRef<HTMLElement>(null);
    const listRef = useRef<HTMLOListElement>(null);

    const visibleEntries = import.meta.env.DEV
        ? experience
        : experience.filter((item) => !item.draft);

    useGSAP(
        () => {
            const mm = gsap.matchMedia();
            mm.add("(prefers-reduced-motion: no-preference)", () => {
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
                        y: 20,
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
        },
        { scope: sectionRef },
    );

    return (
        <section id="path" ref={sectionRef} className="border-t border-white/[0.08] py-20 sm:py-28">
            <div className="mx-auto grid max-w-7xl gap-12 px-5 sm:px-8 lg:grid-cols-12 lg:gap-12">
                <div className="space-y-6 lg:sticky lg:top-20 lg:col-span-4 lg:max-h-[calc(100svh-6rem)] lg:self-start lg:overflow-y-auto lg:pr-2">
                    <div>
                        <p className="font-mono text-[11px] tracking-[0.2em] text-signal uppercase">
                            Experience Path
                        </p>
                        <h2 className="mt-2.5 font-display text-3xl font-bold tracking-[-0.03em] text-ink sm:text-5xl">
                            Where I&apos;ve been.
                        </h2>
                        <p className="mt-3 text-sm leading-relaxed text-ink-2">
                            From industrial pharmaceutical machinery control systems to backend
                            platforms, edge utilities, and self-hosted homelab services.
                        </p>
                    </div>

                    <div className="border-t border-white/[0.08] pt-5">
                        <p className="mb-3 font-mono text-[10px] tracking-[0.18em] text-ink-3 uppercase">
                            Core Capabilities
                        </p>
                        <dl className="space-y-2.5">
                            {profile.skills.map((skill) => (
                                <div key={skill.group}>
                                    <dt className="font-mono text-[10px] tracking-[0.14em] text-ink-3 uppercase">
                                        {skill.group}
                                    </dt>
                                    <dd className="mt-0.5 font-mono text-[11px] leading-snug text-ink-2">
                                        {skill.items.join(" · ")}
                                    </dd>
                                </div>
                            ))}
                        </dl>
                    </div>
                </div>

                <div className="lg:col-span-8">
                    <ol ref={listRef} className="relative space-y-10 pl-7 sm:pl-10">
                        <span
                            className="pointer-events-none absolute top-2 bottom-2 left-[5px] w-px bg-white/12"
                            aria-hidden="true"
                        />
                        <span
                            className="path-spine-fill pointer-events-none absolute top-2 bottom-2 left-[5px] w-px origin-top bg-signal"
                            aria-hidden="true"
                        />

                        {toBlocks(visibleEntries).map((block) => {
                            const [newest] = block.entries;
                            const oldest = block.entries.at(-1);
                            if (!newest || !oldest) return null;

                            if (block.entries.length === 1) {
                                return (
                                    <li key={newest.id}>
                                        <ExperienceCard
                                            item={newest}
                                            current={newest === visibleEntries[0]}
                                        />
                                    </li>
                                );
                            }

                            return (
                                <li key={newest.id}>
                                    <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2 font-mono text-[11px] tracking-[0.16em] uppercase">
                                        <span className="text-ink">{block.group}</span>
                                        <span className="text-ink-3">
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
                                            <ExperienceCard
                                                item={item}
                                                current={item === visibleEntries[0]}
                                            />
                                        </Fragment>
                                    ))}
                                </li>
                            );
                        })}
                    </ol>
                </div>
            </div>
        </section>
    );
}
