import { services } from "@hsin19/content";
import {
    Activity,
    ArrowUpRight,
} from "lucide-react";
import type {
    ServiceHealth,
    TelemetryOverviewResponse,
} from "../../contracts/dashboard.ts";
import { ICONS } from "../../lib/icons.ts";
import { GitHubIcon } from "../BrandIcons.tsx";

interface TelemetryPanelProps {
    telemetry: TelemetryOverviewResponse | null;
    localHealth: Record<string, ServiceHealth>;
    offline: boolean;
    fetchError: string | null;
}

function hostOf(href: string): string {
    try {
        return new URL(href).host.replace(/^www\./, "");
    } catch {
        return href;
    }
}

export default function TelemetryPanel({ telemetry, localHealth, offline, fetchError }: TelemetryPanelProps) {
    const telemetryById = new Map((telemetry?.services ?? []).map(item => [item.id, item]));
    const hasError = Boolean(fetchError) || telemetry?.status === "error";
    const statusBadge = hasError
        ? "GRAFANA ERROR"
        : telemetry?.status === "ok"
        ? "GRAFANA LIVE"
        : offline
        ? "STATIC PROBE"
        : "GRAFANA PENDING";

    return (
        <div className="space-y-6">
            <section className="border border-white/[0.09] bg-surface">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.08] px-4 py-3">
                    <div>
                        <h2 className="font-mono text-xs font-medium tracking-[0.16em] text-ink uppercase">
                            Service Launcher &amp; Probes
                        </h2>
                        <p className="mt-0.5 font-mono text-[11px] text-ink-3">
                            Live public apps, edge utilities, and homelab services
                        </p>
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

                <ul className="grid divide-y divide-white/[0.07] sm:grid-cols-2 lg:grid-cols-3 sm:divide-y-0">
                    {services.map(service => {
                        const remote = telemetryById.get(service.id);
                        const fallback = localHealth[service.id];
                        const state = remote?.state ?? fallback?.state ?? "ready";
                        const label = remote?.label ?? fallback?.label ?? service.scope;

                        const dotClass = state === "down" || state === "unreachable"
                            ? "bg-seal"
                            : state === "standby" || state === "degraded"
                            ? "bg-amber-400"
                            : "bg-signal";

                        return (
                            <li
                                key={service.id}
                                className="border-white/[0.07] sm:border-r sm:border-b"
                            >
                                <a
                                    href={service.href}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="group flex h-full flex-col justify-between gap-4 p-4 transition-colors hover:bg-surface-hover"
                                >
                                    <div className="flex items-start justify-between gap-3">
                                        <div className="flex items-center gap-3">
                                            <span className="flex h-9 w-9 shrink-0 items-center justify-center border border-white/10 bg-void p-1.5">
                                                {service.icon ? (
                                                    <img
                                                        src={ICONS[service.icon]}
                                                        alt=""
                                                        className="h-full w-full object-contain"
                                                    />
                                                ) : service.id === "github" ? <GitHubIcon className="h-4 w-4 text-ink" /> : (
                                                    <span className="font-mono text-xs text-ink">
                                                        {service.name.slice(0, 2).toUpperCase()}
                                                    </span>
                                                )}
                                            </span>
                                            <div>
                                                <span className="block text-sm font-medium text-ink">
                                                    {service.name}
                                                </span>
                                                <span className="block text-xs text-ink-2">
                                                    {service.note}
                                                </span>
                                            </div>
                                        </div>
                                        <ArrowUpRight className="h-4 w-4 shrink-0 text-ink-3 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-signal" />
                                    </div>

                                    <div className="flex items-center justify-between gap-2 font-mono text-[10px] tracking-[0.08em] text-ink-3">
                                        <span className="truncate">{hostOf(service.href)}</span>
                                        <span className="inline-flex shrink-0 items-center gap-1.5 uppercase">
                                            <span className={`h-1.5 w-1.5 rounded-full ${dotClass}`} />
                                            <span>{label}</span>
                                        </span>
                                    </div>
                                </a>
                            </li>
                        );
                    })}
                </ul>
            </section>

            <section className={`border bg-surface p-5 ${hasError ? "border-seal/40" : "border-white/[0.09]"}`}>
                <div className="flex items-start gap-3">
                    <Activity className={`mt-0.5 h-4 w-4 shrink-0 ${hasError ? "text-seal" : "text-signal"}`} />
                    <div className="space-y-1">
                        <h2 className="font-mono text-xs font-medium tracking-[0.16em] text-ink uppercase">
                            Grafana Cloud Metrics &amp; Logs
                        </h2>
                        <p className="max-w-2xl font-mono text-xs leading-relaxed text-ink-2">
                            {fetchError
                                ?? (telemetry?.status === "ok"
                                    ? "Connected to Grafana Cloud Prometheus. Host vitals, Cloudflare Tunnel metrics, and Loki log streaming will expand into this panel next."
                                    : telemetry?.message
                                        ?? "Ready for Grafana Cloud read-only Prometheus and Loki credentials (metrics:read, logs:read) to stream host vitals, tunnel health, and container logs.")}
                        </p>
                    </div>
                </div>
            </section>
        </div>
    );
}
