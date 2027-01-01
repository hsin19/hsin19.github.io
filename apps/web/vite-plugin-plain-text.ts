import {
    type ExperienceEntry,
    experience,
    profile,
    type Project,
    projects,
    site,
} from "@hsin19/content";
import { RESUME_FILE_NAME } from "@hsin19/resume";
import type { Plugin } from "vite-plus";

const LLMS_FILE_NAME = "llms.txt";
const ROOT = '<div id="root">';

// Only visitors without scripts ever see these.
const LOOKS =
    "plain-text mx-auto max-w-2xl px-5 py-16 leading-relaxed [&_a]:underline [&_h1]:text-4xl [&_h2]:mt-14 [&_h2]:text-2xl [&_h3]:mt-8 [&_h3]:font-semibold [&_li]:mt-1 [&_p]:mt-2 [&_ul]:mt-2 [&_ul]:list-disc [&_ul]:pl-5";

export const escape = (text: string) =>
    text.replace(/[&<>"]/g, (char) => `&#${char.charCodeAt(0)};`);
export const tag = (name: string, text: string) => `<${name}>${escape(text)}</${name}>`;
const link = ({ label, href }: { label: string; href: string }) =>
    `<a href="${escape(href)}">${escape(label)}</a>`;
export const list = (items: readonly string[] = []) =>
    items.length > 0 ? `<ul>${items.map((item) => tag("li", item)).join("")}</ul>` : "";

/** A page for who has no scripts. index.html hides it from everyone else. */
export const plainArticle = (parts: string[]) =>
    `<article class="${LOOKS}">${parts.join("")}</article>`;

const period = ({ start, end }: ExperienceEntry) => `${start} – ${end ?? "Present"}`;

const job = (entry: ExperienceEntry) => [
    tag("h3", `${entry.role}, ${entry.org}`),
    tag("p", [period(entry), entry.location].filter(Boolean).join(" · ")),
    tag("p", entry.summary),
    list(entry.highlights),
    entry.stack ? tag("p", entry.stack.join(", ")) : "",
];

const work = (project: Project) => [
    tag("h3", project.name),
    tag("p", `${project.category} · ${project.year}`),
    tag("p", project.kicker),
    list(project.highlights),
    tag("p", project.stack.join(", ")),
    project.links.length > 0 ? `<p>${project.links.map(link).join(" · ")}</p>` : "",
];

const elsewhere = [
    { label: "GitHub", href: profile.github },
    { label: "LinkedIn", href: profile.linkedin },
];

// Not in the HTML, where Cloudflare may replace an address with one that takes a script to read.
const email = { label: "Email", href: `mailto:${profile.email}` };

/** All that the home page says, with what it only shows on a click. */
function plainPage(): string {
    return plainArticle([
        tag("h1", profile.name),
        tag("p", `${profile.nativeName} / ${profile.romanizedName}`),
        tag("p", `${profile.role} · ${profile.location}`),
        tag("p", profile.lead),
        tag("p", profile.bio),
        list(profile.skills.map(({ group, items }) => `${group}: ${items.join(", ")}`)),
        tag("h2", site.experience.title),
        tag("p", site.experience.intro),
        ...experience.flatMap(job),
        tag("h2", site.work.title),
        tag("p", site.work.intro),
        ...projects.flatMap(work),
        tag("h2", site.contact.title),
        `<p>${[{ label: "Resume", href: `/${RESUME_FILE_NAME}` }, ...elsewhere].map(link).join(" · ")}</p>`,
    ]);
}

/** What llmstxt.org asks for: a name, a summary, some text without headings, and under headings nothing but links. */
function llmsTxt(): string {
    const bullet = (label: string, href: string, note: string) => `- [${label}](${href}): ${note}`;
    return `${[
        `# ${profile.name}`,
        `> ${profile.role} in ${profile.location}. ${profile.lead}`,
        `${profile.nativeName} / ${profile.romanizedName}. ${profile.bio}`,
        experience
            .map((entry) => `- ${entry.role}, ${entry.org} (${period(entry)}): ${entry.summary}`)
            .join("\n"),
        `## ${site.work.title}`,
        projects
            .flatMap(({ name, links: [first], kicker }) =>
                first ? bullet(name, first.href, kicker) : [],
            )
            .join("\n"),
        `## ${site.contact.title}`,
        [
            bullet("Resume", `${profile.website}/${RESUME_FILE_NAME}`, "PDF"),
            ...[...elsewhere, email].map(({ label, href }) => `- [${label}](${href})`),
        ].join("\n"),
    ].join("\n\n")}\n`;
}

/**
 * The content for who does not run scripts, as most crawlers of AI companies don't: as text in the page, which React
 * replaces when it starts, and as llms.txt.
 */
export function plainText(): Plugin {
    return {
        name: "plain-text",
        // The Worker builds in its own environment; only the client build is served as static files.
        applyToEnvironment: (environment) => environment.name === "client",
        transformIndexHtml(html) {
            if (!html.includes(ROOT))
                throw new Error(`index.html has no ${ROOT} to put the text in`);
            return html.replace(ROOT, () => ROOT + plainPage());
        },
        configureServer(server) {
            server.middlewares.use(`/${LLMS_FILE_NAME}`, (_request, response) => {
                response.setHeader("Content-Type", "text/plain; charset=utf-8");
                response.end(llmsTxt());
            });
        },
        generateBundle() {
            this.emitFile({ type: "asset", fileName: LLMS_FILE_NAME, source: llmsTxt() });
        },
    };
}
