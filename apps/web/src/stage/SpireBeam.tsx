import GroundShader, {
    type GroundRegion,
    type ShaderSetup,
    type ShaderTexture,
} from "./GroundShader.tsx";

/** The light starts in a glowing core between the prongs and comes into the open at their tips. In world-ground.avif pixels. */
const BEAM_X = 3102;
const CORE_Y = 754;
const ROOT_Y = 550;
/** Where the beam has faded into the sky. */
const TIP_Y = 260;
/** The beam, with room for what a flare lights up beside it. */
const REGION: GroundRegion = { x: BEAM_X - 140, y: 0, w: 280, h: 860 };

/** How near the core counts as being at it: anywhere on the crown of the spire. */
const REACH_X = 120;
const REACH_Y = 105;
/** How much brighter than near the mouse the core gets from a click, and for how many seconds. */
const CLICK = 1.8;
const CLICK_S = 0.9;
/** Seconds a flare takes to rise and to fade. */
const EASE_S = 0.16;

const FRAGMENT = `
precision highp float;
varying vec2 uv;
uniform vec2 size;
uniform float time;
uniform float flare; // 0 at rest, 1 with the mouse at the core, more after a click

const float CORE_Y = ${CORE_Y.toFixed(1)};
const float ROOT_Y = ${ROOT_Y.toFixed(1)};
const float TIP_Y = ${TIP_Y.toFixed(1)};

vec4 over(vec4 below, vec3 color, float amount) {
    return below * (1.0 - amount) + vec4(color, 1.0) * amount;
}

void main() {
    vec2 p = uv * size;
    float d = p.x - size.x * 0.5;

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

    vec4 light = vec4(0.0);
    light = over(light, mix(vec3(0.43, 0.92, 1.0), vec3(0.56, 0.93, 1.0), low), halo * (0.2 + p.y * 0.0004 + low * 0.5));
    light = over(light, mix(vec3(0.5, 1.0, 1.0), vec3(0.84, 1.0, 0.99), low), core * 0.94 * needle * foot);

    // The core breathes. In a flare its light also reaches the metal around it.
    vec2 fromCore = vec2(d, p.y - CORE_Y);
    vec2 c = fromCore / (vec2(9.0, 21.0) * (1.0 + 0.75 * flare));
    vec2 wide = fromCore / vec2(62.0, 74.0);
    float breath = mix(0.5 + 0.5 * sin(time * 2.6), 1.0, min(flare, 1.0));
    light = over(light, vec3(0.5, 0.95, 1.0), min(exp(-dot(wide, wide) * 1.6) * 0.8 * flare, 1.0) * (1.0 - smoothstep(CORE_Y + 28.0, size.y, p.y)));
    light = over(light, vec3(0.45, 0.92, 1.0), exp(-dot(c, c) * 0.22) * (0.3 + 0.25 * breath) * (1.0 - smoothstep(20.0, 34.0, abs(d))));
    light = over(light, vec3(0.92, 1.0, 1.0), exp(-dot(c, c) * 1.1) * (0.85 + 0.15 * breath));

    // Pulses climbing the beam.
    for (int i = 0; i < 7; i++) {
        float n = float(i);
        float rise = fract(time * 0.62 + n / 7.0);
        float len = 76.0 + mod(n, 3.0) * 52.0;
        float along = (mix(CORE_Y, tip, rise) - p.y) / len;
        float body = smoothstep(0.0, 0.5, along) * (1.0 - smoothstep(0.5, 1.0, along));
        float across = (d - (mod(n * 29.0, 7.0) - 3.0) * 1.2) / mix(2.6, 5.0, mod(n + 1.0, 2.0));
        light = over(light, vec3(0.88, 1.0, 1.0), body * exp(-across * across) * sin(rise * 3.14159) * needle * min(0.6 + 0.3 * flare, 1.0));
    }

    // A bright core still reaches the bottom of the canvas, and would end there in a line.
    gl_FragColor = light * (1.0 - smoothstep(size.y - 46.0, size.y, p.y));
}`;

const TEXTURES: readonly ShaderTexture[] = [];

const flareAtCore: ShaderSetup = (canvas, region) => {
    let mouse: PointerEvent | null = null;
    let left = 0;
    let flare = 0;
    let lastSec = 0;

    const isAtCore = ({ clientX, clientY }: MouseEvent) => {
        const rect = canvas.getBoundingClientRect();
        const artPerScreen = region.w / rect.width;
        const aside = (clientX - rect.left) * artPerScreen - region.w / 2;
        const below = (clientY - rect.top) * artPerScreen - CORE_Y;
        return Math.hypot(aside / REACH_X, below / REACH_Y) < 1;
    };
    // A finger is only there while it scrolls, so it has to tap.
    const onMove = (event: PointerEvent) => {
        mouse = event.pointerType === "touch" ? null : event;
    };
    const onLeave = () => {
        mouse = null;
    };
    const onClick = (event: MouseEvent) => {
        if (isAtCore(event)) left = CLICK_S;
    };
    window.addEventListener("pointermove", onMove, { passive: true });
    document.documentElement.addEventListener("pointerleave", onLeave);
    window.addEventListener("click", onClick);

    return {
        frame: (timeSec, set) => {
            const elapsed = Math.max(0, timeSec - lastSec);
            lastSec = timeSec;
            left -= elapsed;
            const wanted = left > 0 ? CLICK : mouse && isAtCore(mouse) ? 1 : 0;
            flare += (wanted - flare) * (1 - Math.exp(-elapsed / EASE_S));
            set("time", timeSec);
            set("flare", flare);
        },
        dispose: () => {
            window.removeEventListener("pointermove", onMove);
            document.documentElement.removeEventListener("pointerleave", onLeave);
            window.removeEventListener("click", onClick);
        },
    };
};

/**
 * The beam above the Teams Gateway spire: pulses climb it until it fades into the sky, and its core flares up when
 * the mouse comes near, and more so after a click or a tap. None of its light is in world-ground.avif, so new ground art should show the spire unlit too.
 */
export default function SpireBeam() {
    return (
        <GroundShader
            id="beam"
            region={REGION}
            fragment={FRAGMENT}
            textures={TEXTURES}
            setup={flareAtCore}
        />
    );
}
