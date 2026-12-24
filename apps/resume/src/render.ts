import { NodeCompiler, type NodeError } from "@myriaddreamin/typst-ts-node-compiler";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const packageDir = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const repoRoot = resolve(packageDir, "../..");

/** Also the public URL path on the website, so a saved copy keeps a name recruiters can tell apart. */
export const RESUME_FILE_NAME = "eric-yeh-resume.pdf";

export interface Resume {
    pdf: Buffer;
    pageCount: number;
    /** Distance from the top of page 1 to the end of its last entry, in mm. */
    firstPageFilledMm: number;
}

/** Compiles resume.typ against packages/content. Warnings fail too: a missing font is only a warning in Typst. */
export function renderResume(): Resume {
    const compiler = NodeCompiler.create({
        workspace: repoRoot,
        fontArgs: [{ fontPaths: [resolve(packageDir, "fonts")] }],
    });
    const assertClean = (problem: NodeError | null) => {
        if (problem)
            throw new Error(
                `resume.typ: ${JSON.stringify(compiler.fetchDiagnostics(problem), null, 2)}`,
            );
    };

    const compiled = compiler.compile({ mainFilePath: resolve(packageDir, "resume.typ") });
    assertClean(compiled.takeError());
    assertClean(compiled.takeWarnings());
    const document = compiled.result;
    if (!document) throw new Error("resume.typ compiled to nothing");

    const entryEnds = compiler.query(document, { selector: "<entry-end>", field: "value" }) as {
        page: number;
        mm: number;
    }[];
    const firstPageFilledMm = Math.max(
        ...entryEnds.filter((end) => end.page === 1).map((end) => end.mm),
    );

    // PDF/UA is the accessibility standard; it also rejects characters that no font can draw, which Typst would otherwise print as boxes.
    return {
        pdf: compiler.pdf(document, { pdfStandard: "ua-1" }),
        pageCount: document.numOfPages,
        firstPageFilledMm,
    };
}
