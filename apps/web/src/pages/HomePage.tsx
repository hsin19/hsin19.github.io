import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import Lenis from "lenis";
import { useEffect } from "react";
import ContactSection from "../components/home/ContactSection.tsx";
import ExperienceSection from "../components/home/ExperienceSection.tsx";
import HeroSection from "../components/home/HeroSection.tsx";
import TopBar from "../components/home/TopBar.tsx";
import WorkSection from "../components/home/WorkSection.tsx";
import { getFonts } from "../lib/browser-apis.ts";

gsap.registerPlugin(useGSAP, ScrollTrigger);

export default function HomePage() {
    useEffect(() => {
        if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

        const lenis = new Lenis({ autoRaf: false, allowNestedScroll: true });
        lenis.on("scroll", () => ScrollTrigger.update());

        const raf = (time: number) => lenis.raf(time * 1000);
        gsap.ticker.add(raf);
        gsap.ticker.lagSmoothing(0);

        void getFonts()?.ready.then(() => {
            lenis.resize();
            ScrollTrigger.refresh();
        });

        return () => {
            gsap.ticker.remove(raf);
            lenis.destroy();
        };
    }, []);

    return (
        <div className="min-h-[100svh] bg-void text-ink">
            <TopBar />
            <main>
                <HeroSection />
                <ExperienceSection />
                <WorkSection />
            </main>
            <ContactSection />
        </div>
    );
}
