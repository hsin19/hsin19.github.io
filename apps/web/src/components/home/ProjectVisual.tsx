import type { FeaturedProjectMeta } from "@hsin19/content";
import { useState } from "react";
import { ICONS } from "../../lib/icons.ts";

interface ProjectVisualProps {
    name: string;
    meta: FeaturedProjectMeta;
}

function FinchieSchematic({ tint }: { tint: string; }) {
    return (
        <div className="flex h-full flex-col justify-between gap-4">
            <div className="grid grid-cols-3 gap-2 font-mono text-[10px] tracking-wider uppercase">
                <div className="border border-white/10 bg-void/70 p-2.5">
                    <span className="block text-ink-3">WEB PWA</span>
                    <span className="mt-1 block" style={{ color: tint }}>SvelteKit · Push</span>
                </div>
                <div className="border border-white/10 bg-void/70 p-2.5">
                    <span className="block text-ink-3">CORE API</span>
                    <span className="mt-1 block text-ink">Go · Postgres</span>
                </div>
                <div className="border border-white/10 bg-void/70 p-2.5">
                    <span className="block text-ink-3">INGEST</span>
                    <span className="mt-1 block text-ink">.eml · gRPC OCR</span>
                </div>
            </div>

            <div className="relative border border-white/10 bg-void/65 p-3.5">
                <div className="mb-2 flex items-center justify-between font-mono text-[10px] text-ink-3">
                    <span>NET WORTH · BILLS · RECONCILED LEDGER</span>
                    <span style={{ color: tint }}>Δ 0.00 TWD</span>
                </div>
                <svg viewBox="0 0 360 88" className="h-20 w-full overflow-visible" aria-hidden="true">
                    <defs>
                        <linearGradient id="finchie-fill" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0%" stopColor={tint} stopOpacity="0.28" />
                            <stop offset="100%" stopColor={tint} stopOpacity="0" />
                        </linearGradient>
                    </defs>
                    <path
                        d="M0 74 L48 64 L96 68 L144 49 L192 53 L240 33 L288 26 L360 12 L360 88 L0 88 Z"
                        fill="url(#finchie-fill)"
                    />
                    <path
                        d="M0 74 L48 64 L96 68 L144 49 L192 53 L240 33 L288 26 L360 12"
                        fill="none"
                        stroke={tint}
                        strokeWidth="2"
                        className="transition-all duration-500"
                    />
                    <circle cx="240" cy="33" r="3" fill={tint} />
                    <circle cx="360" cy="12" r="4" fill={tint} />
                </svg>
            </div>
        </div>
    );
}

function ShowMeWaySchematic({ tint }: { tint: string; }) {
    const stops = [
        { time: "08:30", title: "SHINJUKU → HAKONE", tag: "BOOKED", highlight: true },
        { time: "12:15", title: "LOCAL DRIVER CARD", tag: "OFFLINE", highlight: false },
        { time: "18:00", title: "ENCRYPTED SHARE #KEY", tag: "E2E SYNC", highlight: true },
    ];

    return (
        <div className="flex h-full flex-col justify-between gap-3">
            <div className="flex items-center justify-between border border-white/10 bg-void/70 px-3 py-2 font-mono text-[10px] tracking-wider uppercase">
                <span className="text-ink-3">ITINERARY.YAML</span>
                <span style={{ color: tint }}>PWA · ZERO-SERVER E2E</span>
            </div>

            <ol className="relative space-y-2.5 pl-4 before:absolute before:top-2 before:bottom-2 before:left-[5px] before:w-px before:bg-white/15">
                {stops.map(stop => (
                    <li
                        key={stop.time}
                        className="relative flex items-center justify-between gap-3 border border-white/10 bg-void/65 px-3 py-2.5 font-mono text-[11px]"
                    >
                        <span
                            className="absolute top-1/2 -left-[15px] h-2 w-2 -translate-y-1/2 rounded-full border"
                            style={{
                                borderColor: stop.highlight ? tint : "rgba(255,255,255,0.3)",
                                backgroundColor: stop.highlight ? tint : "#060708",
                            }}
                        />
                        <div className="flex items-center gap-3 overflow-hidden">
                            <span className="text-ink-3">{stop.time}</span>
                            <span className="truncate text-ink">{stop.title}</span>
                        </div>
                        <span
                            className="shrink-0 border px-1.5 py-0.5 text-[9px] tracking-wider"
                            style={{
                                borderColor: stop.highlight ? `${tint}55` : "rgba(255,255,255,0.12)",
                                color: stop.highlight ? tint : "#8b9490",
                            }}
                        >
                            {stop.tag}
                        </span>
                    </li>
                ))}
            </ol>
        </div>
    );
}

