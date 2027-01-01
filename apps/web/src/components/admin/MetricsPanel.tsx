import { type ServiceItem, services } from "@hsin19/content";
import type {
    MetricCard,
    MetricPoint,
    MetricsResponse,
    MetricTone,
    MetricUnit,
} from "@hsin19/worker/contracts";
import { Activity, TriangleAlert, X } from "lucide-react";
import { type KeyboardEvent, type PointerEvent, useEffect, useRef, useState } from "react";
import { ICONS } from "../../lib/icons.ts";
import type { AdminApi } from "../../services/admin-api.ts";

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

const TONE: Record<MetricTone, { tile: string; badge: string; label: string } | null> = {
    normal: null,
    warn: { tile: "border-amber-400/40", badge: "text-amber-400", label: "WARN" },
    critical: { tile: "border-seal/50", badge: "text-seal", label: "ALERT" },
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
            className="-my-2 cursor-pointer touch-pan-y py-2 select-none"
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
                            <polygon points={`0,100 ${line} 100,100`} className="fill-ink-2/10" />
                            <polyline
                                points={line}
                                fill="none"
                                strokeWidth="2"
                                strokeLinejoin="round"
                                strokeLinecap="round"
                                vectorEffect="non-scaling-stroke"
                                className="stroke-ink-2/70"
                            />
                        </svg>
                        <span
                            aria-hidden="true"
                            className="absolute h-2 w-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-ink ring-2 ring-surface"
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
                                className={`flex h-full flex-1 items-end justify-center ${index === active ? "bg-ink-2/20" : ""}`}
                            >
                                <span
                                    className={`min-h-px w-full max-w-4 rounded-t-[3px] ${index === marked ? "bg-ink" : "bg-ink-2/40"}`}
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
    const tone = TONE[card.tone];
    const active = pinned ?? hovered;
    const activePoint = active === null ? undefined : card.trend?.points[active];

    return (
        <li
            className={`flex min-w-0 flex-col gap-2 border bg-void p-3.5 ${tone?.tile ?? "border-white/10"}`}
        >
            <div className="flex items-center gap-2">
                {service?.icon && (
                    <img
                        src={ICONS[service.icon]}
                        alt={service.name}
                        title={service.name}
                        className="h-5 w-5 shrink-0 object-contain"
                    />
                )}
                <h3 className="min-w-0 flex-1 truncate text-xs font-medium text-ink-2">
                    {card.label}
                </h3>
                {tone ? (
                    <span
                        className={`inline-flex items-center gap-1 font-mono text-[10px] ${tone.badge}`}
                    >
                        <TriangleAlert className="h-3 w-3" aria-hidden="true" />
                        {tone.label}
                    </span>
                ) : (
                    card.trend && (
                        <span className="font-mono text-[10px] text-ink-3">
                            {card.trend.window}
                        </span>
                    )
                )}
            </div>
            <p
                className={`text-2xl font-semibold ${card.value === null ? "text-ink-3" : "text-ink"}`}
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
            <div className="flex min-h-[2lh] items-start font-mono text-[11px] leading-snug xl:min-h-[1lh]">
                <p className={`min-w-0 flex-1 ${pinned === null ? "text-ink-3" : "text-ink"}`}>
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
                        className="-my-2 -mr-2.5 p-2.5 text-ink-3 transition-colors hover:text-ink"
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
        <section
            aria-labelledby="metrics-heading"
            className={`border bg-surface ${hasError ? "border-seal/40" : "border-white/[0.09]"}`}
        >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.08] px-4 py-3">
                <div className="flex items-center gap-3">
                    <Activity
                        className={`h-4 w-4 shrink-0 ${hasError ? "text-seal" : "text-signal"}`}
                        aria-hidden="true"
                    />
                    <h2
                        id="metrics-heading"
                        className="font-mono text-xs font-medium tracking-[0.16em] text-ink uppercase"
                    >
                        Metrics
                    </h2>
                </div>
                <span
                    className={`border bg-void px-2 py-0.5 font-mono text-[10px] tracking-[0.12em] uppercase ${
                        hasError
                            ? "border-seal/50 text-seal"
                            : data?.status === "ok"
                              ? "border-signal/40 text-signal"
                              : "border-white/10 text-ink-2"
                    }`}
                >
                    {badge}
                </span>
            </div>

            {notice && (
                <p
                    className={`px-4 pt-3 font-mono text-xs leading-relaxed ${hasError ? "text-seal" : "text-ink-2"} ${cards.length > 0 ? "" : "pb-3"}`}
                >
                    {notice}
                </p>
            )}
            {loading && !data && (
                <p className="px-4 py-6 text-center font-mono text-xs text-ink-3">
                    Loading metrics…
                </p>
            )}

            {selected && cards.length === 0 && data?.status === "ok" && (
                <p className="px-4 py-6 text-center font-mono text-xs text-ink-3">
                    No metrics for {selected.name} yet.
                </p>
            )}

            {cards.length > 0 && (
                // The key drops pinned points on Refresh, so every tile goes back to the latest value.
                <ul
                    key={refreshCount}
                    className={`grid grid-cols-2 gap-3 p-4 lg:grid-cols-4 ${loading ? "opacity-60" : ""}`}
                >
                    {cards.map((card) => (
                        <MetricTile key={card.id} card={card} />
                    ))}
                </ul>
            )}
        </section>
    );
}
