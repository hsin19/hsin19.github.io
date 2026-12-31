import {
    isQuickLink,
    isScratchpadNote,
    type QuickLink,
    type ScratchpadNote,
} from "../contracts.ts";
import {
    sanitizeQuickLink,
    sanitizeScratchpadNote,
    type WorkspaceData,
    WorkspaceRateLimitError,
    type WorkspaceStore,
} from "../workspace.ts";

const LINKS_KEY = "workspace:links:v1";
const NOTE_KEY = "workspace:note:v1";

/** Minimal subset of Cloudflare KVNamespace needed by this adapter. */
export interface CloudflareKvBinding {
    get<T = unknown>(key: string, type: "json"): Promise<T | null>;
    put(key: string, value: string): Promise<void>;
}

function isKvRateLimitError(error: unknown): boolean {
    if (
        error &&
        typeof error === "object" &&
        "status" in error &&
        (error as { status?: unknown }).status === 429
    ) {
        return true;
    }
    const text = String(error);
    return text.includes("429") || /too many requests|rate limit/i.test(text);
}

async function readJsonKey<T>(kv: CloudflareKvBinding, key: string): Promise<T | null> {
    try {
        return await kv.get<T>(key, "json");
    } catch (error) {
        if (error instanceof SyntaxError) return null;
        throw error;
    }
}

async function putJsonKey(kv: CloudflareKvBinding, key: string, value: unknown): Promise<void> {
    try {
        await kv.put(key, JSON.stringify(value));
    } catch (error) {
        if (isKvRateLimitError(error)) {
            throw new WorkspaceRateLimitError();
        }
        throw error;
    }
}

export function createCloudflareKvWorkspaceStore(kv: CloudflareKvBinding): WorkspaceStore {
    return {
        async load(): Promise<WorkspaceData> {
            const [rawLinks, rawNote] = await Promise.all([
                readJsonKey<QuickLink[]>(kv, LINKS_KEY),
                readJsonKey<ScratchpadNote>(kv, NOTE_KEY),
            ]);
            return {
                quickLinks: Array.isArray(rawLinks)
                    ? rawLinks.filter(isQuickLink).map(sanitizeQuickLink)
                    : [],
                note: isScratchpadNote(rawNote)
                    ? sanitizeScratchpadNote(rawNote)
                    : { content: "", updatedAt: "" },
            };
        },
        async saveLinks(links: QuickLink[]): Promise<void> {
            await putJsonKey(kv, LINKS_KEY, links.map(sanitizeQuickLink));
        },
        async saveNote(note: ScratchpadNote): Promise<void> {
            await putJsonKey(kv, NOTE_KEY, sanitizeScratchpadNote(note));
        },
    };
}
