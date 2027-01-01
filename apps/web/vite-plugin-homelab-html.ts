import { homelab } from "@hsin19/content/homelab";
import type { Plugin } from "vite-plus";
import { HOMELAB_PAGE, pageUrl } from "./src/pages/homelab-meta.ts";
import { escape, plainArticle, tag } from "./vite-plugin-plain-text.ts";

const { path, title, description, image } = HOMELAB_PAGE;

/** What index.html says about the home page, by what comes right before it, and what the tour says there. */
const TEXTS = {
    "<title>": title,
    '<link rel="canonical" href="': pageUrl(path),
    '<meta name="description" content="': description,
    '<meta property="og:title" content="': title,
    '<meta property="og:description" content="': description,
    '<meta property="og:url" content="': pageUrl(path),
    '<meta property="og:image" content="': pageUrl(image.src),
    '<meta property="og:image:alt" content="': image.alt,
};

const HEADINGS = new Set(["title", "name", "choice"]);
const NOT_TO_READ = new Set([
    "id",
    "icon",
    "project",
    "src",
    "aspect",
    "narrowAspect",
    "link",
    "images",
]);

/** All the text in a part of homelab.json, so that nothing added there is missing here. */
const read = (part: object, level = 1): string =>
    Object.entries(part)
        .filter(([key]) => !NOT_TO_READ.has(key))
        .map(([key, value]: [string, unknown]) => {
            if (typeof value === "string") return tag(HEADINGS.has(key) ? `h${level}` : "p", value);
            if (Array.isArray(value) && typeof value[0] === "string")
                return tag("p", `${key}: ${value.join(", ")}`);
            return read(value as object, Math.min(level + 1, 3));
        })
        .join("");

function toTour(indexHtml: string): string {
    let html = indexHtml;
    const replace = (pattern: RegExp, text: string) => {
        if (!pattern.test(html)) throw new Error(`index.html has nothing that matches ${pattern}`);
        html = html.replace(pattern, () => text);
    };
    for (const [before, text] of Object.entries(TEXTS))
        replace(new RegExp(`(?<=${before.replaceAll(" ", "\\s+")})[^"<]*`), escape(text));
    // It says that the page is about a person.
    replace(/<script type="application\/ld\+json">.*?<\/script>/s, "");
    replace(/<article class="plain-text.*?<\/article>/s, plainArticle([read(homelab)]));
    return html;
}

/**
 * Writes homelab.html, which Cloudflare serves at /homelab. Crawlers and link previews read a page before any script runs,
 * so with index.html alone the tour would look like the home page to them.
 */
export function homelabHtml(): Plugin {
    return {
        name: "homelab-html",
        // The Worker builds in its own environment; only the client build is served as static files.
        applyToEnvironment: (environment) => environment.name === "client",
        generateBundle: {
            // Vite puts index.html there, with the names of the built files in it.
            order: "post",
            handler(_options, bundle) {
                const index = bundle["index.html"];
                if (index?.type !== "asset") throw new Error("The build has no index.html");
                const source = toTour(String(index.source));
                this.emitFile({ type: "asset", fileName: "homelab.html", source });
            },
        },
    };
}
