import { profile } from "@hsin19/content";
import { screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";
import { type App, createApp } from "./harness.tsx";

async function pickInPortal(app: App, name: RegExp) {
    await app.user.click(await screen.findByRole("button", { name: "Open portal" }));
    await app.user.click(
        within(await screen.findByRole("dialog", { name: "Portal" })).getByRole("button", { name }),
    );
}

const arriveAt = (path: string) => waitFor(() => expect(window.location.pathname).toBe(path));

/** The address changes first. Until the page is there too, its buttons are still those of the page before. */
async function arriveAtTour() {
    await arriveAt("/homelab");
    await screen.findByRole("heading", { level: 1, name: /Mac mini/ });
}

describe("homelab tour", () => {
    it("opens from the project's card in the same tab, and has a name of its own until the visitor goes back", async () => {
        const app = createApp();
        await app.open("/");
        await app.user.click(await screen.findByRole("link", { name: "Read the tour" }));
        await arriveAtTour();
        expect(document.title).toBe(`Homelab · ${profile.name}`);

        await app.user.click(screen.getByRole("link", { name: "Other projects" }));
        await arriveAt("/");
        expect(document.title).toContain(profile.role);
    });

    it("tells how a service is hosted when the visitor picks it on the map", async () => {
        const app = createApp();
        await app.open("/homelab");
        const postgres = await screen.findByRole("button", { name: /^Postgres/ });
        const answer = screen.getByText("One role and one database per app.");
        expect(answer.closest("[hidden]")).not.toBeNull();

        await app.user.click(postgres);
        expect(postgres.getAttribute("aria-expanded")).toBe("true");
        expect(answer.closest("[hidden]")).toBeNull();
    });
});

describe("portal", () => {
    it("leads to the tour, and from there to any part of the home page", async () => {
        const app = createApp();
        await app.open("/");
        await pickInPortal(app, /^Homelab Tour\b/);
        await arriveAtTour();

        await pickInPortal(app, /^Selected Work\b/);
        await arriveAt("/");
        expect(window.location.hash).toBe("#work");
    });

    it("leads to a part of the home page from a page that does not exist", async () => {
        const app = createApp();
        await app.open("/no/such/page");
        await pickInPortal(app, /^Contact\b/);
        await arriveAt("/");
    });
});
