import { profile, type ProjectLink } from "@hsin19/content";
import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";

interface ContentLinkProps {
    link: ProjectLink;
    className: string;
    children: ReactNode;
}

/** A link out of the content, which has whole addresses. One to a page of this site opens in place, any other in a new tab. */
export default function ContentLink({ link, className, children }: ContentLinkProps) {
    const { origin, pathname } = new URL(link.href);
    // Not compared with the address bar, so that local and preview builds stay on their own pages.
    if (origin === new URL(profile.website).origin) {
        return (
            <Link to={pathname} className={className}>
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
