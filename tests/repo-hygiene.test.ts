import { execFileSync } from "node:child_process";
import { lstatSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vite-plus/test";
import { createApp } from "../apps/worker/src/app.ts";
import { profile } from "../packages/content/src/index.ts";

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");

// Only the owner's native name is intentionally non-English.
const ALLOWED_HAN_TOKENS = new Map<string, RegExp>([
    ["apps/web/index.html", /葉信賢/g],
    ["packages/content/data/profile.json", /葉信賢/g],
    // This test file names it above.
    ["tests/repo-hygiene.test.ts", /葉信賢/g],
]);

/** Issue keys such as ABC-<number> and GitLab issue or merge request links. The excluded prefixes are public standards. */
const INTERNAL_TICKET = /\b(?!(?:UTF|SHA)-)[A-Z]{2,10}-\d+\b|\/-\/(?:issues|merge_requests)\/\d+/;

function git(...args: string[]): string {
    return execFileSync("git", args, { cwd: repoRoot, encoding: "utf8" });
}

/** Without duplicates, so two lists compare by content. */
const listOf = (items: Iterable<string>) => [...new Set(items)].sort((a, b) => a.localeCompare(b));

const read = (path: string) => readFileSync(resolve(repoRoot, path), "utf8");

const repoFiles = git("ls-files", "--cached", "--others", "--exclude-standard", "-z")
    .split("\0")
    // Deleted files are still listed until the commit, and what a symlink points to is listed by itself.
    .filter(
        (path) => path && lstatSync(resolve(repoRoot, path), { throwIfNoEntry: false })?.isFile(),
    );

const textFiles = repoFiles
    .filter((path) => path !== "pnpm-lock.yaml")
    .map((path) => ({ path, text: read(path) }))
    .filter(({ text }) => !text.includes("\0"));

/** Commit messages not on main yet and, in CI, the pull request they arrive in: a squash merge publishes its title. */
function unmergedMessages(): { from: string; text: string }[] {
    const messages = git("log", "origin/main..HEAD", "--format=%h%x1f%B%x1e")
        .split("\x1e")
        .filter((entry) => entry.trim())
        .map((entry) => {
            const [hash = "", text = ""] = entry.trim().split("\x1f");
            return { from: `commit ${hash}`, text };
        });
    const eventPath = process.env.GITHUB_EVENT_PATH;
    if (!eventPath) return messages;
    const { pull_request: pullRequest } = JSON.parse(readFileSync(eventPath, "utf8")) as {
        pull_request?: { title: string; body: string | null; user: { type: string } };
    };
    if (!pullRequest) return messages;
    messages.push({ from: "pull request title", text: pullRequest.title });
    // Dependabot descriptions quote other projects' changelogs.
    if (pullRequest.user.type !== "Bot")
        messages.push({ from: "pull request description", text: pullRequest.body ?? "" });
    return messages;
}

function matchingLines(from: string, text: string, pattern: RegExp): string[] {
    return text
        .split("\n")
        .flatMap((line, index) =>
            pattern.test(line) ? [`${from}:${index + 1}: ${line.trim()}`] : [],
        );
}

describe("repository hygiene", () => {
    it("keeps code, comments, docs, content, and commit messages in English (except the owner's native name)", () => {
        const violations = [
            ...textFiles.flatMap(({ path, text }) =>
                matchingLines(
                    path,
                    text.replace(ALLOWED_HAN_TOKENS.get(path) ?? /$^/, ""),
                    /\p{Script=Han}/u,
                ),
            ),
            ...unmergedMessages().flatMap(({ from, text }) =>
                matchingLines(from, text, /\p{Script=Han}/u),
            ),
        ];
        expect(
            violations,
            "Han text found. Keep code, comments, docs, content, and commit messages in English; reword a commit with git commit --amend or git rebase.",
        ).toEqual([]);

        const unusedAllowances = [...ALLOWED_HAN_TOKENS].filter(
            ([path, token]) =>
                !textFiles.some((file) => file.path === path && token.test(file.text)),
        );
        expect(
            unusedAllowances.map(([path]) => path),
            "These files no longer contain the text they are allowed to. Remove them from ALLOWED_HAN_TOKENS.",
        ).toEqual([]);
    });

    it("keeps internal ticket IDs out of files and commit messages", () => {
        const violations = [
            ...textFiles.flatMap(({ path, text }) => matchingLines(path, text, INTERNAL_TICKET)),
            ...unmergedMessages().flatMap(({ from, text }) =>
                matchingLines(from, text, INTERNAL_TICKET),
            ),
        ];
        expect(
            violations,
            "This repository is public, so internal tickets must not be named in it. Describe the change instead. If this is a public standard, add its prefix to INTERNAL_TICKET.",
        ).toEqual([]);
    });

    it("takes the owner's name, email, and links from profile.json instead of repeating them", () => {
        const facts = [
            profile.name,
            profile.nativeName,
            profile.romanizedName,
            profile.email,
            ...[profile.website, profile.github, profile.linkedin, profile.source].map((url) =>
                url.replace(/^https:\/\/(www\.)?/, ""),
            ),
        ];
        const repeated = textFiles
            .filter(({ path }) => path.startsWith("apps/web/src/"))
            .flatMap(({ path, text }) =>
                facts.filter((fact) => text.includes(fact)).map((fact) => `${path}: ${fact}`),
            );
        expect(
            repeated,
            'Read these from profile in "@hsin19/content", so one edit to profile.json changes them everywhere.',
        ).toEqual([]);

        // Search engines and link previews read index.html before any script runs, so it has to repeat them.
        const title = `${profile.name} ${profile.nativeName} · ${profile.role}`;
        const html = read("apps/web/index.html").replace(/\s+/g, " ");
        for (const tag of [
            `<title>${title}</title>`,
            `<meta property="og:title" content="${title}" />`,
            `<meta property="og:description" content="${profile.lead}" />`,
            `<meta name="author" content="${profile.name}" />`,
            `<link rel="canonical" href="${profile.website}/" />`,
        ])
            expect(html, "apps/web/index.html must say the same as profile.json").toContain(tag);

        const [, structuredData = "null"] =
            html.match(/<script type="application\/ld\+json">(.+?)<\/script>/) ?? [];
        expect(
            JSON.parse(structuredData),
            "The JSON-LD in apps/web/index.html must say the same as profile.json. Search engines tell people of the same name apart by it.",
        ).toEqual({
            "@context": "https://schema.org",
            "@type": "ProfilePage",
            mainEntity: {
                "@type": "Person",
                name: profile.name,
                alternateName: [profile.nativeName, profile.romanizedName, profile.handle],
                jobTitle: profile.role,
                description: profile.lead,
                url: `${profile.website}/`,
                sameAs: [profile.github, profile.linkedin],
            },
        });
    });

    it("keeps GitHub Pages redirect pointing to https://hsin19.com", () => {
        const html = read("apps/pages-redirect/index.html");
        expect(html).toContain('rel="canonical" href="https://hsin19.com/"');
        expect(html).toContain('url=https://hsin19.com/"');
        expect(html).toContain('"https://hsin19.com"');
        expect(
            html,
            "noindex asks search engines to forget this address, and with it what it passes on to hsin19.com. The redirect is enough to keep it out of the results.",
        ).not.toContain("noindex");
    });

    it.each([
        {
            readme: "README.md",
            lists: "every app and package",
            entry: /\]\(((?:apps|packages)\/[^/)]+)\/\)/g,
            actual: () =>
                repoFiles.flatMap((path) => path.match(/^(?:apps|packages)\/[^/]+(?=\/)/) ?? []),
        },
        {
            readme: "packages/content/README.md",
            lists: "every data file",
            entry: /^- `(data\/[^`]+)`/gm,
            actual: () =>
                repoFiles.flatMap((path) => path.match(/(?<=^packages\/content\/)data\/.+/) ?? []),
        },
        {
            readme: "apps/worker/README.md",
            lists: "every endpoint",
            entry: /^\| `([A-Z]+ \/[^`]*)`/gm,
            actual: () =>
                createApp()
                    .routes.filter(({ method }) => method !== "ALL")
                    .map(({ method, path }) => `${method} ${path}`),
        },
    ])("$readme lists $lists", ({ readme, entry, actual }) => {
        const listed = [...read(readme).matchAll(entry)].map((match) => match[1] ?? "");
        expect(
            listOf(listed),
            `${readme} is out of date: add what is missing (+) and remove what is gone (-).`,
        ).toEqual(listOf(actual()));
    });
});
