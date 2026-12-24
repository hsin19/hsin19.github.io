import { defineConfig } from "vite-plus";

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
        jsPlugins: [{ name: "vite-plus", specifier: "vite-plus/oxlint-plugin" }],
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
                { object: "window", property: "localStorage", message: storageAccess },
                { object: "globalThis", property: "localStorage", message: storageAccess },
            ],
            "no-restricted-globals": ["error", { name: "localStorage", message: storageAccess }],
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
        ],
    },
    staged: {
        "*": "vp check --fix",
    },
});
