import { services } from "@hsin19/content";
import type {
    ServiceHealth,
    TelemetryOverviewResponse,
    TelemetryServiceState,
} from "../../contracts/dashboard.ts";
import { ICONS } from "../../lib/icons.ts";

interface ServiceStripProps {
    telemetry: TelemetryOverviewResponse | null;
    localHealth: Record<string, ServiceHealth>;
    /** Why live status is missing; without it a failed check would look like services that are simply not probed. */
    error: string | null;
}

// Only measured states get a color; anything else is a static scope label, not a health claim.
const STATE_DOT: Partial<Record<TelemetryServiceState | ServiceHealth["state"], string>> = {
    "online": "bg-signal",
    "degraded": "bg-amber-400",
    "no-data": "bg-amber-400",
    "down": "bg-seal",
    "unreachable": "bg-seal",
};

export default function ServiceStrip({ telemetry, localHealth, error }: ServiceStripProps) {
    const telemetryById = new Map((telemetry?.services ?? []).map(item => [item.id, item]));

    return (
        <section aria-label="Services">
            <ul className="flex snap-x gap-3 overflow-x-auto">
                {services.map(service => {
                    const remote = telemetryById.get(service.id);
                    const fallback = localHealth[service.id];
                    const state = remote?.state ?? fallback?.state ?? "ready";
                    const label = remote?.label ?? fallback?.label ?? service.scope;

                    return (
                        <li
                            key={service.id}
                            title={`${service.name} · ${label}`}
                            className="relative flex shrink-0 snap-start items-center gap-3 border border-white/[0.09] bg-surface p-3 sm:pr-8"
                        >
                            {service.icon
                                ? <img src={ICONS[service.icon]} alt="" className="h-12 w-12 object-contain" />
                                : (
                                    <span className="flex h-12 w-12 items-center justify-center font-mono text-base text-ink" aria-hidden="true">
                                        {service.name.slice(0, 2).toUpperCase()}
                                    </span>
                                )}
                            <span className="text-sm font-medium whitespace-nowrap text-ink max-sm:sr-only">
                                {service.name}
                            </span>
                            <span className="sr-only">{label}</span>
                            <span className={`absolute top-2 right-2 h-2 w-2 rounded-full ${STATE_DOT[state] ?? "bg-white/25"}`} aria-hidden="true" />
                        </li>
                    );
                })}
            </ul>
            {error && <p className="mt-2 font-mono text-[11px] text-seal">Service status unavailable: {error}</p>}
        </section>
    );
}
