import { Activity } from "lucide-react";
import type { TelemetryOverviewResponse } from "../../contracts/dashboard.ts";

interface TelemetryPanelProps {
    telemetry: TelemetryOverviewResponse | null;
    offline: boolean;
    fetchError: string | null;
}

export default function TelemetryPanel({ telemetry, offline, fetchError }: TelemetryPanelProps) {
    const hasError = Boolean(fetchError) || telemetry?.status === "error";
    const statusBadge = hasError
        ? "GRAFANA ERROR"
        : telemetry?.status === "ok"
        ? "GRAFANA LIVE"
        : offline
        ? "STATIC PROBE"
        : "GRAFANA PENDING";

    return (
        <section className={`border bg-surface p-5 ${hasError ? "border-seal/40" : "border-white/[0.09]"}`}>
            <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                    <Activity className={`mt-0.5 h-4 w-4 shrink-0 ${hasError ? "text-seal" : "text-signal"}`} />
                    <div className="space-y-1">
                        <h2 className="font-mono text-xs font-medium tracking-[0.16em] text-ink uppercase">
                            Grafana Cloud Metrics
                        </h2>
                        <p className="max-w-2xl font-mono text-xs leading-relaxed text-ink-2">
                            {fetchError
                                ?? (telemetry?.status === "ok"
                                    ? "Connected to Grafana Cloud Prometheus. Host vitals and Cloudflare Tunnel metrics will expand into this panel next."
                                    : telemetry?.message
                                        ?? "Ready for Grafana Cloud read-only Prometheus credentials (metrics:read) to stream host vitals and tunnel health.")}
                        </p>
                    </div>
                </div>
                <span
                    className={`border bg-void px-2 py-0.5 font-mono text-[10px] tracking-[0.12em] uppercase ${
                        hasError
                            ? "border-seal/50 text-seal"
                            : telemetry?.status === "ok"
                            ? "border-signal/40 text-signal"
                            : "border-white/10 text-ink-2"
                    }`}
                >
                    {statusBadge}
                </span>
            </div>
        </section>
    );
}
