import { useEffect, useRef } from "react";
import harborBoatImg from "../assets/harbor-boat.webp";

/** Logical 16:9 resolution matching `.world-camera` so all coordinates scale pixel-perfectly. */
const STAGE_W = 1920;
const STAGE_H = 1080;

type Point = readonly [number, number];

interface RiverSpline {
    points: readonly Point[];
    width: number;
    streaks: number;
    speed: number;
    color: string;
    highlight: string;
}

interface WaterfallSpec {
    topLeft: Point;
    topRight: Point;
    botLeft: Point;
    botRight: Point;
    mistCenter: Point;
    streaks: number;
}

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

const RIVER_SPLINES: readonly RiverSpline[] = [
    // Left coastal river flowing down toward the stone harbor bridge (stops cleanly before the stone deck).
    {
        points: [
            [0.09, 0.535],
            [0.071, 0.558],
            [0.098, 0.586],
            [0.158, 0.616],
            [0.128, 0.654],
            [0.116, 0.685],
            [0.145, 0.72],
        ],
        width: 12,
        streaks: 11,
        speed: 0.12,
        color: "rgba(218, 248, 255, 0.44)",
        highlight: "rgba(255, 255, 255, 0.58)",
    },
    // River re-emerging beneath the arched stone bridge into the turquoise harbor bay.
    {
        points: [
            [0.173, 0.758],
            [0.19, 0.783],
            [0.218, 0.812],
        ],
        width: 14,
        streaks: 6,
        speed: 0.16,
        color: "rgba(212, 248, 255, 0.42)",
        highlight: "rgba(255, 255, 255, 0.55)",
    },
    // Left waterfall feeder stream from the Finchie valley.
    {
        points: [
            [0.378, 0.68],
            [0.396, 0.706],
            [0.417, 0.728],
            [0.435, 0.742],
        ],
        width: 10,
        streaks: 6,
        speed: 0.22,
        color: "rgba(224, 248, 255, 0.48)",
        highlight: "rgba(255, 255, 255, 0.68)",
    },
    // Right waterfall feeder stream winding from the eastern ridge.
    {
        points: [
            [0.716, 0.626],
            [0.682, 0.676],
            [0.644, 0.711],
            [0.612, 0.724],
            [0.59, 0.738],
        ],
        width: 11,
        streaks: 9,
        speed: 0.18,
        color: "rgba(224, 248, 255, 0.48)",
        highlight: "rgba(255, 255, 255, 0.66)",
    },
    // Finchie left golden aqueduct converging into the Treasury Vault.
    {
        points: [
            [0.214, 0.519],
            [0.255, 0.545],
            [0.292, 0.568],
        ],
        width: 5,
        streaks: 5,
        speed: 0.17,
        color: "rgba(255, 234, 166, 0.52)",
        highlight: "rgba(255, 250, 224, 0.78)",
    },
    // Finchie right golden aqueduct converging into the Treasury Vault.
    {
        points: [
            [0.412, 0.546],
            [0.38, 0.562],
            [0.348, 0.576],
        ],
        width: 5,
        streaks: 5,
        speed: 0.17,
        color: "rgba(255, 234, 166, 0.52)",
        highlight: "rgba(255, 250, 224, 0.78)",
    },
];

const WATERFALLS: readonly WaterfallSpec[] = [
    {
        topLeft: [0.424, 0.74],
        topRight: [0.448, 0.755],
        botLeft: [0.438, 0.998],
        botRight: [0.469, 0.998],
        mistCenter: [0.453, 0.956],
        streaks: 18,
    },
    {
        topLeft: [0.577, 0.74],
        topRight: [0.602, 0.734],
        botLeft: [0.558, 0.998],
        botRight: [0.591, 0.998],
        mistCenter: [0.575, 0.956],
        streaks: 18,
    },
];

// Round-trip harbor routes: outbound glides down-left to open sea; inbound sails back up-right into the pier.
const BOAT_OUTBOUND_PATH: readonly Point[] = [
    [0.198, 0.835],
    [0.184, 0.88],
    [0.15, 0.925],
    [0.098, 0.962],
    [0.026, 0.988],
];

