import type { FeaturedProjectMeta } from "@hsin19/content";
import { useRef } from "react";
import { ICONS } from "../../lib/icons.ts";

interface ProjectVisualProps {
    name: string;
    meta: FeaturedProjectMeta;
}

function FlowDivider({ label, tint }: { label: string; tint: string }) {
    return (
        <div className="flex items-center justify-center gap-2 font-mono text-[10px] tracking-wider text-ink-3 uppercase">
            <span style={{ color: tint }}>↓</span>
            <span>{label}</span>
            <span style={{ color: tint }}>↓</span>
        </div>
    );
}

function FinchieSchematic({ tint }: { tint: string }) {
    return (
        <div className="flex flex-col gap-2.5 font-mono">
            <div className="grid grid-cols-2 gap-2.5">
                <div className="min-w-0 border border-white/10 bg-void/70 p-3">
                    <span className="block text-[10px] tracking-wider text-ink-3 uppercase">
                        USER / AGENT
                    </span>
                    <span className="mt-1 block text-xs text-ink">Browser · CLI</span>
                </div>
                <div className="min-w-0 border border-white/10 bg-void/70 p-3">
                    <span className="block text-[10px] tracking-wider text-ink-3 uppercase">
                        BANK EMAILS
                    </span>
                    <span className="mt-1 block text-xs text-ink">CF Email Worker</span>
                </div>
            </div>

            <FlowDivider label="CF Access + Tunnel" tint={tint} />

            <div className="space-y-2 border border-dashed border-white/15 bg-void/40 p-3">
                <div className="border bg-void/80 px-3.5 py-3" style={{ borderColor: `${tint}55` }}>
                    <span className="block text-[10px] tracking-wider text-ink-3 uppercase">
                        GO BACKEND
                    </span>
                    <span className="mt-1 block text-xs text-ink">
                        API + Embedded SvelteKit PWA
                    </span>
                </div>

                <div className="grid grid-cols-2 gap-2.5 text-center text-[10px] tracking-wider text-ink-3 uppercase">
                    <span className="flex items-center justify-center gap-1.5">
                        <span style={{ color: tint }}>↓</span>
                        <span>SQL</span>
                    </span>
                    <span className="flex items-center justify-center gap-1.5">
                        <span style={{ color: tint }}>⇄</span>
                        <span>buf gRPC</span>
                    </span>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                    <div className="min-w-0 border border-white/10 bg-void/80 p-3">
                        <div className="flex items-baseline justify-between gap-2">
                            <span className="text-[10px] tracking-wider text-ink-3 uppercase">
                                POSTGRESQL
                            </span>
                            <span
                                className="shrink-0 text-[11px] font-medium"
                                style={{ color: tint }}
                            >
                                Δ 0.00
                            </span>
                        </div>
                        <span className="mt-1 block text-xs text-ink">Originals + Ledger</span>
                    </div>

                    <div className="min-w-0 border border-white/10 bg-void/80 p-3">
                        <span className="block text-[10px] tracking-wider text-ink-3 uppercase">
                            PYTHON PARSER
                        </span>
                        <span className="mt-1 block text-xs text-ink">
                            PDF / OCR · 8 Institutions
                        </span>
                    </div>
                </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border border-white/10 bg-void/65 px-3 py-2 text-[10px] tracking-wider text-ink-3 uppercase">
                <span>CONTRACTS · OpenAPI + buf gRPC</span>
                <span className="text-ink-2">CI fails on drift</span>
            </div>
        </div>
    );
}

