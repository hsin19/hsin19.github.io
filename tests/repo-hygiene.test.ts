import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vite-plus/test";

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");

// Only the owner's native name and seal glyph are intentionally non-English.
const ALLOWED_HAN_TOKENS = new Map<string, RegExp>([
    ["apps/web/index.html", /葉信賢/g],
    ["packages/content/data/profile.json", /葉信賢/g],
    ["apps/web/src/components/SealMark.tsx", /葉/g],
    // This test file names the allowlisted glyphs above.
    ["tests/repo-hygiene.test.ts", /葉信賢|葉/g],
]);

const TEXT_FILE_PATTERN = /\.(ts|tsx|js|jsx|mjs|cjs|json|jsonc|md|yml|yaml|html|css|svg)$/;

function listRepoFiles(): string[] {
    const out = execFileSync(
        "git",
        ["ls-files", "--cached", "--others", "--exclude-standard", "-z"],
        {
            cwd: repoRoot,
            encoding: "utf8",
        },
    );
    return out.split("\0").filter(Boolean);
}

describe("repository hygiene", () => {
    it("keeps code, comments, docs, and content in English (except the owner's native name and seal)", () => {
        const violations: string[] = [];

        for (const relPath of listRepoFiles()) {
            if (relPath === "pnpm-lock.yaml" || !TEXT_FILE_PATTERN.test(relPath)) continue;
            const fullPath = resolve(repoRoot, relPath);
            if (!existsSync(fullPath)) continue;
            const content = readFileSync(fullPath, "utf8");
            const allow = ALLOWED_HAN_TOKENS.get(relPath);
            const stripped = allow ? content.replace(allow, "") : content;

            for (const [index, line] of stripped.split("\n").entries()) {
                if (/\p{Script=Han}/u.test(line)) {
                    violations.push(`${relPath}:${index + 1}: ${line.trim()}`);
                }
            }
        }

        expect(
            violations,
            "Non-English (Han) text found in repository files. Keep code, comments, docs, and content in English.",
        ).toEqual([]);
    });

    it("keeps GitHub Pages redirect pointing to https://hsin19.com", () => {
        const html = readFileSync(resolve(repoRoot, "apps/pages-redirect/index.html"), "utf8");
        expect(html).toContain('rel="canonical" href="https://hsin19.com/"');
        expect(html).toContain('url=https://hsin19.com/"');
        expect(html).toContain('"https://hsin19.com"');
    });

    it("mirrors all core gate commands between package.json check and .github/workflows/check.yml", () => {
        const pkg = JSON.parse(readFileSync(resolve(repoRoot, "package.json"), "utf8")) as {
            scripts: Record<string, string>;
        };
        const checkScript = pkg.scripts.check ?? "";
        const workflow = readFileSync(resolve(repoRoot, ".github/workflows/check.yml"), "utf8");

        const checkPairs: [string, string][] = [
            ["pnpm run format", "pnpm run format:check"],
            ["pnpm run lint:fix", "pnpm run lint"],
            ["pnpm run validate", "pnpm run validate"],
            ["pnpm run test", "pnpm run test"],
            ["pnpm run build", "pnpm run build"],
            ["pnpm run deploy:dry", "pnpm run deploy:dry"],
            ["pnpm run test:e2e", "pnpm run test:e2e"],
        ];
        for (const [localCmd, ciCmd] of checkPairs) {
            expect(
                checkScript,
                `root package.json "check" script must run "${localCmd}"`,
            ).toContain(localCmd);
            expect(workflow, `.github/workflows/check.yml must run "${ciCmd}"`).toContain(ciCmd);
        }
    });
});
