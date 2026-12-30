import { traceBall, type LeavingLight } from "./crystal-ball.ts";
import GroundShader, {
    type GroundRegion,
    type ShaderSetup,
    type ShaderTexture,
} from "./GroundShader.tsx";

/** The beam and the room its light needs to fan out, in world-ground.webp pixels. */
const REGION: GroundRegion = { x: 2702, y: 0, w: 800, h: 860 };
const BEAM_X = 3102;
/** The light starts in a glowing core between the prongs and comes into the open at their tips. */
const CORE_Y = 754;
const ROOT_Y = 550;
/** Where the beam has faded into the sky. */
const TIP_Y = 260;

/** The crystal ball around the pointer: art pixels, but never smaller than this on screen. */
const BALL_PX = 30;
const BALL_SCREEN_PX = 17;
/** Between the prongs it shrinks to this share, to fit. */
const TIGHT = 0.55;
/** How near the pointer has to be for the core to flare up: far enough to take in the whole crown. */
const FLARE_X = 120;
const FLARE_Y = 105;
/** How far light travels after the ball, in radii of the ball in the open. */
const REACH = 8;
/** Refractive index for red, green and blue. Real glass spreads them far less, too little to see here. */
const GREEN = 1.52;
const INDEXES = [1.44, GREEN, 1.62];
/** The beam is traced as this many thin rays: how far each is from its middle, in beam widths, and its share. */
const RAYS = [
    { across: -1.8, share: 0.1 },
    { across: -0.9, share: 0.24 },
    { across: 0, share: 0.32 },
    { across: 0.9, share: 0.24 },
    { across: 1.8, share: 0.1 },
];
/** Fanned out light is spread thin; this keeps it readable against the sky. */
const GAIN = 3.6;
/** Seconds the ball takes to catch up with the pointer, and to appear or vanish. */
const FOLLOW_S = 0.035;
const APPEAR_S = 0.09;
const FLARE_S = 0.16;
/** Pulses leaving the core per second, at rest and flared up. */
const PULSE_RATE = 0.62;
const FLARED_RATE = 1.5;
/**
 * The inner edges of the prongs, from tip to base. Light that the ball throws at them lights them up, and little of it
 * gets through.
 */
const PRONGS = [
    { tip: [3087, 550], base: [3075, 776] },
    { tip: [3114, 550], base: [3134, 776] },
] as const;

const N = RAYS.length;

