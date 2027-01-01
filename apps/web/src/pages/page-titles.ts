import { profile } from "@hsin19/content";
import type { ListedPage } from "@hsin19/worker/contracts";

/** For the HTML of the pages (pages.ts), and for moves inside the app, which load no other HTML. */
export const TITLES: Record<ListedPage, string> = {
    "/": `${profile.name} ${profile.nativeName} · ${profile.role}`,
    "/homelab": `Homelab · ${profile.name}`,
};

export const pageUrl = (path: string) => new URL(path, profile.website).href;

/**
 * Puts the title and address of a page into the document after a move inside the app. Returns how to undo it, because the pages
 * without a title of their own go by the one of the home page.
 */
export function namePage(path: ListedPage): () => void {
    const show = (shown: ListedPage) => {
        document.title = TITLES[shown];
        document.querySelector('link[rel="canonical"]')?.setAttribute("href", pageUrl(shown));
    };
    show(path);
    return () => show("/");
}
