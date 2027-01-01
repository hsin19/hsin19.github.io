import type { HomelabNetwork, HomelabService } from "@hsin19/content";
import { useLayoutEffect, useRef, useState } from "react";
import { ICONS } from "../../lib/icons.ts";
import { useMediaQuery } from "../../lib/use-media-query.ts";
import { GLASS } from "../admin/Panel.tsx";
import ProjectLinks from "./ProjectLinks.tsx";

interface PatchPanelProps {
    networks: HomelabNetwork[];
    services: HomelabService[];
    /** Open on arrival where the details have their own column. */
    initialServiceId: string;
}

const ROW_GRID = "grid grid-cols-[minmax(0,1fr)_11rem] sm:grid-cols-[minmax(0,1fr)_20rem]";

/** Tailwind's `lg`, where the details move from between the rows to a column beside them. */
const DETAILS_BESIDE = "(min-width: 64rem)";

/** Services as rows, networks as vertical rails, and a dot wherever a service is attached. */
export default function PatchPanel({ networks, services, initialServiceId }: PatchPanelProps) {
    const detailsBeside = useMediaQuery(DETAILS_BESIDE);
    const [pickedId, setPickedId] = useState<string | null>(null);
    // Between the rows, an open service would cut the map in two before anyone has seen it whole.
    const selectedId = pickedId ?? (detailsBeside ? initialServiceId : null);
    const selected = services.find((service) => service.id === selectedId);
    const pressed = useRef<{ button: HTMLButtonElement; top: number } | null>(null);

    // On small screens the details open between rows, so closing one above would push the pressed row off screen.
    useLayoutEffect(() => {
        if (!pressed.current) return;
        const { button, top } = pressed.current;
        pressed.current = null;
        const shift = button.getBoundingClientRect().top - top;
        if (shift !== 0) window.scrollBy({ top: shift, behavior: "instant" });
    }, [selectedId]);

    const railClass = (id: string) =>
        selected?.networks.includes(id) ? "bg-aether/60" : "bg-white/15";

    return (
        <div
            className={`relative overflow-hidden [overflow-anchor:none] lg:min-h-[34rem] lg:pr-[25rem] ${GLASS.plain}`}
        >
            <div className={`${ROW_GRID} border-b border-white/10 lg:border-r`} aria-hidden="true">
                <span className="px-3 py-3 font-mono text-[11px] text-white/65 sm:px-5">
                    Service
                </span>
                <div className="grid grid-cols-4">
                    {networks.map((network) => (
                        <span
                            key={network.id}
                            className={`py-3 text-center font-mono text-[9px] transition-colors sm:text-xs ${selected?.networks.includes(network.id) ? "text-aether" : "text-white/65"}`}
                        >
                            {network.name}
                        </span>
                    ))}
                </div>
            </div>

            <ul aria-label="Services and their networks">
                {services.map((service) => {
                    const isSelected = service.id === selectedId;
                    const ports = service.networks.map((id) =>
                        networks.findIndex((network) => network.id === id),
                    );
                    const center = (index: number) => ((index + 0.5) / networks.length) * 100;
                    return (
                        <li key={service.id}>
                            <button
                                type="button"
                                aria-expanded={isSelected}
                                aria-controls={`service-${service.id}`}
                                onClick={(event) => {
                                    pressed.current = {
                                        button: event.currentTarget,
                                        top: event.currentTarget.getBoundingClientRect().top,
                                    };
                                    setPickedId(isSelected && !detailsBeside ? null : service.id);
                                }}
                                className={`${ROW_GRID} w-full text-left transition-colors lg:min-h-18 lg:border-r lg:border-white/10 ${isSelected ? "bg-white/[0.09]" : "hover:bg-white/[0.04]"}`}
                            >
                                <span className="flex min-w-0 items-center gap-2.5 px-3 py-3.5 sm:px-5">
                                    <span
                                        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-white/15 bg-sky-deep/70 p-1 sm:h-8 sm:w-8 sm:p-1.5"
                                        aria-hidden="true"
                                    >
                                        {service.icon ? (
                                            <img
                                                src={ICONS[service.icon]}
                                                alt=""
                                                className="h-full w-full object-contain"
                                            />
                                        ) : (
                                            <span className="h-1.5 w-1.5 rounded-full bg-white/50" />
                                        )}
                                    </span>
                                    <span className="min-w-0">
                                        <span className="block text-sm font-medium text-white">
                                            {service.name}
                                        </span>
                                        <span className="block text-xs text-white/65">
                                            {service.role}
                                        </span>
                                    </span>
                                    <span className="sr-only">
                                        , on{" "}
                                        {service.networks
                                            .map(
                                                (id) =>
                                                    networks.find((network) => network.id === id)
                                                        ?.name,
                                            )
                                            .join(", ")}
                                    </span>
                                </span>

                                <span className="relative grid grid-cols-4" aria-hidden="true">
                                    {isSelected && (
                                        <span
                                            className="absolute top-1/2 h-0.5 -translate-y-1/2 bg-aether"
                                            style={{
                                                left: `${center(Math.min(...ports))}%`,
                                                right: `${100 - center(Math.max(...ports))}%`,
                                            }}
                                        />
                                    )}
                                    {networks.map((network) => (
                                        <span
                                            key={network.id}
                                            className="relative flex items-center justify-center"
                                        >
                                            <span
                                                className={`absolute inset-y-0 left-1/2 w-px -translate-x-1/2 transition-colors ${railClass(network.id)}`}
                                            />
                                            {service.networks.includes(network.id) && (
                                                <span
                                                    className={`relative h-3 w-3 rounded-full border-2 transition-colors ${isSelected ? "border-aether bg-aether" : "border-white/60 bg-sky-deep"}`}
                                                />
                                            )}
                                        </span>
                                    ))}
                                </span>
                            </button>

                            <div
                                id={`service-${service.id}`}
                                hidden={!isSelected}
                                className="border-y border-white/10 bg-void/50 px-3 py-6 sm:px-5 lg:absolute lg:inset-y-0 lg:right-0 lg:w-[25rem] lg:border-0 lg:bg-transparent lg:p-8"
                            >
                                <h3 className="font-display text-2xl font-semibold tracking-[0.03em] text-white">
                                    {service.name}
                                </h3>
                                <p className="mt-3 text-[15px] leading-relaxed text-white/90">
                                    {service.summary}
                                </p>
                                <dl className="mt-6 divide-y divide-white/10 border-t border-white/10">
                                    {service.details.map((detail) => (
                                        <div
                                            key={detail.label}
                                            className="grid grid-cols-[4rem_1fr] gap-3 py-3.5"
                                        >
                                            <dt className="font-mono text-xs leading-6 text-sunlit">
                                                {detail.label}
                                            </dt>
                                            <dd className="text-sm leading-6 text-white/75">
                                                {detail.value}
                                            </dd>
                                        </div>
                                    ))}
                                </dl>
                                <ProjectLinks id={service.project} className="mt-5" />
                            </div>
                        </li>
                    );
                })}
            </ul>
        </div>
    );
}
