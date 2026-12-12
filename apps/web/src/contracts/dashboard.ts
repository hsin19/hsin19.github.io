import type { ServiceScope } from "@hsin19/content";

export type BackendMode = "local" | "cloud" | "homelab";

export interface QuickLink {
    id: string;
    label: string;
    href: string;
    group?: string;
    createdAt: string;
}

export interface ScratchpadNote {
    content: string;
    updatedAt: string;
}

export type ServiceHealthState = "ready" | "standby" | "online" | "unreachable";

export interface ServiceHealth {
    serviceId: string;
    scope: ServiceScope;
    state: ServiceHealthState;
    label: string;
    latencyMs?: number;
    checkedAt: string;
}

export interface DashboardSnapshot {
    mode: BackendMode;
    quickLinks: QuickLink[];
    note: ScratchpadNote;
}