const FRAGMENT = `
precision highp float;
varying vec2 uv;
uniform vec2 size;
uniform float time;
uniform vec2 ball;     // middle of the crystal ball
uniform float radius;
uniform float open;    // its radius when it is not squeezed in between the prongs
uniform float glass;   // 0 without a ball, 1 with one
uniform float caught;  // how much of the beam the ball catches
uniform float flare;   // 0 at rest, 1 with the pointer at the core
uniform float climb;   // how far the pulses have come
// Light leaving the ball: where, and which way; the length of the direction is its brightness.
// ${N} rays for each of red, green and blue, then ${N} reflections.
uniform vec4 rays[${N * 4}];
uniform float stops[${N * 4}]; // how far each gets before it meets a prong
uniform vec4 inside[${N}]; // from the bottom of the ball to where the green light leaves it

const float BEAM_X = ${(BEAM_X - REGION.x).toFixed(1)};
const float CORE_Y = ${CORE_Y.toFixed(1)};
const float ROOT_Y = ${ROOT_Y.toFixed(1)};
const float TIP_Y = ${TIP_Y.toFixed(1)};
const float REACH = ${REACH.toFixed(1)};

vec4 over(vec4 below, vec3 color, float amount) {
    return below * (1.0 - amount) + vec4(color, 1.0) * amount;
}

float ray(vec2 p, vec4 light, float stop, float thick) {
    float bright = length(light.zw);
    vec2 dir = light.zw / max(bright, 0.0001);
    vec2 q = p - light.xy;
    float along = dot(q, dir);
    float off = abs(q.x * dir.y - q.y * dir.x);
    float left = clamp(1.0 - along / (open * REACH), 0.0, 1.0);
    float width = mix(1.1, 2.4, left) * thick;
    float shape = exp(-off * off / (2.0 * width * width)) + 0.24 * left * exp(-off / (9.0 * thick));
    float through = 1.0 - 0.8 * smoothstep(stop + 2.0, stop + 14.0, along);
    float hit = (along - stop - 6.0) / 9.0;
    float spot = exp(-hit * hit - off * off / 90.0) * 0.5;
    return bright * (shape * through * smoothstep(0.0, 0.8, left) + spot) * smoothstep(-3.0, 1.0, along);
}

vec4 beam(vec2 p, vec2 q) {
    float d = p.x - BEAM_X;

    // Thick and nearly white where it comes out of the spire. Higher up the glow goes first, and what is left is a needle
    // that melts into the sky.
    float tip = TIP_Y - 30.0 * flare;
    float life = clamp((p.y - tip) / (ROOT_Y - tip), 0.0, 1.0);
    float needle = smoothstep(0.0, 0.7, life);
    float low = smoothstep(380.0, 560.0, p.y);
    // The prongs stand in front of the glow, and the metal under the core ends it.
    float between = smoothstep(ROOT_Y - 10.0, ROOT_Y + 50.0, p.y);
    float foot = 1.0 - smoothstep(CORE_Y + 16.0, CORE_Y + 52.0, p.y);
    float halo = (1.0 - smoothstep(4.0, mix(mix(16.0, 48.0, life), 27.0, between), abs(d))) * life * foot;
    float width = mix(1.0, 5.3, life) * (1.0 + 0.7 * flare);
    float core = exp(-d * d / (2.0 * width * width));

    // What enters the ball is gone from the beam above it.
    float surface = sqrt(max(1.0 - q.x * q.x, 0.0));
    float shade = glass * (1.0 - smoothstep(0.95, 1.03, abs(q.x))) * (1.0 - smoothstep(surface - 0.06, surface + 0.02, q.y));
    core *= 1.0 - shade;
    halo *= 1.0 - caught * (1.0 - smoothstep(-0.6, 1.0, q.y));

    vec4 light = vec4(0.0);
    light = over(light, mix(vec3(0.43, 0.92, 1.0), vec3(0.56, 0.93, 1.0), low), halo * (0.2 + p.y * 0.0004 + low * 0.5));
    light = over(light, mix(vec3(0.5, 1.0, 1.0), vec3(0.84, 1.0, 0.99), low), core * 0.94 * needle * foot);
    // The core breathes, and flares up when the pointer comes near: then its light also reaches the metal around it.
    vec2 fromCore = vec2(d, p.y - CORE_Y);
    vec2 c = fromCore / (vec2(9.0, 21.0) * (1.0 + 0.75 * flare));
    vec2 wide = fromCore / vec2(62.0, 74.0);
    float breath = mix(0.5 + 0.5 * sin(time * 2.6), 1.0, flare);
    light = over(light, vec3(0.5, 0.95, 1.0), exp(-dot(wide, wide) * 1.6) * 0.8 * flare * (1.0 - smoothstep(CORE_Y + 28.0, size.y, p.y)));
    light = over(light, vec3(0.45, 0.92, 1.0), exp(-dot(c, c) * 0.22) * (0.3 + 0.25 * breath) * (1.0 - smoothstep(20.0, 34.0, abs(d))));
    light = over(light, vec3(0.92, 1.0, 1.0), exp(-dot(c, c) * 1.1) * (0.85 + 0.15 * breath));

    // Pulses climbing the beam.
    for (int i = 0; i < 7; i++) {
        float n = float(i);
        float rise = fract(climb + n / 7.0);
        float len = 76.0 + mod(n, 3.0) * 52.0;
        float along = (mix(CORE_Y, tip, rise) - p.y) / len;
        float body = smoothstep(0.0, 0.5, along) * (1.0 - smoothstep(0.5, 1.0, along));
        float across = (d - (mod(n * 29.0, 7.0) - 3.0) * 1.2) / mix(2.6, 5.0, mod(n + 1.0, 2.0));
        light = over(light, vec3(0.88, 1.0, 1.0),
            body * exp(-across * across) * sin(rise * 3.14159) * needle * (1.0 - shade) * (0.6 + 0.3 * flare));
    }

    return light;
}

vec4 crystal(vec4 light, vec2 p, vec2 q) {
    float r = length(q);
    float thick = open / ${BALL_PX.toFixed(1)};
    vec3 fan = vec3(0.0);
    float total = 0.0;
    for (int i = 0; i < ${N}; i++) {
        float red = ray(p, rays[i], stops[i], thick);
        float green = ray(p, rays[i + ${N}], stops[i + ${N}], thick);
        float blue = ray(p, rays[i + ${N * 2}], stops[i + ${N * 2}], thick);
        float bounced = ray(p, rays[i + ${N * 3}], stops[i + ${N * 3}], thick);
        // Gold, pale cyan and azure instead of pure colours, to stay within the painting. Together they match the beam.
        fan += vec3(1.0, 0.84, 0.56) * red * 0.7 + vec3(0.72, 1.0, 1.0) * green * 1.4 + vec3(0.45, 0.82, 1.0) * blue
            + vec3(0.7, 1.0, 1.0) * bounced;
        total += red * 0.7 + green * 1.4 + blue + bounced;
    }
    // The same light on its way through the ball.
    float within = 0.0;
    for (int i = 0; i < ${N}; i++) {
        vec2 from = inside[i].xy;
        vec2 path = inside[i].zw - from;
        float at = clamp(dot(p - from, path) / max(dot(path, path), 0.0001), 0.0, 1.0);
        float off = length(p - from - path * at) / (1.6 * thick);
        within += exp(-off * off * 0.5);
    }
    float body = glass * (1.0 - smoothstep(0.96, 1.02, r));
    float rim = pow(min(r, 1.0), 6.0);
    float glint = exp(-dot(q - vec2(-0.42, -0.48), q - vec2(-0.42, -0.48)) * 26.0);
    light = over(light, vec3(0.78, 0.97, 1.0), body * (0.07 + rim * (0.34 + 0.3 * caught)));
    light = over(light, vec3(0.9, 1.0, 1.0), body * caught * min(within * 0.32, 0.8));
    light = over(light, fan / max(max(fan.r, max(fan.g, fan.b)), 0.0001), 1.0 - exp(-1.5 * total));
    return over(light, vec3(1.0), body * glint * 0.75);
}

void main() {
    vec2 p = uv * size;
    vec2 q = (p - ball) / radius;
    // Most of the canvas is empty sky.
    gl_FragColor = abs(p.x - BEAM_X) < 50.0 + 80.0 * flare ? beam(p, q) : vec4(0.0);
    if (glass > 0.0 && length(p - ball) < open * (REACH + 1.0)) gl_FragColor = crystal(gl_FragColor, p, q);
}`;

