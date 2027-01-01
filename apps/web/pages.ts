import {
    type ExperienceEntry,
    experience,
    type LinkPreviewImage,
    profile,
    type Project,
    projects,
    site,
} from "@hsin19/content";
import { homelab } from "@hsin19/content/homelab";
import { RESUME_FILE_NAME } from "@hsin19/resume";
import type { ListedPage } from "@hsin19/worker/contracts";
import { pageUrl, TITLES } from "./src/pages/page-titles.ts";

// All that the pages say as Markdown, with what they only show on a click. Nothing is escaped, so that it reads well as it is;
// the E2E tests notice when a text comes out different in HTML.

const blocks = (...parts: (string | undefined)[]) => parts.filter(Boolean).join("\n\n");
const list = (items: readonly string[] = []) => items.map((item) => `- ${item}`).join("\n");
const link = ({ label, href }: { label: string; href: string }) => `[${label}](${href})`;

const position = ({ role, org }: ExperienceEntry) => `${role}, ${org}`;
const period = ({ start, end }: ExperienceEntry) => `${start} – ${end ?? "Present"}`;

const job = (entry: ExperienceEntry) =>
    blocks(
        `### ${position(entry)}`,
        [period(entry), entry.location].filter(Boolean).join(" · "),
        entry.summary,
        list(entry.highlights),
        entry.stack?.join(", "),
    );

const work = (project: Project) =>
    blocks(
        `### ${project.name}`,
        `${project.category} · ${project.year}`,
        project.kicker,
        list(project.highlights),
        project.stack.join(", "),
        project.links.map(link).join(" · "),
    );

const about = [
    `# ${profile.name}`,
    `> ${profile.role} in ${profile.location}. ${profile.lead}`,
    `${profile.nativeName} / ${profile.romanizedName}. ${profile.bio}`,
];

const contact = [
    `## ${site.contact.title}`,
    list(
        [
            { label: "Resume", href: pageUrl(RESUME_FILE_NAME) },
            { label: "GitHub", href: profile.github },
            { label: "LinkedIn", href: profile.linkedin },
            { label: "Email", href: `mailto:${profile.email}` },
        ].map(link),
    ),
];

const homeText = blocks(
    ...about,
    list(profile.skills.map(({ group, items }) => `**${group}**: ${items.join(", ")}`)),
    `## ${site.experience.title}`,
    site.experience.intro,
    ...experience.map(job),
    `## ${site.work.title}`,
    site.work.intro,
    ...projects.map(work),
    ...contact,
);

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
const HEADINGS = new Set(["title", "name", "choice", "label"]);
/** For what means little without the name of its field. */
const LABELS: Record<string, string> = {
    networks: "Networks: ",
    opens: "Opens: ",
    cost: "The cost: ",
};

/** Two texts that belong on one line, if the part is no more than that. */
function pair(part: object): string | undefined {
    const { label, value, when, after, name, note } = part as Record<string, string | undefined>;
    const text = value ?? after ?? note;
    return text && `**${label ?? when ?? name}**: ${text}`;
}

/** All the text in a part of homelab.json, so that nothing added there is missing here. */
const read = (part: object, level = 1): string =>
    blocks(
        ...Object.entries(part).map(([key, value]: [string, string | string[] | object]) => {
            if (NOT_TO_READ.has(key)) return "";
            const items = [value].flat();
            if (items.every((item) => typeof item === "string")) {
                const text = items.join(", ");
                return HEADINGS.has(key)
                    ? `${"#".repeat(level)} ${text}`
                    : (LABELS[key] ?? "") + text;
            }
            const parts = items as object[];
            const pairs = parts.map(pair).filter((line) => line !== undefined);
            return pairs.length === parts.length
                ? list(pairs)
                : blocks(...parts.map((item) => read(item, level + 1)));
        }),
    );

const homelabText = read(homelab);

export interface Page {
    path: ListedPage;
    title: string;
    /** For search results. */
    description: string;
    linkPreview: LinkPreviewImage & { text: string };
    /** As Markdown. */
    text: string;
    /** What search engines should know besides, in the vocabulary of schema.org. */
    structuredData?: object;
}

const aboutHomelab = `${homelab.title} ${homelab.lead}`;

/** What vite-plugin-pages.ts writes. */
export const PAGES: Record<ListedPage, Page> = {
    "/": {
        path: "/",
        title: TITLES["/"],
        description: site.home.description,
        linkPreview: { text: profile.lead, ...site.home.linkPreview },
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
    "/homelab": {
        path: "/homelab",
        title: TITLES["/homelab"],
        description: aboutHomelab,
        linkPreview: { text: aboutHomelab, ...homelab.images.linkPreview },
        text: homelabText,
    },
};

/** The site in short, the way llmstxt.org asks for: under headings there is nothing but links. */
export const llmsText = blocks(
    ...about,
    list(experience.map((entry) => `${position(entry)} (${period(entry)}): ${entry.summary}`)),
    `## ${site.pages.title}`,
    list(
        Object.values(PAGES).map(
            ({ path, title, description }) =>
                `${link({ label: title, href: pageUrl(path) })}: ${description}`,
        ),
    ),
    `## ${site.work.title}`,
    list(
        projects.flatMap(({ name, links: [first], kicker }) =>
            first ? `${link({ label: name, href: first.href })}: ${kicker}` : [],
        ),
    ),
    ...contact,
);
