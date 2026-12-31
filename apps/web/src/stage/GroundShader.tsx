import { useEffect, useRef } from "react";
import { runEffectLoop, visibleStage } from "./effect-loop.ts";

/** Reference pixel grid for regions (world-ground.avif may be larger and is scaled automatically). */
const GROUND_W = 3840;
const GROUND_H = 2160;

export interface GroundRegion {
    x: number;
    y: number;
    w: number;
    h: number;
}

export interface ShaderTexture {
    /** Name of the sampler in the fragment shader. */
    name: string;
    load: (region: GroundRegion) => Promise<ImageBitmap>;
    repeat?: boolean;
}

/** Sets a float or vector uniform, or an array of them from one flat list. */
type SetUniform = (name: string, ...values: number[]) => void;

/** Runs once per canvas; `frame` sets this frame's uniforms and `dispose` undoes what the setup did. */
export type ShaderSetup = (
    canvas: HTMLCanvasElement,
    region: GroundRegion,
) => { frame: (timeSec: number, set: SetUniform) => void; dispose?: () => void };

const VERTEX = `
attribute vec2 corner;
varying vec2 uv;
void main() {
    uv = vec2(corner.x, 1.0 - corner.y);
    gl_Position = vec4(corner * 2.0 - 1.0, 0.0, 1.0);
}`;

function createProgram(gl: WebGLRenderingContext, fragment: string): WebGLProgram | null {
    const program = gl.createProgram();
    for (const [type, source] of [
        [gl.VERTEX_SHADER, VERTEX],
        [gl.FRAGMENT_SHADER, fragment],
    ] as const) {
        const shader = gl.createShader(type);
        if (!shader) return null;
        gl.shaderSource(shader, source);
        gl.compileShader(shader);
        gl.attachShader(program, shader);
    }
    gl.linkProgram(program);
    if (gl.getProgramParameter(program, gl.LINK_STATUS)) return program;
    // A lost context also ends up here, and then the still painting underneath is enough.
    if (!gl.isContextLost()) console.error(gl.getProgramInfoLog(program));
    return null;
}

const decodedImages = new Map<string, Promise<HTMLImageElement>>();

export function loadImage(src: string): Promise<HTMLImageElement> {
    const cached = decodedImages.get(src);
    if (cached) return cached;
    const promise = (async () => {
        const image = new Image();
        image.src = src;
        await image.decode();
        return image;
    })();
    promise.catch(() => decodedImages.delete(src));
    decodedImages.set(src, promise);
    return promise;
}

/** Cuts a region out of a picture that covers the whole ground, scaling automatically to its pixel dimensions. */
export async function loadGroundCrop(
    src: string,
    { x, y, w, h }: GroundRegion,
): Promise<ImageBitmap> {
    const image = await loadImage(src);
    const sx = image.naturalWidth / GROUND_W;
    const sy = image.naturalHeight / GROUND_H;
    return createImageBitmap(
        image,
        Math.round(x * sx),
        Math.round(y * sy),
        Math.round(w * sx),
        Math.round(h * sy),
        {
            // Keeps the file's own numbers, for maps as well as for colours that have to match the painting.
            premultiplyAlpha: "none",
            colorSpaceConversion: "none",
        },
    );
}

