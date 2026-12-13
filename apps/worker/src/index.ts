import { createApp } from "./app.ts";
import type { WorkerEnv } from "./env.ts";

const app = createApp();

export default {
    async fetch(request: Request, env: WorkerEnv, ctx: ExecutionContext): Promise<Response> {
        const url = new URL(request.url);
        if (url.pathname.startsWith("/api/") || url.pathname === "/healthz") {
            return app.fetch(request, env, ctx);
        }
        if (env.ASSETS) {
            return env.ASSETS.fetch(request);
        }
        return new Response("Not found", { status: 404 });
    },
};
