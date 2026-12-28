import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";
import type { MetricCard } from "../contracts/admin.ts";
import { createAdminApp, FETCHED_AT, metrics } from "./admin.ts";
import { json } from "./harness.tsx";

const card = (overrides: Partial<MetricCard>): MetricCard => ({
    id: "memory",
    serviceId: "homelab",
    label: "Memory",
    unit: "percent",
    value: 71.2,
    detail: "",
    tone: "normal",
    ...overrides,
});
const COST = card({
    id: "scout-cost",
    serviceId: "scout",
    label: "Agent cost",
    unit: "usd",
    value: 3.22,
    detail: "schedule $2.97 · chat $0.25",
    trend: {
        kind: "bars",
        window: "7d",
        points: [
            { at: "2026-12-12T12:00:00.000Z", value: 2.4 },
            { at: FETCHED_AT, value: 0.82 },
        ],
    },
});

const panel = () => within(screen.getByRole("region", { name: "Metrics" }));
const tile = (label: string) =>
    panel()
        .getAllByRole("listitem")
        .find((item) => item.textContent.includes(label))!;

describe("admin metrics tab", () => {
    it("shows current values, and flags breaches and silent hosts", async () => {
        const app = createAdminApp({ grafana: true });
        const silent = card({ id: "backup", label: "Last backup", unit: "hours-ago", value: null });
        app.api("/api/telemetry/metrics", () => json(metrics({ cards: [card({}), COST, silent] })));
        await app.open("/admin");
        expect(await screen.findByText("GRAFANA LIVE")).toBeTruthy();
        expect(tile("Memory").textContent).toContain("71%");
        expect(tile("Agent cost").textContent).toContain("$3.22");
        expect(tile("Last backup").textContent).toContain("No data");
        expect(panel().queryByText("ALERT")).toBeNull();

        const breach = card({ value: 96.4, tone: "critical" });
        app.api("/api/telemetry/metrics", () => json(metrics({ cards: [breach] })));
        await app.user.click(screen.getByRole("button", { name: "Refresh data" }));
        await waitFor(() => expect(tile("Memory").textContent).toContain("96%"));
        expect(tile("Memory").textContent).toContain("ALERT");
    });

    it("reads out a past day while pointed at, and keeps it once pinned", async () => {
        const app = createAdminApp({ grafana: true });
        app.api("/api/telemetry/metrics", () => json(metrics({ cards: [COST] })));
        await app.open("/admin");
        const trend = await screen.findByRole("slider", {
            name: "Agent cost, 7d trend, low $0.82, high $2.40",
        });
        const caption = () => tile("Agent cost").textContent;
        const [dayBefore, today] = [" · $2.40", "schedule $2.97 · chat $0.25"];
        // The chart works out the day from its width, and nothing has a size in happy-dom.
        trend.getBoundingClientRect = () => new DOMRect(0, 0, 100, 36);

        await app.user.pointer({ target: trend, coords: { clientX: 5 } });
        expect(caption()).toContain(dayBefore);
        await app.user.unhover(trend);
        expect(caption()).toContain(today);

        await app.user.pointer([
            { target: trend, coords: { clientX: 5 }, keys: "[MouseLeft]" },
            { target: document.body },
        ]);
        expect(caption()).toContain(dayBefore);
        await app.user.click(screen.getByRole("button", { name: "Unpin Agent cost" }));
        expect(caption()).toContain(today);

        fireEvent.keyDown(trend, { key: "ArrowLeft" });
        expect(caption()).toContain(dayBefore);
        // Refresh means "show me now", so it also lets go of the pin.
        await app.user.click(screen.getByRole("button", { name: "Refresh data" }));
        await waitFor(() => expect(caption()).toContain(today));
    });

    it("narrows to the picked service, which is offered only where it applies", async () => {
        const app = createAdminApp({ grafana: true });
        const jobs = card({ id: "jobs", serviceId: "finchie", label: "Jobs", unit: "count" });
        app.api("/api/telemetry/metrics", () => json(metrics({ cards: [card({}), jobs] })));
        await app.open("/admin");
        await screen.findByText("GRAFANA LIVE");
        const strip = within(screen.getByRole("region", { name: "Services" }));
        const pick = (name: RegExp) => app.user.click(strip.getByRole("button", { name }));

        await pick(/^Finchie/);
        expect(panel().getAllByRole("listitem")).toEqual([tile("Jobs")]);
        await app.user.click(screen.getByRole("tab", { name: "Workspace" }));
        expect(strip.queryAllByRole("button")).toHaveLength(0);

        await app.user.click(screen.getByRole("tab", { name: "Metrics" }));
        await waitFor(() => expect(panel().getAllByRole("listitem")).toEqual([tile("Jobs")]));
        await pick(/^Hop/);
        expect(panel().getByText("No metrics for Hop yet.")).toBeTruthy();
    });
});
