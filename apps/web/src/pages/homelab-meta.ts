import { profile } from "@hsin19/content";
import { homelab } from "@hsin19/content/homelab";

/** Also written in index.html, for who reads it before any script runs. */
const HOME_TITLE = `${profile.name} ${profile.nativeName} · ${profile.role}`;

/** Not in HomelabPage.tsx, because the build reads it too (vite-plugin-homelab-html.ts), and can't load a component. */
export const HOMELAB_PAGE = {
    path: "/homelab",
    title: `Homelab · ${profile.name}`,
    description: `${homelab.title} ${homelab.lead}`,
    image: homelab.images.linkPreview,
};

export const pageUrl = (path: string) => new URL(path, profile.website).href;

function namePage(title: string, path: string): void {
    document.title = title;
    document.querySelector('link[rel="canonical"]')?.setAttribute("href", pageUrl(path));
}

/**
 * Names the tour after a move inside the app; on a direct visit homelab.html already says the same. Returns how to undo it,
 * because the other pages all go by the name of the home page.
 */
export function nameHomelabPage(): () => void {
    namePage(HOMELAB_PAGE.title, HOMELAB_PAGE.path);
    return () => namePage(HOME_TITLE, "/");
}
