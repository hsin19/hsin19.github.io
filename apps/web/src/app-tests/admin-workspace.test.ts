import { act, fireEvent, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vite-plus/test";
import type { WorkspaceResponse } from "../contracts/admin.ts";
import { createAdminApp, FETCHED_AT, gate } from "./admin.ts";
import { type App, json } from "./harness.tsx";

const openWorkspace = async (app: App) => {
    await app.open("/admin");
    await app.user.click(await screen.findByRole("tab", { name: "Workspace" }));
};
const addLink = async ({ user }: App, label: string, href: string) => {
    await user.click(screen.getByRole("button", { name: "Add" }));
    await user.type(screen.getByPlaceholderText("Label (e.g. Grafana)"), label);
    await user.type(screen.getByPlaceholderText("https://..."), href);
    await user.click(screen.getByRole("button", { name: "Save Bookmark" }));
};
const link = (name: RegExp) => screen.queryByRole("link", { name });
/** One of the bookmarks everyone starts with: once it shows, the others would too. */
const defaultLink = () => screen.findByRole("link", { name: /Cloudflare Dashboard/ });
const scratchpad = () => screen.findByRole<HTMLTextAreaElement>("textbox");

function workspace(overrides: Partial<WorkspaceResponse> = {}): WorkspaceResponse {
    return {
        storage: "remote",
        quickLinks: [],
        note: { content: "", updatedAt: FETCHED_AT },
        ...overrides,
    };
}
const savedLink = (label: string) => ({
    id: label,
    label,
    href: "https://example.com",
    createdAt: FETCHED_AT,
});

describe("admin workspace kept in the browser", () => {
    it("keeps bookmarks and notes across reloads", async () => {
        const app = createAdminApp();
        await openWorkspace(app);
        await app.user.click(screen.getByRole("button", { name: "Add" }));
        await app.user.click(screen.getByRole("button", { name: "Save Bookmark" }));
        expect(screen.getByText("Provide both a label and a valid URL.")).toBeTruthy();

        await openWorkspace(app);
        await defaultLink();
        await addLink(app, "Grafana", "grafana.example.com");
        expect(link(/Grafana/)).toBeTruthy();
        fireEvent.change(await scratchpad(), { target: { value: "Verify alerts after deploy" } });

        await openWorkspace(app);
        await defaultLink();
        expect((await scratchpad()).value).toBe("Verify alerts after deploy");
        await app.user.click(screen.getByRole("button", { name: "Remove Grafana" }));
        expect(link(/Grafana/)).toBeNull();

        await openWorkspace(app);
        await defaultLink();
        expect(link(/Grafana/)).toBeNull();
    });

    it("starts from the defaults when what it kept is damaged", async () => {
        window.localStorage.setItem("hsin19:admin:links:v1", "{corrupted-json");
        window.localStorage.setItem("hsin19:admin:note:v1", "not-json");
        const app = createAdminApp();
        app.api("/api/session", () => Promise.reject(new TypeError("offline")));
        await openWorkspace(app);

        await defaultLink();
        expect((await scratchpad()).value).toContain("Scratchpad");
    });

    it("leaves out a kept bookmark that is not a web address", async () => {
        window.localStorage.setItem(
            "hsin19:admin:links:v1",
            JSON.stringify([
                savedLink("Kept"),
                { ...savedLink("Unsafe"), href: "javascript:alert(1)" },
            ]),
        );
        await openWorkspace(createAdminApp());

        expect(await screen.findByRole("link", { name: /Kept/ })).toBeTruthy();
        expect(screen.queryByText("Unsafe")).toBeNull();
    });
});

describe("admin workspace kept on the server", () => {
    it("loads again after a failure, without writing over what is there", async () => {
        const app = createAdminApp({ workspace: true });
        const saveLinks = vi.fn(() => json({ ok: true }));
        app.api("/api/workspace/links", saveLinks);
        app.api("/api/workspace", () => json({ error: "KV temporarily unavailable" }, 503));
        await openWorkspace(app);
        expect(await screen.findByText(/Failed to load synced workspace/)).toBeTruthy();

        app.api("/api/workspace", () => json(workspace({ quickLinks: [savedLink("Remote")] })));
        await app.user.click(screen.getByRole("button", { name: "Retry Load" }));
        expect(await screen.findByRole("link", { name: /Remote/ })).toBeTruthy();
        expect(saveLinks).not.toHaveBeenCalled();
    });

    it("saves a link added while an earlier save is failing", async () => {
        const app = createAdminApp({ workspace: true });
        app.api("/api/workspace", () => json(workspace({ quickLinks: [savedLink("Saved")] })));
        const saves: string[][] = [];
        const { opened, release } = gate();
        app.api("/api/workspace/links", async (request) => {
            const links = (await request.json()) as { label: string }[];
            saves.push(links.map(({ label }) => label));
            if (saves.length > 1) return json({ ok: true });
            await opened;
            return json({ error: "KV temporarily unavailable" }, 503);
        });
        await openWorkspace(app);
        await screen.findByRole("link", { name: /Saved/ });

        await addLink(app, "First", "https://example.com");
        await waitFor(() => expect(saves).toEqual([["First", "Saved"]]));
        await addLink(app, "Second", "https://example.com");
        release();
        await waitFor(() => expect(saves[1]).toEqual(["Second", "First", "Saved"]));
        expect(screen.queryByText("KV temporarily unavailable")).toBeNull();
    });

    it("saves a note once typing pauses, offers a retry, and does not lose it on leaving", async () => {
        const app = createAdminApp({ workspace: true });
        app.api("/api/workspace", () =>
            json(workspace({ note: { content: "Synced", updatedAt: FETCHED_AT } })),
        );
        const saveNote = vi.fn(() => json({ error: "Too many writes" }, 429));
        app.api("/api/workspace/note", saveNote);
        await openWorkspace(app);
        const note = await screen.findByDisplayValue("Synced");
        const type = (value: string) => fireEvent.change(note, { target: { value } });

        vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
        type("hel");
        act(() => void vi.advanceTimersByTime(1400));
        type("hello");
        act(() => void vi.advanceTimersByTime(1400));
        expect(screen.getByText("Unsaved changes...")).toBeTruthy();
        expect(saveNote).not.toHaveBeenCalled();
        act(() => void vi.advanceTimersByTime(100));
        vi.useRealTimers();
        expect(await screen.findByText(/Rate limited \(HTTP 429\)/)).toBeTruthy();
        expect(saveNote).toHaveBeenCalledTimes(1);

        saveNote.mockImplementation(() => json({ ok: true }));
        await app.user.click(screen.getByRole("button", { name: "Retry" }));
        expect(await screen.findByText(/Saved /)).toBeTruthy();
        expect(saveNote).toHaveBeenCalledTimes(2);

        type("hello!");
        await app.user.click(screen.getByRole("link", { name: "Home" }));
        await waitFor(() => expect(saveNote).toHaveBeenCalledTimes(3));
    });
});
