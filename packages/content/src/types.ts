export type IconId = "finchie" | "homelab" | "hop" | "seal" | "show-me-way" | "teams-gateway";

export type ProjectVisualId = "finchie" | "homelab" | "show-me-way" | "teams-gateway";

export interface SkillGroup {
    group: string;
    items: string[];
}

export interface Profile {
    name: string;
    nativeName: string;
    romanizedName: string;
    handle: string;
    role: string;
    location: string;
    coordinates: string;
    timezone: string;
    focus: string[];
    lead: string;
    bio: string;
    email: string;
    github: string;
    linkedin: string;
    source: string;
    skills: SkillGroup[];
}

export interface ProjectLink {
    label: string;
    href: string;
}

export interface FeaturedProjectMeta {
    icon: IconId;
    tint: string;
    visual: ProjectVisualId;
    proves: string;
    architecture: string;
}

export interface Project {
    id: string;
    name: string;
    category: string;
    kicker: string;
    description: string;
    highlights?: string[];
    stack: string[];
    year: number;
    links: ProjectLink[];
    /** Source stays closed: `links` may be empty and the page shows a private-repo tag instead. */
    private?: boolean;
    featured?: FeaturedProjectMeta;
    resume?: boolean;
}

export type ExperienceKind = "work" | "education";

export interface ExperienceEntry {
    id: string;
    org: string;
    /** Companies within one group; adjacent entries sharing it render as one tenure joined by a transfer marker. */
    group?: string;
    role: string;
    start: string;
    end?: string;
    location?: string;
    summary: string;
    highlights?: string[];
    stack?: string[];
    kind: ExperienceKind;
    draft?: boolean;
    resume?: boolean;
    todo?: string;
}

export type ServiceScope = "public" | "edge" | "homelab";

export interface ServiceItem {
    id: string;
    name: string;
    note: string;
    href: string;
    icon?: IconId;
    scope: ServiceScope;
    showInHero?: boolean;
    healthUrl?: string;
}
