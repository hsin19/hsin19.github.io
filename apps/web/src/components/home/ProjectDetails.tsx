import type { FeaturedProjectMeta, Project, ProjectLink } from "@hsin19/content";
import {
    ArrowUpRight,
    BookOpen,
    FileText,
    Globe,
    LayoutDashboard,
    MapIcon,
    Package,
} from "lucide-react";
import { GitHubIcon } from "../BrandIcons.tsx";
import ContentLink, { leavesSite } from "../ContentLink.tsx";
import { Highlights, Stack } from "./DetailLists.tsx";
import Details from "./Details.tsx";
import ProjectHeading from "./ProjectHeading.tsx";
import ProjectVisual from "./ProjectVisual.tsx";

function ProjectLinkIcon({ link, className }: { link: ProjectLink; className: string }) {
    if (link.label === "GitHub") return <GitHubIcon className={className} />;
    if (link.label === "ADRs") return <FileText className={className} aria-hidden="true" />;
    if (link.label === "API Docs") return <BookOpen className={className} aria-hidden="true" />;
    if (link.label === "Open App") return <Globe className={className} aria-hidden="true" />;
    if (link.label === "Admin demo")
        return <LayoutDashboard className={className} aria-hidden="true" />;
    if (link.label === "Read the tour") return <MapIcon className={className} aria-hidden="true" />;
    if (link.label === "NuGet") return <Package className={className} aria-hidden="true" />;
    if (link.href.startsWith("https://github.com/")) return <GitHubIcon className={className} />;
    return null;
}

/** Where a link leads, with an arrow when that is away from this site. */
function LinkLabel({ link }: { link: ProjectLink }) {
    return (
        <>
            <ProjectLinkIcon link={link} className="h-3.5 w-3.5 shrink-0" />
            <span>{link.label}</span>
            {leavesSite(link) && (
                <ArrowUpRight className="-ml-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            )}
        </>
    );
}

/** A link next to a project's text on the page. */
export function LinkButton({ link }: { link: ProjectLink }) {
    return (
        <ContentLink
            link={link}
            className="inline-flex items-center gap-2 rounded-full border border-white/25 px-4 py-2 font-mono text-xs tracking-[0.08em] text-white uppercase transition-colors hover:border-white/55 hover:bg-white/10"
        >
            <LinkLabel link={link} />
        </ContentLink>
    );
}

interface ProjectDetailsProps {
    project: Project;
    meta: FeaturedProjectMeta;
    number: number;
    side: "left" | "right";
    onClose: () => void;
}

export default function ProjectDetails({
    project,
    meta,
    number,
    side,
    onClose,
}: ProjectDetailsProps) {
    const page = `#realm-${project.id}`;
    return (
        <Details
            label={project.name}
            side={side}
            from={`${page} [data-heading]`}
            // What is in the card and not the card, because that has an entrance of its own.
            leaving={`${page} .realm-card > *`}
            onProject
            heading={(closeButton) => (
                <ProjectHeading project={project} number={number} corner={closeButton} />
            )}
            onClose={onClose}
        >
            {meta.proves.length > 0 && (
                <p className="flex flex-wrap items-baseline gap-2 font-mono text-xs tracking-[0.06em] text-signal">
                    <span className="text-white/45 uppercase">Proves</span>
                    <span className="text-white/25">/</span>
                    <span>{meta.proves.join(" · ")}</span>
                </p>
            )}

            {project.highlights && project.highlights.length > 0 && (
                <Highlights items={project.highlights} />
            )}

            <ProjectVisual name={project.name} meta={meta} />

            <Stack items={project.stack} />

            {project.links.length > 0 && (
                <div className="flex flex-wrap items-center gap-2.5 border-t border-white/12 pt-5">
                    {project.links.map((link, linkIndex) => (
                        <ContentLink
                            key={link.href}
                            link={link}
                            className={`inline-flex items-center gap-2 rounded-full border px-4 py-2 font-mono text-xs tracking-[0.08em] uppercase transition-colors ${
                                linkIndex === 0
                                    ? "border-white bg-white text-sky-deep hover:border-aether hover:bg-aether"
                                    : "border-white/20 text-white hover:border-white/50"
                            }`}
                        >
                            <LinkLabel link={link} />
                        </ContentLink>
                    ))}
                </div>
            )}
        </Details>
    );
}
