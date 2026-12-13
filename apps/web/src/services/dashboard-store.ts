import type {
    BackendMode,
    DashboardSnapshot,
    QuickLink,
    ScratchpadNote,
} from "../contracts/dashboard.ts";

export interface DashboardStore {
    readonly mode: BackendMode;
    load(): Promise<DashboardSnapshot>;
    saveQuickLinks(links: QuickLink[]): Promise<void>;
    saveNote(note: ScratchpadNote): Promise<void>;
}

const LINKS_KEY = "hsin19:dashboard:links:v1";
const NOTE_KEY = "hsin19:dashboard:note:v1";

const DEFAULT_LINKS: QuickLink[] = [
    {
        id: "default-cf",
        label: "Cloudflare Dashboard",
        href: "https://dash.cloudflare.com",
        group: "Infra",
        createdAt: "2026-01-01T00:00:00.000Z",
    },
    {
        id: "default-gh-notifs",
        label: "GitHub Notifications",
        href: "https://github.com/notifications",
        group: "Dev",
        createdAt: "2026-01-01T00:00:00.000Z",
    },
];

const DEFAULT_NOTE: ScratchpadNote = {
    content: "// Scratchpad — saved locally in browser.\n// Ready to sync via Cloudflare Workers or Homelab API later.\n",
    updatedAt: "",
};

function isSafeHttpUrl(raw: string): boolean {
    try {
        const parsed = new URL(raw);
        return parsed.protocol === "http:" || parsed.protocol === "https:";
    } catch {
        return false;
    }
}

function isValidQuickLink(value: unknown): value is QuickLink {
    if (!value || typeof value !== "object" || Array.isArray(value)) return false;
    const item = value as Record<string, unknown>;
    return typeof item.id === "string"
        && item.id.length > 0
        && typeof item.label === "string"
        && item.label.length > 0
        && typeof item.href === "string"
        && isSafeHttpUrl(item.href)
        && typeof item.createdAt === "string"
        && (item.group === undefined || typeof item.group === "string");
}

function isValidScratchpadNote(value: unknown): value is ScratchpadNote {
    if (!value || typeof value !== "object" || Array.isArray(value)) return false;
    const item = value as Record<string, unknown>;
    return typeof item.content === "string" && typeof item.updatedAt === "string";
}

function readStorage<T>(key: string, fallback: T, validate: (value: unknown) => T | null): T {
    try {
        const raw = window.localStorage.getItem(key);
        if (!raw) return fallback;
        const parsed = JSON.parse(raw) as unknown;
        return validate(parsed) ?? fallback;
    } catch {
        return fallback;
    }
}

function writeStorage(key: string, value: unknown): void {
    try {
        window.localStorage.setItem(key, JSON.stringify(value));
    } catch {
        // Ignore quota / private browsing errors gracefully.
    }
}

export class LocalStorageDashboardStore implements DashboardStore {
    readonly mode: BackendMode = "local";

    async load(): Promise<DashboardSnapshot> {
        return {
            mode: this.mode,
            quickLinks: readStorage<QuickLink[]>(LINKS_KEY, DEFAULT_LINKS, raw => {
                if (!Array.isArray(raw)) return null;
                return raw.filter(isValidQuickLink);
            }),
            note: readStorage<ScratchpadNote>(NOTE_KEY, DEFAULT_NOTE, raw => (isValidScratchpadNote(raw) ? raw : null)),
        };
    }

    async saveQuickLinks(links: QuickLink[]): Promise<void> {
        writeStorage(LINKS_KEY, links);
    }

    async saveNote(note: ScratchpadNote): Promise<void> {
        writeStorage(NOTE_KEY, note);
    }
}

export const dashboardStore: DashboardStore = new LocalStorageDashboardStore();
