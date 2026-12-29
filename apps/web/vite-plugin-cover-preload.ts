import type { HtmlTagDescriptor, Plugin } from "vite-plus";

/** Cover images needed for the first viewport, in preload order. */
const COVER_ASSETS = ["sky-backdrop.webp", "canopy-cutout.webp", "sky-moon.webp"] as const;

/**
 * Injects high-priority `<link rel="preload" as="image">` tags for the cover plates into the built
 * `index.html`, so the browser starts fetching them in parallel with the JS bundle.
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
                for (const asset of COVER_ASSETS) {
                    const href = byName.get(asset);
                    if (!href) {
                        throw new Error(
                            `cover-preload: expected cover asset "${asset}" in client bundle`,
                        );
                    }
                    tags.push({
                        tag: "link",
                        attrs: {
                            rel: "preload",
                            as: "image",
                            href,
                            fetchpriority: "high",
                        },
                        injectTo: "head",
                    });
                }
                return { html, tags };
            },
        },
    };
}
