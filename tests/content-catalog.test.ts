import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vite-plus/test";
import { validateContent } from "../packages/content/src/validate.ts";

interface FixtureFiles {
    profile?: unknown;
    projects?: unknown;
    experience?: unknown;
    services?: unknown;
    homelab?: unknown;
    icons?: string[];
}

const validProfile = {
    name: "Eric Yeh",
    nativeName: "Eric",
    romanizedName: "Hsin-Hsien Yeh",
    handle: "hsin19",
    role: "Backend Engineer",
    location: "Taipei",
    timezone: "UTC+8",
    lead: "Building systems.",
    bio: "Shipping reliable services.",
    email: "eric@example.com",
    website: "https://example.com",
    github: "https://github.com/hsin19",
    linkedin: "https://www.linkedin.com/in/hsin19/",
    source: "https://github.com/hsin19/hsin19.github.io",
    skills: [{ group: "Core", items: ["Go"] }],
};

const validProjects = [
    {
        id: "demo",
        name: "Demo",
        category: "Tool",
        kicker: "Test",
        highlights: ["Ships clean contracts."],
        year: 2026,
        stack: ["TypeScript"],
        links: [{ label: "Source", href: "https://github.com/hsin19/demo" }],
        featured: {
            icon: "demo",
            tint: "#ffffff",
            visual: "demo",
            proves: ["End-to-end ownership"],
        },
    },
];

const validExperience = [
    {
        id: "role-a",
        org: "Org A",
        group: "Group One",
        role: "Senior Engineer",
        start: "2024",
        summary: "Built things.",
        kind: "work",
    },
    {
        id: "role-b",
        org: "Org B",
        group: "Group One",
        role: "Engineer",
        start: "2022",
        summary: "Shipped things.",
        kind: "work",
    },
];

const validServices = [
    {
        id: "site",
        name: "Site",
        note: "Main site",
        href: "https://hsin19.com",
        icon: "demo",
        scope: "edge",
        repo: "site",
    },
];

const validHomelab = {
    architecture: {
        networks: [{ id: "edge", name: "edge", note: "Public" }],
        services: [{ id: "api", name: "API", networks: ["edge"] }],
    },
    failure: {
        keys: {
            files: [{ id: "config", name: "config.env" }],
            holders: [{ name: "Me", opens: ["config"] }],
        },
    },
};

const createdDirs: string[] = [];

function createCatalog(overrides: FixtureFiles = {}) {
    const dir = mkdtempSync(join(tmpdir(), "hsin19-content-test-"));
    createdDirs.push(dir);
    const dataDir = join(dir, "data");
    const iconsDir = join(dir, "icons");
    mkdirSync(dataDir);
    mkdirSync(iconsDir);

    writeFileSync(join(dataDir, "profile.json"), JSON.stringify(overrides.profile ?? validProfile));
    writeFileSync(
        join(dataDir, "projects.json"),
        JSON.stringify(overrides.projects ?? validProjects),
    );
    writeFileSync(
        join(dataDir, "experience.json"),
        JSON.stringify(overrides.experience ?? validExperience),
    );
    writeFileSync(
        join(dataDir, "services.json"),
        JSON.stringify(overrides.services ?? validServices),
    );
    writeFileSync(join(dataDir, "homelab.json"), JSON.stringify(overrides.homelab ?? validHomelab));

    for (const icon of overrides.icons ?? ["crest", "demo"]) {
        writeFileSync(join(iconsDir, `${icon}.svg`), "<svg></svg>");
    }

    return { dataDir, iconsDir };
}

afterEach(() => {
    for (const dir of createdDirs.splice(0)) {
        rmSync(dir, { recursive: true, force: true });
    }
});

