import {
    mkdirSync,
    writeFileSync,
} from "node:fs";
import {
    dirname,
    resolve,
} from "node:path";
import { fileURLToPath } from "node:url";
import {
    renderResume,
    RESUME_FILE_NAME,
} from "./render.ts";

const outFile = resolve(dirname(fileURLToPath(import.meta.url)), "../dist", RESUME_FILE_NAME);

const { pdf, pageCount } = renderResume();
mkdirSync(dirname(outFile), { recursive: true });
writeFileSync(outFile, pdf);
console.log(`[resume] ${outFile} (${pageCount} pages, ${Math.round(pdf.length / 1024)} kB)`);
