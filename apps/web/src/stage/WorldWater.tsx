import worldGroundImg from "../assets/world-ground.avif";
import waterMapImg from "../assets/world-water-map.webp";
import GroundShader, {
    type GroundRegion,
    loadGroundCrop,
    type ShaderSetup,
    type ShaderTexture,
} from "./GroundShader.tsx";

const NOISE_SIZE = 256;

// Moves the painted water itself along the flow map, so brush strokes stay and nothing is drawn on the banks.
const FRAGMENT = `
precision highp float;
varying vec2 uv;
uniform sampler2D art;
uniform sampler2D waterMap; // r: how much water, gb: flow direction and speed
uniform sampler2D noise;
uniform vec2 size;
uniform float time;
uniform vec3 foam;

// Weighted by the water mask so a bank next to the water never gets pulled into it.
vec4 paint(vec2 p) {
    vec2 q = p / size;
    float w = texture2D(waterMap, q).r;
    return vec4(texture2D(art, q).rgb * w, w);
}

// Noise smeared along the flow: reads as brush strokes instead of dots.
float strokes(vec2 p, vec2 dir, float stretch) {
    float sum = 0.0;
    for (int i = -4; i <= 4; i++) {
        sum += texture2D(noise, (p + dir * float(i) * stretch) / 256.0).r;
    }
    return sum / 9.0;
}

void main() {
    vec2 p = uv * size;
    vec3 map = texture2D(waterMap, uv).rgb;
    if (map.r < 0.01) {
        gl_FragColor = vec4(0.0);
        return;
    }
    vec2 flow = (map.gb * 255.0 - 128.0) / 127.0;
    float speed = length(flow);
    vec2 dir = speed > 0.02 ? flow / speed : vec2(1.0, 0.0);
    float moving = smoothstep(0.03, 0.3, speed);
    float falling = smoothstep(0.65, 0.95, speed);

    // Two copies drift along the flow and take turns fading out, which hides each one's jump back to the start.
    // The rate has to be the same everywhere: neighbours at different rates tear apart as time adds up.
    // Very wide noise only: anything finer combs the brush strokes.
    float drift = texture2D(noise, p / 9000.0).g * 2.0;
    float phase = time * 0.55 + drift;
    float a = fract(phase);
    float b = fract(phase + 0.5);
    float mixB = abs(2.0 * a - 1.0);
    float travel = speed * mix(46.0, 150.0, falling);
    vec2 offA = dir * travel * (a - 0.5);
    vec2 offB = dir * travel * (b - 0.5);

    vec2 swell = vec2(
        sin(p.y * 0.052 + time * 1.1 + drift * 9.0) + 0.6 * sin(p.y * 0.117 - time * 1.6),
        0.7 * sin(p.x * 0.031 + time * 0.9 + drift * 7.0)
    ) * mix(2.6, 0.8, moving);

    // The unmoved paint counts a little, for where both copies come from outside the water.
    vec4 sum = paint(p + swell - offA) * (1.0 - mixB) + paint(p + swell - offB) * mixB + paint(p) * 0.05;
    vec3 color = sum.rgb / sum.a;

    float stretch = mix(5.0, 11.0, falling);
    float s = mix(
        strokes(p - offA * 1.6, dir, stretch),
        strokes(p - offB * 1.6 + 71.0, dir, stretch),
        mixB
    );
    float bright = smoothstep(0.55, 0.68, s) * moving;
    float dark = (1.0 - smoothstep(0.34, 0.46, s)) * moving;
    color = mix(color, foam, bright * mix(0.34, 0.62, falling));
    color *= 1.0 - dark * mix(0.1, 0.2, falling);

    // Sun glints on calm water: where two slow, wide ripples line up, in patches that wander.
    float g1 = texture2D(noise, vec2(p.x * 0.8 + time * 7.0, p.y * 3.6 - time * 4.0) / 256.0).r;
    float g2 = texture2D(noise, vec2(p.x * 0.6 - time * 9.0, p.y * 3.0 + time * 3.0) / 256.0).g;
    float patches = texture2D(noise, (p * vec2(0.13, 0.3) + time * 1.5) / 256.0).r;
    float glint = smoothstep(0.38, 0.5, g1 * g2) * smoothstep(0.42, 0.66, patches) * (1.0 - moving);
    color = mix(color, foam, glint * 0.42);

    float alpha = smoothstep(0.0, 0.8, map.r);
    gl_FragColor = vec4(color * alpha, alpha);
}`;

