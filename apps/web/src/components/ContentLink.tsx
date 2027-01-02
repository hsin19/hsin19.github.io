import { profile, type ProjectLink } from "@hsin19/content";
import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";

interface ContentLinkProps {
    link: ProjectLink;
    className: string;
    children: ReactNode;
}

/** Not compared with the address bar, so that local and preview builds stay on their own pages. */
export function leavesSite(link: ProjectLink): boolean {
    return new URL(link.href).origin !== new URL(profile.website).origin;
}

/** A link out of the content, which has whole addresses. One to a page of this site opens in place, any other in a new tab. */
export default function ContentLink({ link, className, children }: ContentLinkProps) {
    if (!leavesSite(link)) {
        return (
            <Link to={new URL(link.href).pathname} className={className}>
                {children}
            </Link>
        );
    }
    return (
        <a href={link.href} target="_blank" rel="noopener noreferrer" className={className}>
            {children}
        </a>
    );
}
