import { type ServiceItem, services } from "@hsin19/content";
import type {
    MetricCard,
    MetricPoint,
    MetricsResponse,
    MetricTone,
    MetricUnit,
} from "@hsin19/worker/contracts";
import { TriangleAlert, X } from "lucide-react";
import { type KeyboardEvent, type PointerEvent, useEffect, useRef, useState } from "react";
import { ICONS } from "../../lib/icons.ts";
import type { AdminApi } from "../../services/admin-api.ts";
import { GLASS, SourceState } from "./Panel.tsx";

interface MetricsPanelProps {
    fetchMetrics: AdminApi["fetchMetrics"];
    /** Same meaning as in LogsPanel: only `ready` fetches. */
    session: "checking" | "ready" | "offline";
    /** Increases each time the page's Refresh button is pressed. */
    refreshCount: number;
    /** Show only this service's cards; `null` shows all. */
    selected: ServiceItem | null;
    onUnauthenticated: (reason: string) => void;
}

const TONE: Record<MetricTone, { tile: string; badge?: { text: string; label: string } }> = {
    normal: { tile: GLASS.plain },
    warn: { tile: GLASS.warn, badge: { text: "text-amber-400", label: "WARN" } },
    critical: { tile: GLASS.failed, badge: { text: "text-red-400", label: "ALERT" } },
};

const COUNT_FORMAT = new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 });

function formatValue(value: number, unit: MetricUnit): string {
    switch (unit) {
        case "percent":
            return `${value < 10 ? value.toFixed(1) : Math.round(value)}%`;
        case "hours-ago":
            return value < 1 ? "<1h ago" : `${Math.round(value)}h ago`;
        case "usd":
            return `$${value.toFixed(2)}`;
        case "count":
            return COUNT_FORMAT.format(Math.round(value));
    }
}

function formatPoint(card: MetricCard, point: MetricPoint): string {
    const at = new Date(point.at).toLocaleString("en", {
        month: "short",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
    });
    const period =
        card.trend?.kind === "bars" ? (card.trend.window === "24h" ? "1h to " : "24h to ") : "";
    return `${period}${at} · ${formatValue(point.value, card.unit)}`;
}

interface SparklineProps {
    card: MetricCard;
    /** Point being read out; `null` shows the latest. */
    active: number | null;
    pinned: number | null;
    onHover: (index: number | null) => void;
    onPin: (index: number | null) => void;
}