let noisePicture: ImageData | null = null;

/** Two independent smooth noise fields (red, green) that repeat without a seam. */
function createNoise(): Promise<ImageBitmap> {
    if (!noisePicture) {
        const picture = new ImageData(NOISE_SIZE, NOISE_SIZE);
        const { data } = picture;
        const channels = [0, 1].map(() => {
            const octaves = [12, 24].map((cells) => ({
                cells,
                values: Float32Array.from({ length: cells * cells }, () => Math.random()),
            }));
            return (x: number, y: number) => {
                let sum = 0;
                let weight = 0;
                for (const [i, { cells, values }] of octaves.entries()) {
                    const fx = (x / NOISE_SIZE) * cells;
                    const fy = (y / NOISE_SIZE) * cells;
                    const x0 = Math.floor(fx);
                    const y0 = Math.floor(fy);
                    const tx = fx - x0;
                    const ty = fy - y0;
                    const at = (cx: number, cy: number) =>
                        values[(cy % cells) * cells + (cx % cells)] ?? 0;
                    const sx = tx * tx * (3 - 2 * tx);
                    const sy = ty * ty * (3 - 2 * ty);
                    const top = at(x0, y0) + (at(x0 + 1, y0) - at(x0, y0)) * sx;
                    const bottom = at(x0, y0 + 1) + (at(x0 + 1, y0 + 1) - at(x0, y0 + 1)) * sx;
                    const amplitude = 1 / (i + 1);
                    sum += (top + (bottom - top) * sy) * amplitude;
                    weight += amplitude;
                }
                return sum / weight;
            };
        });
        for (let y = 0; y < NOISE_SIZE; y += 1) {
            for (let x = 0; x < NOISE_SIZE; x += 1) {
                const at = (y * NOISE_SIZE + x) * 4;
                for (const [i, sample] of channels.entries()) data[at + i] = sample(x, y) * 255;
                data[at + 3] = 255;
            }
        }
        noisePicture = picture;
    }
    return createImageBitmap(noisePicture);
}

const TEXTURES: readonly ShaderTexture[] = [
    { name: "art", load: (region) => loadGroundCrop(worldGroundImg, region) },
    // Covers the same picture as the ground art at half the size.
    { name: "waterMap", load: (region) => loadGroundCrop(waterMapImg, region, 0.5) },
    { name: "noise", load: createNoise, repeat: true },
];

const flow =
    (...foam: [number, number, number]): ShaderSetup =>
    () => ({
        frame: (timeSec, set) => {
            set("time", timeSec);
            set("foam", ...foam);
        },
    });

const WATERS: readonly { id: string; region: GroundRegion; setup: ShaderSetup }[] = [
    {
        id: "water-harbor",
        region: { x: 360, y: 1646, w: 1040, h: 514 },
        setup: flow(0.93, 1, 1),
    },
    {
        id: "water-falls",
        region: { x: 1520, y: 1360, w: 1120, h: 800 },
        setup: flow(0.95, 0.99, 1),
    },
    // The open sea down to the bridge, whose arches show the harbor. Ends where that starts, so that the two never overlap.
    {
        id: "water-sea",
        region: { x: 0, y: 1030, w: 880, h: 616 },
        setup: flow(0.97, 0.99, 1),
    },
];

/**
 * Makes the water painted into world-ground.avif flow. world-water-map.webp marks where that water is and which way
 * it runs, so it has to be redrawn whenever the rivers, falls or harbor in the ground art move.
 */
export default function WorldWater() {
    return WATERS.map((water) => (
        <GroundShader key={water.id} {...water} fragment={FRAGMENT} textures={TEXTURES} />
    ));
}
