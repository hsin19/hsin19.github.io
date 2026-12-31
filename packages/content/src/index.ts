import experienceData from "../data/experience.json" with { type: "json" };
import profileData from "../data/profile.json" with { type: "json" };
import projectsData from "../data/projects.json" with { type: "json" };
import serviceScopesData from "../data/service-scopes.json" with { type: "json" };
import servicesData from "../data/services.json" with { type: "json" };
import siteData from "../data/site.json" with { type: "json" };
import type {
    ExperienceEntry,
    Profile,
    Project,
    ServiceItem,
    ServiceScope,
    ServiceScopeMap,
    ServiceScopeMeta,
    SiteCopy,
} from "./types.ts";

export { STAT_NAMES, type StatName, type Stats } from "./stats.ts";
export type * from "./types.ts";

export const profile: Profile = profileData;
export const projects: Project[] = projectsData as Project[];
export const experience: ExperienceEntry[] = experienceData as ExperienceEntry[];
export const services: ServiceItem[] = servicesData as ServiceItem[];
export const serviceScopes: ServiceScopeMap = serviceScopesData as ServiceScopeMap;
export const site: SiteCopy = siteData;

/** Every `logServices` pattern in the catalog; a name that matches none of them falls to `"rest"`. */
export const listedLogServices: readonly string[] = services.flatMap((service) =>
    Array.isArray(service.logServices) ? service.logServices : [],
);

export function ownsLogs(service: ServiceItem, name: string): boolean {
    const matches = (pattern: string) =>
        pattern.endsWith("*") ? name.startsWith(pattern.slice(0, -1)) : name === pattern;
    if (service.logServices === "rest") return !listedLogServices.some(matches);
    return service.logServices?.some(matches) ?? false;
}

export function describeServiceScope(scope: ServiceScope): ServiceScopeMeta {
    return serviceScopes[scope];
}
