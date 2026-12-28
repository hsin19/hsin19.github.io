import babel from "@rolldown/plugin-babel";
import react, { reactCompilerPreset } from "@vitejs/plugin-react";
import { defineConfig } from "vite-plus";

// The whole app in happy-dom (src/app-tests). Compiled like the site, because the code relies on the React Compiler.
export default defineConfig({
    plugins: [react(), babel({ presets: [reactCompilerPreset()] })],
    test: {
        name: "app",
        include: ["src/app-tests/**/*.test.ts"],
        environment: "happy-dom",
        testTimeout: 20_000,
        environmentOptions: {
            happyDOM: {
                url: "http://localhost:6477/",
                // Nothing moves, as for a visitor who asked for that. What moves is covered in e2e/.
                settings: { device: { prefersReducedMotion: "reduce" } },
            },
        },
    },
});
