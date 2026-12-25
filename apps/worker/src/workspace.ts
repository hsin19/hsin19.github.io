import type { QuickLink, ScratchpadNote } from "./contracts.ts";

export interface WorkspaceData {
    quickLinks: QuickLink[];
    note: ScratchpadNote;
}

/** Storage-agnostic persistence port for personal bookmarks and notes. */
export interface WorkspaceStore {
    load(): Promise<WorkspaceData>;
    saveLinks(links: QuickLink[]): Promise<void>;
    saveNote(note: ScratchpadNote): Promise<void>;
}

export class WorkspaceRateLimitError extends Error {
    constructor(message = "Workspace storage rate limited (HTTP 429)") {
        super(message);
        this.name = "WorkspaceRateLimitError";
    }
}

export function isSafeHttpUrl(raw: string): boolean {
    try {
        const parsed = new URL(raw);
        return parsed.protocol === "http:" || parsed.protocol === "https:";
    } catch {
        return false;
    }
}

export function isQuickLink(value: unknown): value is QuickLink {
    if (!value || typeof value !== "object" || Array.isArray(value)) return false;
    const item = value as Record<string, unknown>;
    return (
        typeof item.id === "string" &&
        item.id.length > 0 &&
        typeof item.label === "string" &&
        item.label.length > 0 &&
        typeof item.href === "string" &&
        isSafeHttpUrl(item.href) &&
        typeof item.createdAt === "string" &&
        (item.group === undefined || typeof item.group === "string")
    );
}

export function sanitizeQuickLink(link: QuickLink): QuickLink {
    return {
        id: link.id,
        label: link.label,
        href: link.href,
        ...(link.group !== undefined ? { group: link.group } : {}),
        createdAt: link.createdAt,
    };
}

export function isScratchpadNote(value: unknown): value is ScratchpadNote {
    if (!value || typeof value !== "object" || Array.isArray(value)) return false;
    const item = value as Record<string, unknown>;
    return typeof item.content === "string" && typeof item.updatedAt === "string";
}

export function sanitizeScratchpadNote(note: ScratchpadNote): ScratchpadNote {
    return {
        content: note.content,
        updatedAt: note.updatedAt,
    };
}

export function createMemoryWorkspaceStore(initial?: Partial<WorkspaceData>): WorkspaceStore {
    let links: QuickLink[] = [...(initial?.quickLinks ?? [])];
    let note: ScratchpadNote = initial?.note ?? { content: "", updatedAt: "" };

    return {
        load(): Promise<WorkspaceData> {
            return Promise.resolve({
                quickLinks: [...links],
                note: { ...note },
            });
        },
        saveLinks(next: QuickLink[]): Promise<void> {
            links = next.map(sanitizeQuickLink);
            return Promise.resolve();
        },
        saveNote(next: ScratchpadNote): Promise<void> {
            note = sanitizeScratchpadNote(next);
            return Promise.resolve();
        },
    };
}
