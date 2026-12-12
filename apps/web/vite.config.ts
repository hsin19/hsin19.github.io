import babel from "@rolldown/plugin-babel";
import tailwindcss from "@tailwindcss/vite";
import react, { reactCompilerPreset } from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
    plugins: [
        tailwindcss(),
        react(),
        babel({
            presets: [reactCompilerPreset()],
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
    },
    preview: {
        port: 6477,
        strictPort: true,
    },
});