function ShowMeWaySchematic({ tint }: { tint: string }) {
    const stops = [
        { time: "08:30", title: "SHINJUKU → HAKONE", tag: "OFFLINE", highlight: true },
        { time: "12:15", title: "LOCAL DRIVER CARD", tag: "GEMINI UNDO", highlight: false },
    ];

    return (
        <div className="flex flex-col gap-2.5 font-mono">
            <div className="space-y-2.5 border border-white/10 bg-void/55 p-3">
                <div className="flex items-center justify-between gap-2 text-[10px] tracking-wider uppercase">
                    <span className="text-ink-3">ITINERARY.YAML</span>
                    <span style={{ color: tint }}>PURE DOMAIN · OFFLINE PWA</span>
                </div>

                <ol className="relative space-y-2 pl-4 before:absolute before:top-2 before:bottom-2 before:left-[5px] before:w-px before:bg-white/15">
                    {stops.map((stop) => (
                        <li
                            key={stop.time}
                            className="relative flex items-center justify-between gap-2 border border-white/10 bg-void/80 px-2.5 py-2.5 text-xs sm:gap-3 sm:px-3"
                        >
                            <span
                                className="absolute top-1/2 -left-[15px] h-2 w-2 -translate-y-1/2 rounded-full border"
                                style={{
                                    borderColor: stop.highlight ? tint : "rgba(255,255,255,0.3)",
                                    backgroundColor: stop.highlight ? tint : "#060708",
                                }}
                            />
                            <div className="flex min-w-0 items-center gap-2 sm:gap-2.5">
                                <span className="text-ink-3">{stop.time}</span>
                                <span className="text-ink">{stop.title}</span>
                            </div>
                            <span
                                className="shrink-0 border px-1 py-0.5 text-[9px] tracking-wider sm:px-1.5"
                                style={{
                                    borderColor: stop.highlight
                                        ? `${tint}55`
                                        : "rgba(255,255,255,0.12)",
                                    color: stop.highlight ? tint : "#8b9490",
                                }}
                            >
                                {stop.tag}
                            </span>
                        </li>
                    ))}
                </ol>
            </div>

            <FlowDivider label="Zero App Server · Direct Client Flows" tint={tint} />

            <div className="grid grid-cols-2 gap-2.5">
                <div className="min-w-0 border border-white/10 bg-void/70 p-3">
                    <span className="block text-[10px] tracking-wider text-ink-3 uppercase">
                        GOOGLE DRIVE
                    </span>
                    <span className="mt-1 block text-xs text-ink">Fingerprint Sync</span>
                    <span className="mt-0.5 block text-[11px] text-ink-3">No silent overwrite</span>
                </div>
                <div className="min-w-0 border border-white/10 bg-void/70 p-3">
                    <span className="block text-[10px] tracking-wider text-ink-3 uppercase">
                        CF WORKER SHARE
                    </span>
                    <span className="mt-1 block text-xs text-ink">Ciphertext Only</span>
                    <span className="mt-0.5 block text-[11px] text-ink-3">#Key stays in URL</span>
                </div>
            </div>
        </div>
    );
}

function TeamsGatewaySchematic({ tint }: { tint: string }) {
    const testLayers = ["Faked-Socket Unit", "SQLite + Postgres", "Daily Live Canary"];

    return (
        <div className="flex flex-col gap-2.5 font-mono">
            <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2">
                <div className="min-w-0 border border-white/10 bg-void/70 p-3.5">
                    <span className="block text-[10px] tracking-wider text-ink-3 uppercase">
                        PERSONAL TEAMS
                    </span>
                    <span className="mt-1 block text-xs text-ink">Trouter Channel</span>
                    <span className="mt-0.5 block text-[11px] text-ink-3">No official bot API</span>
                </div>

                <div
                    className="flex flex-col items-center gap-0.5 px-1 text-xs"
                    style={{ color: tint }}
                >
                    <span>──▶</span>
                    <span>◀──</span>
                </div>

                <div
                    className="min-w-0 border bg-void/80 p-3.5"
                    style={{ borderColor: `${tint}55` }}
                >
                    <span className="block text-[10px] tracking-wider text-ink-3 uppercase">
                        .NET GATEWAY
                    </span>
                    <span className="mt-1 block text-xs text-ink">Single-Writer Log</span>
                    <span className="mt-0.5 block text-[11px]" style={{ color: tint }}>
                        Aspire · OTel
                    </span>
                </div>
            </div>

            <FlowDivider label="Developer Surfaces" tint={tint} />

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                <div className="min-w-0 border border-white/10 bg-void/70 p-3">
                    <span className="block text-[10px] tracking-wider text-ink-3 uppercase">
                        APIS & EVENTS
                    </span>
                    <span className="mt-1 block text-xs text-ink">REST · SSE · HMAC</span>
                </div>
                <div className="min-w-0 border border-white/10 bg-void/70 p-3">
                    <span className="block text-[10px] tracking-wider text-ink-3 uppercase">
                        SLACK RELAY
                    </span>
                    <span className="mt-1 block text-xs text-ink">Native AOT · Edit/Del</span>
                </div>
                <div className="min-w-0 border border-white/10 bg-void/70 p-3">
                    <span className="block text-[10px] tracking-wider text-ink-3 uppercase">
                        AGENTS / SDK
                    </span>
                    <span className="mt-1 block text-xs text-ink">/mcp · Python</span>
                </div>
            </div>

            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 border border-white/10 bg-void/65 px-3 py-2 text-[10px] tracking-wider uppercase">
                <span className="mr-1 text-ink-3">TESTS</span>
                {testLayers.map((layer, index) => (
                    <span key={layer} className="flex items-center gap-2">
                        {index > 0 && <span style={{ color: tint }}>·</span>}
                        <span className="text-ink-2">{layer}</span>
                    </span>
                ))}
            </div>
        </div>
    );
}

