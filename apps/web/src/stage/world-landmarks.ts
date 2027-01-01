import type { ProjectVisualId } from "@hsin19/content";

export interface RealmLandmark {
    id: ProjectVisualId;
    cardSide: "left" | "right";
    /** Normalized landmark position on world-ground.avif (0..1). */
    fx: number;
    /** Optional horizontal focal point for upright screens. */
    uprightFx?: number;
    fy: number;
    /** Target viewport position for the landmark so the card sits on the opposite side. */
    sx: number;
    sy: number;
    /** Optional height for it on upright screens, where the text covers the lower half. */
    uprightSy?: number;
    scale: number;
    /** Optional zoom level on upright screens when a landmark and its motion need a wider frame. */
    uprightScale?: number;
    abyssOpacity: number;
}

const ART_ASPECT = 16 / 9;

/** Where the World Tree stands on the ground, by day and by night. The shadow lies under its roots, and the mist in front of them. */
export const TREE_PLACE = {
    shadow: "absolute top-[53%] left-[37%] h-[11%] w-[26%] rounded-full bg-[radial-gradient(ellipse_50%_50%_at_50%_50%,rgba(8,26,34,0.44)_0%,rgba(12,34,42,0.16)_52%,transparent_100%)] blur-md",
    tree: "absolute top-[4.7619%] left-[24.1815%] h-[55.0265%] w-[51.8601%]",
    mist: "absolute top-[51%] left-[33%] h-[18%] w-[36%]",
};

/** The light of the spire starts in a core between its prongs, and has faded into the sky at the tip. In pixels of the art at 3840 by 2160. */
export const SPIRE_LIGHT = { x: 3102, core: 754, tip: 260 };

/**
 * Geographic camera route across world-ground.avif:
 * lower-left harbor bay & sailboat -> mid-left golden Treasury Vault -> eastern silver beacon spire -> center-bottom cyan crystal root core.
 */
export const REALM_LANDMARKS: readonly RealmLandmark[] = [
    {
        id: "show-me-way",
        cardSide: "right",
        fx: 0.215,
        // Upright screens follow the boat between the pier and the open sea; the lighthouse does not fit as well.
        uprightFx: 0.268,
        fy: 0.855,
        sx: 0.3,
        sy: 0.56,
        uprightSy: 0.4,
        scale: 2.15,
        uprightScale: 1.62,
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
        sx: 0.68,
        sy: 0.62,
        uprightSy: 0.42,
        scale: 2.25,
        abyssOpacity: 0.52,
    },
];

/**
 * Computes clamped xPercent/yPercent for transform-origin 50% 50% so scaled edges never expose gaps.
 * On upright screens (`centered = true`), clamps against the visible fraction of the 16:9 stage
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
    const fx = centered ? (landmark.uprightFx ?? landmark.fx) : landmark.fx;
    const scale = centered ? (landmark.uprightScale ?? landmark.scale) : landmark.scale;
    const targetX = centered ? 0.5 : landmark.sx;
    const visibleW =
        centered && viewportAspect && viewportAspect < ART_ASPECT ? viewportAspect / ART_ASPECT : 1;
    const visibleH =
        centered && viewportAspect && viewportAspect > ART_ASPECT ? ART_ASPECT / viewportAspect : 1;
    const maxOffsetX = ((scale - visibleW) / 2) * 100;
    const maxOffsetY = ((scale - visibleH) / 2) * 100;
    const rawX = (targetX - 0.5 - (fx - 0.5) * scale) * 100;
    const uprightSy = centered ? landmark.uprightSy : undefined;
    const rawY = ((uprightSy ?? landmark.sy) - 0.5 - (landmark.fy - 0.5) * scale) * 100;
    return {
        xPercent: Math.max(-maxOffsetX, Math.min(maxOffsetX, rawX)),
        yPercent: Math.max(-maxOffsetY - shaded * 100, Math.min(maxOffsetY, rawY)),
        scale,
    };
}
