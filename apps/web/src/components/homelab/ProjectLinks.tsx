import { projects } from "@hsin19/content";
import { ArrowUpRight } from "lucide-react";
import ContentLink from "../ContentLink.tsx";

interface ProjectLinksProps {
    /** Id in projects.json. */
    id?: string;
    className?: string;
}

/** Where to read a project's source and docs. Renders nothing for a project without public links. */
export default function ProjectLinks({ id, className = "" }: ProjectLinksProps) {
    const links = projects.find((project) => project.id === id)?.links ?? [];
    if (links.length === 0) return null;
    return (
        <div className={`flex flex-wrap gap-2 ${className}`}>
            {links.map((link) => (
                <ContentLink
                    key={link.href}
                    link={link}
                    className="inline-flex items-center gap-1.5 rounded-full border border-white/20 px-3.5 py-1.5 font-mono text-xs text-white/90 transition-colors hover:border-white/50 hover:text-white"
                >
                    {link.label}
                    <ArrowUpRight className="h-3 w-3 text-aether" aria-hidden="true" />
                </ContentLink>
            ))}
        </div>
    );
}