function Sparkline({ card, active, pinned, onHover, onPin }: SparklineProps) {
    const pressRef = useRef<{
        index: number;
        pinnedBefore: number | null;
        dragged: boolean;
    } | null>(null);
    const trend = card.trend;
    if (!trend || trend.points.length < 2) return <div className="h-9" />;

    const { points, kind } = trend;
    const values = points.map((point) => point.value);
    // Levels keep the full 0-100% scale so a flat line reads as steady and its height as headroom, not as noise zoomed in.
    const max = kind === "line" ? 100 : Math.max(...values, Number.EPSILON);
    const y = (value: number) => 100 - (Math.min(value, max) / max) * 100;
    const lastIndex = points.length - 1;
    const marked = active ?? lastIndex;
    const line = points
        .map((point, index) => `${(index / lastIndex) * 100},${y(point.value)}`)
        .join(" ");

    const indexAt = (event: PointerEvent<HTMLElement>) => {
        const box = event.currentTarget.getBoundingClientRect();
        const ratio = (event.clientX - box.left) / box.width;
        const index =
            kind === "line" ? Math.round(ratio * lastIndex) : Math.floor(ratio * points.length);
        return Math.min(Math.max(index, 0), lastIndex);
    };

    const handlePointerDown = (event: PointerEvent<HTMLElement>) => {
        if (!event.isPrimary || event.button !== 0) return;
        event.currentTarget.setPointerCapture(event.pointerId);
        pressRef.current = { index: indexAt(event), pinnedBefore: pinned, dragged: false };
    };
    const handlePointerMove = (event: PointerEvent<HTMLElement>) => {
        const press = pressRef.current;
        const index = indexAt(event);
        if (!press) {
            onHover(index);
            return;
        }
        if (index !== press.index) press.dragged = true;
        if (press.dragged) onPin(index);
    };
    const handlePointerUp = () => {
        const press = pressRef.current;
        pressRef.current = null;
        if (press && !press.dragged) onPin(press.index === press.pinnedBefore ? null : press.index);
    };
    // The browser took the gesture over to scroll the page, so it was never meant for the chart.
    const handlePointerCancel = () => {
        const press = pressRef.current;
        pressRef.current = null;
        if (press?.dragged) onPin(press.pinnedBefore);
    };
    const handleKeyDown = (event: KeyboardEvent) => {
        const target = {
            ArrowLeft: Math.max(marked - 1, 0),
            ArrowRight: Math.min(marked + 1, lastIndex),
            Home: 0,
            End: lastIndex,
            Escape: null,
        }[event.key];
        if (target === undefined) return;
        event.preventDefault();
        onPin(target);
    };

    return (
        <div
            role="slider"
            tabIndex={0}
            aria-label={`${card.label}, ${trend.window} trend, low ${formatValue(Math.min(...values), card.unit)}, high ${formatValue(Math.max(...values), card.unit)}`}
            aria-valuemin={0}
            aria-valuemax={lastIndex}
            aria-valuenow={marked}
            aria-valuetext={points[marked] && formatPoint(card, points[marked])}
            // The padding fills the gaps around the chart to make it easier to hit with a finger.
            className="-my-2 cursor-pointer touch-pan-y rounded-md py-2 select-none"
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerCancel}
            onPointerLeave={() => onHover(null)}
            onKeyDown={handleKeyDown}
        >
            <div className="relative h-9">
                {kind === "line" ? (
                    <>
                        <svg
                            viewBox="0 0 100 100"
                            preserveAspectRatio="none"
                            className="absolute inset-0 h-full w-full overflow-visible"
                            aria-hidden="true"
                        >
                            <polygon
                                points={`0,100 ${line} 100,100`}
                                className="fill-white/[0.07]"
                            />
                            <polyline
                                points={line}
                                fill="none"
                                strokeWidth="2"
                                strokeLinejoin="round"
                                strokeLinecap="round"
                                vectorEffect="non-scaling-stroke"
                                className="stroke-white/50"
                            />
                        </svg>
                        <span
                            aria-hidden="true"
                            className="absolute h-2 w-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-aether ring-2 ring-sky-deep"
                            style={{
                                left: `${(marked / lastIndex) * 100}%`,
                                top: `${y(points[marked]?.value ?? 0)}%`,
                            }}
                        />
                    </>
                ) : (
                    <div className="absolute inset-0 flex items-end gap-0.5" aria-hidden="true">
                        {points.map((point, index) => (
                            // The backdrop keeps a selected period visible when its bar is close to zero.
                            <span
                                key={point.at}
                                className={`flex h-full flex-1 items-end justify-center ${index === active ? "bg-white/10" : ""}`}
                            >
                                <span
                                    className={`min-h-px w-full max-w-4 rounded-t-[3px] ${index === marked ? "bg-aether" : "bg-white/25"}`}
                                    style={{ height: `${100 - y(point.value)}%` }}
                                />
                            </span>
                        ))}
                    </div>
                )}
            </div>
        </div>
    );
}

function MetricTile({ card }: { card: MetricCard }) {
    const [hovered, setHovered] = useState<number | null>(null);
    const [pinned, setPinned] = useState<number | null>(null);
    const service = services.find((item) => item.id === card.serviceId);
    const { tile, badge } = TONE[card.tone];
    const active = pinned ?? hovered;
    const activePoint = active === null ? undefined : card.trend?.points[active];

    return (
        <li className={`flex min-w-0 flex-col gap-1.5 p-3 sm:px-3.5 ${tile}`}>
            <div className="flex items-center gap-2">
                {service?.icon && (
                    <img
                        src={ICONS[service.icon]}
                        alt={service.name}
                        title={service.name}
                        className="h-5 w-5 shrink-0 rounded object-contain"
                    />
                )}
                <h3 className="min-w-0 flex-1 truncate text-sm text-white/75">{card.label}</h3>
                {badge ? (
                    <span
                        className={`inline-flex items-center gap-1 font-mono text-[11px] ${badge.text}`}
                    >
                        <TriangleAlert className="h-3 w-3" aria-hidden="true" />
                        {badge.label}
                    </span>
                ) : (
                    card.trend && (
                        <span className="font-mono text-[11px] text-white/50">
                            {card.trend.window}
                        </span>
                    )
                )}
            </div>
            <p
                className={`text-2xl leading-tight font-semibold tracking-tight ${card.value === null ? "text-white/40" : "text-white"}`}
            >
                {card.value === null ? "No data" : formatValue(card.value, card.unit)}
            </p>
            <Sparkline
                card={card}
                active={active}
                pinned={pinned}
                onHover={setHovered}
                onPin={setPinned}
            />
            <div className="flex min-h-[2lh] items-start text-xs leading-snug xl:min-h-[1lh]">
                <p className={`min-w-0 flex-1 ${pinned === null ? "text-white/60" : "text-white"}`}>
                    {activePoint
                        ? formatPoint(card, activePoint)
                        : card.value === null
                          ? ""
                          : card.detail}
                </p>
                {pinned !== null && (
                    <button
                        type="button"
                        onClick={() => setPinned(null)}
                        aria-label={`Unpin ${card.label}`}
                        className="-my-2 -mr-2.5 rounded-full p-2.5 text-white/60 transition-colors hover:text-white"
                    >
                        <X className="h-3 w-3" aria-hidden="true" />
                    </button>
                )}
            </div>
        </li>
    );
}

