import { useEffect, useRef } from "react";
import harborBoatOutImg from "../assets/harbor-boat-outbound.webp";
import harborBoatImg from "../assets/harbor-boat.webp";
import worldSkyMaskImg from "../assets/world-sky-mask.webp";
import waterMapImg from "../assets/world-water-map.webp";
import { runEffectLoop } from "./effect-loop.ts";
import { loadImage } from "./GroundShader.tsx";
import SpireBeam from "./SpireBeam.tsx";
import SunRays from "./SunRays.tsx";
import WorldClouds from "./WorldClouds.tsx";
import WorldWater from "./WorldWater.tsx";

/** Logical 16:9 resolution matching `.world-camera` so all coordinates scale pixel-perfectly. */
const STAGE_W = 1920;
const STAGE_H = 1080;

type Point = readonly [number, number];

interface FinchSpec {
    cx: number;
    cy: number;
    rx: number;
    ry: number;
    speed: number;
    phase: number;
    scale: number;
    wingSpeed: number;
    figureEight: boolean;
}

// Round-trip harbor routes: depart the stone pier berth south-southwest out the bottom edge to open sea, then return to dock.
const BOAT_OUTBOUND_PATH: readonly Point[] = [
    [0.318, 0.88],
    [0.292, 0.892],
    [0.262, 0.916],
    [0.23, 0.954],
    [0.204, 0.994],
    [0.186, 1.028],
];

const BOAT_INBOUND_PATH: readonly Point[] = [
    [0.168, 1.028],
    [0.194, 0.99],
    [0.226, 0.948],
    [0.262, 0.912],
    [0.294, 0.89],
    [0.318, 0.88],
];

const easeInOutSine = (t: number) => 0.5 - 0.5 * Math.cos(Math.PI * Math.max(0, Math.min(1, t)));

/** Where each waterfall lands. */
const PLUNGE_POOLS: readonly Point[] = [
    [0.453, 0.965],
    [0.549, 0.965],
];

const FINCHES: readonly FinchSpec[] = [
    {
        cx: 0.255,
        cy: 0.375,
        rx: 0.082,
        ry: 0.032,
        speed: 0.34,
        phase: 0.4,
        scale: 0.98,
        wingSpeed: 10.2,
        figureEight: true,
    },
    {
        cx: 0.285,
        cy: 0.395,
        rx: 0.068,
        ry: 0.025,
        speed: 0.38,
        phase: 2.35,
        scale: 0.88,
        wingSpeed: 11.2,
        figureEight: false,
    },
    {
        cx: 0.228,
        cy: 0.358,
        rx: 0.072,
        ry: 0.028,
        speed: 0.31,
        phase: 4.1,
        scale: 0.8,
        wingSpeed: 9.8,
        figureEight: true,
    },
    {
        cx: 0.3,
        cy: 0.356,
        rx: 0.062,
        ry: 0.023,
        speed: 0.42,
        phase: 1.45,
        scale: 0.74,
        wingSpeed: 11.8,
        figureEight: false,
    },
    {
        cx: 0.268,
        cy: 0.412,
        rx: 0.054,
        ry: 0.02,
        speed: 0.36,
        phase: 5.2,
        scale: 0.84,
        wingSpeed: 10.6,
        figureEight: true,
    },
];

