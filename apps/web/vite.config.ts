import { cloudflare } from "@cloudflare/vite-plugin";
import babel from "@rolldown/plugin-babel";
import tailwindcss from "@tailwindcss/vite";
import react, { reactCompilerPreset } from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { resumePdf } from "./vite-plugin-resume.ts";

export default defineConfig(({ command, isPreview }) => ({
    plugins: [
        tailwindcss(),
        react(),
        babel({
            presets: [reactCompilerPreset()],
        }),
        resumePdf(),
        // Runs the Cloudflare Worker (with ASSETS binding) inside Vite dev/preview/build on one origin.
        cloudflare({
            // Sign in automatically under `pnpm dev`, so the admin page opens without a .dev.vars file.
            // Builds never get this var, and the Worker honors it only for localhost requests.
            config: command === "serve" && !isPreview ? { vars: { DEV_AUTH_BYPASS: "true" } } : undefined,
        }),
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
}));
