import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useEffect } from "react";
import ContactSection from "../components/home/ContactSection.tsx";
import ExperienceSection from "../components/home/ExperienceSection.tsx";
import HeroSection from "../components/home/HeroSection.tsx";
import SceneRail from "../components/home/SceneRail.tsx";
import TopBar from "../components/home/TopBar.tsx";
import WorkSection from "../components/home/WorkSection.tsx";
import { getFonts } from "../lib/browser-apis.ts";
import { startPageTurns } from "../lib/page-turns.ts";
import WorldTreeStage from "../stage/WorldTreeStage.tsx";

export default function HomePage() {
    useEffect(() => {
        // Turns on the sky behind the page (index.html) and the scrollbar of glass (index.css).
        const root = document.documentElement;
        root.toggleAttribute("data-sky", true);
        // The colour Safari on iOS puts behind its bars (index.css). It changes while the clouds hide the sky going away.
        const sky = new IntersectionObserver(
            ([cover]) => root.toggleAttribute("data-past-cover", !cover?.isIntersecting),
            { rootMargin: "-75% 0px 0px" },
        );
        const cover = document.getElementById("top");
        if (cover) sky.observe(cover);
        return () => {
            sky.disconnect();
            root.toggleAttribute("data-past-cover", false);
            root.toggleAttribute("data-sky", false);
        };
    }, []);

    useEffect(() => {
        if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
        return startPageTurns();
    }, []);

    useEffect(() => {
        // Text takes another shape once its fonts are there, and moves everything below it.
        void getFonts()?.ready.then(() => ScrollTrigger.refresh());
    }, []);

    return (
        <div className="relative min-h-[100svh] bg-sky-deep text-ink">
            <WorldTreeStage />
            <TopBar />
            <SceneRail />
            <div className="scroll-thumb" aria-hidden="true" />
            <main className="relative z-10">
                <HeroSection />
                <ExperienceSection />
                <WorkSection />
            </main>
            <div className="relative z-10">
                <ContactSection />
            </div>
        </div>
    );
}
