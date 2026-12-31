import { screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vite-plus/test";
import { createAdminApp } from "./admin.ts";
import { createApp } from "./harness.tsx";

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
});

describe("admin page", () => {
    it("asks a signed-out visitor to sign in, and leads back home", async () => {
        const app = createApp();
        await app.open("/admin");
        expect(await screen.findByRole("heading", { name: "Sign in required" })).toBeTruthy();
        await app.user.click(screen.getByRole("link", { name: "Home" }));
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

        // A full page load, which lets Cloudflare Access ask for a sign-in first.
        const load = vi.spyOn(window.location, "assign").mockImplementation(() => {});
        await search("admin");
        await app.user.click(portal.getByRole("button", { name: /^Admin\b/ }));
        expect(load).toHaveBeenCalledWith("/admin");
        load.mockRestore();
    });
});
