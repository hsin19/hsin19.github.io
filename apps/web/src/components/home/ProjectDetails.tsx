import type { FeaturedProjectMeta, Project, ProjectLink } from "@hsin19/content";
import { BookOpen, FileText, Globe, Package, X } from "lucide-react";
import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { useMotion } from "../../lib/use-motion.ts";
import { GitHubIcon } from "../BrandIcons.tsx";
import ProjectHeading from "./ProjectHeading.tsx";
import ProjectVisual from "./ProjectVisual.tsx";

export function ProjectLinkIcon({ link, className }: { link: ProjectLink; className: string }) {
    if (link.label === "GitHub") return <GitHubIcon className={className} />;
    if (link.label === "ADRs") return <FileText className={className} aria-hidden="true" />;
    if (link.label === "API Docs") return <BookOpen className={className} aria-hidden="true" />;
    if (link.label === "Open App") return <Globe className={className} aria-hidden="true" />;
    if (link.label === "NuGet") return <Package className={className} aria-hidden="true" />;
    if (link.href.startsWith("https://github.com/")) return <GitHubIcon className={className} />;
    return null;
}

/** How far the picture moves along with the text on upright screens, so that the landmark stays in sight above it. */
const PICTURE_FOLLOWS = 0.35;

interface ProjectDetailsProps {
    project: Project;
    meta: FeaturedProjectMeta;
    number: number;
    /** The side of the screen that the project's text is on. */
    side: "left" | "right";
    onClose: () => void;
}

/**
 * Opens out of the text on a project's page: the shade behind it grows, the heading moves up, and the rest appears below.
 * Visitors who prefer reduced motion have a card there and no shade, so they get a panel. Both looks are in index.css.
 */