const BOAT_INBOUND_PATH: readonly Point[] = [
    [0.028, 0.958],
    [0.118, 0.934],
    [0.196, 0.896],
    [0.214, 0.858],
    [0.198, 0.835],
];

const easeInOutSine = (t: number) => 0.5 - 0.5 * Math.cos(Math.PI * Math.max(0, Math.min(1, t)));

const BAY_SHIMMERS: readonly { x: number; y: number; w: number; phase: number }[] = [
    { x: 0.145, y: 0.805, w: 18, phase: 0.4 },
    { x: 0.215, y: 0.828, w: 22, phase: 1.7 },
    { x: 0.258, y: 0.842, w: 16, phase: 2.8 },
    { x: 0.178, y: 0.858, w: 24, phase: 0.9 },
    { x: 0.236, y: 0.875, w: 20, phase: 3.6 },
    { x: 0.155, y: 0.896, w: 22, phase: 4.9 },
    { x: 0.212, y: 0.914, w: 26, phase: 2.1 },
    { x: 0.124, y: 0.926, w: 20, phase: 5.3 },
    { x: 0.168, y: 0.952, w: 24, phase: 1.2 },
    { x: 0.088, y: 0.958, w: 22, phase: 4.1 },
    { x: 0.278, y: 0.808, w: 15, phase: 3.1 },
    { x: 0.292, y: 0.858, w: 14, phase: 0.2 },
];

