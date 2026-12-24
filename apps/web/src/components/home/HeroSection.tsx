import { useGSAP } from "@gsap/react";
import { profile, services } from "@hsin19/content";
import gsap from "gsap";
import { ArrowDown, ArrowUpRight, FileDown } from "lucide-react";
import { useRef } from "react";
import { ICONS } from "../../lib/icons.ts";
import AmbientStage from "../../stage/AmbientStage.tsx";

export default function HeroSection() {
    const sectionRef = useRef<HTMLElement>(null);
    const heroServices = services.filter((service) => service.showInHero);

    useGSAP(
        () => {
            const mm = gsap.matchMedia();
            mm.add("(prefers-reduced-motion: no-preference)", () => {
                gsap.from(".hero-stagger", {
                    y: 28,
                    opacity: 0,
                    duration: 0.85,
                    stagger: 0.08,
                    ease: "power3.out",
                    clearProps: "transform,opacity",
                });
            });
        },
        { scope: sectionRef },
    );

    return (
        <section
            id="top"
            ref={sectionRef}
            className="relative flex min-h-[100svh] flex-col justify-between overflow-hidden pt-14"
        >
            <AmbientStage />

            <div className="relative z-10 mx-auto flex w-full max-w-7xl flex-1 flex-col justify-between px-5 py-12 sm:px-8 sm:py-16">
                <div className="hero-stagger flex flex-wrap items-center justify-between gap-4">
                    <div className="inline-flex items-center gap-2.5 font-mono text-[11px] tracking-[0.18em] text-ink-2 uppercase">
                        <span
                            className="animate-signal h-2 w-2 rounded-full bg-signal"
                            aria-hidden="true"
                        />
                        <span>
                            {profile.role} · {profile.location}
                        </span>
                    </div>
                    <span className="font-mono text-[11px] tracking-[0.14em] text-ink-3 uppercase">
                        {profile.focus.join(" / ")}
                    </span>
                </div>

                <div className="my-auto py-12 sm:py-16">
                    <div className="hero-stagger overflow-hidden">
                        <h1 className="font-display text-[clamp(2.25rem,9.4vw,8.75rem)] font-extrabold leading-[0.9] tracking-[-0.04em] text-ink uppercase">
                            {profile.name}
                        </h1>
                    </div>

                    <div className="hero-stagger mt-6 flex flex-wrap items-center gap-x-5 gap-y-2 border-l-2 border-signal pl-4">
                        <p className="font-mono text-xs tracking-[0.18em] text-ink sm:text-sm">
                            <span lang="zh-Hant-TW">{profile.nativeName}</span>
                            <span className="mx-2.5 text-white/20">/</span>
                            <span className="text-ink-2">{profile.romanizedName}</span>
                        </p>
                    </div>
                </div>

                <div className="hero-stagger grid gap-8 border-t border-white/[0.08] pt-7 lg:grid-cols-12 lg:items-end">
                    <div className="min-w-0 space-y-3 lg:col-span-7">
                        <p className="max-w-2xl text-xl leading-snug font-medium tracking-[-0.015em] text-ink sm:text-2xl">
                            {profile.lead}
                        </p>
                        <p className="max-w-2xl text-sm leading-relaxed text-ink-2 sm:text-[15px]">
                            {profile.bio}
                        </p>
                    </div>

                    <div className="flex min-w-0 flex-col gap-4 lg:col-span-5 lg:items-end">
                        <div className="w-full max-w-md border border-white/[0.09] bg-surface/80 backdrop-blur-sm">
                            <div className="flex items-center justify-between border-b border-white/[0.08] px-3.5 py-2 font-mono text-[10px] tracking-[0.18em] text-ink-3 uppercase">
                                <span>Services</span>
                                <span className="text-signal/80">⌘K ANYWHERE</span>
                            </div>
                            <ul className="divide-y divide-white/[0.06]">
                                {heroServices.map((service) => (
                                    <li key={service.id}>
                                        <a
                                            href={service.href}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            className="group flex items-center gap-3 px-3.5 py-2.5 transition-colors hover:bg-white/[0.04]"
                                        >
                                            {service.icon && (
                                                <img
                                                    src={ICONS[service.icon]}
                                                    alt=""
                                                    className="h-5 w-5 shrink-0 object-contain"
                                                />
                                            )}
                                            <span className="min-w-0 flex-1">
                                                <span className="block truncate text-sm font-medium text-ink">
                                                    {service.name}
                                                </span>
                                                <span className="block truncate font-mono text-[11px] text-ink-3">
                                                    {service.note}
                                                </span>
                                            </span>
                                            <span className="border border-white/10 px-1.5 py-0.5 font-mono text-[9px] tracking-[0.14em] text-ink-3 uppercase">
                                                {service.scope}
                                            </span>
                                            <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-ink-3 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-signal" />
                                        </a>
                                    </li>
                                ))}
                            </ul>
                        </div>

                        <div className="flex flex-wrap items-center gap-x-6 gap-y-2 self-start font-mono text-[11px] tracking-[0.14em] text-ink-3 uppercase lg:self-end">
                            <a
                                href="/eric-yeh-resume.pdf"
                                download
                                className="inline-flex items-center gap-2 transition-colors hover:text-ink"
                            >
                                <span>Resume (PDF)</span>
                                <FileDown className="h-3.5 w-3.5 text-signal" aria-hidden="true" />
                            </a>
                            <a
                                href="#path"
                                className="inline-flex items-center gap-2 transition-colors hover:text-ink"
                            >
                                <span>Experience</span>
                                <ArrowDown className="h-3.5 w-3.5 text-signal" />
                            </a>
                        </div>
                    </div>
                </div>
            </div>
        </section>
    );
}
