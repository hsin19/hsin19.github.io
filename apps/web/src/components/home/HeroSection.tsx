import { profile } from "@hsin19/content";
import { ArrowDown } from "lucide-react";
import { useRef } from "react";
import { scrollBehavior } from "../../lib/scroll-behavior.ts";
import { useMotion } from "../../lib/use-motion.ts";
import SectionLabel from "./SectionLabel.tsx";

export default function HeroSection() {
    const sectionRef = useRef<HTMLElement>(null);

    useMotion(sectionRef, (gsap) => {
        gsap.from(".hero-stagger", {
            y: 24,
            "--arrived": 0,
            duration: 0.9,
            stagger: 0.09,
            ease: "power3.out",
            clearProps: "transform,--arrived",
        });

        const pin = sectionRef.current?.querySelector(".cover-pin");
        if (!pin || getComputedStyle(pin).position !== "sticky") return;

        // The words hold still while the canopy rises, and are gone before the career list scrolls in below them.
        gsap.timeline({
            scrollTrigger: {
                trigger: sectionRef.current,
                start: "top top",
                end: "bottom bottom",
                scrub: 0.2,
            },
            defaults: { "--staying": 0, ease: "none" },
        })
            // The small lines are hard to read over leaves, so they leave before the canopy reaches them.
            .to(".cover-fine-print", { duration: 0.32 }, 0.2)
            .to(".cover-title", { duration: 0.4 }, 0.6);
    });

    return (
        <section
            id="top"
            ref={sectionRef}
            // Tabbing back to the cover stops where its button comes into view, and there the cover has already faded out.
            // Safari only scrolls to the button after this event, so it has to wait.
            onFocus={({ target }) => {
                if (!target.matches(":focus-visible")) return;
                requestAnimationFrame(() =>
                    window.scrollTo({ top: 0, behavior: scrollBehavior() }),
                );
            }}
            className="cover-track relative"
        >
            <div className="cover-pin flex min-h-[100svh] flex-col justify-between pt-8">
                <div className="mx-auto flex w-full max-w-6xl flex-1 flex-col items-center justify-between px-5 pt-10 pb-10 text-center sm:px-8 sm:pt-14 sm:pb-14">
                    <div className="cover-title">
                        <div className="hero-stagger cover-fade">
                            {/* Closer together on phones, so that it stays on one line. */}
                            <SectionLabel className="max-sm:tracking-[0.14em]">
                                {profile.role} · {profile.location}
                            </SectionLabel>
                        </div>
                    </div>

                    <div className="my-auto flex flex-col items-center py-6 sm:py-8">
                        <div className="cover-title flex flex-col items-center">
                            <div className="hero-stagger cover-fade hero-storybook-depth">
                                <h1 className="font-display text-[clamp(2.5rem,9vw,7rem)] font-bold leading-[0.96] tracking-[0.09em] uppercase">
                                    {profile.name.split(" ").map((word, index) => (
                                        <span key={word}>
                                            {index > 0 ? " " : null}
                                            <span className="hero-storybook-ink inline-block">
                                                <span className="text-[1.16em]">{word[0]}</span>
                                                {word.slice(1)}
                                            </span>
                                        </span>
                                    ))}
                                </h1>
                            </div>
                        </div>

                        <div className="cover-fine-print flex flex-col items-center">
                            <div
                                className="hero-stagger cover-fade mt-3.5 flex w-48 items-center justify-center gap-3 sm:mt-4 sm:w-64"
                                aria-hidden="true"
                            >
                                <span className="h-px flex-1 bg-gradient-to-r from-transparent via-sunlit/65 to-sunlit/90" />
                                <span className="h-[7px] w-[7px] shrink-0 rotate-45 border-[1.5px] border-sunlit bg-sunlit/35 shadow-[0_1px_8px_rgba(6,20,34,0.5)]" />
                                <span className="h-px flex-1 bg-gradient-to-l from-transparent via-sunlit/65 to-sunlit/90" />
                            </div>

                            <p className="hero-stagger cover-fade hero-sub-shadow mt-3.5 font-mono text-xs tracking-[0.26em] text-white/95 sm:text-sm">
                                <span lang="zh-Hant-TW">{profile.nativeName}</span>
                                <span className="mx-3 text-white/45">/</span>
                                <span className="text-white/90">{profile.romanizedName}</span>
                            </p>

                            <p className="hero-stagger cover-fade hero-sub-shadow mt-5 max-w-xl text-base leading-relaxed font-medium text-white/95 sm:text-lg">
                                {profile.lead}
                            </p>
                        </div>
                    </div>

                    <div className="cover-title w-full">
                        <div className="hero-stagger relative flex w-full flex-col items-center gap-3 pb-4">
                            <button
                                type="button"
                                onClick={() =>
                                    document
                                        .getElementById("path")
                                        ?.scrollIntoView({ behavior: scrollBehavior() })
                                }
                                className="cover-fade world-glass-soft group inline-flex items-center gap-2.5 rounded-full border border-white/30 px-6 py-2.5 font-mono text-xs tracking-[0.16em] text-white uppercase shadow-[0_14px_36px_rgba(4,16,28,0.4)] transition-colors duration-200 hover:border-white/60 hover:bg-sky-deep/65"
                            >
                                <span>Begin Journey</span>
                                <ArrowDown
                                    className="h-3.5 w-3.5 text-aether transition-transform duration-200 group-hover:translate-y-0.5"
                                    aria-hidden="true"
                                />
                            </button>

                            <span className="cover-fade" aria-hidden="true">
                                <span className="animate-scroll-line block h-7 w-px bg-gradient-to-b from-white/85 to-transparent" />
                            </span>
                        </div>
                    </div>
                </div>
            </div>
        </section>
    );
}
