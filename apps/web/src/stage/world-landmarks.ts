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
 * lower-left harbor bay & sailboat -> mid-left golden Treasury Vault -> eastern silver beacon spire -> center-bottom cyan crystal root core.
 */
export const REALM_LANDMARKS: readonly RealmLandmark[] = [
    {
        id: "show-me-way",
        cardSide: "right",
        fx: 0.178,
        fy: 0.813,
        sx: 0.3,
        sy: 0.56,
        scale: 2.15,
        abyssOpacity: 0.12,
    },
    {
        id: "finchie",
        cardSide: "right",
        fx: 0.312,
        fy: 0.582,
        sx: 0.32,
        sy: 0.54,
        scale: 2.25,
        abyssOpacity: 0.14,
    },
    {
        id: "teams-gateway",
        cardSide: "left",
        fx: 0.807,
        fy: 0.417,
        sx: 0.7,
        sy: 0.62,
        scale: 2.15,
        abyssOpacity: 0.2,
    },
    {
        id: "homelab",
        cardSide: "left",
        fx: 0.547,
        fy: 0.833,
        sx: 0.62,
        sy: 0.58,
        scale: 2.25,
        abyssOpacity: 0.52,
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
