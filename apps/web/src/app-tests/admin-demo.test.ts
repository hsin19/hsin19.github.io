import { profile } from "@hsin19/content";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vite-plus/test";
import { createAdminApp } from "./admin.ts";
import { createApp, json } from "./harness.tsx";

const openTab = async (app: ReturnType<typeof createApp>, name: string) =>
    app.user.click(await screen.findByRole("tab", { name }));
const stored = () => Object.entries(window.localStorage);
const logLines = async () => within(await screen.findByRole("list", { name: "Log lines" }));

describe("admin demo", () => {
    // Nobody is signed in here, so one request to the real API would replace the page with the sign-in prompt.
    it("shows every panel filled with sample data to someone who is not signed in", async () => {
        const app = createApp();
        await app.open("/demo");
        expect(await screen.findByText(/^Sample data/)).toBeTruthy();
        for (const badge of ["ALERT", "WARN", "No data"])
            expect((await screen.findAllByText(badge)).length, badge).toBeGreaterThan(0);

        await openTab(app, "Development");
        expect(await screen.findByRole("heading", { name: "Failed CI Runs (7d)" })).toBeTruthy();
        expect(await screen.findByRole("button", { name: /Show Dependabot/ })).toBeTruthy();

        await openTab(app, "Logs");
        expect((await logLines()).getAllByRole("listitem").length).toBeGreaterThan(20);

        await openTab(app, "Workspace");
        expect(await screen.findByDisplayValue(/Sample note/)).toBeTruthy();
        expect(screen.queryByText("Sign in required")).toBeNull();
    });

    it("filters its log lines like the real API", async () => {
        const app = createApp();
        await app.open("/demo");
        await openTab(app, "Logs");
        await logLines();

        await app.user.click(screen.getByRole("button", { name: /^critical/ }));
        await screen.findByRole("button", { name: /^critical/, pressed: true });
        await waitFor(async () => {
            for (const line of (await logLines()).getAllByRole("listitem"))
                expect(line.textContent).toMatch(/critical/);
        });

        await app.user.type(screen.getByRole("searchbox"), "no line says this");
        expect(await screen.findByText(/No log lines match these filters/)).toBeTruthy();
    });

    it("never touches the owner's own bookmarks and notes, which live in the same browser", async () => {
        const app = createAdminApp();
        await app.open("/admin");
        await openTab(app, "Workspace");
        fireEvent.change(await screen.findByDisplayValue(/Scratchpad/), {
            target: { value: "My only copy" },
        });
        const kept = stored();
        expect(JSON.stringify(kept)).toContain("My only copy");

        await app.open("/demo");
        await openTab(app, "Workspace");
        for (const button of await screen.findAllByRole("button", { name: /^Remove / }))
            await app.user.click(button);
        fireEvent.change(await screen.findByDisplayValue(/Sample note/), {
            target: { value: "Scribbled in the demo" },
        });
        expect(await screen.findByText(/^Saved /)).toBeTruthy();
        expect(stored()).toEqual(kept);

        await app.open("/admin");
        await openTab(app, "Workspace");
        expect(await screen.findByDisplayValue("My only copy")).toBeTruthy();
    });

    // Leaving saves what is still waiting, and nobody would see that go to the wrong place: the page is gone by then.
    it("keeps an edit that was not saved yet to itself when the visitor leaves", async () => {
        const app = createApp();
        const saved = vi.fn(() => json({ ok: true }));
        app.api("/api/workspace/note", saved);
        app.api("/api/workspace/links", saved);
        const homeAsked = vi.fn(() => json({ error: "Access sign-in required" }, 401));
        await app.open("/demo");
        await openTab(app, "Workspace");
        fireEvent.change(await screen.findByDisplayValue(/Sample note/), {
            target: { value: "Still waiting to be saved" },
        });
        expect(screen.getByText("Unsaved changes...")).toBeTruthy();

        app.api("/api/session", homeAsked);
        await app.user.click(screen.getByRole("link", { name: "Home" }));
        // Asked by the home page, so after everything the demo did on its way out.
        await waitFor(() => expect(homeAsked).toHaveBeenCalled());
        expect(saved).not.toHaveBeenCalled();

        window.history.back();
        await openTab(app, "Workspace");
        expect(await screen.findByDisplayValue("Still waiting to be saved")).toBeTruthy();
    });

    it("is offered on the sign-in prompt of a preview, but not on the real site", async () => {
        const app = createApp();
        await app.open("/admin");
        await app.user.click(await screen.findByRole("link", { name: "See the demo" }));
        expect(await screen.findByText(/^Sample data/)).toBeTruthy();

        const { happyDOM } = window as unknown as { happyDOM: { setURL: (url: string) => void } };
        const here = window.location.href;
        happyDOM.setURL(`${profile.website}/admin`);
        try {
            await app.open("/admin");
            expect(await screen.findByText("Sign in required")).toBeTruthy();
            expect(screen.queryByRole("link", { name: "See the demo" })).toBeNull();
        } finally {
            happyDOM.setURL(here);
        }
    });
});
