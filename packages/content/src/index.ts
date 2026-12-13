import experienceData from "../data/experience.json" with { type: "json" };
import profileData from "../data/profile.json" with { type: "json" };
import projectsData from "../data/projects.json" with { type: "json" };
import serviceScopesData from "../data/service-scopes.json" with { type: "json" };
import servicesData from "../data/services.json" with { type: "json" };
import type {
    ExperienceEntry,
    Profile,
    Project,
    ServiceItem,
    ServiceScope,
    ServiceScopeMap,
    ServiceScopeMeta,
} from "./types.ts";

export type * from "./types.ts";

export const profile: Profile = profileData;
export const projects: Project[] = projectsData as Project[];
export const experience: ExperienceEntry[] = experienceData as ExperienceEntry[];
export const services: ServiceItem[] = servicesData as ServiceItem[];
export const serviceScopes: ServiceScopeMap = serviceScopesData as ServiceScopeMap;

export function describeServiceScope(scope: ServiceScope): ServiceScopeMeta {
    return serviceScopes[scope];
}