function HomelabSchematic({ tint }: { tint: string }) {
    const pipeline = ["git push", "validate", "runner deploy", "reconcile"];
    const pillars = [
        { label: "SECRETS", value: "Split SOPS + age" },
        { label: "OBSERVE", value: "Alloy → Grafana" },
        { label: "DR BACKUPS", value: "Bucket-locked R2" },
    ];

    return (
        <div className="flex flex-col gap-2.5 font-mono">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 border border-white/10 bg-void/70 px-3 py-2.5 text-[11px] uppercase">
                <span className="mr-1 text-[10px] tracking-wider text-ink-3">GITOPS</span>
                {pipeline.map((step, index) => (
                    <span key={step} className="flex items-center gap-2">
                        {index > 0 && <span style={{ color: tint }}>→</span>}
                        <span className="text-ink">{step}</span>
                    </span>
                ))}
            </div>

            <FlowDivider label="OpenTofu IaC · Weekly Drift Check" tint={tint} />

            <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 border border-dashed border-white/15 bg-void/40 p-3">
                <div className="min-w-0 border border-white/10 bg-void/80 p-3">
                    <span className="block text-[10px] tracking-wider text-ink-3 uppercase">
                        CF EDGE · 0 PORTS
                    </span>
                    <span className="mt-1 block text-xs text-ink">Tunnel · WAF · Access</span>
                </div>

                <span className="px-0.5 text-xs" style={{ color: tint }}>
                    →
                </span>

                <div className="min-w-0 border border-white/10 bg-void/80 p-3">
                    <span className="block text-[10px] tracking-wider text-ink-3 uppercase">
                        MAC MINI HOST
                    </span>
                    <span className="mt-1 block text-xs text-ink">Segmented Compose</span>
                </div>
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                {pillars.map((pillar) => (
                    <div
                        key={pillar.label}
                        className="min-w-0 border border-white/10 bg-void/70 p-3"
                    >
                        <span className="block text-[10px] tracking-wider text-ink-3 uppercase">
                            {pillar.label}
                        </span>
                        <span className="mt-1 block text-xs text-ink">{pillar.value}</span>
                    </div>
                ))}
            </div>
        </div>
    );
}

export default function ProjectVisual({ name, meta }: ProjectVisualProps) {
    const spotRef = useRef<HTMLDivElement>(null);

    const onPointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
        const spotEl = spotRef.current;
        if (!spotEl) return;
        const rect = event.currentTarget.getBoundingClientRect();
        const x = ((event.clientX - rect.left) / rect.width) * 100;
        const y = ((event.clientY - rect.top) / rect.height) * 100;
        spotEl.style.background = `radial-gradient(280px circle at ${x}% ${y}%, ${meta.tint}24, transparent 70%)`;
        spotEl.style.opacity = "1";
    };

    const onPointerLeave = () => {
        if (spotRef.current) spotRef.current.style.opacity = "0.45";
    };

    return (
        <div
            onPointerMove={onPointerMove}
            onPointerLeave={onPointerLeave}
            className="group relative flex flex-col justify-between overflow-hidden border border-white/[0.1] bg-surface p-5 transition-colors duration-300 hover:border-white/20 sm:p-6"
        >
            <div
                ref={spotRef}
                className="pointer-events-none absolute inset-0 opacity-45 transition-opacity duration-300"
                style={{
                    background: `radial-gradient(280px circle at 65% 35%, ${meta.tint}24, transparent 70%)`,
                }}
                aria-hidden="true"
            />

            <div className="relative z-10 mb-5 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                    <span className="flex h-10 w-10 items-center justify-center border border-white/12 bg-void p-2">
                        <img
                            src={ICONS[meta.icon]}
                            alt={`${name} mark`}
                            className="h-full w-full object-contain"
                        />
                    </span>
                    <div>
                        <span className="block font-mono text-[10px] tracking-[0.18em] text-ink-3 uppercase">
                            SYSTEM VIEW
                        </span>
                        <span className="block font-mono text-xs text-ink">{name}</span>
                    </div>
                </div>
                <span
                    className="h-2 w-2 rounded-full"
                    style={{ backgroundColor: meta.tint, boxShadow: `0 0 12px ${meta.tint}` }}
                    aria-hidden="true"
                />
            </div>

            <div className="relative z-10">
                {meta.visual === "finchie" && <FinchieSchematic tint={meta.tint} />}
                {meta.visual === "homelab" && <HomelabSchematic tint={meta.tint} />}
                {meta.visual === "show-me-way" && <ShowMeWaySchematic tint={meta.tint} />}
                {meta.visual === "teams-gateway" && <TeamsGatewaySchematic tint={meta.tint} />}
            </div>
        </div>
    );
}
