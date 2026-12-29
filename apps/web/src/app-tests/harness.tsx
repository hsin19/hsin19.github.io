import { RouterProvider } from "@tanstack/react-router";
import { cleanup, configure, render } from "@testing-library/react";
import { type UserEvent, userEvent } from "@testing-library/user-event";
import { afterAll, afterEach, vi } from "vite-plus/test";

// The whole app mounted into happy-dom and driven only through the DOM, with the network replaced at fetch(). What needs
// layout, real scrolling, WebGL, or the built files belongs in e2e/ instead: here every element has size 0.

// GSAP looks for scrolling every 250 ms for as long as the page lives. After a file's last test the page is gone, but its
// timers are not, and one that still goes off fails the whole run although every test passed.
const intervals: ReturnType<typeof setInterval>[] = [];
const startInterval = globalThis.setInterval;
globalThis.setInterval = ((...args: Parameters<typeof setInterval>) => {
    const interval = startInterval(...args);
    intervals.push(interval);
    return interval;
}) as typeof setInterval;
afterAll(() => {
    for (const interval of intervals) clearInterval(interval);
});

// Compiled while the test files are still being collected, because the first time takes longer than a test may wait.
await import("../router.tsx");
await import("../pages/AdminPage.tsx");

// One second, the default, is short for a page load on a busy CI machine.
configure({ asyncUtilTimeout: 5000 });

/** The real one, also while a test fakes timers. */
const { setTimeout: delay } = globalThis;
/** Replies take this long, so a test that doesn't wait for one fails here and not only on a slower machine. */
const REPLY_MS = 20;

type Reply = (request: Request) => Response | Promise<Response>;

export function json(body: unknown, status = 200): Response {
    return new Response(JSON.stringify(body), {
        status,
        headers: { "Content-Type": "application/json" },
    });
}

export interface App {
    readonly user: UserEvent;
    /** Answers requests to this path; a later call replaces the answer. Any other path under /api gets a 401, as signed out. */
    api: (path: string, reply: Reply) => void;
    /** The answer `path` has now, for wrapping it in another. */
    replyTo: (path: string) => Reply;
    /** Loads the app at `path` like a fresh page over the same localStorage. */
    open: (path: string) => Promise<void>;
}

afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.unstubAllGlobals();
    window.localStorage.clear();
});

export function createApp(): App {
    const replies = new Map<string, Reply>();
    // The stage prepares pictures for WebGL, which happy-dom does not have.
    vi.stubGlobal("createImageBitmap", () => new Promise(() => {}));
    const replyTo = (path: string): Reply =>
        replies.get(path) ?? (() => json({ error: "Access sign-in required" }, 401));
    vi.stubGlobal("fetch", async (input: string, init?: RequestInit) => {
        const request = new Request(new URL(input, window.location.href), init);
        await new Promise((done) => {
            delay(done, REPLY_MS);
        });
        return replyTo(new URL(request.url).pathname)(request);
    });

    return {
        user: userEvent.setup(),
        api: (path, reply) => void replies.set(path, reply),
        replyTo,
        open: async (path) => {
            cleanup();
            // Modules keep state, the router's place above all.
            vi.resetModules();
            window.history.replaceState(null, "", path);
            const { router } = await import("../router.tsx");
            render(<RouterProvider router={router} />);
        },
    };
}
