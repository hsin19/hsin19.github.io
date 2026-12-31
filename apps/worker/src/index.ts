import { createApp } from "./app.ts";
import type { WorkerEnv } from "./env.ts";

const app = createApp();
const PUBLIC_PATHS = ["/healthz", "/stats.json"];

export default {
    async fetch(request: Request, env: WorkerEnv, ctx: ExecutionContext): Promise<Response> {
        const url = new URL(request.url);
        if (url.pathname.startsWith("/api/") || PUBLIC_PATHS.includes(url.pathname)) {
            return app.fetch(request, env, ctx);
        }
        // Existing files are served without the Worker, so anything below matched none.
        // A missing build file (e.g. a request in the middle of a deploy) must not get the page shell:
        // _headers would have browsers keep that HTML as the script or stylesheet for a year.
        if (env.ASSETS && !url.pathname.startsWith("/assets/")) {
            return env.ASSETS.fetch(new Request(new URL("/", url), request));
        }
        return new Response("Not found", { status: 404, headers: { "Cache-Control": "no-store" } });
    },
};
