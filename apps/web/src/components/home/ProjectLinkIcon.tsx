import type { ProjectLink } from "@hsin19/content";
import { BookOpen, FileText, Globe, Package } from "lucide-react";
import { GitHubIcon } from "../BrandIcons.tsx";

export function ProjectLinkIcon({ link, className }: { link: ProjectLink; className: string }) {
    if (link.label === "GitHub") return <GitHubIcon className={className} />;
    if (link.label === "ADRs") return <FileText className={className} aria-hidden="true" />;
    if (link.label === "API Docs") return <BookOpen className={className} aria-hidden="true" />;
    if (link.label === "Open App") return <Globe className={className} aria-hidden="true" />;
    if (link.label === "NuGet") return <Package className={className} aria-hidden="true" />;
    if (link.href.startsWith("https://github.com/")) return <GitHubIcon className={className} />;
    return null;
}