/** Evaluates position and tangent along a polyline at normalized progress t in [0, 1]. */
function samplePolyline(
    points: readonly Point[],
    t: number,
): { x: number; y: number; tx: number; ty: number } {
    const segCount = points.length - 1;
    if (segCount <= 0) {
        const p = points[0] ?? [0, 0];
        return { x: p[0] * STAGE_W, y: p[1] * STAGE_H, tx: 1, ty: 0 };
    }

    let totalLen = 0;
    const lengths: number[] = [];
    for (let i = 0; i < segCount; i += 1) {
        const a = points[i] ?? [0, 0];
        const b = points[i + 1] ?? a;
        const len = Math.hypot((b[0] - a[0]) * STAGE_W, (b[1] - a[1]) * STAGE_H);
        lengths.push(len);
        totalLen += len;
    }

    let dist = Math.max(0, Math.min(1, t)) * totalLen;
    for (let i = 0; i < segCount; i += 1) {
        const segLen = lengths[i] ?? 1;
        const a = points[i] ?? [0, 0];
        const b = points[i + 1] ?? a;
        if (dist <= segLen || i === segCount - 1) {
            const local = segLen > 0 ? dist / segLen : 0;
            const dx = (b[0] - a[0]) * STAGE_W;
            const dy = (b[1] - a[1]) * STAGE_H;
            const inv = segLen > 0 ? 1 / segLen : 1;
            return {
                x: a[0] * STAGE_W + dx * local,
                y: a[1] * STAGE_H + dy * local,
                tx: dx * inv,
                ty: dy * inv,
            };
        }
        dist -= segLen;
    }

    const last = points.at(-1) ?? [0, 0];
    return { x: last[0] * STAGE_W, y: last[1] * STAGE_H, tx: 1, ty: 0 };
}

function drawFallMist(ctx: CanvasRenderingContext2D, time: number) {
    for (const [index, pool] of PLUNGE_POOLS.entries()) {
        for (let m = 0; m < 5; m += 1) {
            const p = (time * 0.28 + m / 5 + index * 0.35) % 1;
            const puffX = pool[0] * STAGE_W + Math.sin(p * 4 + m * 2.1) * 18 + (m - 2) * 8;
            const puffY = pool[1] * STAGE_H - p * 38;
            const radius = 20 + p * 28;
            const alpha = Math.sin(p * Math.PI) * 0.28;

            const grad = ctx.createRadialGradient(puffX, puffY, 2, puffX, puffY, radius);
            grad.addColorStop(0, `rgba(238, 250, 255, ${alpha.toFixed(3)})`);
            grad.addColorStop(1, "rgba(220, 244, 255, 0)");
            ctx.fillStyle = grad;
            ctx.beginPath();
            ctx.arc(puffX, puffY, radius, 0, Math.PI * 2);
            ctx.fill();
        }
    }
}

interface BoatVoyageState {
    path: readonly Point[];
    progress: number;
    alpha: number;
    wakeStrength: number;
    /** 0 = facing outward (down-left), 1 = facing inward (up-right). Cross-fades smoothly while moored. */
    inwardMix: number;
    depthScale: number;
}

/** 44-second round-trip voyage: depart pier -> open sea -> return to bay -> brief moored rest at pier. */
function resolveBoatVoyage(time: number): BoatVoyageState | null {
    const cycle = (time / 44) % 1;
    if (cycle < 0.4) {
        const u = cycle / 0.4;
        const progress = easeInOutSine(u);
        return {
            path: BOAT_OUTBOUND_PATH,
            progress,
            alpha: u > 0.86 ? Math.max(0, (1 - u) / 0.14) : 1,
            wakeStrength: Math.sin(u * Math.PI),
            inwardMix: 0,
            depthScale: 0.78 + progress * 0.28,
        };
    }
    if (cycle < 0.45) {
        return null;
    }
    if (cycle < 0.86) {
        const u = (cycle - 0.45) / 0.41;
        const progress = easeInOutSine(u);
        return {
            path: BOAT_INBOUND_PATH,
            progress,
            alpha: u < 0.14 ? Math.min(1, u / 0.14) : 1,
            wakeStrength: Math.sin(u * Math.PI),
            inwardMix: 1,
            depthScale: 1.06 - progress * 0.28,
        };
    }
    const u = (cycle - 0.86) / 0.14;
    return {
        path: BOAT_OUTBOUND_PATH,
        progress: 0,
        alpha: 1,
        wakeStrength: 0,
        inwardMix: u < 0.35 ? 1 : u > 0.72 ? 0 : 1 - (u - 0.35) / 0.37,
        depthScale: 0.78,
    };
}

