import GroundShader, {
    type GroundRegion,
    type ShaderSetup,
    type ShaderTexture,
} from "./GroundShader.tsx";

/** The whole picture. Rays are soft, so a quarter of its pixels is plenty. */
const REGION: GroundRegion = { x: 0, y: 0, w: 3840, h: 2160 };
const RESOLUTION = 0.25;

/** The whole fan swings this far to either side, in radians, and back within SWEEP_S. */
const SWEEP = 0.07;
const SWEEP_S = 27;
/** Seconds from bright to bright, and how much of the light goes in between. */
const BREATH_S = 11;
const BREATH = 0.34;

const FRAGMENT = `
precision highp float;
varying vec2 uv;
uniform float time;
uniform float aspect;
uniform float strength;
uniform vec2 sway; // how far the camera has swayed

// Outside the picture, above its upper left corner. In picture heights.
const vec2 SUN = vec2(-0.02, -0.25);

float hash(float n) {
    return fract(sin(n * 127.1) * 43758.5453);
}

float noise(float x) {
    float f = fract(x);
    return mix(hash(floor(x)), hash(floor(x) + 1.0), f * f * (3.0 - 2.0 * f));
}

void main() {
    vec2 q = vec2(uv.x * aspect, uv.y) + sway - SUN;
    float far = length(q);
    // 0 is straight down, more is further right.
    float angle = atan(q.x, q.y);
    float fan = smoothstep(0.02, 0.3, angle) * (1.0 - smoothstep(0.95, 1.3, angle));
    float swung = angle + ${SWEEP} * sin(time * ${(6.28318 / SWEEP_S).toFixed(4)});

    // Two sets of rays that slide through each other, so gaps open and close.
    float broad = smoothstep(0.22, 0.86, noise(swung * 7.0 + time * 0.05));
    float narrow = smoothstep(0.25, 0.9, noise(swung * 17.0 - time * 0.08 + 50.0));
    float rays = broad * (0.65 + 0.35 * narrow) + 0.12 * narrow;
    // Some reach further down than others.
    float reach = 1.15 + 0.6 * noise(swung * 11.0 + 90.0);
    float breath = ${(1 - BREATH / 2).toFixed(2)} + ${(BREATH / 2).toFixed(2)} * sin(time * ${(6.28318 / BREATH_S).toFixed(4)});

    float light = rays * fan * (1.0 - smoothstep(0.2, reach, far)) * 0.56;
    light += exp(-far * 3.0) * 0.5;
    // A tall window is all sun and no sky, so there it shines less.
    light *= breath * strength * mix(0.65, 1.0, smoothstep(0.5, 1.4, aspect));
    // Hides the steps between so few shades.
    light += (hash(dot(gl_FragCoord.xy, vec2(0.0129, 0.0782)) + fract(time)) - 0.5) / 255.0;
    vec3 color = mix(vec3(1.0, 0.93, 0.79), vec3(0.84, 0.9, 0.97), smoothstep(0.25, 1.1, far));
    light = clamp(light, 0.0, 1.0);
    gl_FragColor = vec4(color * light, light);
}`;

const TEXTURES: readonly ShaderTexture[] = [];

const shine =
    (strength: number): ShaderSetup =>
    (canvas) => ({
        frame: (timeSec, set) => {
            const { width, height } = canvas.getBoundingClientRect();
            set("time", timeSec);
            set("aspect", width / height);
            set("strength", strength);
            // The pointer sways the whole rig the canvas is in, but the sun is too far away to move with it.
            const rig = canvas.closest(".parallax-back, .parallax-front");
            const { e: x, f: y } = new DOMMatrixReadOnly(
                rig ? getComputedStyle(rig).transform : "",
            );
            set("sway", x / height, y / height);
        },
    });

const COVER = shine(1);
const CONTINENT = shine(0.55);

/**
 * Sunlight from the upper left that sweeps slowly from side to side and breathes. None of it is in sky-backdrop.webp,
 * where still rays would show behind the moving ones.
 */
export default function SunRays({ over }: { over: "cover" | "continent" }) {
    return (
        <GroundShader
            id={`sun-${over}`}
            region={REGION}
            resolution={RESOLUTION}
            fragment={FRAGMENT}
            textures={TEXTURES}
            setup={over === "cover" ? COVER : CONTINENT}
        />
    );
}
