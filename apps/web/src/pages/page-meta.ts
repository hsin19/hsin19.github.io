import { type LinkPreviewImage, profile, site } from "@hsin19/content";
import { homelab } from "@hsin19/content/homelab";
import type { ListedPage } from "@hsin19/worker/contracts";

/** How a page presents itself outside of the site. The build reads this too, so it can't be in the file of a component. */
export interface PageMeta {
    path: ListedPage;
    title: string;
    /** For search results. */
    description: string;
    linkPreview: LinkPreviewImage & { text: string };
}

export const HOME: PageMeta = {
    path: "/",
    title: `${profile.name} ${profile.nativeName} · ${profile.role}`,
    description: site.home.description,
    linkPreview: { text: profile.lead, ...site.home.linkPreview },
};

const aboutHomelab = `${homelab.title} ${homelab.lead}`;
export const HOMELAB: PageMeta = {
    path: "/homelab",
    title: `Homelab · ${profile.name}`,
    description: aboutHomelab,
    linkPreview: { text: aboutHomelab, ...homelab.images.linkPreview },
};

export const pageUrl = (path: string) => new URL(path, profile.website).href;

/**
 * Names a page after a move inside the app; on a direct visit its HTML already says the same. Returns how to undo it, because
 * the pages without a name of their own go by the one of the home page.
 */
export function namePage(page: PageMeta): () => void {
    const show = ({ title, path }: PageMeta) => {
        document.title = title;
        document.querySelector('link[rel="canonical"]')?.setAttribute("href", pageUrl(path));
    };
    show(page);
    return () => show(HOME);
}
