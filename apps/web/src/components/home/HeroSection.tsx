import { profile } from "@hsin19/content";
import { ArrowDown, FileDown } from "lucide-react";
import { useRef } from "react";
import { useMotion } from "../../lib/use-motion.ts";
import { dispatchHeroDive } from "../../lib/world-jump.ts";
import CrestMark from "../CrestMark.tsx";

export default function HeroSection() {
    const sectionRef = useRef<HTMLElement>(null);

    useMotion(sectionRef, (gsap) => {
        gsap.from(".hero-stagger", {
            y: 24,
            opacity: 0,
            duration: 0.9,
            stagger: 0.09,
            ease: "power3.out",
            clearProps: "transform,opacity",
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
            defaults: { opacity: 0, ease: "none" },
        })
            // The small lines are hard to read over leaves, so they leave before the canopy reaches them.
            .to(".cover-fine-print", { duration: 0.32 }, 0.2)
            .to(".cover-title", { duration: 0.4 }, 0.6);
    });

    return (
        <section id="top" ref={sectionRef} className="cover-track relative">
            <div className="cover-pin flex min-h-[100svh] flex-col justify-between pt-8">
                <div className="mx-auto flex w-full max-w-6xl flex-1 flex-col items-center justify-between px-5 pt-10 pb-10 text-center sm:px-8 sm:pt-14 sm:pb-14">
                    <div className="cover-title">
                        <div className="hero-stagger inline-flex items-center gap-2.5 rounded-full border border-white/20 bg-sky-deep/40 px-4 py-1.5 font-mono text-xs tracking-[0.18em] text-white/90 uppercase backdrop-blur-md">
                            <span
                                className="animate-signal h-2 w-2 rounded-full bg-aether"
                                aria-hidden="true"
                            />
                            <span>
                                {profile.role} · {profile.location}
                            </span>
                        </div>
                    </div>

                    <div className="my-auto flex flex-col items-center py-6 sm:py-8">
                        <div className="cover-title flex flex-col items-center">
                            <div className="hero-stagger mb-5 flex h-16 w-16 items-center justify-center rounded-full border border-white/30 bg-sky-deep/40 shadow-[0_18px_48px_rgba(4,16,28,0.42)] backdrop-blur-md sm:h-20 sm:w-20">
                                <CrestMark className="h-10 w-10 text-white sm:h-12 sm:w-12" />
                            </div>

                            <div className="hero-stagger">
                                <h1 className="hero-text-shadow font-display text-[clamp(2.5rem,9.2vw,7.5rem)] font-bold leading-[0.96] tracking-[0.08em] text-white uppercase">
                                    {profile.name}
                                </h1>
                            </div>
                        </div>

                        <div className="cover-fine-print flex flex-col items-center">
                            <p className="hero-stagger hero-text-shadow mt-4 font-mono text-xs tracking-[0.26em] text-white/90 sm:text-sm">
                                <span lang="zh-Hant-TW">{profile.nativeName}</span>
                                <span className="mx-3 text-white/35">/</span>
                                <span className="text-white/75">{profile.romanizedName}</span>
                            </p>

                            <p className="hero-stagger hero-text-shadow mt-6 max-w-xl text-base leading-relaxed font-medium text-white/95 sm:text-lg">
                                {profile.lead}
                            </p>
                        </div>
                    </div>

                    <div className="cover-title w-full">
                        <div className="hero-stagger relative flex w-full flex-col items-center gap-3 pb-4">
                            <button
                                type="button"
                                onClick={dispatchHeroDive}
                                className="world-glass-soft group inline-flex items-center gap-2.5 rounded-full border border-white/30 px-6 py-2.5 font-mono text-xs tracking-[0.16em] text-white uppercase shadow-[0_14px_36px_rgba(4,16,28,0.4)] transition-all duration-200 hover:border-white/60 hover:bg-sky-deep/65"
                            >
                                <span>Begin Journey</span>
                                <ArrowDown
                                    className="h-3.5 w-3.5 text-aether transition-transform duration-200 group-hover:translate-y-0.5"
                                    aria-hidden="true"
                                />
                            </button>

                            <span
                                className="animate-scroll-line block h-7 w-px bg-gradient-to-b from-white/85 to-transparent"
                                aria-hidden="true"
                            />

                            {/* Quiet right-side shortcut aligned horizontally with Begin Journey. */}
                            <a
                                href="/eric-yeh-resume.pdf"
                                download
                                className="hero-text-shadow group inline-flex items-center gap-1.5 py-2 font-mono text-xs tracking-[0.14em] text-white/90 uppercase transition-colors hover:text-white sm:absolute sm:top-1 sm:right-0"
                            >
                                <FileDown
                                    className="h-3.5 w-3.5 text-white/75 transition-colors group-hover:text-aether"
                                    aria-hidden="true"
                                />
                                <span>Resume</span>
                            </a>
                        </div>
                    </div>
                </div>
            </div>
        </section>
    );
}
