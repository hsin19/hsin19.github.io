import { renderResume, RESUME_FILE_NAME } from "@hsin19/resume";
import type { Plugin } from "vite-plus";

/** Publishes the PDF resume next to the site, rendered from the same content, so the two cannot drift apart. */
export function resumePdf(): Plugin {
    return {
        name: "resume-pdf",
        // The Worker builds in its own environment; only the client build is served as static files.
        applyToEnvironment: (environment) => environment.name === "client",
        configureServer(server) {
            server.middlewares.use(`/${RESUME_FILE_NAME}`, (_request, response) => {
                response.setHeader("Content-Type", "application/pdf");
                response.end(renderResume().pdf);
            });
        },
        generateBundle() {
            this.emitFile({
                type: "asset",
                fileName: RESUME_FILE_NAME,
                source: renderResume().pdf,
            });
        },
    };
}
