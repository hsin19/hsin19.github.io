import { useGSAP } from "@gsap/react";
import {
    experience,
    profile,
} from "@hsin19/content";
import gsap from "gsap";
import { useRef } from "react";

export default function ExperienceSection() {
    const sectionRef = useRef<HTMLElement>(null);
    const listRef = useRef<HTMLOListElement>(null);

    const visibleEntries = import.meta.env.DEV ? experience : experience.filter(item => !item.draft);

    useGSAP(() => {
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
    }, { scope: sectionRef });

    return (
        <section id="path" ref={sectionRef} className="border-t border-white/[0.08] py-20 sm:py-28">
            <div className="mx-auto grid max-w-7xl gap-12 px-5 sm:px-8 lg:grid-cols-12 lg:gap-12">
                <div className="space-y-8 lg:sticky lg:top-24 lg:col-span-4 lg:self-start">
                    <div>
                        <p className="font-mono text-[11px] tracking-[0.2em] text-signal uppercase">Experience Path</p>
                        <h2 className="mt-3 font-display text-3xl font-bold tracking-[-0.03em] text-ink sm:text-5xl">
                            Where I&apos;ve been.
                        </h2>
                        <p className="mt-4 text-sm leading-relaxed text-ink-2">
                            From industrial pharmaceutical machinery control systems to backend platforms, edge utilities, and self-hosted homelab services.
                        </p>
                    </div>

                    <div className="border-t border-white/[0.08] pt-6">
                        <p className="mb-4 font-mono text-[10px] tracking-[0.18em] text-ink-3 uppercase">
                            Core Capabilities
                        </p>
                        <dl className="space-y-3.5">
                            {profile.skills.map(skill => (
                                <div key={skill.group}>
                                    <dt className="font-mono text-[10px] tracking-[0.14em] text-ink-3 uppercase">
                                        {skill.group}
                                    </dt>
                                    <dd className="mt-1 font-mono text-xs leading-relaxed text-ink-2">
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

                        {visibleEntries.map((item, index) => (
                            <li
                                key={item.id}
                                className={`path-entry relative border border-white/[0.08] bg-surface/65 p-5 sm:p-6 ${item.draft ? "border-dashed border-seal/60" : ""}`}
                            >
                                <span
                                    className={`absolute top-6 -left-[27px] h-2.5 w-2.5 rounded-full border sm:-left-[39px] ${
                                        index === 0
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

                                <p className="mt-3 text-sm leading-relaxed text-ink-2">
                                    {item.summary}
                                </p>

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
                            </li>
                        ))}
                    </ol>
                </div>
            </div>
        </section>
    );
}
