import type { Stats } from "@hsin19/content";

/** Empty when there is nothing to show, for whatever reason: the page is complete without it. */
export async function fetchStats(): Promise<Stats> {
    try {
        const response = await fetch("/stats.json");
        return response.ok ? ((await response.json()) as Stats) : {};
    } catch {
        return {};
    }
}
