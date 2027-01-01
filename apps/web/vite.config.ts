import { cloudflare } from "@cloudflare/vite-plugin";
import babel from "@rolldown/plugin-babel";
import tailwindcss from "@tailwindcss/vite";
import react, { reactCompilerPreset } from "@vitejs/plugin-react";
import { defineConfig, lazyPlugins } from "vite-plus";
import { homelabHtml } from "./vite-plugin-homelab-html.ts";
import { icons } from "./vite-plugin-icons.ts";
import { plainText } from "./vite-plugin-plain-text.ts";
import { resumePdf } from "./vite-plugin-resume.ts";

export default defineConfig({
    // Lazy, so `vp lint` and `vp fmt` read this file without starting the plugins.
    plugins: lazyPlugins(() => [
        tailwindcss(),
        react(),
        babel({
            presets: [reactCompilerPreset()],
        }),
        icons(),
        resumePdf(),
        plainText(),
        homelabHtml(),
        // Runs the Cloudflare Worker (with ASSETS binding) inside Vite dev/preview/build on one origin.
        cloudflare(),
    ]),
    // The Worker's source maps, uploaded on deploy. Unset, the plugin only emits them while observability is enabled.
    environments: {
        ssr: { build: { sourcemap: true } },
    },
    build: {
        rolldownOptions: {
            output: {
                codeSplitting: {
                    groups: [
                        {
                            name: "vendor-react",
                            test: /node_modules\/(react|react-dom|scheduler)\//,
                        },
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