/** Uploads everything once and returns the per-frame draw and context handle, or null when WebGL can't run it. */
function createDraw(
    canvas: HTMLCanvasElement,
    region: GroundRegion,
    fragment: string,
    textures: readonly { name: string; image: ImageBitmap; repeat?: boolean }[],
): { draw: (frame: (set: SetUniform) => void) => void; gl: WebGLRenderingContext } | null {
    const gl = canvas.getContext("webgl", { antialias: false, depth: false });
    if (!gl) return null;
    const program = createProgram(gl, fragment);
    if (!program) return null;
    gl.useProgram(program);

    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
    const corner = gl.getAttribLocation(program, "corner");
    gl.enableVertexAttribArray(corner);
    gl.vertexAttribPointer(corner, 2, gl.FLOAT, false, 0, 0);

    for (const [unit, { name, image, repeat }] of textures.entries()) {
        const wrap = repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE;
        gl.activeTexture(gl.TEXTURE0 + unit);
        gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
        gl.uniform1i(gl.getUniformLocation(program, name), unit);
    }
    gl.uniform2f(gl.getUniformLocation(program, "size"), region.w, region.h);
    gl.enable(gl.SCISSOR_TEST);

    const setters = new Map<string, (values: number[]) => void>();
    for (let i = 0; i < gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS); i += 1) {
        const uniform = gl.getActiveUniform(program, i);
        if (!uniform) continue;
        const location = gl.getUniformLocation(program, uniform.name);
        const setter = {
            [gl.FLOAT]: (values: number[]) => gl.uniform1fv(location, values),
            [gl.FLOAT_VEC2]: (values: number[]) => gl.uniform2fv(location, values),
            [gl.FLOAT_VEC3]: (values: number[]) => gl.uniform3fv(location, values),
            [gl.FLOAT_VEC4]: (values: number[]) => gl.uniform4fv(location, values),
        }[uniform.type];
        // Arrays are listed as `name[0]`.
        if (setter) setters.set(uniform.name.replace("[0]", ""), setter);
    }
    const set: SetUniform = (name, ...values) => setters.get(name)?.(values);

    return {
        gl,
        draw: (frame) => {
            // Only the part that can be seen: up close, most of a region is off screen.
            const rect = canvas.getBoundingClientRect();
            const seen = visibleStage(canvas);
            // Two scales, because the cover stretches its canvas to the shape of the window.
            const scale = canvas.width / rect.width;
            const scaleY = canvas.height / rect.height;
            const left = Math.max(0, Math.floor((seen.left - rect.left) * scale));
            const right = Math.min(canvas.width, Math.ceil((seen.right - rect.left) * scale));
            const top = Math.max(0, Math.floor((seen.top - rect.top) * scaleY));
            const bottom = Math.min(canvas.height, Math.ceil((seen.bottom - rect.top) * scaleY));
            gl.scissor(left, canvas.height - bottom, right - left, bottom - top);
            frame(set);
            gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        },
    };
}

/**
 * Lays a fragment shader over one region of world-ground.avif. The shader gets `uv` (0..1, y down), `size` (region
 * pixels), and whatever `textures` and `setup` add, and outputs premultiplied colour. Where it outputs nothing, or
 * where WebGL is missing, the still painting shows. Every prop has to keep its identity.
 */
export default function GroundShader({
    id,
    region,
    resolution = 1,
    fragment,
    textures,
    setup,
}: {
    id: string;
    region: GroundRegion;
    /** Pixels of the canvas for each pixel of the region. */
    resolution?: number;
    fragment: string;
    textures: readonly ShaderTexture[];
    setup: ShaderSetup;
}) {
    const canvasRef = useRef<HTMLCanvasElement>(null);

    useEffect(() => {
        const canvas = canvasRef.current;
        if (!canvas) return;
        const { frame, dispose } = setup(canvas, region);
        let stop = () => {};
        let gl: WebGLRenderingContext | null = null;
        let cancelled = false;

        const start = async () => {
            const loaded = await Promise.all(
                textures.map(async ({ name, load, repeat }) => ({
                    name,
                    repeat,
                    image: await load(region),
                })),
            );
            const built = cancelled ? null : createDraw(canvas, region, fragment, loaded);
            for (const { image } of loaded) image.close();
            if (built) {
                gl = built.gl;
                stop = runEffectLoop(canvas, (timeSec) => built.draw((set) => frame(timeSec, set)));
            }
        };
        const run = () => {
            start().catch((error: unknown) => console.error(`${id} stays still:`, error));
        };
        const onLost = (event: Event) => {
            // Without this the browser never hands the context back.
            event.preventDefault();
            stop();
        };
        run();
        canvas.addEventListener("webglcontextlost", onLost);
        canvas.addEventListener("webglcontextrestored", run);
        return () => {
            cancelled = true;
            stop();
            dispose?.();
            canvas.removeEventListener("webglcontextlost", onLost);
            canvas.removeEventListener("webglcontextrestored", run);
            // Browsers allow only a few contexts, and phones very few, so give it back at once when the page is left. Not
            // when the effect only runs again, as after a hot reload: the canvas would get the same, lost context back.
            if (gl && !canvas.isConnected) gl.getExtension("WEBGL_lose_context")?.loseContext();
        };
    }, [id, region, fragment, textures, setup]);

    return (
        <canvas
            ref={canvasRef}
            width={region.w * resolution}
            height={region.h * resolution}
            data-scene={id}
            className="absolute"
            style={{
                left: `${(region.x / GROUND_W) * 100}%`,
                top: `${(region.y / GROUND_H) * 100}%`,
                width: `${(region.w / GROUND_W) * 100}%`,
                height: `${(region.h / GROUND_H) * 100}%`,
            }}
        />
    );
}
