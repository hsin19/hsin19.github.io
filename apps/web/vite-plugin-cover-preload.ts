import type { HtmlTagDescriptor, Plugin } from "vite-plus";

/** Latin variable fonts painted on the cover, preloaded so headings do not flash a fallback font. */
const COVER_FONTS = [
    "cinzel-latin-wght-normal.woff2",
    "instrument-sans-latin-wght-normal.woff2",
    "jetbrains-mono-latin-wght-normal.woff2",
] as const;

/**
 * Injects `<link rel="preload">` tags for the cover fonts into the built `index.html`, so the browser discovers them
 * alongside CSS and JS instead of waiting for React to mount. Not for the pictures: they would take bandwidth from the
 * scripts, and the text would show up later.
 */
export function coverPreload(): Plugin {
    return {
        name: "cover-preload",
        // The Worker builds in its own environment; only the client build serves index.html.
        applyToEnvironment: (environment) => environment.name === "client",
        transformIndexHtml: {
            order: "post",
            handler(html, context) {
                if (!context.bundle) return html;
                const byName = new Map<string, string>();
                for (const item of Object.values(context.bundle)) {
                    if (item.type !== "asset") continue;
                    const names = [...item.names, ...item.originalFileNames];
                    for (const name of names) {
                        const base = name.split("/").at(-1);
                        if (base) byName.set(base, `/${item.fileName}`);
                    }
                }

                const tags: HtmlTagDescriptor[] = [];
                for (const font of COVER_FONTS) {
                    const href = byName.get(font);
                    if (!href) {
                        throw new Error(
                            `cover-preload: expected cover font "${font}" in client bundle`,
                        );
                    }
                    tags.push({
                        tag: "link",
                        attrs: {
                            rel: "preload",
                            as: "font",
                            type: "font/woff2",
                            href,
                            crossorigin: "",
                        },
                        injectTo: "head",
                    });
                }
                return { html, tags };
            },
        },
    };
}