describe("content catalog integrity", () => {
    it("published site content passes validation with zero errors", () => {
        const result = validateContent();
        expect(result.errors).toEqual([]);
    });

    it("rejects missing icon assets referenced by featured projects or services", () => {
        const result = validateContent(createCatalog({ icons: ["crest"] }));
        expect(result.errors).toContain(
            'projects[0].featured.icon references missing icon "demo.svg"',
        );
        expect(result.errors).toContain('services[0].icon references missing icon "demo.svg"');
    });

    it("rejects a homelab map that points at networks, projects, or files that do not exist", () => {
        const result = validateContent(
            createCatalog({
                homelab: {
                    architecture: {
                        networks: validHomelab.architecture.networks,
                        services: [{ id: "api", name: " ", project: "nope", networks: ["egde"] }],
                    },
                    delivery: { notes: [{ title: "Updates", project: "nope" }] },
                    failure: {
                        keys: {
                            files: validHomelab.failure.keys.files,
                            holders: [{ name: "Me", opens: ["confg"] }],
                        },
                    },
                },
            }),
        );
        expect(result.errors).toEqual([
            "homelab.architecture.services.0.name must be a non-empty string",
            'homelab service "api" refers to unknown project "nope"',
            'homelab service "api" joins unknown network "egde"',
            'homelab note "Updates" refers to unknown project "nope"',
            'homelab key holder "Me" opens unknown file "confg"',
        ]);
    });

    it("rejects duplicate project IDs and malformed external links", () => {
        const result = validateContent(
            createCatalog({
                projects: [
                    validProjects[0],
                    {
                        ...validProjects[0],
                        links: [{ label: "Bad", href: "not-a-url" }],
                    },
                ],
            }),
        );
        expect(result.errors).toContain('projects[1].id duplicate "demo"');
        expect(result.errors).toContain(
            'projects[1].links[0].href must be a valid URL (got "not-a-url")',
        );
    });

    it("rejects a project status that is not live, or has a number nobody looks up", () => {
        const withStatus = (status: unknown) =>
            validateContent(
                createCatalog({
                    projects: [
                        {
                            ...validProjects[0],
                            featured: { ...validProjects[0]!.featured, status },
                        },
                    ],
                }),
            ).errors;
        expect(withStatus(["{appsOnline}/{appsTotal} online", "up {uptimeDays}d"])).toEqual([]);
        expect(withStatus(["{appOnline} online"])[0]).toContain(
            'projects[0].featured.status[0] uses unknown number "{appOnline}"',
        );
        expect(withStatus(["No tracking"])[0]).toContain(
            "projects[0].featured.status[0] needs a {number}",
        );
        expect(withStatus([])).toContain(
            "projects[0].featured.status must be a non-empty string array when provided",
        );
    });

    it("requires links on public projects while allowing linkless closed-source entries", () => {
        const closedSource = validateContent(
            createCatalog({
                projects: [{ ...validProjects[0], links: [], private: true }],
            }),
        );
        expect(closedSource.errors).toEqual([]);

        const publicWithoutLinks = validateContent(
            createCatalog({
                projects: [{ ...validProjects[0], links: [] }],
            }),
        );
        expect(publicWithoutLinks.errors).toContain(
            'projects[0].links must be a non-empty array (or set "private": true for a closed-source project)',
        );
    });

    it("rejects non-contiguous tenure groups that would split an intra-group transfer on the timeline", () => {
        const result = validateContent(
            createCatalog({
                experience: [
                    validExperience[0],
                    {
                        id: "middle",
                        org: "Other Co",
                        role: "Engineer",
                        start: "2023",
                        summary: "In between.",
                        kind: "work",
                    },
                    validExperience[1],
                ],
            }),
        );
        expect(result.errors).toContain(
            'experience[2].group "Group One" must sit next to the other entries of that group, or the timeline splits the tenure in two',
        );
    });

    it("rejects unknown service deployment scopes, and duplicate or unsafe probe jobs", () => {
        const result = validateContent(
            createCatalog({
                services: [
                    {
                        ...validServices[0],
                        scope: "lan",
                        repo: "hsin19/site",
                        probeJob: "bad|regex",
                    },
                    { ...validServices[0], id: "site-2", probeJob: "dup-job" },
                    { ...validServices[0], id: "site-3", probeJob: "dup-job" },
                    {
                        ...validServices[0],
                        id: "site-4",
                        probeJob: undefined,
                        probeMetric: "node_load1",
                        healthUrl: "nope",
                    },
                    { ...validServices[0], id: "site-5", href: undefined },
                    {
                        ...validServices[0],
                        id: "site-6",
                        href: undefined,
                        probeJob: "ok",
                        probeMetric: "up",
                        logServices: ["site", "worker-*"],
                    },
                    {
                        ...validServices[0],
                        id: "site-7",
                        probeJob: undefined,
                        logServices: ["site", "worker-a", "w*", 'x"}'],
                    },
                    { ...validServices[0], id: "site-8", probeJob: undefined, logServices: [] },
                    { ...validServices[0], id: "site-9", probeJob: undefined, logServices: "rest" },
                    {
                        ...validServices[0],
                        id: "site-10",
                        probeJob: undefined,
                        logServices: "rest",
                    },
                ],
            }),
        );
        expect(result.errors).toContain('services[0].scope must be "public", "edge", or "homelab"');
        expect(result.errors).toContain(
            "services[0].repo must be a GitHub repository name without the owner",
        );
        expect(result.errors).toContain(
            'services[0].probeJob must contain only alphanumeric, "/", "_", or "-" characters',
        );
        expect(result.errors).toContain('services[2].probeJob duplicate "dup-job"');
        expect(result.errors).toContain(
            'services[3].probeMetric must be "probe_success", "up", or "target_info"',
        );
        expect(result.errors).toContain("services[3].probeMetric requires a probeJob");
        expect(result.errors.some((error) => error.startsWith("services[3].healthUrl"))).toBe(true);
        expect(result.errors.filter((error) => error.startsWith("services[4]"))).toEqual([]);
        expect(result.errors.filter((error) => error.startsWith("services[5]"))).toEqual([]);
        expect(result.errors).toContain('services[6].logServices "site" overlaps "site"');
        expect(result.errors).toContain('services[6].logServices "worker-a" overlaps "worker-*"');
        expect(result.errors).toContain('services[6].logServices "w*" overlaps "worker-*"');
        expect(result.errors).toContain(
            'services[6].logServices must contain only Loki service names, optionally ending in "*"',
        );
        expect(result.errors).toContain(
            'services[7].logServices must be "rest" or a non-empty array',
        );
        expect(
            result.errors.filter((error) => error.startsWith("services[8].logServices")),
        ).toEqual([]);
        expect(result.errors).toContain('services[9].logServices "rest" overlaps "rest"');
    });
});
