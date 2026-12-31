import { profile } from "@hsin19/content";
import { screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";
import { createApp } from "./harness.tsx";

const openTab = async (app: ReturnType<typeof createApp>, name: string) =>
    app.user.click(await screen.findByRole("tab", { name }));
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
