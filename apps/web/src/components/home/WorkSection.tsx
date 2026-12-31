import { projects, type Stats, site } from "@hsin19/content";
import { ArrowRight, Compass } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { ICONS } from "../../lib/icons.ts";
import { useMotion } from "../../lib/use-motion.ts";
import { fetchStats } from "../../services/stats.ts";
import { REALM_LANDMARKS } from "../../stage/world-landmarks.ts";
import ProjectDetails, { ProjectLinkIcon } from "./ProjectDetails.tsx";
import ProjectHeading from "./ProjectHeading.tsx";
import ProjectStatus from "./ProjectStatus.tsx";
import SectionLabel from "./SectionLabel.tsx";

export default function WorkSection() {
    const sectionRef = useRef<HTMLElement>(null);
    const [inspected, setInspected] = useState<number | null>(null);
    const [stats, setStats] = useState<Stats | null>(null);

    useEffect(() => {
        void fetchStats().then(setStats);
    }, []);

    const featuredByVisual = new Map(
        projects.flatMap((project) =>
            project.featured ? [[project.featured.visual, project] as const] : [],
        ),
    );
    const featured = REALM_LANDMARKS.flatMap((landmark) => {
        const project = featuredByVisual.get(landmark.id);
        return project?.featured ? [{ project, featuredMeta: project.featured, landmark }] : [];
    });
    const archive = projects.filter((project) => project.featured === undefined);

    useMotion(sectionRef, (gsap) => {
        // Gone by the time the next page stops: on a phone the text would still show behind the status bar above it.
        for (const page of gsap.utils.toArray<HTMLElement>(".realm-page")) {
            gsap.to(page.firstElementChild, {
                opacity: 0,
                pointerEvents: "none",
                ease: "none",
                scrollTrigger: { trigger: page, start: "top -10%", end: "top -50%", scrub: true },
            });
        }

        const cards = gsap.utils.toArray<HTMLElement>(".realm-card");
        for (const card of cards) {
            if (card.getBoundingClientRect().top <= window.innerHeight * 0.95) continue;
            gsap.from(card, {
                y: 24,
                opacity: 0,
                duration: 0.7,
                ease: "power3.out",
                clearProps: "transform,opacity",
                scrollTrigger: {
                    trigger: card,
                    start: "top 88%",
                    once: true,
                },
            });
        }
    });

    // Skips the pages in between: the camera follows from wherever it is, and flies there directly.
    const jumpTo = (id: string) =>
        document.getElementById(id)?.scrollIntoView({ behavior: "instant" });

    return (
        <section id="work" ref={sectionRef} className="relative">
            {/* Dedicated full-page Projects landing at the base of the World Tree trunk. */}
            <div
                id="work-intro"
                data-page-stop
                className="flex min-h-[100svh] items-center overflow-x-clip py-20 sm:py-24"
            >
                <div className="mx-auto w-full max-w-7xl px-5 sm:px-8">
                    <div className="relative isolate max-w-2xl">
                        <div
                            className="section-scrim pointer-events-none absolute -inset-x-24 -inset-y-20 -z-10 sm:-inset-x-36 sm:-inset-y-28"
                            aria-hidden="true"
                        />
                        <SectionLabel>Work</SectionLabel>
                        <h2 className="hero-text-shadow mt-2.5 font-display text-4xl font-semibold tracking-[0.03em] text-white sm:text-6xl">
                            {site.work.title}
                        </h2>
                        <p className="hero-text-shadow mt-4 max-w-xl text-sm leading-relaxed text-white/95 sm:text-base">
                            {site.work.intro}
                        </p>

                        <div className="mt-7 flex flex-wrap items-center gap-2">
                            <span className="hero-text-shadow mr-1 inline-flex items-center gap-1.5 font-mono text-xs tracking-[0.18em] text-white uppercase">
                                <Compass className="h-3.5 w-3.5 text-aether" aria-hidden="true" />
                                <span>Jump</span>
                            </span>
                            {featured.map(({ project }) => (
                                <button
                                    key={project.id}
                                    type="button"
                                    onClick={() => jumpTo(`realm-${project.id}`)}
                                    className="world-glass-soft rounded-full border border-white/25 px-3.5 py-1.5 font-mono text-xs tracking-[0.1em] text-white/95 uppercase transition-colors hover:border-aether/75 hover:text-white"
                                >
                                    {project.name}
                                </button>
                            ))}
                            {archive.length > 0 && (
                                <button
                                    type="button"
                                    onClick={() => jumpTo("work-other")}
                                    className="world-glass-soft rounded-full border border-white/25 px-3.5 py-1.5 font-mono text-xs tracking-[0.1em] text-white/95 uppercase transition-colors hover:border-aether/75 hover:text-white"
                                >
                                    Other
                                </button>
                            )}
                        </div>
                    </div>
                </div>
            </div>

            {/* Each featured project fills the screen once, over its ground landmark. */}
            <div>
                {featured.map(({ project, featuredMeta, landmark }, index) => (
                    <article
                        key={project.id}
                        id={`realm-${project.id}`}
                        data-realm={featuredMeta.visual}
                        data-side={landmark.cardSide}
                        data-page-stop
                        className="realm-page flex min-h-[100svh] items-center py-16 sm:py-20"
                    >
                        <div
                            className={`mx-auto flex w-full max-w-7xl px-5 sm:px-8 ${
                                landmark.cardSide === "right"
                                    ? "lg:justify-end"
                                    : "lg:justify-start"
                            }`}
                        >
                            <div className="realm-card world-glass w-full max-w-md rounded-2xl border border-white/20 p-6 sm:p-8">
                                <ProjectHeading
                                    project={project}
                                    number={index + 1}
                                    corner={
                                        <span className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/15 bg-sky-deep/70 p-2">
                                            <img
                                                src={ICONS[featuredMeta.icon]}
                                                alt=""
                                                className="h-full w-full object-contain"
                                            />
                                        </span>
                                    }
                                />

                                {/* Phones show more of the landmark instead. Inspect lists all of it. */}
                                <p className="mt-4 font-mono text-xs leading-relaxed tracking-[0.08em] text-white/75 uppercase max-sm:portrait:hidden">
                                    {project.stack.slice(0, 4).join(" · ")}
                                </p>

                                <div className="mt-6 flex flex-wrap items-center gap-2.5">
                                    <button
                                        type="button"
                                        onClick={() => setInspected(index)}
                                        className="inline-flex items-center gap-2 rounded-full border border-white/45 bg-white/92 px-4 py-2 font-mono text-xs font-medium tracking-[0.08em] text-sky-deep uppercase transition-colors hover:bg-white"
                                    >
                                        <span>Inspect</span>
                                        <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                                    </button>

                                    {project.links[0] && (
                                        <a
                                            href={project.links[0].href}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            className="inline-flex items-center gap-2 rounded-full border border-white/25 px-4 py-2 font-mono text-xs tracking-[0.08em] text-white uppercase transition-colors hover:border-white/55 hover:bg-white/10"
                                        >
                                            <ProjectLinkIcon
                                                link={project.links[0]}
                                                className="h-3.5 w-3.5 shrink-0"
                                            />
                                            <span>{project.links[0].label}</span>
                                        </a>
                                    )}
                                </div>

                                {featuredMeta.status && (
                                    <ProjectStatus parts={featuredMeta.status} stats={stats} />
                                )}
                            </div>
                        </div>
                    </article>
                ))}
            </div>

            {/* Dedicated full-viewport page for open-source utilities. */}
            {archive.length > 0 && (
                <div
                    id="work-other"
                    data-page-stop
                    className="flex min-h-[100svh] items-center py-20 sm:py-24"
                >
                    <div className="mx-auto w-full max-w-5xl px-5 sm:px-8">
                        <div className="realm-card world-glass rounded-2xl border border-white/20 p-6 sm:p-8">
                            <div className="mb-5 flex items-center justify-between font-mono text-xs tracking-[0.18em] text-sunlit uppercase">
                                <span>Other Open Source</span>
                                <span className="text-white/75">{archive.length} Utilities</span>
                            </div>

                            <ul className="divide-y divide-white/12">
                                {archive.map((project) => (
                                    <li key={project.id}>
                                        <a
                                            href={project.links[0]?.href ?? "#"}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            className="group grid gap-2 py-4 transition-colors hover:text-white sm:grid-cols-12 sm:items-center sm:gap-4"
                                        >
                                            <span className="font-mono text-xs text-white/75 sm:col-span-1">
                                                {project.year}
                                            </span>
                                            <span className="font-sans text-lg font-semibold tracking-tight text-white sm:col-span-3">
                                                {project.name}
                                            </span>
                                            <span className="text-sm text-white/80 sm:col-span-5">
                                                {project.kicker}
                                            </span>
                                            <span className="font-mono text-xs text-white/75 sm:col-span-2">
                                                {project.stack.slice(0, 2).join(" / ")}
                                            </span>
                                            <span className="flex items-center justify-start sm:col-span-1 sm:justify-end">
                                                {project.links[0] && (
                                                    <ProjectLinkIcon
                                                        link={project.links[0]}
                                                        className="h-4 w-4 text-white/55 transition-colors group-hover:text-aether"
                                                    />
                                                )}
                                            </span>
                                        </a>
                                    </li>
                                ))}
                            </ul>
                        </div>
                    </div>
                </div>
            )}

            {inspected !== null && featured[inspected] && (
                <ProjectDetails
                    project={featured[inspected].project}
                    meta={featured[inspected].featuredMeta}
                    number={inspected + 1}
                    side={featured[inspected].landmark.cardSide}
                    onClose={() => setInspected(null)}
                />
            )}
        </section>
    );
}
