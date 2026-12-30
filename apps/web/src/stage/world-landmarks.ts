import type { ProjectVisualId } from "@hsin19/content";

export interface RealmLandmark {
    id: ProjectVisualId;
    cardSide: "left" | "right";
    /** Normalized landmark position on world-ground.avif (0..1). */
    fx: number;
    /** Optional horizontal focal point for narrow mobile viewports. */
    mobileFx?: number;
    fy: number;
    /** Target viewport position for the landmark so the card sits on the opposite side. */
    sx: number;
    sy: number;
    /** Optional height for it on narrow viewports, where the text covers the lower half. */
    mobileSy?: number;
    scale: number;
    abyssOpacity: number;
}

const ART_ASPECT = 16 / 9;

/**
 * Geographic camera route across world-ground.avif:
 * lower-left harbor bay & sailboat -> mid-left golden Treasury Vault -> eastern silver beacon spire -> center-bottom cyan crystal root core.
 */
export const REALM_LANDMARKS: readonly RealmLandmark[] = [
    {
        id: "show-me-way",
        cardSide: "right",
        fx: 0.215,
        mobileFx: 0.168,
        fy: 0.855,
        sx: 0.3,
        sy: 0.56,
        mobileSy: 0.7,
        scale: 2.15,
        abyssOpacity: 0.12,
    },
    {
        id: "finchie",
        cardSide: "right",
        fx: 0.27,
        fy: 0.515,
        sx: 0.32,
        sy: 0.54,
        scale: 2.25,
        abyssOpacity: 0.14,
    },
    {
        id: "teams-gateway",
        cardSide: "left",
        fx: 0.808,
        fy: 0.435,
        sx: 0.7,
        sy: 0.6,
        scale: 2.15,
        abyssOpacity: 0.2,
    },
    {
        id: "homelab",
        cardSide: "left",
        fx: 0.503,
        fy: 0.904,
        sx: 0.6,
        sy: 0.62,
        mobileSy: 0.42,
        scale: 2.25,
        abyssOpacity: 0.52,
    },
];

/**
 * Computes clamped xPercent/yPercent for transform-origin 50% 50% so scaled edges never expose gaps.
 * On narrow mobile viewports (`centered = true`), clamps against the visible fraction of the 16:9 stage
 * so landmarks near the left/right flanks can still be centered without exposing edges. `shaded` is the part of the stage's
 * height at the bottom that is too dark to see where the picture ends, so a landmark low in it can move up that much further.
 */
export function cameraOffsets(
    landmark: RealmLandmark,
    centered = false,
    viewportAspect?: number,
    shaded = 0,
): {
    xPercent: number;
    yPercent: number;
    scale: number;
} {
    const fx = centered ? (landmark.mobileFx ?? landmark.fx) : landmark.fx;
    const targetX = centered ? 0.5 : landmark.sx;
    const visibleW =
        centered && viewportAspect && viewportAspect < ART_ASPECT ? viewportAspect / ART_ASPECT : 1;
    const visibleH =
        centered && viewportAspect && viewportAspect > ART_ASPECT ? ART_ASPECT / viewportAspect : 1;
    const maxOffsetX = ((landmark.scale - visibleW) / 2) * 100;
    const maxOffsetY = ((landmark.scale - visibleH) / 2) * 100;
    const rawX = (targetX - 0.5 - (fx - 0.5) * landmark.scale) * 100;
    const mobileSy = centered ? landmark.mobileSy : undefined;
    const rawY = ((mobileSy ?? landmark.sy) - 0.5 - (landmark.fy - 0.5) * landmark.scale) * 100;
    return {
        xPercent: Math.max(-maxOffsetX, Math.min(maxOffsetX, rawX)),
        yPercent: Math.max(-maxOffsetY - shaded * 100, Math.min(maxOffsetY, rawY)),
        scale: landmark.scale,
    };
}
