import { services } from "@hsin19/content";
import type { ServiceState, TelemetryOverviewResponse } from "@hsin19/worker/contracts";
import { ICONS } from "../../lib/icons.ts";
import { GLASS } from "./Panel.tsx";

interface ServiceStripProps {
    telemetry: TelemetryOverviewResponse | null;
    /** Why live status is missing; without it a failed check would look like services that are simply not probed. */
    error: string | null;
    selectedId: string | null;
    onSelect: (id: string | null) => void;
}

const STATE: Record<ServiceState, { dot: string; label: string }> = {
    online: { dot: "bg-signal", label: "Online" },
    degraded: { dot: "bg-amber-400", label: "Degraded" },
    "no-data": { dot: "bg-amber-400", label: "No data" },
    down: { dot: "bg-red-400", label: "Down" },
};

export default function ServiceStrip({
    telemetry,
    error,
    selectedId,
    onSelect,
}: ServiceStripProps) {
    return (
        <section aria-label="Services">
            <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3 sm:gap-3 lg:grid-cols-6">
                {services.map((service) => {
                    const state = telemetry?.states[service.id];
                    // Where a service runs is not a health claim, so that gets no color.
                    const { dot, label } = state
                        ? STATE[state]
                        : { dot: "bg-white/35", label: service.scope };
                    const selected = selectedId === service.id;

                    return (
                        <li key={service.id} className="min-w-0">
                            <button
                                type="button"
                                aria-pressed={selected}
                                onClick={() => onSelect(selected ? null : service.id)}
                                className={`flex h-full w-full items-center gap-2.5 p-2.5 text-left transition-colors sm:gap-3 sm:p-4 ${selected ? GLASS.selected : `${GLASS.plain} hover:border-white/35`}`}
                            >
                                {service.icon && (
                                    <img
                                        src={ICONS[service.icon]}
                                        alt=""
                                        className="h-8 w-8 shrink-0 rounded-lg object-contain sm:h-9 sm:w-9"
                                    />
                                )}
                                <span className="min-w-0 max-w-full">
                                    <span className="block truncate text-[13px] font-medium text-white sm:text-sm">
                                        {service.name}
                                    </span>
                                    <span className="mt-0.5 flex items-center gap-1.5 text-xs text-white/65">
                                        <span
                                            className={`h-1.5 w-1.5 shrink-0 rounded-full ${dot}`}
                                            aria-hidden="true"
                                        />
                                        <span className="truncate first-letter:uppercase">
                                            {label}
                                        </span>
                                    </span>
                                </span>
                            </button>
                        </li>
                    );
                })}
            </ul>
            {error && (
                <p className="mt-3 text-xs text-red-400">Service status unavailable: {error}</p>
            )}
        </section>
    );
}
