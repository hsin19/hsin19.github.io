import { services } from "@hsin19/content";
import type { ServiceState, TelemetryOverviewResponse } from "@hsin19/worker/contracts";
import { ICONS } from "../../lib/icons.ts";

interface ServiceStripProps {
    telemetry: TelemetryOverviewResponse | null;
    /** Why live status is missing; without it a failed check would look like services that are simply not probed. */
    error: string | null;
    selectedId: string | null;
    onSelect: (id: string | null) => void;
}

const STATE: Record<ServiceState, { dot: string; label: string }> = {
    online: { dot: "bg-signal", label: "ONLINE" },
    degraded: { dot: "bg-amber-400", label: "DEGRADED" },
    "no-data": { dot: "bg-amber-400", label: "NO DATA" },
    down: { dot: "bg-seal", label: "DOWN" },
};

export default function ServiceStrip({
    telemetry,
    error,
    selectedId,
    onSelect,
}: ServiceStripProps) {
    return (
        <section aria-label="Services">
            <ul className="flex snap-x gap-3 overflow-x-auto">
                {services.map((service) => {
                    const state = telemetry?.states[service.id];
                    // Where a service runs is not a health claim, so that gets no color.
                    const { dot, label } = state
                        ? STATE[state]
                        : { dot: "bg-white/25", label: service.scope.toUpperCase() };
                    const selected = selectedId === service.id;

                    return (
                        <li
                            key={service.id}
                            title={`${service.name} · ${label}`}
                            className="shrink-0 snap-start"
                        >
                            <button
                                type="button"
                                aria-pressed={selected}
                                onClick={() => onSelect(selected ? null : service.id)}
                                className={`relative flex items-center gap-3 border p-3 -outline-offset-2 transition-colors sm:pr-8 ${selected ? "border-signal bg-signal/10" : "border-white/[0.09] bg-surface hover:border-white/25"}`}
                            >
                                {service.icon ? (
                                    <img
                                        src={ICONS[service.icon]}
                                        alt=""
                                        className="h-12 w-12 object-contain"
                                    />
                                ) : (
                                    <span
                                        className="flex h-12 w-12 items-center justify-center font-mono text-base text-ink"
                                        aria-hidden="true"
                                    >
                                        {service.name.slice(0, 2).toUpperCase()}
                                    </span>
                                )}
                                <span className="text-sm font-medium whitespace-nowrap text-ink max-sm:sr-only">
                                    {service.name}
                                </span>
                                <span className="sr-only">{label}</span>
                                <span
                                    className={`absolute top-2 right-2 h-2 w-2 rounded-full ${dot}`}
                                    aria-hidden="true"
                                />
                            </button>
                        </li>
                    );
                })}
            </ul>
            {error && (
                <p className="mt-2 font-mono text-[11px] text-seal">
                    Service status unavailable: {error}
                </p>
            )}
        </section>
    );
}
