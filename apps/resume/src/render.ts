import {
    NodeCompiler,
    type NodeError,
} from "@myriaddreamin/typst-ts-node-compiler";
import {
    dirname,
    resolve,
} from "node:path";
import { fileURLToPath } from "node:url";

const packageDir = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const repoRoot = resolve(packageDir, "../..");

export interface Resume {
    pdf: Buffer;
    pageCount: number;
}

/** Compiles resume.typ against packages/content. Warnings fail too: a missing font is only a warning in Typst. */
export function renderResume(): Resume {
    const compiler = NodeCompiler.create({
        workspace: repoRoot,
        fontArgs: [{ fontPaths: [resolve(packageDir, "fonts")] }],
    });
    const assertClean = (problem: NodeError | null) => {
        if (problem) throw new Error(`resume.typ: ${JSON.stringify(compiler.fetchDiagnostics(problem), null, 2)}`);
    };

    const compiled = compiler.compile({ mainFilePath: resolve(packageDir, "resume.typ") });
    assertClean(compiled.takeError());
    assertClean(compiled.takeWarnings());
    const document = compiled.result;
    if (!document) throw new Error("resume.typ compiled to nothing");

    // PDF/UA is the accessibility standard; it also rejects characters that no font can draw, which Typst would otherwise print as boxes.
    return { pdf: compiler.pdf(document, { pdfStandard: "ua-1" }), pageCount: document.numOfPages };
}
