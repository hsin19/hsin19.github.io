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

    it("reveals the cover plates together and defers the world behind them until they load", async () => {
        // happy-dom reports img.complete as true immediately; track per-element load state like a real browser.
        const loaded = new WeakSet<HTMLImageElement>();
        const complete = vi
            .spyOn(HTMLImageElement.prototype, "complete", "get")
            .mockImplementation(function (this: HTMLImageElement) {
                return loaded.has(this);
            });
        const finishLoad = (img: HTMLImageElement) => {
            loaded.add(img);
            img.dispatchEvent(new Event("load"));
        };
        try {
            await createApp().open("/");
            await screen.findByRole("heading", { level: 1 });

            const sky = document.querySelector<HTMLImageElement>(".plate-sky .cloud-drift img")!;
            const moon = document.querySelector<HTMLImageElement>(
                ".plate-sky > div:last-child img",
            )!;
            const canopy = document.querySelector<HTMLImageElement>(".canopy-cutout img")!;

            expect(document.querySelector(".plate-ground img")).toBeNull();
            expect(document.querySelector(".plate-tree img")).toBeNull();
            expect(canopy.className).toContain("opacity-0");
            const beginButton = screen.getByRole("button", { name: /begin journey|loading/i });
            const sectionsRail = within(screen.getByRole("navigation", { name: "Sections" }));
            const pathRailButton = sectionsRail.getByRole("button", { name: "Path" });
            expect((beginButton as HTMLButtonElement).disabled).toBe(true);
            expect((pathRailButton as HTMLButtonElement).disabled).toBe(true);

            finishLoad(sky);
            finishLoad(moon);
            await new Promise((resolve) => setTimeout(resolve, 0));
            expect(canopy.className).toContain("opacity-0");
            expect(document.querySelector(".plate-ground img")).toBeNull();

            finishLoad(canopy);
            await waitFor(() => expect(canopy.className).toContain("opacity-100"));
            expect(document.querySelector(".plate-ground img")).not.toBeNull();
            expect(document.querySelector(".plate-tree img")).not.toBeNull();
            // Journey and section rail stay locked until behind-the-cover plates finish loading too.
            expect((beginButton as HTMLButtonElement).disabled).toBe(true);
            expect((pathRailButton as HTMLButtonElement).disabled).toBe(true);

            for (const selector of [
                ".cloud-dive-back img",
                ".plate-ground-blur img",
                ".plate-tree img",
                ".plate-ground img",
                ".root-mist-fg img",
            ]) {
                finishLoad(document.querySelector<HTMLImageElement>(selector)!);
            }
            await waitFor(() => expect((beginButton as HTMLButtonElement).disabled).toBe(false));
            expect((pathRailButton as HTMLButtonElement).disabled).toBe(false);
        } finally {
            complete.mockRestore();
        }
    });

    it("loads the world right away and reveals its plates together when the visitor lands on a section hash", async () => {
        const loaded = new WeakSet<HTMLImageElement>();
        const complete = vi
            .spyOn(HTMLImageElement.prototype, "complete", "get")
            .mockImplementation(function (this: HTMLImageElement) {
                return loaded.has(this);
            });
        const finishLoad = (img: HTMLImageElement) => {
            loaded.add(img);
            img.dispatchEvent(new Event("load"));
        };
        try {
            await createApp().open("/#path");
            await screen.findByRole("heading", { level: 1 });
            const ground = document.querySelector<HTMLImageElement>(".plate-ground img")!;
            const tree = document.querySelector<HTMLImageElement>(".plate-tree img")!;
            expect(ground).not.toBeNull();
            expect(tree).not.toBeNull();
            expect(ground.className).toContain("opacity-0");
            expect(tree.className).toContain("opacity-0");
            // Cover plates and world effects wait so the continent plates get full bandwidth first and clouds never float over an empty backdrop.
            expect(document.querySelector(".canopy-cutout img")).toBeNull();
            expect(document.querySelector('[data-world-effects="ground"] canvas')).toBeNull();

            for (const selector of [
                ".cloud-dive-back img",
                ".plate-ground-blur img",
                ".plate-tree img",
                ".plate-ground img",
                ".root-mist-fg img",
            ]) {
                finishLoad(document.querySelector<HTMLImageElement>(selector)!);
            }
            await waitFor(() => expect(ground.className).toContain("opacity-100"));
            expect(tree.className).toContain("opacity-100");
            expect(document.querySelector(".canopy-cutout img")).not.toBeNull();
        } finally {
            complete.mockRestore();
        }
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