export default function MetricsPanel({
    fetchMetrics,
    session,
    refreshCount,
    selected,
    onUnauthenticated,
}: MetricsPanelProps) {
    const [data, setData] = useState<MetricsResponse | null>(null);
    const [fetchError, setFetchError] = useState<string | null>(null);
    const [settledCount, setSettledCount] = useState<number | null>(null);
    // Reopening the tab may use the browser cache; only a Refresh pressed while mounted must not.
    const mountedAtRef = useRef(refreshCount);
    // Read through a ref so a new callback identity from the parent does not refetch.
    const onUnauthenticatedRef = useRef(onUnauthenticated);
    useEffect(() => {
        onUnauthenticatedRef.current = onUnauthenticated;
    });

    const enabled = session === "ready";
    const loading = enabled && settledCount !== refreshCount;

    useEffect(() => {
        if (!enabled) return;
        let stale = false;
        void fetchMetrics(refreshCount !== mountedAtRef.current).then((result) => {
            if (stale) return;
            setSettledCount(refreshCount);
            if (result.kind === "unauthenticated") {
                onUnauthenticatedRef.current(result.reason);
                return;
            }
            if (result.kind === "error") {
                setFetchError(result.message);
                return;
            }
            setFetchError(null);
            setData(result.data);
        });
        return () => {
            stale = true;
        };
    }, [fetchMetrics, enabled, refreshCount]);

    const cards = data?.cards.filter((card) => !selected || card.serviceId === selected.id) ?? [];
    const hasError = Boolean(fetchError) || data?.status === "error";
    const badge =
        session === "offline"
            ? "GRAFANA OFFLINE"
            : hasError
              ? "GRAFANA ERROR"
              : data?.status === "unconfigured"
                ? "NOT CONFIGURED"
                : data
                  ? "GRAFANA LIVE"
                  : "GRAFANA PENDING";
    const notice =
        session === "offline"
            ? "Metrics stream through the Worker API and need a signed-in session."
            : (fetchError ?? data?.message);

    return (
        <section aria-labelledby="metrics-heading">
            <h2 id="metrics-heading" className="sr-only">
                Metrics
            </h2>
            {/* On a wide screen in the row of the tabs, which already say what this is. */}
            <div className="mb-3 flex justify-end sm:absolute sm:right-0 sm:bottom-full sm:mb-[1.65rem]">
                <SourceState
                    state={hasError ? "failed" : data?.status === "ok" ? "live" : "waiting"}
                >
                    {badge}
                </SourceState>
            </div>

            {notice && (
                <p
                    className={`mb-3 text-sm leading-relaxed ${hasError ? "text-red-400" : "text-white/70"}`}
                >
                    {notice}
                </p>
            )}
            {loading && !data && (
                <p className="py-10 text-center text-sm text-white/60">Loading metrics…</p>
            )}

            {selected && cards.length === 0 && data?.status === "ok" && (
                <p className="py-10 text-center text-sm text-white/60">
                    No metrics for {selected.name} yet.
                </p>
            )}

            {cards.length > 0 && (
                // The key drops pinned points on Refresh, so every tile goes back to the latest value.
                <ul
                    key={refreshCount}
                    className={`grid grid-cols-2 gap-2 lg:grid-cols-4 ${loading ? "opacity-60" : ""}`}
                >
                    {cards.map((card) => (
                        <MetricTile key={card.id} card={card} />
                    ))}
                </ul>
            )}
        </section>
    );
}
