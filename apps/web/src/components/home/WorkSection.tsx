import { useGSAP } from "@gsap/react";
import { projects } from "@hsin19/content";
import gsap from "gsap";
import { ArrowUpRight } from "lucide-react";
import { useRef } from "react";
import ProjectVisual from "./ProjectVisual.tsx";

export default function WorkSection() {
    const sectionRef = useRef<HTMLElement>(null);
    const featured = projects.filter(project => project.featured !== undefined);
    const archive = projects.filter(project => project.featured === undefined);

    useGSAP(() => {
        const mm = gsap.matchMedia();
        mm.add("(prefers-reduced-motion: no-preference)", () => {
            const rows = gsap.utils.toArray<HTMLElement>(".work-reveal");
            for (const row of rows) {
                if (row.getBoundingClientRect().top <= window.innerHeight * 0.95) continue;
                gsap.from(row, {
                    y: 26,
                    opacity: 0,
                    duration: 0.75,
                    ease: "power3.out",
                    clearProps: "transform,opacity",
                    scrollTrigger: {
                        trigger: row,
                        start: "top 90%",
                        once: true,
                    },
                });
            }
        });
    }, { scope: sectionRef });

    return (
        <section id="work" ref={sectionRef} className="border-t border-white/[0.08] py-20 sm:py-28">
            <div className="mx-auto max-w-7xl px-5 sm:px-8">
                <div className="mb-12 flex flex-wrap items-end justify-between gap-4 sm:mb-16">
                    <div className="max-w-2xl">
                        <p className="font-mono text-[11px] tracking-[0.2em] text-signal uppercase">Proof of Practice</p>
                        <h2 className="mt-3 font-display text-3xl font-bold tracking-[-0.03em] text-ink sm:text-5xl">
                            Systems you can inspect.
                        </h2>
                        <p className="mt-3 text-sm leading-relaxed text-ink-2">
                            Production company work stays behind NDAs. These are the live systems, architecture decision records, and GitOps practices I build and operate in the open.
                        </p>
                    </div>
                    <p className="font-mono text-xs tracking-[0.14em] text-ink-3 uppercase">
                        {String(featured.length).padStart(2, "0")} FEATURED · {String(archive.length).padStart(2, "0")} ARCHIVE
                    </p>
                </div>

                <div className="divide-y divide-white/[0.08] border-y border-white/[0.08]">
                    {featured.map((project, index) => (
                        <article
                            key={project.id}
                            className="work-reveal grid gap-8 py-10 sm:py-14 lg:grid-cols-12 lg:items-stretch lg:gap-10"
                        >
                            <div className="flex flex-col justify-between gap-6 lg:col-span-5">
                                <div>
                                    <div className="flex items-center gap-3 font-mono text-[11px] tracking-[0.16em] text-ink-3 uppercase">
                                        <span className="text-ink">{String(index + 1).padStart(2, "0")}</span>
                                        <span className="text-white/20">/</span>
                                        <span>{project.category}</span>
                                        <span className="ml-auto">{project.year}</span>
                                    </div>

                                    <h3 className="mt-4 font-display text-3xl font-bold tracking-[-0.03em] text-ink sm:text-4xl">
                                        {project.name}
                                    </h3>

                                    {project.featured?.proves && (
                                        <p className="mt-2.5 flex items-baseline gap-2 font-mono text-[11px] leading-relaxed tracking-[0.06em] text-signal/90">
                                            <span className="shrink-0 text-ink-3 uppercase">Proves</span>
                                            <span className="shrink-0 text-white/20">/</span>
                                            <span>{project.featured.proves}</span>
                                        </p>
                                    )}

                                    <p className="mt-3 text-sm font-medium leading-snug text-ink/90 sm:text-base">
                                        {project.kicker}
                                    </p>

                                    {project.highlights && project.highlights.length > 0 ? (
                                        <ul className="mt-3.5 space-y-2 text-[13px] leading-relaxed text-ink-2">
                                            {project.highlights.map(highlight => (
                                                <li key={highlight} className="flex gap-2.5">
                                                    <span className="mt-2 h-1 w-1 shrink-0 rounded-full bg-white/35" aria-hidden="true" />
                                                    <span>{highlight}</span>
                                                </li>
                                            ))}
                                        </ul>
                                    ) : (
                                        <p className="mt-3 text-sm leading-relaxed text-ink-2">
                                            {project.description}
                                        </p>
                                    )}
                                </div>

                                <div className="space-y-5">
                                    <p className="font-mono text-[11px] leading-relaxed tracking-[0.06em] text-ink-3 uppercase">
                                        {project.stack.join(" / ")}
                                    </p>

                                    <div className="flex flex-wrap items-center gap-2.5">
                                        {project.links.map((link, linkIndex) => (
                                            <a
                                                key={link.href}
                                                href={link.href}
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                className={`group inline-flex items-center gap-1.5 border px-4 py-2 font-mono text-xs tracking-[0.08em] uppercase transition-colors ${
                                                    linkIndex === 0
                                                        ? "border-ink bg-ink text-void hover:border-signal hover:bg-signal"
                                                        : "border-white/15 text-ink hover:border-white/40"
                                                }`}
                                            >
                                                <span>{link.label}</span>
                                                <ArrowUpRight className="h-3.5 w-3.5 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                                            </a>
                                        ))}
                                        {project.private && (
                                            <span className="inline-flex items-center border border-dashed border-white/15 px-4 py-2 font-mono text-xs tracking-[0.08em] text-ink-3 uppercase">
                                                Private repo
                                            </span>
                                        )}
                                    </div>
                                </div>
                            </div>

                            <div className="lg:col-span-7">
                                {project.featured && <ProjectVisual name={project.name} meta={project.featured} />}
                            </div>
                        </article>
                    ))}
                </div>

                {archive.length > 0 && (
                    <div className="work-reveal mt-14 sm:mt-16">
                        <div className="mb-4 flex items-center justify-between font-mono text-[11px] tracking-[0.18em] text-ink-3 uppercase">
                            <span>Other Utilities</span>
                            <span>OPEN SOURCE</span>
                        </div>

                        <ul className="divide-y divide-white/[0.08] border-y border-white/[0.08]">
                            {archive.map(project => (
                                <li key={project.id}>
                                    <a
                                        href={project.links[0]?.href ?? "#"}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="group grid gap-2 px-2 py-4 transition-colors hover:bg-white/[0.03] sm:grid-cols-12 sm:items-center sm:gap-4 sm:px-3"
                                    >
                                        <span className="font-mono text-xs text-ink-3 sm:col-span-1">{project.year}</span>
                                        <span className="font-display text-lg font-bold tracking-tight text-ink sm:col-span-3">
                                            {project.name}
                                        </span>
                                        <span className="text-sm text-ink-2 sm:col-span-5">{project.kicker}</span>
                                        <span className="font-mono text-[11px] text-ink-3 sm:col-span-2">
                                            {project.stack.slice(0, 2).join(" / ")}
                                        </span>
                                        <span className="flex items-center justify-start sm:col-span-1 sm:justify-end">
                                            <ArrowUpRight className="h-4 w-4 text-ink-3 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-signal" />
                                        </span>
                                    </a>
                                </li>
                            ))}
                        </ul>
                    </div>
                )}
            </div>
        </section>
    );
}
