import type { LogEntry, LogsResponse } from "@hsin19/worker/contracts";
import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vite-plus/test";
import { createAdminApp, gate, logs } from "./admin.ts";
import { type App, json } from "./harness.tsx";

const openLogs = async (app: App) => {
    await app.open("/admin");
    await app.user.click(await screen.findByRole("tab", { name: "Logs" }));
};
const panel = () => within(screen.getByRole("region", { name: "Logs" }));
const lines = () => panel().queryAllByRole("listitem");
const servicePicker = () => screen.getByLabelText<HTMLSelectElement>("Service");
const options = () => [...servicePicker().options].map((option) => option.text);
const refresh = ({ user }: App) =>
    user.click(panel().getByRole("button", { name: "Refresh logs" }));

/** Records what the panel asks for, and answers with `reply`. */
function serveLogs(app: App, reply: (params: URLSearchParams) => LogsResponse) {
    const asked: URLSearchParams[] = [];
    app.api("/api/telemetry/logs", (request) => {
        const params = new URL(request.url).searchParams;
        asked.push(params);
        return json(reply(params));
    });
    return { last: () => asked.at(-1)?.toString(), count: () => asked.length };
}

const entry = (id: string, line: string, level: LogEntry["level"] = "info"): LogEntry => ({
    id,
    line,
    level,
    timestamp: "2026-12-13T11:59:00.000Z",
    service: "finchie-backend",
});
const PANIC = entry("1", "panic: assignment to entry in nil map\ngoroutine 1", "critical");
const HEALTH = entry("2", "GET /health 200");

describe("admin logs filters", () => {
    it("asks for the picked levels, service, and range", async () => {
        const app = createAdminApp({ grafana: true });
        const asked = serveLogs(app, () =>
            logs({
                services: ["finchie-backend", "postgres"],
                levelCounts: [
                    { level: "error", count: 2 },
                    { level: "warn", count: 4 },
                    { level: "info", count: 30 },
                ],
                entries: [HEALTH],
            }),
        );
        await openLogs(app);
        const all = await screen.findByRole("button", { name: /All levels 36/ });
        expect(all.getAttribute("aria-pressed")).toBe("true");
        expect(panel().getByText("LOKI LIVE")).toBeTruthy();

        await app.user.click(screen.getByRole("button", { name: /^error 2$/i }));
        await app.user.click(screen.getByRole("button", { name: /^warn 4$/i }));
        await app.user.selectOptions(servicePicker(), "postgres");
        await app.user.click(screen.getByRole("button", { name: "6h" }));
        await waitFor(() =>
            expect(asked.last()).toBe("range=6h&service=postgres&level=error%2Cwarn"),
        );

        await app.user.selectOptions(servicePicker(), "");
        await app.user.click(screen.getByRole("button", { name: /All levels/ }));
        await waitFor(() => expect(asked.last()).toBe("range=6h"));
    });

    it("searches once typing pauses", async () => {
        const app = createAdminApp({ grafana: true });
        const asked = serveLogs(app, () => logs({ entries: [HEALTH] }));
        await openLogs(app);
        await waitFor(() => expect(lines()).toHaveLength(1));
        const before = asked.count();
        const type = (value: string) =>
            fireEvent.change(screen.getByLabelText("Search log lines"), { target: { value } });

        vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
        type("check");
        act(() => void vi.advanceTimersByTime(399));
        type("checkpoint");
        act(() => void vi.advanceTimersByTime(399));
        expect(asked.count()).toBe(before);
        act(() => void vi.advanceTimersByTime(1));
        vi.useRealTimers();
        await waitFor(() => expect(asked.last()).toBe("range=1h&q=checkpoint"));
        expect(asked.count()).toBe(before + 1);
    });

    it("offers only the names behind the picked service, and asks nothing for one without logs", async () => {
        const app = createAdminApp({ grafana: true });
        const asked = serveLogs(app, (params) =>
            logs({
                services: ["finchie-backend", "finchie-web", "integrations/db-o11y", "postgres"],
                hidden: params.has("serviceId") ? [] : ["integrations/db-o11y"],
            }),
        );
        await openLogs(app);
        const tile = (name: RegExp) =>
            within(screen.getByRole("region", { name: "Services" })).getByRole("button", { name });
        expect(await screen.findByText(/integrations\/db-o11y hidden/)).toBeTruthy();

        await app.user.click(tile(/^Finchie/));
        await waitFor(() =>
            expect(options()).toEqual(["All of Finchie", "finchie-backend", "finchie-web"]),
        );
        await app.user.selectOptions(servicePicker(), "finchie-web");
        await waitFor(() => expect(asked.last()).toContain("service=finchie-web"));

        // Changing the service drops the name picked under the previous one.
        await app.user.click(tile(/^Homelab/));
        await waitFor(() => expect(asked.last()).toBe("range=1h&serviceId=homelab"));
        expect(options()).toEqual(["All of Homelab", "integrations/db-o11y", "postgres"]);

        const before = asked.count();
        await app.user.click(tile(/^Show Me Way/));
        expect(screen.getByText("Show Me Way does not send logs.")).toBeTruthy();
        expect(asked.count()).toBe(before);

        // A second click on the same tile goes back to everything.
        await app.user.click(tile(/^Show Me Way/));
        await waitFor(() => expect(asked.last()).toBe("range=1h"));
    });
});