let cachedBoatInImg: HTMLImageElement | null = null;
let cachedBoatOutImg: HTMLImageElement | null = null;

function getBoatImage(facingInward: boolean): HTMLImageElement {
    if (facingInward) {
        if (!cachedBoatInImg) {
            cachedBoatInImg = new Image();
            cachedBoatInImg.src = harborBoatImg;
        }
        return cachedBoatInImg;
    }
    if (!cachedBoatOutImg) {
        cachedBoatOutImg = new Image();
        cachedBoatOutImg.src = harborBoatOutImg;
    }
    return cachedBoatOutImg;
}

/** Loads the pictures the effects use without an <img> on the stage. */
export function loadEffectPictures(): Promise<unknown> {
    return Promise.allSettled([
        getBoatImage(true).decode(),
        getBoatImage(false).decode(),
        loadImage(worldSkyMaskImg),
        loadImage(waterMapImg),
    ]);
}

function drawBoat(ctx: CanvasRenderingContext2D, time: number) {
    const boatInImg = getBoatImage(true);
    const boatOutImg = getBoatImage(false);
    if (
        !boatInImg.complete ||
        boatInImg.naturalWidth === 0 ||
        !boatOutImg.complete ||
        boatOutImg.naturalWidth === 0
    ) {
        return;
    }
    const voyage = resolveBoatVoyage(time);
    if (!voyage) return;
    ctx.save();
    ctx.lineCap = "round";

    const { path, progress, alpha: boatAlpha, wakeStrength, inwardMix, depthScale } = voyage;
    const pose = samplePolyline(path, progress);
    const bobY = Math.sin(time * 2.1) * 2.1;
    const rockRad = Math.sin(time * 1.45 + 0.6) * 0.034;
    const drawW = 68 * depthScale;

    // Animated V-shaped white foam wake trailing behind the stern while under sail.
    if (boatAlpha > 0.05 && wakeStrength > 0.06) {
        for (let k = 1; k <= 6; k += 1) {
            const backT = Math.max(0, progress - k * 0.017);
            const wp = samplePolyline(path, backT);
            const spread = k * 3.8 * depthScale;
            const wakeAlpha = boatAlpha * wakeStrength * (1 - k / 7) * 0.44;
            const nx = -wp.ty;
            const ny = wp.tx;
            ctx.globalAlpha = wakeAlpha;
            ctx.strokeStyle = "rgba(236, 252, 255, 0.9)";
            ctx.lineWidth = 1.8 - k * 0.18;
            ctx.beginPath();
            ctx.moveTo(wp.x + nx * spread * 0.65, wp.y + ny * spread * 0.65 + 4);
            ctx.lineTo(wp.x + nx * spread, wp.y + ny * spread + 5);
            ctx.moveTo(wp.x - nx * spread * 0.65, wp.y - ny * spread * 0.65 + 4);
            ctx.lineTo(wp.x - nx * spread, wp.y - ny * spread + 5);
            ctx.stroke();
        }
    }

    // Soft water reflection / hull shadow beneath the boat.
    ctx.save();
    ctx.translate(pose.x, pose.y + bobY + 4);
    ctx.globalAlpha = boatAlpha * 0.34;
    const shadowGrad = ctx.createRadialGradient(0, 0, 2, 0, 0, drawW * 0.56);
    shadowGrad.addColorStop(0, "rgba(8, 52, 68, 0.85)");
    shadowGrad.addColorStop(1, "rgba(8, 52, 68, 0)");
    ctx.fillStyle = shadowGrad;
    ctx.scale(1, 0.36);
    ctx.beginPath();
    ctx.arc(0, 0, drawW * 0.56, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    const drawSprite = (facingInward: boolean, alpha: number) => {
        if (alpha <= 0.01) return;
        const img = facingInward ? boatInImg : boatOutImg;
        const drawH = drawW * (img.naturalHeight / img.naturalWidth);
        ctx.save();
        ctx.translate(pose.x, pose.y + bobY);
        ctx.rotate((facingInward ? 0.05 : 0) + rockRad);
        ctx.globalAlpha = boatAlpha * alpha;
        ctx.imageSmoothingQuality = "high";
        ctx.drawImage(img, -drawW * 0.5, -drawH * 0.88, drawW, drawH);
        ctx.restore();
    };

    drawSprite(false, 1 - inwardMix);
    drawSprite(true, inwardMix);

    ctx.restore();
}

function drawSpireCrown(ctx: CanvasRenderingContext2D, time: number) {
    ctx.save();
    ctx.globalCompositeOperation = "lighter";

    const sx = 0.8078 * STAGE_W;
    const crownY = 0.3491 * STAGE_H;

    // Faint ascending energy rings radiating out of the spire crown.
    for (let r = 0; r < 2; r += 1) {
        const rp = (time * 0.36 + r * 0.5) % 1;
        const rx = 8 + rp * 34;
        const ry = rx * 0.28;
        const ringY = crownY - rp * 54;
        ctx.strokeStyle = `rgba(175, 245, 255, ${((1 - rp) * 0.42).toFixed(3)})`;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.ellipse(sx, ringY, rx, ry, 0, 0, Math.PI * 2);
        ctx.stroke();
    }

    ctx.restore();
}

function drawCrystalCore(ctx: CanvasRenderingContext2D, time: number) {
    ctx.save();
    ctx.globalCompositeOperation = "lighter";

    const cx = 0.503 * STAGE_W;
    const cy = 0.904 * STAGE_H;
    const pulse = 0.5 + 0.5 * Math.sin(time * 1.9);

    // Breathing bioluminescent cyan aura around the cavern crystal.
    const auraR = 64 + pulse * 24;
    const aura = ctx.createRadialGradient(cx, cy, 4, cx, cy, auraR);
    aura.addColorStop(0, `rgba(178, 250, 255, ${(0.24 + pulse * 0.16).toFixed(3)})`);
    aura.addColorStop(0.5, `rgba(68, 218, 255, ${(0.12 + pulse * 0.08).toFixed(3)})`);
    aura.addColorStop(1, "rgba(68, 218, 255, 0)");
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.arc(cx, cy, auraR, 0, Math.PI * 2);
    ctx.fill();

    // Slowly expanding water ripples across the dark crystal pool.
    for (let i = 0; i < 3; i += 1) {
        const p = (time * 0.26 + i / 3) % 1;
        const rx = 18 + p * 66;
        const ry = rx * 0.34;
        ctx.strokeStyle = `rgba(128, 236, 255, ${((1 - p) * 0.34).toFixed(3)})`;
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        ctx.ellipse(cx, cy + 22, rx, ry, 0, 0, Math.PI * 2);
        ctx.stroke();
    }

    // Tiny glowing cyan sparks rising softly from the crystal core.
    for (let i = 0; i < 9; i += 1) {
        const p = (time * 0.32 + i / 9) % 1;
        const px = cx + Math.sin(p * 6 + i * 1.9) * 32 + ((i % 5) - 2) * 10;
        const py = cy + 16 - p * 98;
        const alpha = Math.sin(p * Math.PI) * 0.72;
        ctx.fillStyle = `rgba(165, 248, 255, ${alpha.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(px, py, 1.5 + (i % 2) * 0.9, 0, Math.PI * 2);
        ctx.fill();
    }

    ctx.restore();
}

/** One wing from shoulder to tip and back; `lift` is 1 with the wing raised and -1 with it down. */
function drawFinchWing(
    ctx: CanvasRenderingContext2D,
    lift: number,
    offsetY: number,
    fill: string,
    tipShadow: string,
) {
    const tipX = -3.2 - (1 - Math.abs(lift)) * 3.6;
    const tipY = offsetY - lift * 10.5;
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.moveTo(3.4, -1.4);
    ctx.quadraticCurveTo(2.6, tipY * 0.62 - 0.6, tipX, tipY);
    ctx.quadraticCurveTo(-3.6, tipY * 0.42, -3.4, 0.2);
    ctx.closePath();
    ctx.fill();

    // Soft deep-brown primary tip plane for painterly volume without outlines.
    ctx.fillStyle = tipShadow;
    ctx.beginPath();
    ctx.moveTo(0.4, offsetY - lift * 4.2);
    ctx.quadraticCurveTo(-0.4, tipY * 0.72, tipX, tipY);
    ctx.quadraticCurveTo(-3.4, tipY * 0.52, -2.9, offsetY - lift * 2.4);
    ctx.closePath();
    ctx.fill();
}

function drawFinches(ctx: CanvasRenderingContext2D, time: number) {
    for (const f of FINCHES) {
        const theta = time * f.speed + f.phase;
        const posAt = (angle: number) => ({
            x: (f.cx + Math.cos(angle) * f.rx) * STAGE_W,
            y:
                (f.cy + (f.figureEight ? Math.sin(angle * 2) * 0.65 : Math.sin(angle)) * f.ry) *
                STAGE_H,
        });

        const pos = posAt(theta);
        const next = posAt(theta + 0.04);
        const dx = next.x - pos.x;
        const dy = next.y - pos.y;
        const pitch = Math.atan2(dy, Math.max(8, Math.abs(dx))) * 0.45;

        // Bursts of wingbeats between short glides on raised wings.
        const glide = Math.max(0, Math.min(1, (Math.sin(theta * 1.6 + f.phase) - 0.35) * 5));
        const beat = Math.sin(time * f.wingSpeed * 1.5 + f.phase);
        const lift = beat * 0.9 * (1 - glide) + 0.62 * glide;

        // Subtle golden sun-glint dust trailing behind the bird.
        for (let t = 1; t <= 3; t += 1) {
            const trail = posAt(theta - t * 0.055);
            ctx.fillStyle = `rgba(255, 224, 130, ${(0.28 * (1 - t / 4)).toFixed(3)})`;
            ctx.beginPath();
            ctx.arc(trail.x, trail.y + 1, 1.4 - t * 0.25, 0, Math.PI * 2);
            ctx.fill();
        }

        ctx.save();
        ctx.translate(pos.x, pos.y);
        ctx.scale(dx >= 0 ? f.scale : -f.scale, f.scale);
        ctx.rotate(pitch);

        // Far wing in deeper umber shadow
        drawFinchWing(ctx, lift, -2.6, "#5e3e1f", "#3f2713");

        // Forked tail in rich dark brown
        ctx.fillStyle = "#452c16";
        ctx.beginPath();
        ctx.moveTo(-4, -1.1);
        ctx.lineTo(-11.2, -1.8);
        ctx.lineTo(-9.4, 0);
        ctx.lineTo(-11, 1.7);
        ctx.lineTo(-4, 0.9);
        ctx.closePath();
        ctx.fill();

        // Plump golden ochre body (painterly lineless color block)
        ctx.fillStyle = "#e3a52c";
        ctx.beginPath();
        ctx.moveTo(7.6, -1.6);
        ctx.quadraticCurveTo(6.6, -4.2, 4, -3.6);
        ctx.quadraticCurveTo(-0.5, -3, -5.4, -0.6);
        ctx.quadraticCurveTo(-1.5, 3.2, 3, 2.3);
        ctx.quadraticCurveTo(6.6, 1.4, 7.6, -1.6);
        ctx.closePath();
        ctx.fill();

        // Warm deep-brown shaded lower flank & back contour
        ctx.fillStyle = "#7a4e22";
        ctx.beginPath();
        ctx.moveTo(-5.2, -0.5);
        ctx.quadraticCurveTo(-1.4, 2.8, 3.4, 2.0);
        ctx.quadraticCurveTo(0.2, 1.1, -3.8, -0.7);
        ctx.closePath();
        ctx.fill();

        // Sunlit warm cream breast & crown highlight
        ctx.fillStyle = "#f7dc8d";
        ctx.beginPath();
        ctx.ellipse(2.2, 0.3, 3.4, 1.15, -0.14, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#432b16";
        ctx.beginPath();
        ctx.ellipse(5.3, -2.9, 1.8, 0.95, 0.35, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#cf7f3a";
        ctx.beginPath();
        ctx.moveTo(7.2, -2.2);
        ctx.lineTo(9.6, -1.3);
        ctx.lineTo(7.2, -0.8);
        ctx.closePath();
        ctx.fill();

        // Near wing in sunlit bronze-umber with dark brown tips
        drawFinchWing(ctx, lift, 0.8, "#7e5528", "#482e17");

        ctx.restore();
    }
}

interface EffectScene {
    id: string;
    layer: "ground" | "foreground";
    /** The part of the world this scene draws in (0..1); its canvas covers nothing else. */
    bounds: { x: number; y: number; w: number; h: number };
    /** Canvas pixels per stage unit. The camera zooms past 2x, so outlined shapes need more than soft light does. */
    density: number;
    draw: (ctx: CanvasRenderingContext2D, time: number) => void;
}

const SCENES: readonly EffectScene[] = [
    {
        id: "harbor",
        layer: "ground",
        bounds: { x: 0.1, y: 0.76, w: 0.27, h: 0.24 },
        density: 4,
        draw: drawBoat,
    },
    {
        id: "chasm",
        layer: "ground",
        bounds: { x: 0.39, y: 0.76, w: 0.23, h: 0.24 },
        density: 2,
        draw: (ctx, time) => {
            drawFallMist(ctx, time);
            drawCrystalCore(ctx, time);
        },
    },
    {
        id: "spire",
        layer: "ground",
        bounds: { x: 0.768, y: 0.23, w: 0.08, h: 0.17 },
        density: 2,
        draw: drawSpireCrown,
    },
    {
        id: "finches",
        layer: "foreground",
        bounds: { x: 0.11, y: 0.28, w: 0.28, h: 0.2 },
        density: 4,
        draw: drawFinches,
    },
];

function SceneCanvas({ scene }: { scene: EffectScene }) {
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const { bounds, density, draw } = scene;
    const x = bounds.x * STAGE_W;
    const y = bounds.y * STAGE_H;
    const w = bounds.w * STAGE_W;
    const h = bounds.h * STAGE_H;

    useEffect(() => {
        const canvas = canvasRef.current;
        const ctx = canvas?.getContext("2d");
        if (!canvas || !ctx) return;
        ctx.setTransform(density, 0, 0, density, -x * density, -y * density);
        return runEffectLoop(canvas, (time) => {
            ctx.clearRect(x, y, w, h);
            draw(ctx, time);
        });
    }, [density, draw, x, y, w, h]);

    return (
        <canvas
            ref={canvasRef}
            width={Math.round(w * density)}
            height={Math.round(h * density)}
            data-scene={scene.id}
            className="absolute"
            style={{
                left: `${bounds.x * 100}%`,
                top: `${bounds.y * 100}%`,
                width: `${bounds.w * 100}%`,
                height: `${bounds.h * 100}%`,
            }}
        />
    );
}

/**
 * Everything that moves inside `.world-camera`, locked to the ground art:
 * - `layer="ground"`: drifting clouds, flowing water, sailboat, waterfall mist, crystal cavern glow, the spire and its beam.
 * - `layer="foreground"`: golden finches over Finchie's Treasury Vault, in front of the World Tree.
 */
export default function WorldEffectsLayer({ layer }: { layer: EffectScene["layer"] }) {
    return (
        <>
            {layer === "ground" && (
                <>
                    <WorldClouds />
                    <WorldWater />
                    <SpireBeam />
                </>
            )}
            {SCENES.filter((scene) => scene.layer === layer).map((scene) => (
                <SceneCanvas key={scene.id} scene={scene} />
            ))}
            {layer === "foreground" && <SunRays over="continent" />}
        </>
    );
}
