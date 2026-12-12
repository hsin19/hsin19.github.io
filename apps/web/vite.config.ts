import babel from "@rolldown/plugin-babel";
import tailwindcss from "@tailwindcss/vite";
import react, { reactCompilerPreset } from "@vitejs/plugin-react";
import { copyFileSync } from "node:fs";
import { resolve } from "node:path";
import { defineConfig } from "vite";
import type { Plugin } from "vite";

function spa404Fallback(): Plugin {
    let outDir = "dist";
    return {
        name: "spa-404-fallback",
        configResolved(config) {
            outDir = resolve(config.root, config.build.outDir);
        },
        closeBundle() {
            copyFileSync(resolve(outDir, "index.html"), resolve(outDir, "404.html"));
        },
    };
}

export default defineConfig({
    plugins: [
        tailwindcss(),
        react(),
        babel({
            presets: [reactCompilerPreset()],
        }),
        spa404Fallback(),
    ],
    build: {
        rolldownOptions: {
            output: {
                codeSplitting: {
                    groups: [
                        { name: "vendor-motion", test: /node_modules\/(gsap|@gsap|lenis)\// },
                        { name: "vendor-router", test: /node_modules\/@tanstack\// },
                    ],
                },
            },
        },
    },
    server: {
        port: 6476,
    },
});
