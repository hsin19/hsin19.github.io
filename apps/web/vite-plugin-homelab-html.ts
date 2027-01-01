import { homelab } from "@hsin19/content/homelab";
import type { Plugin } from "vite-plus";
import { HOMELAB_PAGE, pageUrl } from "./src/pages/homelab-meta.ts";
import { escape, list, plainArticle, tag } from "./vite-plugin-plain-text.ts";

const { architecture, delivery, failure, tradeoffs } = homelab;

const labeled = ({ label, value }: { label: string; value: string }) => `${label}: ${value}`;
const networkName = (id: string) =>
    architecture.networks.find((network) => network.id === id)?.name;
const section = ({ title, intro }: { title: string; intro: string }) => [
    tag("h2", title),
    tag("p", intro),
];

/** All that the tour says, with what it only shows on a click. */
const plainTour = () =>
    plainArticle([
        tag("h1", homelab.title),
        tag("p", homelab.lead),
        list(homelab.facts.map(labeled)),
        ...section(architecture),
        list(architecture.ingress.map(labeled)),
        list(architecture.networks.map(({ name, note }) => `${name}: ${note}`)),
        ...architecture.services.flatMap(({ name, role, networks, summary, details }) => [
            tag("h3", `${name}: ${role}`),
            tag("p", summary),
            list([`Networks: ${networks.map(networkName).join(", ")}`, ...details.map(labeled)]),
        ]),
        ...section(delivery),
        ...delivery.steps.flatMap(({ name, where, text }) => [
            tag("h3", `${name} (${where})`),
            tag("p", text),
        ]),
        ...[...delivery.notes].flatMap(({ title, text }) => [tag("h3", title), tag("p", text)]),
        ...section(failure),
        ...[failure.keys, ...failure.points].flatMap(({ title, text }) => [
            tag("h3", title),
            tag("p", text),
        ]),
        ...failure.signals.slides.flatMap((slide) =>
            "alerts" in slide
                ? [
                      tag("p", slide.alerts.caption),
                      list(slide.alerts.items.map(({ when, after }) => `${when}: ${after}`)),
                  ]
                : [],
        ),
        ...section(tradeoffs),
        ...tradeoffs.items.flatMap(({ choice, why, cost }) => [
            tag("h3", choice),
            tag("p", why),
            tag("p", `The cost: ${cost}`),
        ]),
        '<p><a href="/">Home</a></p>',
    ]);

const meta = (attribute: string, name: string, content: string): [RegExp, string] => [
    new RegExp(`<meta\\s+${attribute}="${name}"\\s+content="[^"]*"\\s*/?>`),
    `<meta ${attribute}="${name}" content="${escape(content)}" />`,
];

/** What index.html says about the home page, and what goes there for the tour. */
const replacements = (): [RegExp, string][] => [
    [/<title>[^<]*<\/title>/, tag("title", HOMELAB_PAGE.title)],
    [
        /<link rel="canonical" href="[^"]*"\s*\/?>/,
        `<link rel="canonical" href="${pageUrl(HOMELAB_PAGE.path)}" />`,
    ],
    meta("name", "description", HOMELAB_PAGE.description),
    meta("property", "og:title", HOMELAB_PAGE.title),
    meta("property", "og:description", HOMELAB_PAGE.description),
    meta("property", "og:url", pageUrl(HOMELAB_PAGE.path)),
    meta("property", "og:image", pageUrl(HOMELAB_PAGE.image.src)),
    meta("property", "og:image:alt", HOMELAB_PAGE.image.alt),
    // It says that the page is about a person.
    [/<script type="application\/ld\+json">.*?<\/script>/s, ""],
    [/<article class="plain-text.*?<\/article>/s, plainTour()],
];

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
                let html = String(index.source);
                for (const [pattern, replacement] of replacements()) {
                    if (!pattern.test(html))
                        throw new Error(`index.html has nothing that matches ${pattern}`);
                    html = html.replace(pattern, () => replacement);
                }
                this.emitFile({ type: "asset", fileName: "homelab.html", source: html });
            },
        },
    };
}
