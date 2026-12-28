import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { instructions } from "@vite-pwa/assets-generator/api/instructions";
import type { Plugin } from "vite-plus";

const FILE_NAME = "favicon.png";
const source = fileURLToPath(new URL("./public/favicon.svg", import.meta.url));

/** Draws the PNG favicon from the SVG one. Google Search asks for a multiple of 48 pixels. */
async function drawFavicon(): Promise<Buffer> {
    const { transparent } = await instructions({
        imageResolver: () => readFile(source),
        imageName: "favicon.svg",
        preset: {
            transparent: { sizes: [192], padding: 0 },
            maskable: { sizes: [] },
            apple: { sizes: [] },
            assetName: () => FILE_NAME,
        },
        htmlLinks: { xhtml: false, includeId: false },
        basePath: "/",
        resolveSvgName: (name) => name,
    });
    const [icon] = Object.values(transparent);
    if (!icon) throw new Error("no favicon was made");
    return icon.buffer();
}

/** Publishes favicon.png, made from favicon.svg, so the repository holds only the SVG. */
export function faviconPng(): Plugin {
    return {
        name: "favicon-png",
        // The Worker builds in its own environment; only the client build is served as static files.
        applyToEnvironment: (environment) => environment.name === "client",
        configureServer(server) {
            server.middlewares.use(`/${FILE_NAME}`, (_request, response, next) => {
                drawFavicon().then((png) => {
                    response.setHeader("Content-Type", "image/png");
                    response.end(png);
                }, next);
            });
        },
        async generateBundle() {
            this.emitFile({ type: "asset", fileName: FILE_NAME, source: await drawFavicon() });
        },
    };
}
