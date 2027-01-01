import { createApp } from "./app.ts";
import { APP_PAGES, PAGE_FILES } from "./contracts.ts";
import type { WorkerEnv } from "./env.ts";

const app = createApp();
const PUBLIC_PATHS = ["/healthz", "/stats.json"];
const PAGES: string[] = [...Object.keys(PAGE_FILES), ...APP_PAGES];

export default {
    async fetch(request: Request, env: WorkerEnv, ctx: ExecutionContext): Promise<Response> {
        const url = new URL(request.url);
        if (url.pathname.startsWith("/api/") || PUBLIC_PATHS.includes(url.pathname)) {
            return app.fetch(request, env, ctx);
        }
        const file = (PAGE_FILES as Record<string, string>)[url.pathname];
        if (env.ASSETS && file) {
            const { headers } = request;
            // Several AI agents ask for Markdown, and a terminal can't show the page.
            const asText =
                headers.get("Accept")?.includes("text/markdown") ||
                headers.get("User-Agent")?.startsWith("curl/");
            // All of the request goes on, so that a browser that has the page already still gets a 304.
            const found = await env.ASSETS.fetch(
                asText ? new Request(new URL(`/${file}.md`, url), request) : request,
            );
            // Under `pnpm dev`, only the home page has an HTML file.
            if (found.status !== 404) {
                const page = new Response(found.body, found);
                page.headers.set("Vary", "Accept, User-Agent");
                return page;
            }
        }
        // Other existing files are served without the Worker, so anything below matched none.
        // A missing build file (e.g. a request in the middle of a deploy) must not get the page shell:
        // _headers would have browsers keep that HTML as the script or stylesheet for a year.
        if (env.ASSETS && !url.pathname.startsWith("/assets/")) {
            // Without the headers of the request: If-None-Match could get a 304 here, which has no page to send on.
            const shell = await env.ASSETS.fetch(
                new Request(new URL("/", url), { method: request.method }),
            );
            const isPage = PAGES.includes(url.pathname.replace(/\/$/, ""));
            const headers = new Headers(shell.headers);
            // All of them have the title and description of the home page, which is handled above.
            headers.set("X-Robots-Tag", "noindex");
            return new Response(shell.body, {
                status: shell.ok && !isPage ? 404 : shell.status,
                headers,
            });
        }
        return new Response("Not found", { status: 404, headers: { "Cache-Control": "no-store" } });
    },
};
