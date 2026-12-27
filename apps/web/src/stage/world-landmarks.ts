import type { ProjectVisualId } from "@hsin19/content";

export interface RealmLandmark {
    id: ProjectVisualId;
    cardSide: "left" | "right";
    /** Normalized landmark position on world-ground.webp (0..1). */
    fx: number;
    fy: number;
    /** Target viewport position for the landmark so the card sits on the opposite side. */
    sx: number;
    sy: number;
    scale: number;
    abyssOpacity: number;
}

/**
 * Geographic camera route across world-ground.webp:
 * lower-left river bridge -> center-left ivory citadel -> mid-right silver spire -> center-bottom cyan root chasm.
 */
export const REALM_LANDMARKS: readonly RealmLandmark[] = [
    {
        id: "show-me-way",
        cardSide: "right",
        fx: 0.17,
        fy: 0.81,
        sx: 0.3,
        sy: 0.56,
        scale: 2.05,
        abyssOpacity: 0.12,
    },
    {
        id: "finchie",
        cardSide: "right",
        fx: 0.36,
        fy: 0.72,
        sx: 0.32,
        sy: 0.56,
        scale: 2.05,
        abyssOpacity: 0.16,
    },
    {
        id: "teams-gateway",
        cardSide: "left",
        fx: 0.74,
        fy: 0.48,
        sx: 0.68,
        sy: 0.5,
        scale: 2.1,
        abyssOpacity: 0.22,
    },
    {
        id: "homelab",
        cardSide: "left",
        fx: 0.52,
        fy: 0.84,
        sx: 0.62,
        sy: 0.58,
        scale: 2.2,
        abyssOpacity: 0.56,
    },
];

/** Computes clamped xPercent/yPercent for transform-origin 50% 50% so scaled edges never expose gaps. */
export function cameraOffsets(
    landmark: RealmLandmark,
    centered = false,
): {
    xPercent: number;
    yPercent: number;
    scale: number;
} {
    const targetX = centered ? 0.5 : landmark.sx;
    const maxOffset = ((landmark.scale - 1) / 2) * 100;
    const rawX = (targetX - 0.5 - (landmark.fx - 0.5) * landmark.scale) * 100;
    const rawY = (landmark.sy - 0.5 - (landmark.fy - 0.5) * landmark.scale) * 100;
    return {
        xPercent: Math.max(-maxOffset, Math.min(maxOffset, rawX)),
        yPercent: Math.max(-maxOffset, Math.min(maxOffset, rawY)),
        scale: landmark.scale,
    };
}