function TeamsGatewaySchematic({ tint }: { tint: string; }) {
    return (
        <div className="flex h-full flex-col justify-between gap-3">
            <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 font-mono text-[10px]">
                <div className="border border-white/10 bg-void/70 p-3">
                    <span className="block text-ink-3 uppercase">SOURCE</span>
                    <span className="mt-1 block text-xs text-ink">Teams Trouter</span>
                    <span className="mt-0.5 block text-[10px] text-ink-3">Personal Live</span>
                </div>

                <div className="flex flex-col items-center gap-1 px-1" style={{ color: tint }}>
                    <span>──▶</span>
                    <span>◀──</span>
                </div>

                <div className="border border-white/15 bg-void/80 p-3" style={{ borderColor: `${tint}55` }}>
                    <span className="block text-ink-3 uppercase">.NET GATEWAY</span>
                    <span className="mt-1 block text-xs text-ink">REST · SSE · /mcp</span>
                    <span className="mt-0.5 block text-[10px]" style={{ color: tint }}>OTel + Aspire</span>
                </div>
            </div>

            <div className="grid grid-cols-2 gap-2 font-mono text-[10px]">
                <div className="border border-white/10 bg-void/65 px-3 py-2.5">
                    <span className="block text-ink-3 uppercase">RELAY · NATIVE AOT</span>
                    <span className="mt-1 block text-ink">Slack ↔ Teams Edit/Del</span>
                </div>
                <div className="border border-white/10 bg-void/65 px-3 py-2.5">
                    <span className="block text-ink-3 uppercase">CLIENTS</span>
                    <span className="mt-1 block text-ink">MCP Agents · Python SDK</span>
                </div>
            </div>
        </div>
    );
}

function HomelabSchematic({ tint }: { tint: string; }) {
    const layers = [
        { label: "EDGE", value: "CF Tunnel · Access", note: "0 open ports" },
        { label: "HOST", value: "Mac mini · Compose", note: "Segmented networks" },
        { label: "OBSERVE", value: "Alloy → Grafana", note: "Metrics · Logs · Traces" },
    ];
    const pipeline = ["git push", "validate", "runner deploy", "reconcile"];

    return (
        <div className="flex h-full flex-col justify-between gap-3">
            <div className="grid grid-cols-3 gap-2 font-mono text-[10px]">
                {layers.map(layer => (
                    <div key={layer.label} className="border border-white/10 bg-void/70 p-2.5">
                        <span className="block tracking-wider text-ink-3 uppercase">{layer.label}</span>
                        <span className="mt-1 block text-ink">{layer.value}</span>
                        <span className="mt-0.5 block text-ink-3">{layer.note}</span>
                    </div>
                ))}
            </div>

            <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5 border border-white/10 bg-void/65 px-3 py-2.5 font-mono text-[10px] uppercase">
                <span className="mr-1 tracking-wider text-ink-3">GITOPS</span>
                {pipeline.map((step, index) => (
                    <span key={step} className="flex items-center gap-2">
                        {index > 0 && <span style={{ color: tint }}>→</span>}
                        <span className="text-ink">{step}</span>
                    </span>
                ))}
            </div>

            <div className="grid grid-cols-2 gap-2 font-mono text-[10px]">
                <div className="border border-white/10 bg-void/65 px-3 py-2.5">
                    <span className="block text-ink-3 uppercase">SECRETS · IAC</span>
                    <span className="mt-1 block text-ink">SOPS + age · OpenTofu</span>
                </div>
                <div className="border bg-void/65 px-3 py-2.5" style={{ borderColor: `${tint}55` }}>
                    <span className="block text-ink-3 uppercase">BACKUPS · R2</span>
                    <span className="mt-1 block" style={{ color: tint }}>Encrypted · Bucket-locked</span>
                </div>
            </div>
        </div>
    );
}

export default function ProjectVisual({ name, meta }: ProjectVisualProps) {
    const [spot, setSpot] = useState({ x: 65, y: 35, active: false });

    const onPointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
        const rect = event.currentTarget.getBoundingClientRect();
        const x = ((event.clientX - rect.left) / rect.width) * 100;
        const y = ((event.clientY - rect.top) / rect.height) * 100;
        setSpot({ x, y, active: true });
    };

    return (
        <div
            onPointerMove={onPointerMove}
            onPointerLeave={() => setSpot(prev => ({ ...prev, active: false }))}
            className="group relative flex flex-col justify-between overflow-hidden border border-white/[0.1] bg-surface p-5 transition-colors duration-300 hover:border-white/20 sm:p-6"
        >
            <div
                className="pointer-events-none absolute inset-0 transition-opacity duration-300"
                style={{
                    opacity: spot.active ? 1 : 0.45,
                    background: `radial-gradient(280px circle at ${spot.x}% ${spot.y}%, ${meta.tint}24, transparent 70%)`,
                }}
                aria-hidden="true"
            />

            <div className="relative z-10 mb-5 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                    <span className="flex h-10 w-10 items-center justify-center border border-white/12 bg-void p-2">
                        <img src={ICONS[meta.icon]} alt={`${name} mark`} className="h-full w-full object-contain" />
                    </span>
                    <div>
                        <span className="block font-mono text-[10px] tracking-[0.18em] text-ink-3 uppercase">SYSTEM VIEW</span>
                        <span className="block font-mono text-xs text-ink">{name}</span>
                    </div>
                </div>
                <span
                    className="h-2 w-2 rounded-full"
                    style={{ backgroundColor: meta.tint, boxShadow: `0 0 12px ${meta.tint}` }}
                    aria-hidden="true"
                />
            </div>

            <div className="relative z-10 flex-1">
                {meta.visual === "finchie" && <FinchieSchematic tint={meta.tint} />}
                {meta.visual === "homelab" && <HomelabSchematic tint={meta.tint} />}
                {meta.visual === "show-me-way" && <ShowMeWaySchematic tint={meta.tint} />}
                {meta.visual === "teams-gateway" && <TeamsGatewaySchematic tint={meta.tint} />}
            </div>

            <div className="relative z-10 mt-5 border-t border-white/[0.08] pt-3 font-mono text-[10px] tracking-[0.06em] text-ink-3">
                {meta.architecture}
            </div>
        </div>
    );
}
