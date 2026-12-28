import GroundShader, {
    type GroundRegion,
    type ShaderSetup,
    type ShaderTexture,
} from "./GroundShader.tsx";

/** The beam and the room it needs to swing, in world-ground.webp pixels. */
const REGION: GroundRegion = { x: 2837, y: 0, w: 400, h: 700 };
const BEAM_X = 3037;
/** The beam is rooted at the tips of the prongs and swings freely from some way above them. */
const ROOT_Y = 545;
const FREE_Y = 420;
/** Where the beam has faded into the sky. world-ground-blur.webp has the same beam painted in, fading at this height. */
const TIP_Y = 290;
/** The pointer pushes the beam when it gets this close: art pixels, but never less than this much on screen. */
const TOUCH_PX = 28;
const TOUCH_SCREEN_PX = 18;
/** Pushed this many times the touch distance, the beam slips over the pointer to its other side. */
const SLIP = 1.6;
/** Speed a pointer gives the beam when it crosses within one frame, like plucking a string. */
const PLUCK = 480;
// Underdamped on purpose, so a beam that slips free swings a few times.
const STIFFNESS = 260;
const DAMPING = 8;
const STEP_S = 1 / 240;

const FRAGMENT = `
precision highp float;
varying vec2 uv;
uniform vec2 size;
uniform float time;
uniform float push;  // sideways, in pixels
uniform float pushY; // height of the pointer

const float BEAM_X = 200.0;
const float CROWN_Y = 674.0;
const float FREE_Y = ${FREE_Y.toFixed(1)};
const float ROOT_Y = ${ROOT_Y.toFixed(1)};
const float TIP_Y = ${TIP_Y.toFixed(1)};

vec4 over(vec4 below, vec3 color, float amount) {
    return below * (1.0 - amount) + vec4(color, 1.0) * amount;
}

void main() {
    vec2 p = uv * size;

    // Rooted at the tips of the spire's prongs, where the painting's own light takes over.
    float free = 1.0 - smoothstep(FREE_Y, ROOT_Y, p.y);
    float reach = (p.y - pushY) / 230.0;
    float d = p.x - BEAM_X - push * free * exp(-reach * reach);

    // Thick and nearly white at the crown, where it hands over to the glow painted between the prongs, so these colours
    // follow the painting. Higher up the glow goes first, and what is left is a needle that melts into the sky.
    float life = clamp((p.y - TIP_Y) / (ROOT_Y - TIP_Y), 0.0, 1.0);
    float needle = smoothstep(0.0, 0.7, life);
    float low = smoothstep(380.0, 560.0, p.y);
    float strain = min(abs(push) / 40.0, 1.0) * free;
    float halo = (1.0 - smoothstep(4.0, mix(16.0, 48.0, life), abs(d))) * life;
    float width = mix(1.0, 5.3, life);
    float core = exp(-d * d / (2.0 * width * width));
    vec4 light = vec4(0.0);
    light = over(light, mix(vec3(0.43, 0.92, 1.0), vec3(0.56, 0.93, 1.0), low),
        halo * (0.2 + p.y * 0.0004 + low * 0.5 + strain * 0.15));
    light = over(light, mix(vec3(0.5, 1.0, 1.0), vec3(0.84, 1.0, 0.99), low), core * 0.94 * needle);
    // The painted light fades in over the same stretch; together they cover as much as either does alone.
    float painted = smoothstep(505.0, 545.0, p.y);
    light *= (1.0 - painted) / max(1.0 - painted * light.a, 0.001);

    // Pulses climbing the beam.
    for (int i = 0; i < 7; i++) {
        float n = float(i);
        float rise = fract(time * 0.62 + n / 7.0);
        float len = 76.0 + mod(n, 3.0) * 52.0;
        float along = (mix(CROWN_Y, TIP_Y, rise) - p.y) / len;
        float body = smoothstep(0.0, 0.5, along) * (1.0 - smoothstep(0.5, 1.0, along));
        float across = (d - (mod(n * 29.0, 7.0) - 3.0) * 1.2) / mix(2.6, 5.0, mod(n + 1.0, 2.0));
        light = over(light, vec3(0.88, 1.0, 1.0), body * exp(-across * across) * sin(rise * 3.14159) * needle * 0.6);
    }
    gl_FragColor = light;
}`;

const TEXTURES: readonly ShaderTexture[] = [];

const yieldToPointer: ShaderSetup = (canvas, region) => {
    let pointer: { x: number; y: number } | null = null;
    const onMove = (event: PointerEvent) => {
        pointer = event.pointerType === "touch" ? null : { x: event.clientX, y: event.clientY };
    };
    const onLeave = () => {
        pointer = null;
    };
    window.addEventListener("pointermove", onMove, { passive: true });
    document.documentElement.addEventListener("pointerleave", onLeave);

    let push = 0;
    let velocity = 0;
    let pushY = 0;
    /** Which side of the beam the pointer is on: -1 left, 1 right, 0 not known yet. */
    let side = 0;
    let lastSec = 0;

    /** Where the beam wants to be, given the pointer. */
    const aim = (): number => {
        if (!pointer) {
            side = 0;
            return 0;
        }
        const rect = canvas.getBoundingClientRect();
        const artPerScreen = region.w / rect.width;
        const away = region.x + (pointer.x - rect.left) * artPerScreen - BEAM_X;
        const y = region.y + (pointer.y - rect.top) * artPerScreen;
        if (y > ROOT_Y || y < TIP_Y) {
            side = Math.sign(away);
            return 0;
        }
        const touch = Math.max(TOUCH_PX, TOUCH_SCREEN_PX * artPerScreen);
        const cameFrom = side || Math.sign(away) || 1;
        const past = -away * cameFrom;
        if (past > touch) velocity -= cameFrom * PLUCK;
        side = past > touch * (SLIP - 1) ? -cameFrom : cameFrom;
        // Follow the pointer's height at once while the beam rests, and smoothly while it is bent.
        pushY += (y - pushY) * (Math.abs(push) < 1 ? 1 : 0.35);
        // Keeps the beam a touch away from the pointer, easing in before they meet.
        const softness = touch * 0.28;
        const distance = softness * Math.log1p(Math.exp((touch - away * side) / softness));
        // Near its root the beam only moves part of the way, so there it takes a harder push.
        const t = Math.max(0, Math.min(1, (pushY - FREE_Y) / (ROOT_Y - FREE_Y)));
        const free = 1 - t * t * (3 - 2 * t);
        return (-side * distance) / Math.max(0.6, free);
    };

    return {
        frame: (timeSec, set) => {
            const target = aim();
            for (let left = timeSec - lastSec; left > 0; left -= STEP_S) {
                const dt = Math.min(left, STEP_S);
                velocity += ((target - push) * STIFFNESS - velocity * DAMPING) * dt;
                push += velocity * dt;
            }
            lastSec = timeSec;
            set("time", timeSec);
            set("push", push);
            set("pushY", pushY);
        },
        dispose: () => {
            window.removeEventListener("pointermove", onMove);
            document.documentElement.removeEventListener("pointerleave", onLeave);
        },
    };
};

/**
 * The beam above the Teams Gateway spire: pulses climb it, and the pointer pushes it aside. It is drawn here and not in
 * world-ground.webp, where it would take the sky along when it bends. New ground art should end its beam at the tips
 * of the prongs too.
 */
export default function SpireBeam() {
    return (
        <GroundShader
            id="beam"
            region={REGION}
            fragment={FRAGMENT}
            textures={TEXTURES}
            setup={yieldToPointer}
        />
    );
}
