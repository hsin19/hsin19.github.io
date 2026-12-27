export const WORLD_JUMP_EVENT = "world:jump";
export const WORLD_DIVE_EVENT = "world:dive";

export interface WorldJumpDetail {
    targetId: string;
}

/**
 * Triggers a direct camera flight to `targetId` without scrolling visually through intermediate stops.
 * Falls back to an instant scroll when the visitor prefers reduced motion.
 */
export function dispatchWorldJump(targetId: string): void {
    const target = document.getElementById(targetId);
    if (!target) return;

    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        target.scrollIntoView({ behavior: "auto" });
        return;
    }

    window.dispatchEvent(
        new CustomEvent<WorldJumpDetail>(WORLD_JUMP_EVENT, { detail: { targetId } }),
    );
}

/**
 * Launches the Act 1 -> Act 2 cinematic canopy-and-cloud dive to `#path`.
 * Falls back to an instant scroll when the visitor prefers reduced motion.
 */
export function dispatchHeroDive(): void {
    const pathEl = document.getElementById("path");
    if (!pathEl) return;

    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        pathEl.scrollIntoView({ behavior: "auto" });
        return;
    }

    window.dispatchEvent(new CustomEvent(WORLD_DIVE_EVENT));
}
