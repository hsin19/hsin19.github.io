import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { instructions } from "@vite-pwa/assets-generator/api/instructions";
import type { Plugin } from "vite-plus";

/** The PNG icons and the SVG each is drawn from. None of them is a file in the repository. */
const ICONS = [
    // Google Search asks for a multiple of 48 pixels.
    { name: "favicon.png", source: "./public/favicon.svg", type: "transparent", size: 192 },
    // iOS cuts the corners itself and turns see-through parts black, so its picture fills the whole square.
    { name: "apple-touch-icon.png", source: "./src/icon.svg", type: "apple", size: 180 },
] as const;

async function draw({ name, source, type, size }: (typeof ICONS)[number]): Promise<Buffer> {
    const none = { sizes: [] };
    const made = await instructions({
        imageResolver: () => readFile(fileURLToPath(new URL(source, import.meta.url))),
        imageName: source,
        // Without the padding the generator adds by default: the pictures have their own margins.
        preset: {
            transparent: none,
            maskable: none,
            apple: none,
            [type]: { sizes: [size], padding: 0 },
            assetName: () => name,
        },
        htmlLinks: { xhtml: false, includeId: false },
        basePath: "/",
        resolveSvgName: (svg) => svg,
    });
    const [icon] = Object.values(made[type]);
    if (!icon) throw new Error(`${name} was not made`);
    return icon.buffer();
}

/** Serves the PNG icons while developing, and writes them into the build. */
export function pngIcons(): Plugin {
    return {
        name: "png-icons",
        // The Worker builds in its own environment; only the client build is served as static files.
        applyToEnvironment: (environment) => environment.name === "client",
        configureServer(server) {
            for (const icon of ICONS) {
                server.middlewares.use(`/${icon.name}`, (_request, response, next) => {
                    draw(icon).then((png) => {
                        response.setHeader("Content-Type", "image/png");
                        response.end(png);
                    }, next);
                });
            }
        },
        async generateBundle() {
            for (const icon of ICONS) {
                this.emitFile({ type: "asset", fileName: icon.name, source: await draw(icon) });
            }
        },
    };
}
