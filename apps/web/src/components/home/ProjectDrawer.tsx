import type { Project, ProjectLink } from "@hsin19/content";
import { BookOpen, FileText, Globe, Package, X } from "lucide-react";
import { useEffect } from "react";
import { createPortal } from "react-dom";
import { GitHubIcon } from "../BrandIcons.tsx";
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

interface ProjectDrawerProps {
    project: Project | null;
    onClose: () => void;
}

export default function ProjectDrawer({ project, onClose }: ProjectDrawerProps) {
    useEffect(() => {
        if (!project) return;
        const prevOverflow = document.documentElement.style.overflow;
        document.documentElement.style.overflow = "hidden";
        const onKeyDown = (event: KeyboardEvent) => {
            if (event.key === "Escape") onClose();
        };
        window.addEventListener("keydown", onKeyDown);
        return () => {
            document.documentElement.style.overflow = prevOverflow;
            window.removeEventListener("keydown", onKeyDown);
        };
    }, [project, onClose]);

    if (!project) return null;

    return createPortal(
        <div className="past-bars relative z-50">
            <div
                data-lenis-prevent
                className="fixed inset-x-0 -top-(--bleed-top) -bottom-(--bleed-bottom) flex justify-end overscroll-contain bg-sky-deep/50 backdrop-blur-[3px]"
                role="dialog"
                aria-modal="true"
                aria-label={project.name}
                onClick={onClose}
            >
                <div
                    data-lenis-prevent
                    className="flex h-full w-full max-w-2xl flex-col overflow-y-auto overscroll-contain border-l border-white/18 bg-sky-deep/84 px-6 pt-[calc(1.5rem+var(--bleed-top))] pb-[calc(1.5rem+var(--bleed-bottom))] shadow-[0_0_80px_rgba(0,0,0,0.75)] backdrop-blur-2xl sm:px-8 sm:pt-[calc(2rem+var(--bleed-top))] sm:pb-[calc(2rem+var(--bleed-bottom))]"
                    onClick={(event) => event.stopPropagation()}
                >
                    <div className="flex items-start justify-between gap-4 border-b border-white/12 pb-5">
                        <div>
                            <p className="font-mono text-xs tracking-[0.18em] text-aether uppercase">
                                {project.category}
                            </p>
                            <h3 className="mt-2 font-display text-3xl font-semibold tracking-[0.03em] text-white">
                                {project.name}
                            </h3>
                        </div>

                        <button
                            type="button"
                            onClick={onClose}
                            aria-label="Close details"
                            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-white/20 text-white/75 transition-colors hover:border-white/50 hover:text-white"
                        >
                            <X className="h-4 w-4" />
                        </button>
                    </div>

                    <div className="mt-6 space-y-6">
                        {project.featured && project.featured.proves.length > 0 && (
                            <p className="flex flex-wrap items-baseline gap-2 font-mono text-xs tracking-[0.06em] text-signal">
                                <span className="text-white/45 uppercase">Proves</span>
                                <span className="text-white/25">/</span>
                                <span>{project.featured.proves.join(" · ")}</span>
                            </p>
                        )}

                        <p className="text-base leading-relaxed font-medium text-white/95">
                            {project.kicker}
                        </p>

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

                        {project.featured && (
                            <ProjectVisual name={project.name} meta={project.featured} />
                        )}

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
