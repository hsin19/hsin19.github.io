export type IconId =
    | "alloy"
    | "cloudflare"
    | "crest"
    | "finchie"
    | "homelab"
    | "hop"
    | "postgres"
    | "scout"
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
    timezone: string;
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
    /** How the project is doing, shown as one live line. Each part has a `{number}` of stats.ts and only shows while that is known. */
    status?: string[];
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
    resume?: boolean;
}

export type ServiceScope = "public" | "edge" | "homelab";

/** For where somebody pastes a link: 1200x630 JPEG, the size and format every site accepts. */
export interface LinkPreviewImage {
    src: string;
    alt: string;
}

export interface SiteCopy {
    /** `description` is for search results. */
    home: { description: string; linkPreview: LinkPreviewImage };
    /** Over the list of pages in llms.txt. */
    pages: { title: string };
    experience: { title: string; intro: string };
    work: { title: string; intro: string; other: { title: string; unit: string } };
    contact: { title: string };
    signIn: { title: string; text: string };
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

export interface LabeledValue {
    label: string;
    value: string;
}

export interface HomelabNetwork {
    id: string;
    name: string;
    note: string;
}

export interface HomelabService {
    id: string;
    name: string;
    role: string;
    icon?: IconId;
    /** Id in projects.json; its links (source, docs) are shown with the service. */
    project?: string;
    /** Ids from `architecture.networks`. */
    networks: string[];
    summary: string;
    details: LabeledValue[];
}

export interface HomelabImage {
    /** Path served by the site, e.g. `/homelab/machine.webp`. */
    src: string;
    alt: string;
    caption: string;
    /** CSS aspect-ratio, so the page does not jump while the image loads. */
    aspect: string;
    /** Aspect-ratio on phones, where only the left part is shown: for a picture too wide to read when scaled down. */
    narrowAspect?: string;
    /** Shown after the caption. */
    link?: ProjectLink;
}

export interface HomelabShot {
    label: string;
    image: HomelabImage;
}

export interface HomelabAlerts {
    caption: string;
    /** `after` is how long the condition must hold before the alert fires. */
    items: { when: string; after: string }[];
}

export interface HomelabTour {
    title: string;
    lead: string;
    facts: LabeledValue[];
    architecture: {
        title: string;
        intro: string;
        ingress: LabeledValue[];
        networks: HomelabNetwork[];
        services: HomelabService[];
    };
    delivery: {
        title: string;
        intro: string;
        steps: { name: string; where: string; text: string }[];
        runs: { title: string; shots: HomelabShot[] };
        /** `project` is an id in projects.json; its links are shown below the text. */
        notes: { title: string; text: string; project?: string }[];
    };
    failure: {
        title: string;
        intro: string;
        keys: {
            title: string;
            text: string;
            files: { id: string; name: string; note: string }[];
            /** `opens` holds ids from `files`. */
            holders: { name: string; opens: string[] }[];
        };
        points: { title: string; text: string }[];
        signals: {
            title: string;
            slides: (HomelabShot | { label: string; alerts: HomelabAlerts })[];
        };
    };
    tradeoffs: {
        title: string;
        intro: string;
        items: { choice: string; why: string; cost: string }[];
    };
    images: {
        machine: HomelabImage;
        linkPreview: LinkPreviewImage;
    };
}
