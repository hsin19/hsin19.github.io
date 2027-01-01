import { existsSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { STAT_NAMES } from "./stats.ts";
import type { HomelabTour } from "./types.ts";

const defaultRootDir = resolve(dirname(fileURLToPath(import.meta.url)), "..");

export interface ContentValidationPaths {
    dataDir?: string;
    iconsDir?: string;
}

export interface ContentValidationResult {
    errors: string[];
}

/** An entry as it comes out of the JSON: a hand-edited file may hold `null` where an object belongs. */
type UncheckedEntry = Record<string, unknown> | null;

/** What the type promises, as long as nobody has checked that the JSON keeps it. */
type Unchecked<T> = T extends (infer Item)[]
    ? Unchecked<Item>[]
    : T extends object
      ? { [Key in keyof T]?: Unchecked<T[Key]> }
      : T;

export function validateContent(paths?: ContentValidationPaths): ContentValidationResult {
    const dataDir = paths?.dataDir ?? resolve(defaultRootDir, "data");
    const iconsDir = paths?.iconsDir ?? resolve(defaultRootDir, "icons");

    const errors: string[] = [];

    function readJson(file: string): unknown {
        const filePath = resolve(dataDir, file);
        try {
            return JSON.parse(readFileSync(filePath, "utf8")) as unknown;
        } catch (error) {
            errors.push(`${file}: invalid JSON (${String(error)})`);
            return null;
        }
    }

    function assertNonEmptyString(value: unknown, label: string): value is string {
        if (typeof value !== "string" || value.trim().length === 0) {
            errors.push(`${label} must be a non-empty string`);
            return false;
        }
        return true;
    }

    function assertUrl(value: unknown, label: string): void {
        if (!assertNonEmptyString(value, label)) return;
        try {
            new URL(value);
        } catch {
            errors.push(`${label} must be a valid URL (got "${value}")`);
        }
    }

    function assertIcon(value: unknown, label: string): void {
        if (!assertNonEmptyString(value, label)) return;
        const iconPath = resolve(iconsDir, `${value}.svg`);
        if (!existsSync(iconPath)) {
            errors.push(`${label} references missing icon "${value}.svg"`);
        }
    }

    function validateProfile(): void {
        const raw = readJson("profile.json");
        if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
            errors.push("profile.json must be an object");
            return;
        }
        const data = raw as Record<string, unknown>;
        for (const key of [
            "name",
            "nativeName",
            "romanizedName",
            "handle",
            "role",
            "location",
            "timezone",
            "lead",
            "bio",
            "email",
        ]) {
            assertNonEmptyString(data[key], `profile.${key}`);
        }
        assertUrl(data.website, "profile.website");
        assertUrl(data.github, "profile.github");
        assertUrl(data.linkedin, "profile.linkedin");
        assertUrl(data.source, "profile.source");

        if (!Array.isArray(data.skills) || data.skills.length === 0) {
            errors.push("profile.skills must be a non-empty array");
        } else {
            for (const [i, group] of data.skills.entries()) {
                const g = group as UncheckedEntry;
                assertNonEmptyString(g?.group, `profile.skills[${i}].group`);
                if (!Array.isArray(g?.items) || g.items.length === 0) {
                    errors.push(`profile.skills[${i}].items must be a non-empty array`);
                }
            }
        }
    }

    function validateStatus(status: unknown, label: string): void {
        if (!Array.isArray(status) || status.length === 0) {
            errors.push(`${label} must be a non-empty string array when provided`);
            return;
        }
        for (const [i, part] of status.entries()) {
            if (!assertNonEmptyString(part, `${label}[${i}]`)) continue;
            if (!part.includes("{")) {
                errors.push(
                    `${label}[${i}] needs a {number}: the line is marked as live, so fixed text belongs in the kicker or highlights`,
                );
            }
            for (const [placeholder, name] of part.matchAll(/\{(.*?)\}/g)) {
                if (!STAT_NAMES.some((known) => known === name)) {
                    errors.push(
                        `${label}[${i}] uses unknown number "${placeholder}"; stats.ts has ${STAT_NAMES.join(", ")}`,
                    );
                }
            }
        }
    }

    const projectIds = new Set<string>();

    function validateProjects(): void {
        const raw = readJson("projects.json");
        if (!Array.isArray(raw) || raw.length === 0) {
            errors.push("projects.json must be a non-empty array");
            return;
        }
        for (const [i, entry] of raw.entries()) {
            const p = entry as UncheckedEntry;
            const label = `projects[${i}]`;
            if (assertNonEmptyString(p?.id, `${label}.id`)) {
                if (projectIds.has(p.id)) errors.push(`${label}.id duplicate "${p.id}"`);
                projectIds.add(p.id);
            }
            assertNonEmptyString(p?.name, `${label}.name`);
            assertNonEmptyString(p?.category, `${label}.category`);
            assertNonEmptyString(p?.kicker, `${label}.kicker`);
            if (p?.highlights !== undefined) {
                if (!Array.isArray(p.highlights) || p.highlights.length === 0) {
                    errors.push(
                        `${label}.highlights must be a non-empty string array when provided`,
                    );
                } else {
                    for (const [j, item] of p.highlights.entries()) {
                        assertNonEmptyString(item, `${label}.highlights[${j}]`);
                    }
                }
            }
            if (typeof p?.year !== "number" || p.year < 2010 || p.year > 2100) {
                errors.push(`${label}.year must be a valid year`);
            }
            if (!Array.isArray(p?.stack) || p.stack.length === 0) {
                errors.push(`${label}.stack must be a non-empty string array`);
            }
            if (!Array.isArray(p?.links) || (p.links.length === 0 && p.private !== true)) {
                errors.push(
                    `${label}.links must be a non-empty array (or set "private": true for a closed-source project)`,
                );
            } else {
                for (const [j, link] of p.links.entries()) {
                    const l = link as UncheckedEntry;
                    assertNonEmptyString(l?.label, `${label}.links[${j}].label`);
                    assertUrl(l?.href, `${label}.links[${j}].href`);
                }
            }
            if (p?.featured !== undefined) {
                const f = p.featured as UncheckedEntry;
                assertIcon(f?.icon, `${label}.featured.icon`);
                assertNonEmptyString(f?.tint, `${label}.featured.tint`);
                assertNonEmptyString(f?.visual, `${label}.featured.visual`);
                if (!Array.isArray(f?.proves) || f.proves.length === 0) {
                    errors.push(`${label}.featured.proves must be a non-empty string array`);
                } else {
                    for (const [j, item] of f.proves.entries()) {
                        assertNonEmptyString(item, `${label}.featured.proves[${j}]`);
                    }
                }
                if (f?.status !== undefined) validateStatus(f.status, `${label}.featured.status`);
            }
        }
    }

    function validateExperience(): void {
        const raw = readJson("experience.json");
        if (!Array.isArray(raw) || raw.length === 0) {
            errors.push("experience.json must be a non-empty array");
            return;
        }
        const ids = new Set<string>();
        const endedGroups = new Set<string>();
        let previousGroup: string | undefined;
        for (const [i, entry] of raw.entries()) {
            const item = entry as UncheckedEntry;
            const label = `experience[${i}]`;
            if (assertNonEmptyString(item?.id, `${label}.id`)) {
                if (ids.has(item.id)) errors.push(`${label}.id duplicate "${item.id}"`);
                ids.add(item.id);
            }
            assertNonEmptyString(item?.org, `${label}.org`);
            if (item?.group !== undefined) assertNonEmptyString(item.group, `${label}.group`);
            const group = typeof item?.group === "string" ? item.group : undefined;
            if (group !== undefined && group !== previousGroup && endedGroups.has(group)) {
                errors.push(
                    `${label}.group "${group}" must sit next to the other entries of that group, or the timeline splits the tenure in two`,
                );
            }
            if (previousGroup !== undefined && previousGroup !== group)
                endedGroups.add(previousGroup);
            previousGroup = group;
            assertNonEmptyString(item?.role, `${label}.role`);
            assertNonEmptyString(item?.start, `${label}.start`);
            assertNonEmptyString(item?.summary, `${label}.summary`);
            if (item?.kind !== "work" && item?.kind !== "education") {
                errors.push(`${label}.kind must be "work" or "education"`);
            }
        }
    }

    function validateServices(): void {
        const raw = readJson("services.json");
        if (!Array.isArray(raw) || raw.length === 0) {
            errors.push("services.json must be a non-empty array");
            return;
        }
        const ids = new Set<string>();
        const probeJobs = new Set<string>();
        const logServices = new Set<string>();
        for (const [i, entry] of raw.entries()) {
            const s = entry as UncheckedEntry;
            const label = `services[${i}]`;
            if (assertNonEmptyString(s?.id, `${label}.id`)) {
                if (ids.has(s.id)) errors.push(`${label}.id duplicate "${s.id}"`);
                ids.add(s.id);
            }
            assertNonEmptyString(s?.name, `${label}.name`);
            assertNonEmptyString(s?.note, `${label}.note`);
            if (s?.href !== undefined) assertUrl(s.href, `${label}.href`);
            if (s?.icon !== undefined) assertIcon(s.icon, `${label}.icon`);
            if (s?.scope !== "public" && s?.scope !== "edge" && s?.scope !== "homelab") {
                errors.push(`${label}.scope must be "public", "edge", or "homelab"`);
            }
            if (typeof s?.repo !== "string" || !/^[\w.-]+$/.test(s.repo))
                errors.push(`${label}.repo must be a GitHub repository name without the owner`);
            if (s?.healthUrl !== undefined) assertUrl(s.healthUrl, `${label}.healthUrl`);
            if (s?.probeMetric !== undefined) {
                if (
                    s.probeMetric !== "probe_success" &&
                    s.probeMetric !== "up" &&
                    s.probeMetric !== "target_info"
                ) {
                    errors.push(
                        `${label}.probeMetric must be "probe_success", "up", or "target_info"`,
                    );
                }
                if (s.probeJob === undefined)
                    errors.push(`${label}.probeMetric requires a probeJob`);
            }
            if (s?.probeJob !== undefined) {
                if (!assertNonEmptyString(s.probeJob, `${label}.probeJob`)) {
                    // error already recorded
                } else if (!/^[a-z0-9/_-]+$/i.test(s.probeJob)) {
                    errors.push(
                        `${label}.probeJob must contain only alphanumeric, "/", "_", or "-" characters`,
                    );
                } else {
                    if (probeJobs.has(s.probeJob))
                        errors.push(`${label}.probeJob duplicate "${s.probeJob}"`);
                    probeJobs.add(s.probeJob);
                }
            }
            if (s?.logServices !== undefined) {
                const names: unknown[] =
                    s.logServices === "rest"
                        ? ["rest"]
                        : Array.isArray(s.logServices)
                          ? s.logServices
                          : [];
                if (names.length === 0)
                    errors.push(`${label}.logServices must be "rest" or a non-empty array`);
                for (const name of names) {
                    if (typeof name !== "string" || !/^[\w.\-:/@]+\*?$/.test(name)) {
                        errors.push(
                            `${label}.logServices must contain only Loki service names, optionally ending in "*"`,
                        );
                        continue;
                    }
                    // Two services must not both claim a line.
                    const covers = (a: string, b: string) =>
                        a === b || (a.endsWith("*") && b.startsWith(a.slice(0, -1)));
                    for (const other of logServices) {
                        if (covers(name, other) || covers(other, name))
                            errors.push(`${label}.logServices "${name}" overlaps "${other}"`);
                    }
                    logServices.add(name);
                }
            }
        }
    }

    function assertNoBlankText(value: unknown, label: string): void {
        if (typeof value === "string") assertNonEmptyString(value, label);
        else if (value !== null && typeof value === "object") {
            for (const [key, child] of Object.entries(value))
                assertNoBlankText(child, `${label}.${key}`);
        }
    }

    function validateHomelab(): void {
        const raw = readJson("homelab.json");
        if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
            errors.push("homelab.json must be an object");
            return;
        }
        assertNoBlankText(raw, "homelab");

        // A wrong id would silently draw a service with a missing connection, or a key that opens nothing.
        const data = raw as Unchecked<HomelabTour>;
        const networks = new Set(data.architecture?.networks?.map((network) => network.id));
        const services = data.architecture?.services ?? [];
        if (services.length === 0)
            errors.push("homelab.architecture.services must be a non-empty array");
        for (const service of services) {
            const label = `homelab service "${service.id}"`;
            if (service.icon !== undefined) assertIcon(service.icon, `${label} icon`);
            if (service.project !== undefined && !projectIds.has(service.project))
                errors.push(`${label} refers to unknown project "${service.project}"`);
            if (!service.networks?.length) errors.push(`${label} must join at least one network`);
            for (const id of service.networks ?? []) {
                if (!networks.has(id)) errors.push(`${label} joins unknown network "${id}"`);
            }
        }
        for (const note of data.delivery?.notes ?? []) {
            if (note.project !== undefined && !projectIds.has(note.project))
                errors.push(
                    `homelab note "${note.title}" refers to unknown project "${note.project}"`,
                );
        }
        const files = new Set(data.failure?.keys?.files?.map((file) => file.id));
        for (const holder of data.failure?.keys?.holders ?? []) {
            for (const id of holder.opens ?? []) {
                if (!files.has(id))
                    errors.push(`homelab key holder "${holder.name}" opens unknown file "${id}"`);
            }
        }
    }

    assertIcon("crest", "core.crest");
    validateProfile();
    validateProjects();
    validateExperience();
    validateServices();
    validateHomelab();

    return { errors };
}

const isEntrypoint =
    process.argv[1] !== undefined && resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isEntrypoint) {
    const { errors } = validateContent();
    if (errors.length > 0) {
        for (const error of errors) {
            console.error(`[content error] ${error}`);
        }
        process.exit(1);
    }

    console.log("[content] All JSON data and SVG icons validated successfully.");
}
