import { profile } from "@hsin19/content";
import { type ListedPage, PAGE_FILES } from "@hsin19/worker/contracts";
import { marked } from "marked";
import type { Plugin } from "vite-plus";
import { homelabText, homeText } from "./page-texts.ts";
import { HOME, HOMELAB, type PageMeta, pageUrl } from "./src/pages/page-meta.ts";

interface Page extends PageMeta {
    /** As Markdown. */
    text: string;
    /** What search engines should know besides, in the vocabulary of schema.org. */
    structuredData?: object;
}

const PAGES: Record<ListedPage, Page> = {
    "/": {
        ...HOME,
        text: homeText,
        // Search engines tell people of the same name apart by it.
        structuredData: {
            "@context": "https://schema.org",
            "@type": "ProfilePage",
            mainEntity: {
                "@type": "Person",
                name: profile.name,
                alternateName: [profile.nativeName, profile.romanizedName, profile.handle],
                jobTitle: profile.role,
                description: profile.lead,
                url: pageUrl("/"),
                sameAs: [profile.github, profile.linkedin],
            },
        },
    },
    "/homelab": { ...HOMELAB, text: homelabText },
};
const home = PAGES["/"];
const allPages = Object.values(PAGES);

const markdownFile = ({ path }: Page) => `${PAGE_FILES[path]}.md`;
const markdownUrl = (page: Page) => pageUrl(markdownFile(page));

/** From one page to another, a reader of Markdown gets on to Markdown. */
const toMarkdownFile = (text: string) =>
    `${allPages.reduce((linked, page) => linked.replaceAll(`](${pageUrl(page.path)})`, `](${markdownUrl(page)})`), text)}\n`;

const MARKDOWN_FILES = new Map([
    ["llms.txt", toMarkdownFile(home.text)],
    ...allPages.map((page) => [markdownFile(page), toMarkdownFile(page.text)] as const),
]);

// Only visitors without scripts ever see these.
const LOOKS =
    "plain-text mx-auto max-w-2xl px-5 py-16 leading-relaxed [&_a]:underline [&_h1]:text-4xl [&_h2]:mt-14 [&_h2]:text-2xl [&_h3]:mt-8 [&_h3]:font-semibold [&_h4]:mt-6 [&_h4]:font-semibold [&_li]:mt-1 [&_p]:mt-2 [&_ul]:mt-2 [&_ul]:list-disc [&_ul]:pl-5";

function toHtml(text: string): string {
    // Cloudflare may replace an email address in HTML with one that takes a script to read.
    const withoutEmail = text.replace(/^- .*\(mailto:.*$/gm, "");
    return `<article class="${LOOKS}">${marked.parse(withoutEmail, { async: false })}</article>`;
}

const escape = (text: string) => text.replace(/[&<>"]/g, (char) => `&#${char.charCodeAt(0)};`);

function toHead(page: Page): string {
    const { title, description, linkPreview, structuredData } = page;
    const url = pageUrl(page.path);
    const named = { author: profile.name, description };
    const openGraph = {
        title,
        description: linkPreview.text,
        url,
        image: pageUrl(linkPreview.src),
        "image:alt": linkPreview.alt,
    };
    return [
        `<title>${escape(title)}</title>`,
        `<link rel="canonical" href="${url}" />`,
        `<link rel="alternate" type="text/markdown" href="${markdownUrl(page)}" />`,
        ...Object.entries(named).map(
            ([name, content]) => `<meta name="${name}" content="${escape(content)}" />`,
        ),
        ...Object.entries(openGraph).map(
            ([name, content]) => `<meta property="og:${name}" content="${escape(content)}" />`,
        ),
        structuredData &&
            `<script type="application/ld+json">${JSON.stringify(structuredData)}</script>`,
    ]
        .filter(Boolean)
        .join("\n        ");
}

function fillIn(template: string, page: Page): string {
    const parts = { "<!--page-head-->": toHead(page), "<!--page-text-->": toHtml(page.text) };
    return Object.entries(parts).reduce((html, [slot, part]) => {
        if (!html.includes(slot)) throw new Error(`index.html has no ${slot} to fill in`);
        return html.replace(slot, () => part);
    }, template);
}

/**
 * Writes what the pages say for who does not run scripts, as most crawlers of AI companies and link previews don't: into an HTML
 * file for each page, where React replaces the text when it starts, and as Markdown.
 */
export function pages(): Plugin {
    return {
        name: "pages",
        // The Worker builds in its own environment; only the client build is served as static files.
        applyToEnvironment: (environment) => environment.name === "client",
        // While developing, all pages get the HTML of the home page.
        transformIndexHtml: (html, { server }) => (server ? fillIn(html, home) : html),
        configureServer(server) {
            for (const [name, text] of MARKDOWN_FILES) {
                server.middlewares.use(`/${name}`, (_request, response) => {
                    response.setHeader("Content-Type", "text/plain; charset=utf-8");
                    response.end(text);
                });
            }
        },
        generateBundle: {
            // Vite puts index.html there, with the names of the built files in it.
            order: "post",
            handler(_options, bundle) {
                const template = bundle["index.html"];
                if (template?.type !== "asset") throw new Error("The build has no index.html");
                const html = String(template.source);
                delete bundle["index.html"];
                for (const page of allPages)
                    this.emitFile({
                        type: "asset",
                        fileName: `${PAGE_FILES[page.path]}.html`,
                        source: fillIn(html, page),
                    });
                for (const [fileName, source] of MARKDOWN_FILES)
                    this.emitFile({ type: "asset", fileName, source });
            },
        },
    };
}
