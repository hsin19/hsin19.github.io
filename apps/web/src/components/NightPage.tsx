import type { ReactNode } from "react";
import NightWorld from "../stage/NightWorld.tsx";
import SectionLabel from "./home/SectionLabel.tsx";
import HomeLink from "./HomeLink.tsx";
import PortalButton from "./PortalButton.tsx";

/** What to do next on a NightPage. */
export const NIGHT_ACTION =
    "world-glass-soft mt-8 rounded-full border border-white/30 px-6 py-2.5 font-mono text-xs tracking-[0.16em] text-white uppercase transition-colors hover:border-aether/75";

interface NightPageProps {
    label: string;
    title: string;
    text: string;
    children: ReactNode;
}

/** A page with little to say: the end of the home page at night, with the words in the same place under the tree. */
export default function NightPage({ label, title, text, children }: NightPageProps) {
    return (
        <main className="relative flex min-h-[100svh] flex-col bg-void text-center text-white">
            <NightWorld className="h-full" lit />
            <div className="relative mx-auto flex w-full max-w-7xl items-center justify-between px-5 pt-4 sm:px-8 sm:pt-5">
                <HomeLink />
                <PortalButton />
            </div>
            <div className="relative mt-auto flex flex-col items-center px-6 pb-[14svh]">
                <SectionLabel>{label}</SectionLabel>
                <h1 className="hero-text-shadow mt-3 font-display text-4xl font-semibold tracking-[0.03em] sm:text-6xl">
                    {title}
                </h1>
                <p className="hero-sub-shadow mt-4 max-w-md text-white/85">{text}</p>
                {children}
            </div>
        </main>
    );
}
