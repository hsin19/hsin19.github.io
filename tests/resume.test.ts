import { readdirSync } from "node:fs";
import { basename, dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vite-plus/test";
import { renderResume } from "../apps/resume/src/render.ts";

const fontsDir = resolve(dirname(fileURLToPath(import.meta.url)), "../apps/resume/fonts");

describe("PDF resume", () => {
    const { pdf, pageCount, firstPageFilledMm } = renderResume();

    it("fits on two pages", () => {
        expect(
            pageCount,
            'Trim highlights in packages/content/data, or set "resume": false on the least relevant entry.',
        ).toBeLessThanOrEqual(2);
    });

    it("fills the first page", () => {
        expect(
            firstPageFilledMm,
            "An entry just missed the first page and left a gap there. Shorten a bullet above it whose last line holds only a word or two.",
        ).toBeGreaterThan(265);
    });

    it("sets every character in a bundled font", () => {
        const bundled = readdirSync(fontsDir)
            .filter((file) => file.endsWith(".ttf"))
            .map((file) => basename(file, ".ttf").replace(/-subset$/, ""));
        const embedded = [
            ...pdf.toString("latin1").matchAll(/\/FontName \/[A-Z]{6}\+([\w-]+)/g),
        ].map((match) => match[1]);

        expect(embedded).toContain("InstrumentSans-Regular");
        expect(
            embedded.filter((font) => !bundled.includes(font!)),
            "Typst fell back to another font for a character the bundled fonts lack. Reword it, or add it to the Noto Sans TC subset (see apps/resume/README.md).",
        ).toEqual([]);
    });
});
