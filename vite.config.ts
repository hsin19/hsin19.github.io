import { defineConfig } from "vite-plus";
import { USE_MOTION_MESSAGE } from "./lint-rules.ts";

const manualMemo = "React Compiler memoizes automatically; remove";
const storageAccess =
    "Go through apps/web/src/contracts/admin.ts and apps/web/src/services/ instead of touching localStorage directly.";

const noManualMemoImport = {
    name: "react",
    importNames: ["useMemo", "useCallback", "memo"],
    message: `${manualMemo} manual useMemo, useCallback, and memo.`,
};
const noManualMemoProperty = ["useMemo", "useCallback", "memo"].map((property) => ({
    object: "React",
    property,
    message: `${manualMemo} React.${property}.`,
}));
const noModuleMocks = ["mock", "doMock"].map((property) => ({
    object: "vi",
    property,
    message:
        "Test through the real modules: pass a fake at the edge (see createApp({ fetchImpl }) in tests/worker-api.test.ts) or cover it in e2e/.",
}));

// Formatting, linting, tests, and the pre-commit hook for the whole workspace. The site itself builds from apps/web/vite.config.ts.
export default defineConfig({
    test: {
        environment: "node",
        include: ["tests/**/*.test.ts"],
    },
    fmt: {
        tabWidth: 4,
        overrides: [
            { files: ["*.json", "*.jsonc"], options: { tabWidth: 2 } },
            { files: ["*.yml", "*.yaml"], options: { tabWidth: 2, singleQuote: true } },
        ],
        ignorePatterns: ["e2e/playwright-report/**", "e2e/test-results/**"],
    },
    lint: {
        plugins: ["react", "typescript", "oxc", "unicorn"],
        // typeCheck reports type errors too, so there is no separate tsc step.
        options: { typeAware: true, typeCheck: true, denyWarnings: true },
        ignorePatterns: ["**/dist/**", "e2e/playwright-report/**", "e2e/test-results/**"],
        jsPlugins: [
            { name: "vite-plus", specifier: "vite-plus/oxlint-plugin" },
            { name: "site", specifier: "./lint-rules.ts" },
        ],
        categories: { correctness: "error" },
        rules: {
            "vite-plus/prefer-vite-plus-imports": "error",
            "react/rules-of-hooks": "error",
            "no-restricted-imports": [
                "error",
                {
                    paths: [
                        noManualMemoImport,
                        {
                            name: "lenis",
                            message:
                                "Keep Lenis scoped to apps/web/src/pages/HomePage.tsx so smooth scrolling stays disabled on /admin.",
                        },
                    ],
                },
            ],
            "no-restricted-properties": [
                "error",
                ...noManualMemoProperty,
                ...noModuleMocks,
                { object: "window", property: "localStorage", message: storageAccess },
                { object: "globalThis", property: "localStorage", message: storageAccess },
            ],
            "no-restricted-globals": [
                "error",
                { name: "localStorage", message: storageAccess },
                // GSAP's types declare these globally, so using them without an import would pass the type check.
                { name: "gsap", message: USE_MOTION_MESSAGE },
                { name: "ScrollTrigger", message: USE_MOTION_MESSAGE },
            ],
            "react/forbid-elements": [
                "error",
                {
                    forbid: ["canvas", "Canvas"].map((element) => ({
                        element,
                        message:
                            "Ambient visuals live in apps/web/src/stage/, so a WebGL or WebGPU scene can replace the backdrop without touching the page.",
                    })),
                },
            ],
            "site/no-raw-gsap": "error",
            "site/no-forced-smooth-scroll": "error",
        },
        overrides: [
            {
                files: ["apps/web/src/services/**", "e2e/**"],
                rules: {
                    "no-restricted-globals": "off",
                    "no-restricted-properties": ["error", ...noManualMemoProperty],
                },
            },
            {
                files: ["apps/web/src/pages/HomePage.tsx"],
                rules: {
                    "no-restricted-imports": ["error", { paths: [noManualMemoImport] }],
                },
            },
            {
                // useMotion() itself, and the loop that keeps Lenis and ScrollTrigger in step.
                files: ["apps/web/src/lib/use-motion.ts", "apps/web/src/pages/HomePage.tsx"],
                rules: { "site/no-raw-gsap": ["error", "exempt"] },
            },
            {
                files: ["apps/web/src/stage/**"],
                rules: { "react/forbid-elements": "off" },
            },
            {
                files: ["apps/web/src/**"],
                rules: { "site/no-hardcoded-copy": "error" },
            },
            {
                // Messages of the private admin tool describe its own state; they are not site copy.
                files: [
                    "apps/web/src/components/admin/**",
                    "apps/web/src/pages/AdminPage.tsx",
                    "apps/web/src/services/**",
                ],
                rules: { "site/no-hardcoded-copy": "off" },
            },
        ],
    },
    staged: {
        "*": "vp check --fix",
    },
});
