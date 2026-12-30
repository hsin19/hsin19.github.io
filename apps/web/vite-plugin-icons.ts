import { instructions } from "@vite-pwa/assets-generator/api/instructions";
import type { Plugin } from "vite-plus";
import { CREST_OUTLINE } from "./src/crest.ts";

/** On white, because Safari paints its tabs in the blue of the cover, and other browsers have light or dark ones. */
const TAB_ICON = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128">
<rect width="128" height="128" rx="28" fill="#fff"/>
<path fill="#1c65a6" fill-rule="evenodd" transform="translate(10.6 9.5) scale(.294)" d="${CREST_OUTLINE}"/>
</svg>`;

/** iOS cuts the corners itself and turns see-through parts black, so this fills the whole square. */
const HOME_SCREEN_ICON = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128">
<radialGradient id="night" cx="48%" cy="44%" r="65%"><stop stop-color="#16334b"/><stop offset="1" stop-color="#0c1c2a"/></radialGradient>
<rect width="128" height="128" fill="url(#night)"/>
<path fill="#fff" fill-rule="evenodd" transform="translate(19.9 19.1) scale(.2428)" d="${CREST_OUTLINE}"/>
</svg>`;

/** The icons index.html names. None of them is a file in the repository. */
const ICONS = [
    { name: "favicon.svg", mimeType: "image/svg+xml", draw: () => Promise.resolve(TAB_ICON) },
    // Google Search asks for a multiple of 48 pixels.
    {
        name: "favicon.png",
        mimeType: "image/png",
        draw: () => drawPng(TAB_ICON, "transparent", 192),
    },
    {
        name: "apple-touch-icon.png",
        mimeType: "image/png",
        draw: () => drawPng(HOME_SCREEN_ICON, "apple", 180),
    },
];

async function drawPng(svg: string, type: "transparent" | "apple", size: number): Promise<Buffer> {
    const none = { sizes: [] };
    const made = await instructions({
        imageResolver: () => Buffer.from(svg),
        imageName: "icon.svg",
        // Without the padding the generator adds by default: the pictures have their own margins.
        preset: {
            transparent: none,
            maskable: none,
            apple: none,
            [type]: { sizes: [size], padding: 0 },
        },
        htmlLinks: { xhtml: false, includeId: false },
        basePath: "/",
        resolveSvgName: (name) => name,
    });
    const [icon] = Object.values(made[type]);
    if (!icon) throw new Error(`no ${type} icon was made`);
    return icon.buffer();
}

/** Serves the icons while developing, and writes them into the build. */
export function icons(): Plugin {
    return {
        name: "icons",
        // The Worker builds in its own environment; only the client build is served as static files.
        applyToEnvironment: (environment) => environment.name === "client",
        configureServer(server) {
            for (const { name, mimeType, draw } of ICONS) {
                server.middlewares.use(`/${name}`, (_request, response, next) => {
                    draw().then((icon) => {
                        response.setHeader("Content-Type", mimeType);
                        response.end(icon);
                    }, next);
                });
            }
        },
        async generateBundle() {
            for (const { name, draw } of ICONS) {
                this.emitFile({ type: "asset", fileName: name, source: await draw() });
            }
        },
    };
}
