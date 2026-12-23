import { cloudflare } from "@cloudflare/vite-plugin";
import babel from "@rolldown/plugin-babel";
import tailwindcss from "@tailwindcss/vite";
import react, { reactCompilerPreset } from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { resumePdf } from "./vite-plugin-resume.ts";

export default defineConfig({
    plugins: [
        tailwindcss(),
        react(),
        babel({
            presets: [reactCompilerPreset()],
        }),
        resumePdf(),
        // Runs the Cloudflare Worker (with ASSETS binding) inside Vite dev/preview/build on one origin.
        cloudflare(),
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
        strictPort: true,
    },
    preview: {
        port: 6477,
        strictPort: true,
    },
});
