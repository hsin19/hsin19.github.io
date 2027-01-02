import { screen, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vite-plus/test";
import { createAdminApp } from "./admin.ts";
import { createApp, json } from "./harness.tsx";

describe("home page", () => {
    it("shows the admin link in the top bar only to the signed-in owner", async () => {
        const adminLink = () =>
            within(screen.getByRole("banner")).queryByRole("link", { name: "Admin" });
        await createApp().open("/");
        await screen.findByRole("heading", { level: 1 });
        expect(adminLink()).toBeNull();

        await createAdminApp().open("/");
        await waitFor(() => expect(adminLink()?.getAttribute("href")).toBe("/admin"));
    });

    it("opens a project's details from its card", async () => {
        const app = createApp();
        await app.open("/");
        const [inspect] = await screen.findAllByRole("button", { name: "Inspect" });
        await app.user.click(inspect!);
        expect(within(await screen.findByRole("dialog")).getByText("SYSTEM VIEW")).toBeTruthy();
        await app.user.keyboard("{Escape}");
        await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    });

    it("says on a project's link where it leads, with an arrow when that is away from the site", async () => {
        await createApp().open("/");
        const leaves = (name: string) =>
            screen.getByRole("link", { name }).querySelector(".lucide-arrow-up-right") !== null;
        await screen.findByRole("link", { name: "Open App" });
        expect(leaves("Open App")).toBe(true);
        expect(leaves("NuGet")).toBe(true);
        expect(leaves("Read the tour")).toBe(false);
    });

    it("opens the other projects in the list, one at a time, and leaves the site only from a button in there", async () => {
        const app = createApp();
        await app.open("/");
        const row = (name: RegExp) => screen.getByRole("button", { name });
        const isOpen = (text: RegExp) => screen.getByText(text).closest("[inert]") === null;
        await screen.findByRole("button", { name: /^Hop/ });
        expect(row(/^Hop/).closest("a")).toBeNull();
        expect(isOpen(/decryption keys/)).toBe(false);

        await app.user.click(row(/^Hop/));
        expect(isOpen(/decryption keys/)).toBe(true);
        await app.user.click(row(/^H\.EFCore/));
        expect(isOpen(/decryption keys/)).toBe(false);
        expect(isOpen(/expression-tree/)).toBe(true);
        const details = within(
            document.getElementById(row(/^H\.EFCore/).getAttribute("aria-controls")!)!,
        );
        expect(details.getAllByRole("link").map((link) => link.textContent)).toEqual([
            "NuGet",
            "GitHub",
        ]);

        await app.user.click(row(/^H\.EFCore/));
        expect(isOpen(/expression-tree/)).toBe(false);
    });

    it("opens an experience's details from the list, or lists all of it when there is little to say", async () => {
        const app = createApp();
        await app.open("/");
        await app.user.click(await screen.findByRole("button", { name: /^Chroma ATE/ }));
        const details = within(await screen.findByRole("dialog", { name: "Chroma ATE Inc." }));
        expect(details.getByText(/BootstrapBlazor/)).toBeTruthy();
        await app.user.click(details.getByRole("button", { name: "Close details" }));
        await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());

        expect(screen.queryByRole("button", { name: /^Immense/ })).toBeNull();
        expect(screen.getByText(/ERP relational schemas/)).toBeTruthy();
    });

    it("shows how the projects are doing, and leaves out what is not known", async () => {
        const card = (name: string) =>
            within(screen.getByRole("heading", { level: 3, name }).closest("article")!);
        const app = createApp();
        app.api("/stats.json", () =>
            json({
                appsOnline: 3,
                appsTotal: 4,
                uptimeDays: 33,
                finchieJobs: 1284,
                dependencyUpdates: 212,
            }),
        );
        await app.open("/");

        expect(await screen.findByText(/3\/4 apps online · up 33d/)).toBeTruthy();
        // On the row itself, before anyone has opened it.
        expect(
            screen.getByRole("button", {
                name: /^Repo Automation.*212\supdates\smerged/,
                expanded: false,
            }),
        ).toBeTruthy();
        expect(card("Homelab").queryByText(/backup/)).toBeNull();
        expect(card("Finchie").getByText(/1,284 jobs/)).toBeTruthy();
        expect(card("Teams Gateway").queryByText("Live")).toBeNull();
    });

    it("says nothing about the projects' state when it can't be looked up", async () => {
        const app = createApp();
        const reply = vi.fn(() => new Response("<!doctype html>"));
        app.api("/stats.json", reply);
        await app.open("/");
        await screen.findByRole("heading", { level: 3, name: "Homelab" });

        await waitFor(() => expect(screen.queryByText("Live")).toBeNull());
        expect(reply).toHaveBeenCalled();
    });
});

describe("admin page", () => {
    it("asks a signed-out visitor to sign in, and leads back home", async () => {
        const app = createApp();
        await app.open("/admin");
        expect(await screen.findByText(/Sign in required/)).toBeTruthy();
        await app.user.click(screen.getByRole("link", { name: /home page/ }));
        expect(await screen.findByRole("button", { name: "Open portal" })).toBeTruthy();
        expect(window.location.pathname).toBe("/");
    });
});

describe("portal", () => {
    it("opens with a shortcut and closes with Escape", async () => {
        const app = createApp();
        await app.open("/");
        await screen.findByRole("heading", { level: 1 });
        await app.user.keyboard("{Control>}k{/Control}");
        expect(await screen.findByRole("dialog")).toBeTruthy();
        await app.user.keyboard("{Escape}");
        await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    });

    it("takes what is typed right after the shortcut", async () => {
        const app = createApp();
        await app.open("/");
        await screen.findByRole("heading", { level: 1 });
        // Without a pause between the keys, so that a portal that takes its focus a frame later misses the first ones.
        await userEvent.setup({ delay: null }).keyboard("{Control>}k{/Control}finchie");
        expect((await screen.findByRole<HTMLInputElement>("textbox")).value).toBe("finchie");
    });

    it("finds public projects and pages, and leads to the admin page", async () => {
        const app = createApp();
        await app.open("/");
        await app.user.click(await screen.findByRole("button", { name: "Open portal" }));
        const portal = within(await screen.findByRole("dialog"));
        const search = async (text: string) => {
            await app.user.clear(portal.getByRole("textbox"));
            await app.user.type(portal.getByRole("textbox"), text);
        };

        await search("finchie");
        expect(portal.getByRole("button", { name: /^Finchie\b/ })).toBeTruthy();
        // Services without a public page stay out of it.
        await search("scout");
        expect(portal.queryByRole("button", { name: /^Scout\b/ })).toBeNull();

        await search("admin");
        await app.user.click(portal.getByRole("button", { name: /^Admin\b/ }));
        await waitFor(() => expect(window.location.pathname).toBe("/admin"));
    });
});