describe("admin logs panel", () => {
    it("waits for the session instead of calling the visitor signed out", async () => {
        const app = createAdminApp({ grafana: true });
        const { opened, release } = gate();
        const signedIn = app.replyTo("/api/session");
        app.api("/api/session", async (request) => {
            await opened;
            return signedIn(request);
        });
        serveLogs(app, () => logs({ entries: [HEALTH] }));
        await openLogs(app);
        expect(panel().getByText("LOKI PENDING")).toBeTruthy();
        expect(panel().queryByText(/need a signed-in session/)).toBeNull();
        release();
        await waitFor(() => expect(lines()).toHaveLength(1));
    });

    it("keeps an opened line open when newer ones arrive", async () => {
        const app = createAdminApp({ grafana: true });
        serveLogs(app, () => logs({ entries: [PANIC] }));
        await openLogs(app);
        const row = () => panel().getByRole("button", { name: /panic: assignment/ });
        await waitFor(() => expect(lines()).toHaveLength(1));
        await app.user.click(row());

        serveLogs(app, () => logs({ entries: [HEALTH, PANIC] }));
        await refresh(app);
        await waitFor(() => expect(lines()).toHaveLength(2));
        expect(row().getAttribute("aria-expanded")).toBe("true");
    });

    it("never leaves old lines or a false count on screen", async () => {
        const app = createAdminApp({ grafana: true });
        const show = async (reply: () => Response) => {
            app.api("/api/telemetry/logs", reply);
            await refresh(app);
        };
        const uncounted = () => panel().getByRole("button", { name: "All levels" });
        serveLogs(app, () => logs({ entries: [PANIC] }));
        await openLogs(app);
        await waitFor(() => expect(lines()).toHaveLength(1));

        await show(() =>
            json(logs({ status: "error", message: "Loki returned HTTP 502", levelCounts: null })),
        );
        expect(await panel().findByText("LOKI ERROR")).toBeTruthy();
        expect(panel().getByText("Loki returned HTTP 502")).toBeTruthy();
        expect(lines()).toHaveLength(0);
        expect(uncounted()).toBeTruthy();

        await show(() =>
            json(
                logs({ entries: [PANIC], levelCounts: null, message: "Level counts unavailable" }),
            ),
        );
        expect(await panel().findByText("Level counts unavailable")).toBeTruthy();
        expect(lines()).toHaveLength(1);
        expect(uncounted()).toBeTruthy();

        await show(() => json({ error: "Internal server error" }, 500));
        await app.user.click(panel().getByRole("button", { name: "6h" }));
        expect(await panel().findByText("Internal server error")).toBeTruthy();
        expect(lines()).toHaveLength(0);

        await show(() => json(logs({ range: "6h" })));
        expect(
            await panel().findByText("No log lines match these filters in the last 6h."),
        ).toBeTruthy();

        await show(() => json({ error: "Cloudflare Access session expired" }, 401));
        expect(await screen.findByRole("heading", { name: "Sign in required" })).toBeTruthy();
    });
});
