import { homelab } from "@hsin19/content/homelab";
import { Link } from "@tanstack/react-router";
import { ArrowRight, KeyRound, Lock } from "lucide-react";
import { type ReactNode, useEffect, useRef } from "react";
import { GLASS } from "../components/admin/Panel.tsx";
import FooterLine from "../components/FooterLine.tsx";
import SectionLabel from "../components/home/SectionLabel.tsx";
import AlertList from "../components/homelab/AlertList.tsx";
import PatchPanel from "../components/homelab/PatchPanel.tsx";
import ProjectLinks from "../components/homelab/ProjectLinks.tsx";
import TourGallery from "../components/homelab/TourGallery.tsx";
import TourImage from "../components/homelab/TourImage.tsx";
import HomeLink from "../components/HomeLink.tsx";
import PortalButton, { PILL } from "../components/PortalButton.tsx";
import { useMotion } from "../lib/use-motion.ts";
import NightWorld from "../stage/NightWorld.tsx";
import { HOMELAB, namePage } from "./page-meta.ts";

const SECTIONS = {
    map: "Map",
    push: "Push",
    failure: "Failure",
    tradeoffs: "Trade-offs",
};

const SUBHEADING = "font-display text-xl font-semibold tracking-[0.03em] text-white sm:text-2xl";

interface TourSectionProps {
    id: keyof typeof SECTIONS;
    title: string;
    intro: string;
    children: ReactNode;
}

function TourSection({ id, title, intro, children }: TourSectionProps) {
    return (
        <section
            id={id}
            aria-labelledby={`${id}-title`}
            className="mx-auto max-w-7xl px-5 py-14 sm:px-8 sm:py-20"
        >
            <SectionLabel>{SECTIONS[id]}</SectionLabel>
            <h2
                id={`${id}-title`}
                className="mt-2.5 max-w-4xl font-display text-3xl font-semibold tracking-[0.03em] text-balance text-white sm:text-5xl"
            >
                {title}
            </h2>
            <p className="mt-4 max-w-2xl leading-relaxed text-white/80">{intro}</p>
            <div className="mt-8 sm:mt-12">{children}</div>
        </section>
    );
}