const FINCHES: readonly FinchSpec[] = [
    {
        cx: 0.305,
        cy: 0.482,
        rx: 0.088,
        ry: 0.036,
        speed: 0.34,
        phase: 0.4,
        scale: 0.78,
        wingSpeed: 10.2,
        figureEight: true,
    },
    {
        cx: 0.338,
        cy: 0.502,
        rx: 0.072,
        ry: 0.028,
        speed: 0.38,
        phase: 2.35,
        scale: 0.68,
        wingSpeed: 11.2,
        figureEight: false,
    },
    {
        cx: 0.278,
        cy: 0.464,
        rx: 0.078,
        ry: 0.032,
        speed: 0.31,
        phase: 4.1,
        scale: 0.62,
        wingSpeed: 9.8,
        figureEight: true,
    },
    {
        cx: 0.354,
        cy: 0.456,
        rx: 0.068,
        ry: 0.026,
        speed: 0.42,
        phase: 1.45,
        scale: 0.56,
        wingSpeed: 11.8,
        figureEight: false,
    },
    {
        cx: 0.316,
        cy: 0.522,
        rx: 0.056,
        ry: 0.02,
        speed: 0.36,
        phase: 5.2,
        scale: 0.64,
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

function drawRivers(ctx: CanvasRenderingContext2D, time: number) {
    ctx.save();
    ctx.lineCap = "round";

    for (const river of RIVER_SPLINES) {
        for (let i = 0; i < river.streaks; i += 1) {
            const phase = (time * river.speed + i / river.streaks) % 1;
            const span = 0.14 + (i % 3) * 0.03;
            const t0 = Math.max(0, phase - span * 0.5);
            const t1 = Math.min(1, phase + span * 0.5);
            if (t1 - t0 < 0.02) continue;

            // Smooth alpha fade near spline start and end so streaks never pop abruptly.
            const edgeFade = Math.sin(phase * Math.PI);
            const alpha = Math.pow(Math.max(0, edgeFade), 0.75);
            const lateral = (((i * 37) % 11) / 10 - 0.5) * river.width;

            const p0 = samplePolyline(river.points, t0);
            const pm = samplePolyline(river.points, (t0 + t1) * 0.5);
            const p1 = samplePolyline(river.points, t1);

            const nx0 = -p0.ty * lateral;
            const ny0 = p0.tx * lateral;
            const nxm = -pm.ty * lateral;
            const nym = pm.tx * lateral;
            const nx1 = -p1.ty * lateral;
            const ny1 = p1.tx * lateral;

            ctx.globalAlpha = alpha * 0.72;
            ctx.strokeStyle = i % 3 === 0 ? river.highlight : river.color;
            ctx.lineWidth = i % 3 === 0 ? 1.8 : 2.6;
            ctx.beginPath();
            ctx.moveTo(p0.x + nx0, p0.y + ny0);
            ctx.quadraticCurveTo(pm.x + nxm, pm.y + nym, p1.x + nx1, p1.y + ny1);
            ctx.stroke();
        }
    }

    ctx.restore();
}

function drawWaterfalls(ctx: CanvasRenderingContext2D, time: number) {
    ctx.save();
    ctx.lineCap = "round";

    for (let wIdx = 0; wIdx < WATERFALLS.length; wIdx += 1) {
        const wf = WATERFALLS[wIdx];
        if (!wf) continue;

        for (let i = 0; i < wf.streaks; i += 1) {
            const u = (i + 0.5) / wf.streaks;
            const topX = (wf.topLeft[0] + (wf.topRight[0] - wf.topLeft[0]) * u) * STAGE_W;
            const topY = (wf.topLeft[1] + (wf.topRight[1] - wf.topLeft[1]) * u) * STAGE_H;
            const botX = (wf.botLeft[0] + (wf.botRight[0] - wf.botLeft[0]) * u) * STAGE_W;
            const botY = (wf.botLeft[1] + (wf.botRight[1] - wf.botLeft[1]) * u) * STAGE_H;

            const speed = 0.72 + (i % 5) * 0.14;
            const v = (time * speed + (i * 0.27 + wIdx * 0.41)) % 1;
            const segLen = 0.16 + (i % 4) * 0.045;
            const v0 = Math.max(0, v - segLen);
            const v1 = Math.min(1, v + segLen * 0.45);
            const fade = Math.sin(v * Math.PI);

            const x0 = topX + (botX - topX) * v0;
            const y0 = topY + (botY - topY) * v0;
            const x1 = topX + (botX - topX) * v1;
            const y1 = topY + (botY - topY) * v1;

            ctx.globalAlpha = fade * (i % 3 === 0 ? 0.62 : 0.36);
            ctx.strokeStyle =
                i % 3 === 0 ? "rgba(255, 255, 255, 0.92)" : "rgba(196, 240, 255, 0.8)";
            ctx.lineWidth = 1.6 + (i % 3) * 1.1;
            ctx.beginPath();
            ctx.moveTo(x0, y0);
            ctx.lineTo(x1, y1);
            ctx.stroke();
        }

        // Billowing white spray clouds rising softly from the plunge pool.
        const mx = wf.mistCenter[0] * STAGE_W;
        const my = wf.mistCenter[1] * STAGE_H;
        for (let m = 0; m < 5; m += 1) {
            const p = (time * 0.28 + m / 5 + wIdx * 0.35) % 1;
            const puffX = mx + Math.sin(p * 4 + m * 2.1) * 18 + (m - 2) * 8;
            const puffY = my - p * 38;
            const radius = 20 + p * 28;
            const alpha = Math.sin(p * Math.PI) * 0.28;

            const grad = ctx.createRadialGradient(puffX, puffY, 2, puffX, puffY, radius);
            grad.addColorStop(0, `rgba(238, 250, 255, ${alpha.toFixed(3)})`);
            grad.addColorStop(1, "rgba(220, 244, 255, 0)");
            ctx.globalAlpha = 1;
            ctx.fillStyle = grad;
            ctx.beginPath();
            ctx.arc(puffX, puffY, radius, 0, Math.PI * 2);
            ctx.fill();
        }
    }

    ctx.restore();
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
function resolveBoatVoyage(time: number, reducedMotion: boolean): BoatVoyageState | null {
    if (reducedMotion) {
        return {
            path: BOAT_INBOUND_PATH,
            progress: 0.55,
            alpha: 1,
            wakeStrength: 0,
            inwardMix: 1,
            depthScale: 0.96,
        };
    }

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
            depthScale: 0.85 + progress * 0.24,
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
            depthScale: 1.08 - progress * 0.23,
        };
    }
    const u = (cycle - 0.86) / 0.14;
    return {
        path: BOAT_OUTBOUND_PATH,
        progress: 0,
        alpha: 1,
        wakeStrength: 0,
        inwardMix: u < 0.35 ? 1 : u > 0.72 ? 0 : 1 - (u - 0.35) / 0.37,
        depthScale: 0.85,
    };
}

function drawHarborBayAndBoat(
    ctx: CanvasRenderingContext2D,
    time: number,
    boatImg: HTMLImageElement | null,
    reducedMotion: boolean,
) {
    ctx.save();

    // Subtle sunlit turquoise surface glints across the harbor bay.
    ctx.lineCap = "round";
    for (const s of BAY_SHIMMERS) {
        const pulse = reducedMotion
            ? 0.45
            : 0.22 + 0.55 * (0.5 + 0.5 * Math.sin(time * 1.7 + s.phase));
        const driftX = reducedMotion ? 0 : Math.sin(time * 0.8 + s.phase) * 4;
        const x = s.x * STAGE_W + driftX;
        const y = s.y * STAGE_H;
        ctx.globalAlpha = pulse * 0.52;
        ctx.strokeStyle = "rgba(232, 252, 255, 0.88)";
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(x - s.w * 0.5, y);
        ctx.lineTo(x + s.w * 0.5, y);
        ctx.stroke();
    }

    if (!boatImg || !boatImg.complete || boatImg.naturalWidth === 0) {
        ctx.restore();
        return;
    }

    const voyage = resolveBoatVoyage(time, reducedMotion);
    if (!voyage) {
        ctx.restore();
        return;
    }

    const { path, progress, alpha: boatAlpha, wakeStrength, inwardMix, depthScale } = voyage;
    const pose = samplePolyline(path, progress);
    const bobY = reducedMotion ? 0 : Math.sin(time * 2.1) * 2.1;
    const rockRad = reducedMotion ? 0 : Math.sin(time * 1.45 + 0.6) * 0.034;
    const drawW = 84 * depthScale;
    const drawH = drawW * (boatImg.naturalHeight / boatImg.naturalWidth);

    // Animated V-shaped white foam wake trailing behind the stern while under sail.
    if (!reducedMotion && boatAlpha > 0.05 && wakeStrength > 0.06) {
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
        ctx.save();
        ctx.translate(pose.x, pose.y + bobY);
        ctx.rotate((facingInward ? 0.06 : -0.34) + rockRad);
        if (!facingInward) ctx.scale(-1, 1);
        ctx.globalAlpha = boatAlpha * alpha;
        ctx.drawImage(boatImg, -drawW * 0.5, -drawH * 0.88, drawW, drawH);
        ctx.restore();
    };

    drawSprite(false, 1 - inwardMix);
    drawSprite(true, inwardMix);

    ctx.restore();
}

function drawSpireBeam(ctx: CanvasRenderingContext2D, time: number, reducedMotion: boolean) {
    ctx.save();
    ctx.globalCompositeOperation = "lighter";

    const sx = 0.7915 * STAGE_W;
    const crownY = 0.312 * STAGE_H;

    // Breathing glowing core inside the spire prongs.
    const pulse = reducedMotion ? 0.55 : 0.55 + 0.45 * Math.sin(time * 2.6);
    const coreRadius = 26 + pulse * 14;
    const coreGrad = ctx.createRadialGradient(sx, crownY, 2, sx, crownY, coreRadius);
    coreGrad.addColorStop(0, `rgba(225, 253, 255, ${(0.52 + pulse * 0.22).toFixed(3)})`);
    coreGrad.addColorStop(0.45, `rgba(98, 229, 255, ${(0.24 + pulse * 0.14).toFixed(3)})`);
    coreGrad.addColorStop(1, "rgba(98, 229, 255, 0)");
    ctx.fillStyle = coreGrad;
    ctx.beginPath();
    ctx.arc(sx, crownY, coreRadius, 0, Math.PI * 2);
    ctx.fill();

    if (!reducedMotion) {
        // Ascending energy pulses shooting straight up the beacon beam.
        ctx.lineCap = "round";
        for (let i = 0; i < 7; i += 1) {
            const p = (time * 0.62 + i / 7) % 1;
            const yBot = crownY - p * crownY;
            const len = 38 + (i % 3) * 26;
            const yTop = Math.max(0, yBot - len);
            const fade = Math.sin(p * Math.PI);
            const driftX = (((i * 29) % 7) - 3) * 1.6;

            const beamGrad = ctx.createLinearGradient(sx, yBot, sx, yTop);
            beamGrad.addColorStop(0, "rgba(98, 229, 255, 0)");
            beamGrad.addColorStop(0.5, `rgba(220, 252, 255, ${(fade * 0.65).toFixed(3)})`);
            beamGrad.addColorStop(1, "rgba(98, 229, 255, 0)");
            ctx.strokeStyle = beamGrad;
            ctx.lineWidth = i % 2 === 0 ? 4.5 : 2.2;
            ctx.beginPath();
            ctx.moveTo(sx + driftX, yBot);
            ctx.lineTo(sx + driftX, yTop);
            ctx.stroke();
        }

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
    }

    ctx.restore();
}

function drawCrystalCore(ctx: CanvasRenderingContext2D, time: number, reducedMotion: boolean) {
    ctx.save();
    ctx.globalCompositeOperation = "lighter";

    const cx = 0.512 * STAGE_W;
    const cy = 0.888 * STAGE_H;
    const pulse = reducedMotion ? 0.5 : 0.5 + 0.5 * Math.sin(time * 1.9);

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

    if (!reducedMotion) {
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
    }

    ctx.restore();
}

function drawFinches(ctx: CanvasRenderingContext2D, time: number, reducedMotion: boolean) {
    ctx.save();

    const activeFinches = reducedMotion ? FINCHES.slice(0, 3) : FINCHES;
    for (const f of activeFinches) {
        const theta = (reducedMotion ? 0 : time * f.speed) + f.phase;
        const nextTheta = theta + 0.04;

        const posAt = (angle: number) => ({
            x: (f.cx + Math.cos(angle) * f.rx) * STAGE_W,
            y:
                (f.cy + (f.figureEight ? Math.sin(angle * 2) * 0.65 : Math.sin(angle)) * f.ry) *
                STAGE_H,
        });

        const pos = posAt(theta);
        const next = posAt(nextTheta);
        const dx = next.x - pos.x;
        const dy = next.y - pos.y;
        const facingRight = dx >= 0;
        const pitch = Math.atan2(dy, Math.max(8, Math.abs(dx))) * 0.45;

        // Alternate quick active wingbeats with short smooth glides.
        const glideCycle = Math.sin(theta * 1.6 + f.phase);
        const flap = reducedMotion
            ? 0.35
            : glideCycle > 0.45
              ? 0.15
              : Math.sin(time * f.wingSpeed + f.phase);

        // Subtle golden sun-glint dust trailing behind the bird.
        if (!reducedMotion) {
            for (let t = 1; t <= 3; t += 1) {
                const trail = posAt(theta - t * 0.055);
                ctx.fillStyle = `rgba(255, 224, 130, ${(0.28 * (1 - t / 4)).toFixed(3)})`;
                ctx.beginPath();
                ctx.arc(trail.x, trail.y + 1, 1.4 - t * 0.25, 0, Math.PI * 2);
                ctx.fill();
            }
        }

        ctx.save();
        ctx.translate(pos.x, pos.y);
        ctx.scale(facingRight ? f.scale : -f.scale, f.scale);
        ctx.rotate(pitch);

        const tipY = -flap * 9.5;
        const farTipY = -flap * 7.2 - 2.2;

        // Far swept-back feathered wing silhouette (warm bronze-brown shadow)
        ctx.fillStyle = "rgba(138, 82, 24, 0.88)";
        ctx.beginPath();
        ctx.moveTo(1.5, -0.5);
        ctx.quadraticCurveTo(-2.5, farTipY - 2.5, -10.5, farTipY);
        ctx.quadraticCurveTo(-5.5, farTipY * 0.45 + 1.2, -2.2, 0.4);
        ctx.closePath();
        ctx.fill();

        // Slender streamlined finch body + tapered forked tail + tiny beak
        ctx.fillStyle = "#5c3918";
        ctx.beginPath();
        ctx.moveTo(7.2, -0.4);
        ctx.quadraticCurveTo(3.5, -2.3, -2.5, -1.3);
        ctx.lineTo(-9.5, -2.6);
        ctx.lineTo(-7.2, -0.2);
        ctx.lineTo(-9.2, 1.8);
        ctx.lineTo(-2.2, 1.2);
        ctx.quadraticCurveTo(3.2, 1.9, 6.2, 0.1);
        ctx.closePath();
        ctx.fill();

        // Sunlit warm golden breast & cheek highlight (classic finch silhouette accent)
        ctx.fillStyle = "#f7cb5c";
        ctx.beginPath();
        ctx.ellipse(2.2, 0.4, 3.2, 1.35, -0.1, 0, Math.PI * 2);
        ctx.fill();

        // Near sunlit swept wing silhouette (warm gold-ivory upper feathers)
        ctx.fillStyle = "#fae090";
        ctx.beginPath();
        ctx.moveTo(2.4, -0.2);
        ctx.quadraticCurveTo(-1.8, tipY - 3.2, -11.5, tipY + 0.5);
        ctx.quadraticCurveTo(-6.0, tipY * 0.42 + 1.8, -1.8, 0.9);
        ctx.closePath();
        ctx.fill();

        ctx.restore();
    }

    ctx.restore();
}

/**
 * World-locked 16:9 canvas animations placed inside `.world-camera`:
 * - `layer="ground"`: flowing rivers & aqueducts, twin waterfalls + spray mist, harbor glints +
 *   departing hand-painted sailboat, beacon spire pulses, and crystal cavern glow.
 * - `layer="foreground"`: golden finches soaring over Finchie's Treasury Vault.
 */
export default function WorldEffectsLayer({
    layer,
    className,
}: {
    layer: "ground" | "foreground";
    className?: string;
}) {
    const canvasRef = useRef<HTMLCanvasElement>(null);

    useEffect(() => {
        const canvas = canvasRef.current;
        if (!canvas) return;
        const ctx = canvas.getContext("2d");
        if (!ctx) return;

        canvas.width = STAGE_W;
        canvas.height = STAGE_H;

        const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        let boatImg: HTMLImageElement | null = null;
        let rafId = 0;
        let elapsedSec = 0;
        let lastTs = performance.now();

        const renderFrame = (timeSec: number) => {
            ctx.clearRect(0, 0, STAGE_W, STAGE_H);
            if (layer === "ground") {
                drawRivers(ctx, timeSec);
                drawWaterfalls(ctx, timeSec);
                drawHarborBayAndBoat(ctx, timeSec, boatImg, reducedMotion);
                drawSpireBeam(ctx, timeSec, reducedMotion);
                drawCrystalCore(ctx, timeSec, reducedMotion);
            } else {
                drawFinches(ctx, timeSec, reducedMotion);
            }
        };

        if (layer === "ground") {
            const img = new Image();
            img.src = harborBoatImg;
            img.onload = () => {
                boatImg = img;
                if (reducedMotion) renderFrame(0);
            };
            boatImg = img;
        }

        if (reducedMotion) {
            renderFrame(0);
            return;
        }

        const tick = (now: number) => {
            const dt = Math.min(0.1, Math.max(0, (now - lastTs) / 1000));
            lastTs = now;
            if (!document.hidden) {
                elapsedSec += dt;
                renderFrame(elapsedSec);
            }
            rafId = requestAnimationFrame(tick);
        };

        rafId = requestAnimationFrame(tick);

        return () => {
            cancelAnimationFrame(rafId);
        };
    }, [layer]);

    return <canvas ref={canvasRef} className={className} aria-hidden="true" />;
}