export default function ProjectDetails({
    project,
    meta,
    number,
    side,
    onClose,
}: ProjectDetailsProps) {
    const dialogRef = useRef<HTMLDivElement>(null);
    const shadeRef = useRef<HTMLDivElement>(null);
    const textRef = useRef<HTMLDivElement>(null);
    const headingRef = useRef<HTMLDivElement>(null);
    const closeRef = useRef<HTMLButtonElement>(null);
    const bodyRef = useRef<HTMLDivElement>(null);
    const openingRef = useRef<gsap.core.Timeline | null>(null);

    useMotion(dialogRef, (gsap) => {
        const card = document.querySelector(`#realm-${project.id} .realm-card`);
        const cardHeading = card?.querySelector("[data-project-heading]");
        const heading = headingRef.current;
        if (!card || !cardHeading || !heading) return;

        const from = cardHeading.getBoundingClientRect();
        const to = heading.getBoundingClientRect();
        const upright = window.matchMedia("(orientation: portrait)").matches;
        const grown = upright
            ? { scaleY: (window.innerHeight - from.top) / (window.innerHeight - to.top) }
            : { scaleX: from.width / to.width };

        const opening = gsap.timeline({
            defaults: { duration: 0.6, ease: "power3.inOut" },
            onReverseComplete: onClose,
        });
        opening
            .from(textRef.current, { x: from.left - to.left, y: from.top - to.top }, 0)
            .from(shadeRef.current, grown, 0)
            .from(shadeRef.current, { opacity: 0, duration: 0.4, ease: "none" }, 0)
            // Its children, because the card has an entrance of its own.
            .to(card.children, { opacity: 0, duration: 0.12, ease: "none" }, 0)
            .from(
                [closeRef.current, bodyRef.current],
                { opacity: 0, duration: 0.35, ease: "none" },
                0.25,
            );
        if (upright) {
            const y = (to.top - from.top) * PICTURE_FOLLOWS;
            opening.to(document.querySelector("[data-stage]"), { y }, 0);
        }
        openingRef.current = opening;
        return () => {
            openingRef.current = null;
        };
    });

    useEffect(() => {
        const prevOverflow = document.documentElement.style.overflow;
        document.documentElement.style.overflow = "hidden";
        return () => {
            document.documentElement.style.overflow = prevOverflow;
        };
    }, []);

    const close = () => {
        // One that has not started yet never says that it is back at the start.
        if (openingRef.current?.time()) openingRef.current.timeScale(1.3).reverse();
        else onClose();
    };

    useEffect(() => {
        const onKeyDown = (event: KeyboardEvent) => {
            if (event.key === "Escape") close();
        };
        window.addEventListener("keydown", onKeyDown);
        return () => window.removeEventListener("keydown", onKeyDown);
    });

    return createPortal(
        <div className="past-bars relative z-50">
            <div
                ref={dialogRef}
                data-lenis-prevent
                data-side={side}
                className="project-details fixed inset-x-0 -top-(--bleed-top) -bottom-(--bleed-bottom) flex justify-end overflow-hidden overscroll-contain bg-sky-deep/50 backdrop-blur-[3px]"
                role="dialog"
                aria-modal="true"
                aria-label={project.name}
                onClick={close}
            >
                <div ref={shadeRef} className="project-details-shade" aria-hidden="true" />
                <div
                    ref={textRef}
                    className="project-details-text relative flex h-full w-full max-w-2xl flex-col border-l border-white/18 bg-sky-deep/84 px-6 pt-[calc(1.5rem+var(--bleed-top))] shadow-[0_0_80px_rgba(0,0,0,0.75)] backdrop-blur-2xl sm:px-8 sm:pt-[calc(2rem+var(--bleed-top))]"
                    onClick={(event) => event.stopPropagation()}
                >
                    <ProjectHeading
                        ref={headingRef}
                        project={project}
                        number={number}
                        corner={
                            <button
                                ref={closeRef}
                                type="button"
                                onClick={close}
                                aria-label="Close details"
                                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-white/20 text-white/75 transition-colors hover:border-white/50 hover:text-white"
                            >
                                <X className="h-4 w-4" />
                            </button>
                        }
                    />

                    <div
                        ref={bodyRef}
                        data-lenis-prevent
                        className="project-details-body min-h-0 flex-1 space-y-6 overflow-y-auto overscroll-contain pt-6 pb-[calc(2.5rem+var(--bleed-bottom))]"
                    >
                        {meta.proves.length > 0 && (
                            <p className="flex flex-wrap items-baseline gap-2 font-mono text-xs tracking-[0.06em] text-signal">
                                <span className="text-white/45 uppercase">Proves</span>
                                <span className="text-white/25">/</span>
                                <span>{meta.proves.join(" · ")}</span>
                            </p>
                        )}

                        {project.highlights && project.highlights.length > 0 && (
                            <ul className="space-y-2.5 text-sm leading-relaxed text-white/80">
                                {project.highlights.map((highlight) => (
                                    <li key={highlight} className="flex gap-2.5">
                                        <span
                                            className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-aether"
                                            aria-hidden="true"
                                        />
                                        <span>{highlight}</span>
                                    </li>
                                ))}
                            </ul>
                        )}

                        <ProjectVisual name={project.name} meta={meta} />

                        <div className="flex flex-wrap gap-2">
                            {project.stack.map((tech) => (
                                <span
                                    key={tech}
                                    className="rounded-full border border-white/15 bg-white/[0.05] px-3 py-1 font-mono text-xs tracking-[0.06em] text-white/80 uppercase"
                                >
                                    {tech}
                                </span>
                            ))}
                        </div>

                        {project.links.length > 0 && (
                            <div className="flex flex-wrap items-center gap-2.5 border-t border-white/12 pt-5">
                                {project.links.map((link, linkIndex) => (
                                    <a
                                        key={link.href}
                                        href={link.href}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className={`inline-flex items-center gap-2 rounded-full border px-4 py-2 font-mono text-xs tracking-[0.08em] uppercase transition-colors ${
                                            linkIndex === 0
                                                ? "border-white bg-white text-sky-deep hover:border-aether hover:bg-aether"
                                                : "border-white/20 text-white hover:border-white/50"
                                        }`}
                                    >
                                        <ProjectLinkIcon
                                            link={link}
                                            className="h-3.5 w-3.5 shrink-0"
                                        />
                                        <span>{link.label}</span>
                                    </a>
                                ))}
                            </div>
                        )}
                    </div>
                </div>
            </div>
        </div>,
        document.body,
    );
}