export default function HomelabPage() {
    const heroRef = useRef<HTMLElement>(null);
    const { architecture, delivery, failure, tradeoffs, images } = homelab;

    useEffect(() => namePage(HOMELAB), []);

    useMotion(heroRef, (gsap) => {
        gsap.from(".hero-stagger", {
            y: 24,
            opacity: 0,
            duration: 0.8,
            stagger: 0.08,
            ease: "power3.out",
            clearProps: "transform,opacity",
        });
    });

    return (
        <div className="relative min-h-[100svh] bg-void text-white">
            <NightWorld className="h-[max(34rem,56vw)]" />

            <header className="sticky top-0 z-30 border-b border-white/10 bg-void/30 backdrop-blur-lg">
                <div className="mx-auto flex h-12 max-w-7xl items-center gap-3 px-5 sm:gap-4 sm:px-8">
                    <HomeLink />
                    <p className="shrink-0 border-l border-white/20 pl-3 font-display text-lg font-semibold tracking-[0.03em] sm:pl-4">
                        Homelab
                    </p>
                    <nav
                        aria-label="Sections"
                        className="ml-auto flex items-center gap-1 font-mono text-xs tracking-[0.1em] uppercase max-md:hidden"
                    >
                        {Object.entries(SECTIONS).map(([id, label]) => (
                            <a
                                key={id}
                                href={`#${id}`}
                                className="rounded-full px-3 py-1.5 text-white/75 transition-colors hover:bg-white/10 hover:text-white"
                            >
                                {label}
                            </a>
                        ))}
                    </nav>
                    <div className="shrink-0 max-md:ml-auto">
                        <PortalButton />
                    </div>
                </div>
            </header>

            <main className="relative">
                <section
                    ref={heroRef}
                    className="mx-auto max-w-7xl px-5 pt-14 pb-10 sm:px-8 sm:pt-24 sm:pb-14"
                >
                    <div className="grid gap-12 lg:grid-cols-[1.25fr_1fr] lg:items-center">
                        <div>
                            <h1 className="hero-stagger hero-text-shadow font-display text-4xl leading-[1.12] font-semibold tracking-[0.03em] sm:text-6xl lg:text-5xl xl:text-6xl">
                                {homelab.title.split(/(?<=\.) /).map((sentence) => (
                                    <span key={sentence} className="block">
                                        {sentence}
                                    </span>
                                ))}
                            </h1>
                            <p className="hero-stagger hero-sub-shadow mt-6 max-w-xl text-lg leading-relaxed text-white/90">
                                {homelab.lead}
                            </p>
                        </div>
                        <TourImage image={images.machine} className="hero-stagger" eager photo />
                    </div>

                    <dl
                        className={`hero-stagger mt-12 grid gap-x-8 gap-y-5 p-5 sm:grid-cols-2 sm:p-6 lg:grid-cols-4 ${GLASS.plain}`}
                    >
                        {homelab.facts.map((fact) => (
                            <div key={fact.label}>
                                <dt className="font-mono text-xs text-sunlit">{fact.label}</dt>
                                <dd className="mt-1.5 text-[15px] font-medium">{fact.value}</dd>
                            </div>
                        ))}
                    </dl>
                </section>

                <TourSection id="map" title={architecture.title} intro={architecture.intro}>
                    <ol className="mb-8 grid gap-x-10 gap-y-4 md:grid-cols-3">
                        {architecture.ingress.map((hop, index) => (
                            <li key={hop.label} className="relative">
                                <span className="block font-mono text-xs text-sunlit">
                                    {hop.label}
                                </span>
                                <span className="mt-1 block text-sm text-white/90">
                                    {hop.value}
                                </span>
                                {index < architecture.ingress.length - 1 && (
                                    <ArrowRight
                                        className="absolute top-1/2 -right-7 hidden h-4 w-4 -translate-y-1/2 text-white/50 md:block"
                                        aria-hidden="true"
                                    />
                                )}
                            </li>
                        ))}
                    </ol>
                    <PatchPanel
                        networks={architecture.networks}
                        services={architecture.services}
                        initialServiceId="finchie-backend"
                    />
                    <dl className="mt-6 grid gap-x-8 gap-y-3 sm:grid-cols-2 lg:grid-cols-4">
                        {architecture.networks.map((network) => (
                            <div key={network.id} className="flex flex-wrap items-baseline gap-x-3">
                                <dt className="font-mono text-xs text-aether">{network.name}</dt>
                                <dd className="text-sm text-white/70">{network.note}</dd>
                            </div>
                        ))}
                    </dl>
                </TourSection>

                <TourSection id="push" title={delivery.title} intro={delivery.intro}>
                    <ol className="grid gap-3 md:grid-cols-2 lg:grid-cols-4">
                        {delivery.steps.map((step, index) => (
                            <li key={step.name} className={`p-5 ${GLASS.plain}`}>
                                <span className="flex items-baseline justify-between gap-3 font-mono text-xs">
                                    <span className="text-sunlit">
                                        {String(index + 1).padStart(2, "0")}
                                    </span>
                                    <span className="text-white/60">{step.where}</span>
                                </span>
                                <h3 className="mt-3 font-display text-xl font-semibold tracking-[0.03em]">
                                    {step.name}
                                </h3>
                                <p className="mt-2 text-sm leading-relaxed text-white/75">
                                    {step.text}
                                </p>
                            </li>
                        ))}
                    </ol>
                    <div className="mt-12 grid gap-10 lg:grid-cols-[1.6fr_1fr] lg:items-center">
                        <TourGallery
                            title={delivery.runs.title}
                            slides={delivery.runs.shots.map((shot) => ({
                                label: shot.label,
                                content: <TourImage image={shot.image} />,
                            }))}
                        />
                        <div className="grid gap-8">
                            {delivery.notes.map((note) => (
                                <div key={note.title}>
                                    <h3 className="font-semibold">{note.title}</h3>
                                    <p className="mt-2 max-w-xl text-sm leading-relaxed text-white/75">
                                        {note.text}
                                    </p>
                                    <ProjectLinks id={note.project} className="mt-3" />
                                </div>
                            ))}
                        </div>
                    </div>
                </TourSection>

                <TourSection id="failure" title={failure.title} intro={failure.intro}>
                    <div className="grid gap-8 lg:grid-cols-[1fr_1.4fr] lg:items-center lg:gap-16">
                        <div>
                            <h3 className={SUBHEADING}>{failure.keys.title}</h3>
                            <p className="mt-3 max-w-xl text-[15px] leading-relaxed text-white/75">
                                {failure.keys.text}
                            </p>
                        </div>
                        <div className={`overflow-hidden ${GLASS.plain}`}>
                            <table className="w-full table-fixed border-collapse text-left">
                                <caption className="sr-only">
                                    Which key opens which encrypted file
                                </caption>
                                <thead>
                                    <tr className="border-b border-white/10 align-top">
                                        <th
                                            scope="col"
                                            className="w-1/4 p-3 text-xs font-normal text-white/65 sm:p-5"
                                        >
                                            Key held by
                                        </th>
                                        {failure.keys.files.map((file) => (
                                            <th
                                                key={file.id}
                                                scope="col"
                                                className="border-l border-white/10 p-3 font-normal sm:p-5"
                                            >
                                                <span className="block font-mono text-sm">
                                                    {file.name}
                                                </span>
                                                <span className="mt-1 block text-xs text-white/65">
                                                    {file.note}
                                                </span>
                                            </th>
                                        ))}
                                    </tr>
                                </thead>
                                <tbody>
                                    {failure.keys.holders.map((holder) => (
                                        <tr
                                            key={holder.name}
                                            className="border-b border-white/10 last:border-b-0"
                                        >
                                            <th
                                                scope="row"
                                                className="p-3 text-sm font-medium sm:p-5"
                                            >
                                                {holder.name}
                                            </th>
                                            {failure.keys.files.map((file) => {
                                                const opens = holder.opens.includes(file.id);
                                                const Icon = opens ? KeyRound : Lock;
                                                return (
                                                    <td
                                                        key={file.id}
                                                        className={`border-l border-white/10 p-3 text-sm sm:p-5 ${opens ? "text-sunlit" : "text-white/60"}`}
                                                    >
                                                        <span className="inline-flex items-center gap-2">
                                                            <Icon
                                                                className="h-4 w-4 shrink-0"
                                                                aria-hidden="true"
                                                            />
                                                            {opens ? "Opens" : "Locked"}
                                                        </span>
                                                    </td>
                                                );
                                            })}
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </div>

                    <div className="mt-12 grid gap-10 sm:mt-16 md:grid-cols-2 lg:gap-16">
                        {failure.points.map((point) => (
                            <div key={point.title}>
                                <h3 className={SUBHEADING}>{point.title}</h3>
                                <p className="mt-3 max-w-xl text-[15px] leading-relaxed text-white/75">
                                    {point.text}
                                </p>
                            </div>
                        ))}
                    </div>
                    <TourGallery
                        title={failure.signals.title}
                        className="mt-12"
                        fitHeight
                        slides={failure.signals.slides.map((slide) => ({
                            label: slide.label,
                            content:
                                "image" in slide ? (
                                    <TourImage image={slide.image} />
                                ) : (
                                    <AlertList alerts={slide.alerts} />
                                ),
                        }))}
                    />
                </TourSection>

                <TourSection id="tradeoffs" title={tradeoffs.title} intro={tradeoffs.intro}>
                    <ul className={`divide-y divide-white/10 px-5 sm:px-8 ${GLASS.plain}`}>
                        {tradeoffs.items.map((item) => (
                            <li
                                key={item.choice}
                                className="grid gap-x-10 gap-y-3 py-6 sm:py-8 lg:grid-cols-3"
                            >
                                <h3 className="font-display text-xl font-semibold tracking-[0.03em] text-balance">
                                    {item.choice}
                                </h3>
                                <p className="text-[15px] leading-relaxed text-white/90">
                                    {item.why}
                                </p>
                                <p className="text-[15px] leading-relaxed text-white/70">
                                    <span className="font-medium text-sunlit">The cost:</span>{" "}
                                    {item.cost}
                                </p>
                            </li>
                        ))}
                    </ul>
                    <nav aria-label="Home page" className="mt-10 flex flex-wrap gap-2.5">
                        <Link to="/" hash="work" className={PILL}>
                            Other projects
                        </Link>
                        <Link to="/" hash="contact" className={PILL}>
                            Contact
                        </Link>
                    </nav>
                </TourSection>
            </main>

            <footer className="border-t border-white/10">
                <FooterLine />
            </footer>
        </div>
    );
}
