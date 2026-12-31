export type IconId =
    | "finchie"
    | "homelab"
    | "hop"
    | "scout"
    | "seal"
    | "show-me-way"
    | "teams-gateway";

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
    website: string;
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
    proves: string[];
    /** How the project is doing, shown as one live line. Each part has a `{number}` of stats.ts and only shows while that is known. */
    status?: string[];
}

export interface Project {
    id: string;
    name: string;
    category: string;
    kicker: string;
    highlights?: string[];
    stack: string[];
    year: number;
    links: ProjectLink[];
    /** Source stays closed; allows `links` to be empty during validation. */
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

export interface ServiceScopeMeta {
    state: "standby" | "ready";
    label: string;
}

export type ServiceScopeMap = Record<ServiceScope, ServiceScopeMeta>;

export interface SiteCopy {
    experience: { title: string; intro: string };
    work: { title: string; intro: string };
    contact: { title: string };
    notFound: { title: string; text: string };
}

/**
 * Metric that tells whether a service is up: 1 is healthy, and no samples means its reporter is gone.
 * `target_info` suits services that only push OTLP metrics and have no endpoint to probe.
 */
export type ProbeMetric = "probe_success" | "up" | "target_info";

export interface ServiceItem {
    id: string;
    name: string;
    note: string;
    /** Omit for services without a public page; they stay out of the public Hero and Portal. */
    href?: string;
    icon?: IconId;
    scope: ServiceScope;
    showInHero?: boolean;
    /** GitHub repository of the owner that holds the service's code; services may share one. */
    repo: string;
    /** Public URL the Worker requests directly (2xx means online). Ignored when `probeJob` is set. */
    healthUrl?: string;
    /** Prometheus job name in Grafana Cloud (e.g. "finchie-health"). */
    probeJob?: string;
    /** Metric to read for `probeJob`; defaults to the blackbox `probe_success`. */
    probeMetric?: ProbeMetric;
    /**
     * Loki `service_name` values that belong to this service, where a trailing `*` matches any ending;
     * `"rest"` takes every name no other service matches.
     * Omit for services that send no logs.
     */
    logServices?: string[] | "rest";
}