const TEXTURES: readonly ShaderTexture[] = [];
const OUT_OF_SIGHT = [-999, -999, -999, -999];

function smoothstep(from: number, to: number, value: number): number {
    const t = Math.max(0, Math.min(1, (value - from) / (to - from)));
    return t * t * (3 - 2 * t);
}

const refractAtPointer: ShaderSetup = (canvas, region) => {
    let pointer: { x: number; y: number } | null = null;
    const onMove = (event: PointerEvent) => {
        pointer = event.pointerType === "touch" ? null : { x: event.clientX, y: event.clientY };
    };
    const onLeave = () => {
        pointer = null;
    };
    window.addEventListener("pointermove", onMove, { passive: true });
    document.documentElement.addEventListener("pointerleave", onLeave);

    const ball = { x: 0, y: 0, radius: BALL_PX, open: BALL_PX };
    let glass = 0;
    let flare = 0;
    let climb = 0;
    let lastSec = 0;

    /** Moves the ball after the pointer. It only shows close to the beam. */
    const follow = (elapsed: number) => {
        let wanted = 0;
        let flared = 0;
        if (pointer) {
            const rect = canvas.getBoundingClientRect();
            const artPerScreen = region.w / rect.width;
            const x = (pointer.x - rect.left) * artPerScreen;
            const y = (pointer.y - rect.top) * artPerScreen;
            const near = glass < 0.01 ? 1 : 1 - Math.exp(-elapsed / FOLLOW_S);
            ball.x += (x - ball.x) * near;
            ball.y += (y - ball.y) * near;
            const tight = 1 - (1 - TIGHT) * smoothstep(ROOT_Y - 45, ROOT_Y + 10, ball.y);
            ball.open = Math.max(BALL_PX, BALL_SCREEN_PX * artPerScreen);
            ball.radius = ball.open * tight;
            const aside = Math.abs(ball.x - (BEAM_X - region.x)) / ball.radius;
            wanted =
                (1 - smoothstep(1.6, 3.6, aside)) *
                smoothstep(TIP_Y - ball.radius, TIP_Y + ball.radius, ball.y) *
                // At the core there is nothing to refract yet; there the flare takes over.
                (1 - smoothstep(CORE_Y - 36, CORE_Y - 14, ball.y));
            flared =
                1 -
                smoothstep(
                    0.35,
                    1,
                    Math.hypot((x - (BEAM_X - region.x)) / FLARE_X, (y - CORE_Y) / FLARE_Y),
                );
        }
        flare += (flared - flare) * (1 - Math.exp(-elapsed / FLARE_S));
        climb = (climb + elapsed * (PULSE_RATE + (FLARED_RATE - PULSE_RATE) * flare)) % 1;
        glass += (wanted - glass) * (1 - Math.exp(-elapsed / APPEAR_S));
        if (wanted === 0 && glass < 0.005) glass = 0;
    };

    /** How far light from a point gets before it meets a prong. */
    const reachProng = (x: number, y: number, dx: number, dy: number): number => {
        let nearest = 1e4;
        for (const { tip, base } of PRONGS) {
            const [ex, ey] = [base[0] - tip[0], base[1] - tip[1]];
            const [ax, ay] = [tip[0] - region.x - x, tip[1] - y];
            const cross = dx * ey - dy * ex;
            const along = (ax * ey - ay * ex) / cross;
            const down = (ax * dy - ay * dx) / cross;
            if (along > 0 && down >= 0 && down <= 1) nearest = Math.min(nearest, along);
        }
        return nearest;
    };

    /** The light that hits the ball now, as uniforms for the shader. */
    const trace = () => {
        const { x, y, radius } = ball;
        const life = Math.max(0, Math.min(1, (y - TIP_Y) / (ROOT_Y - TIP_Y)));
        const width = 1 + 4.3 * life;
        const bright = glass * GAIN * (1 + 0.6 * flare) * smoothstep(0, 0.7, life);
        const leave = (light: LeavingLight, amount: number): [number, number, number, number] => [
            x + light.x * radius,
            y + light.y * radius,
            Math.sin(light.turn) * amount,
            -Math.cos(light.turn) * amount,
        ];

        const refractions: number[] = [];
        const reflections: number[] = [];
        const inside: number[] = [];
        let caught = 0;
        for (const index of INDEXES) {
            for (const { across, share } of RAYS) {
                const offset = (BEAM_X - region.x + across * width - x) / radius;
                const hits = Math.abs(offset) < 1;
                // A ray that misses stays part of the beam, so here it goes dark.
                const { through, reflected } = traceBall(hits ? offset : 0, index);
                const amount = hits ? bright * share : 0;
                refractions.push(...leave(through, (amount * through.share) / INDEXES.length));
                if (index !== GREEN) continue;
                reflections.push(...leave(reflected, amount * reflected.share));
                const [enterX, enterY] = leave(reflected, 0);
                const [exitX, exitY] = leave(through, 0);
                inside.push(...(hits ? [enterX, enterY, exitX, exitY] : OUT_OF_SIGHT));
                if (hits) caught += share * glass;
            }
        }
        const rays = [...refractions, ...reflections];
        const stops: number[] = [];
        for (let i = 0; i < rays.length; i += 4) {
            const [fromX = 0, fromY = 0, dx = 0, dy = 0] = rays.slice(i, i + 4);
            const length = Math.hypot(dx, dy);
            stops.push(length > 0 ? reachProng(fromX, fromY, dx / length, dy / length) : 1e4);
        }
        return { rays, stops, inside, caught };
    };

    return {
        frame: (timeSec, set) => {
            follow(Math.max(0, timeSec - lastSec));
            lastSec = timeSec;
            set("time", timeSec);
            set("glass", glass);
            set("ball", ball.x, ball.y);
            set("radius", ball.radius);
            set("open", ball.open);
            set("flare", flare);
            set("climb", climb);
            const { rays, stops, inside, caught } = trace();
            set("rays", ...rays);
            set("stops", ...stops);
            set("inside", ...inside);
            set("caught", caught);
        },
        dispose: () => {
            window.removeEventListener("pointermove", onMove);
            document.documentElement.removeEventListener("pointerleave", onLeave);
        },
    };
};

/**
 * The beam above the Teams Gateway spire: pulses climb it until it fades into the sky, near it the pointer becomes a
 * crystal ball that refracts it, and near the spire's core the pointer makes that flare up. None of its light is in world-ground.webp, where it would stay behind when the beam
 * goes elsewhere; new ground art should show the spire unlit too.
 */
export default function SpireBeam() {
    return (
        <GroundShader
            id="beam"
            region={REGION}
            fragment={FRAGMENT}
            textures={TEXTURES}
            setup={refractAtPointer}
        />
    );
}
