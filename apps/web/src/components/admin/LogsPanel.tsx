import { ownsLogs, type ServiceItem } from "@hsin19/content";
import { RefreshCw, ScrollText, Search } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import {
    LOG_ENTRY_LIMIT,
    LOG_LEVELS,
    LOG_RANGES,
    LOG_SEARCH_MAX_LENGTH,
    type LogEntry,
    type LogLevel,
    type LogRange,
    type LogsResponse,
} from "../../contracts/admin.ts";
import type { AdminApi } from "../../services/admin-api.ts";

interface LogsPanelProps {
    fetchLogs: AdminApi["fetchLogs"];
    /**
     * `checking` while the session probe runs; `offline` in static preview, where `/api/*` is unavailable.
     * Only `ready` fetches logs.
     */
    session: "checking" | "ready" | "offline";
    /** Read only this service's logs; `null` reads all. */
    selected: ServiceItem | null;
    onUnauthenticated: (reason: string) => void;
}

const SEARCH_DEBOUNCE_MS = 400;
// Shown as chips even with zero hits so the filter is discoverable before anything goes wrong.
const BASELINE_LEVELS: LogLevel[] = ["error", "warn", "info", "debug"];

const LEVEL_STYLE: Record<LogLevel, { chip: string; text: string }> = {
    critical: { chip: "border-seal/60 text-seal", text: "text-seal" },
    error: { chip: "border-seal/50 text-seal", text: "text-seal" },
    warn: { chip: "border-amber-400/50 text-amber-400", text: "text-amber-400" },
    info: { chip: "border-signal/40 text-signal", text: "text-signal" },
    debug: { chip: "border-white/15 text-ink-2", text: "text-ink-2" },
    trace: { chip: "border-white/10 text-ink-3", text: "text-ink-3" },
    unknown: { chip: "border-white/10 text-ink-3", text: "text-ink-3" },
};

function formatTime(iso: string): string {
    const date = new Date(iso);
    if (Number.isNaN(date.getTime())) return "--:--:--";
    return date.toLocaleTimeString(undefined, { hour12: false });
}

function LogRow({ entry, showService }: { entry: LogEntry; showService: boolean }) {
    const [expanded, setExpanded] = useState(false);
    return (
        <li>
            <button
                type="button"
                onClick={() => setExpanded((value) => !value)}
                aria-expanded={expanded}
                className="grid w-full grid-cols-[auto_auto_1fr] gap-x-3 px-4 py-1.5 text-left font-mono text-[11px] leading-relaxed transition-colors hover:bg-surface-hover sm:grid-cols-[auto_auto_auto_1fr]"
            >
                <time
                    dateTime={entry.timestamp}
                    title={entry.timestamp}
                    className="text-ink-3 tabular-nums"
                >
                    {formatTime(entry.timestamp)}
                </time>
                <span className={`w-12 uppercase ${LEVEL_STYLE[entry.level].text}`}>
                    {entry.level}
                </span>
                {showService && (
                    <span
                        className="hidden max-w-[10rem] truncate text-ink-2 sm:block"
                        title={entry.service}
                    >
                        {entry.service}
                    </span>
                )}
                <span
                    className={`min-w-0 text-ink [overflow-wrap:anywhere] ${expanded ? "whitespace-pre-wrap" : "line-clamp-2"}`}
                >
                    {showService && <span className="text-ink-2 sm:hidden">{entry.service} </span>}
                    {entry.line}
                </span>
            </button>
        </li>
    );
}

export default function LogsPanel({
    fetchLogs,
    session,
    selected,
    onUnauthenticated,
}: LogsPanelProps) {
    const sendsLogs = !selected || selected.logServices !== undefined;
    const enabled = session === "ready" && sendsLogs;
    const selectedId = selected?.id ?? null;
    // Remembers which selection it was made under, so changing the selection also drops it.
    const [picked, setPicked] = useState<{ under: string | null; service: string | null } | null>(
        null,
    );
    const service = picked?.under === selectedId ? picked.service : null;
    const [levels, setLevels] = useState<LogLevel[]>([]);
    const [range, setRange] = useState<LogRange>("1h");
    const [searchInput, setSearchInput] = useState("");
    const [search, setSearch] = useState("");
    const [refreshTick, setRefreshTick] = useState(0);

    const [data, setData] = useState<LogsResponse | null>(null);
    const [knownServices, setKnownServices] = useState<string[]>([]);
    // Key of the last settled request; loading is derived by comparing it with the current filters.
    const [settledKey, setSettledKey] = useState<string | null>(null);
    const [fetchError, setFetchError] = useState<string | null>(null);
    const requestIdRef = useRef(0);
    // Read through a ref so a new callback identity from the parent does not refetch.
    const onUnauthenticatedRef = useRef(onUnauthenticated);
    useEffect(() => {
        onUnauthenticatedRef.current = onUnauthenticated;
    });

    useEffect(() => {
        const timer = setTimeout(() => setSearch(searchInput.trim()), SEARCH_DEBOUNCE_MS);
        return () => clearTimeout(timer);
    }, [searchInput]);

    const levelKey = levels.join(",");
    const requestKey = JSON.stringify([selectedId, service, levelKey, range, search, refreshTick]);
    const loading = enabled && settledKey !== requestKey;

    useEffect(() => {
        if (!enabled) return;
        const requestId = ++requestIdRef.current;
        const key = JSON.stringify([selectedId, service, levelKey, range, search, refreshTick]);
        void fetchLogs({
            serviceId: selectedId,
            service,
            levels: levelKey ? (levelKey.split(",") as LogLevel[]) : [],
            range,
            search,
        }).then((result) => {
            if (requestIdRef.current !== requestId) return;
            setSettledKey(key);
            if (result.kind === "unauthenticated") {
                onUnauthenticatedRef.current(result.reason);
                return;
            }
            if (result.kind === "error") {
                // Drop the previous lines: they belong to the old filters and would read as results for the new ones.
                setData(null);
                setFetchError(result.message);
                return;
            }
            setFetchError(null);
            setData(result.data);
            // Keep previously seen services so a quiet range does not shrink the dropdown under the user.
            if (result.data.services.length > 0) {
                setKnownServices((prev) =>
                    [...new Set([...prev, ...result.data.services])].sort((a, b) =>
                        a.localeCompare(b),
                    ),
                );
            }
        });
    }, [fetchLogs, enabled, selectedId, service, levelKey, range, search, refreshTick]);

    const toggleLevel = (level: LogLevel) => {
        setLevels((prev) =>
            prev.includes(level) ? prev.filter((item) => item !== level) : [...prev, level],
        );
    };

    // `null` when counts are unknown (nothing loaded yet, or the count query failed): show no number rather than 0.
    const countByLevel =
        enabled && data?.levelCounts
            ? new Map(data.levelCounts.map((item) => [item.level, item.count]))
            : null;
    const chipLevels = LOG_LEVELS.filter(
        (level) =>
            BASELINE_LEVELS.includes(level) || countByLevel?.has(level) || levels.includes(level),
    );
    const totalCount = countByLevel
        ? [...countByLevel.values()].reduce((sum, value) => sum + value, 0)
        : null;
    const serviceOptions = [...new Set(service ? [...knownServices, service] : knownServices)]
        .filter((name) => !selected || ownsLogs(selected, name))
        .sort((a, b) => a.localeCompare(b));

    const hasError = Boolean(fetchError) || data?.status === "error";
    const statusBadge =
        session === "checking"
            ? "LOKI PENDING"
            : !sendsLogs
              ? "NO LOGS"
              : !enabled
                ? "LOKI OFFLINE"
                : hasError
                  ? "LOKI ERROR"
                  : data?.status === "unconfigured"
                    ? "NOT CONFIGURED"
                    : loading && !data
                      ? "LOKI PENDING"
                      : "LOKI LIVE";
    // On `ok`, `message` names the optional parts that could not be fetched.
    const notice =
        session === "offline"
            ? "Logs stream through the Worker API and need a signed-in session."
            : selected && !sendsLogs
              ? `${selected.name} does not send logs.`
              : enabled
                ? (fetchError ?? data?.message)
                : undefined;

    return (
        <section
            aria-labelledby="logs-heading"
            className={`border bg-surface ${hasError ? "border-seal/40" : "border-white/[0.09]"}`}
        >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.08] px-4 py-3">
                <div className="flex items-start gap-3">
                    <ScrollText
                        className={`mt-0.5 h-4 w-4 shrink-0 ${hasError ? "text-seal" : "text-signal"}`}
                        aria-hidden="true"
                    />
                    <div>
                        <h2
                            id="logs-heading"
                            className="font-mono text-xs font-medium tracking-[0.16em] text-ink uppercase"
                        >
                            Logs
                        </h2>
                        <p className="mt-0.5 font-mono text-[11px] text-ink-3">
                            Grafana Cloud Loki · newest {data?.limit ?? LOG_ENTRY_LIMIT} lines
                            {enabled &&
                                data &&
                                data.hidden.length > 0 &&
                                ` · ${data.hidden.join(", ")} hidden`}
                        </p>
                    </div>
                </div>
                <div className="flex items-center gap-2">
                    <span
                        className={`border bg-void px-2 py-0.5 font-mono text-[10px] tracking-[0.12em] uppercase ${
                            hasError
                                ? "border-seal/50 text-seal"
                                : data?.status === "ok" && enabled
                                  ? "border-signal/40 text-signal"
                                  : "border-white/10 text-ink-2"
                        }`}
                    >
                        {statusBadge}
                    </span>
                    <button
                        type="button"
                        onClick={() => setRefreshTick((value) => value + 1)}
                        disabled={!enabled || loading}
                        aria-label="Refresh logs"
                        className="border border-white/10 bg-void p-1 text-ink-2 transition-colors hover:text-signal disabled:opacity-40"
                    >
                        <RefreshCw
                            className={`h-3.5 w-3.5 ${loading ? "motion-safe:animate-spin" : ""}`}
                            aria-hidden="true"
                        />
                    </button>
                </div>
            </div>

            <div className="space-y-3 border-b border-white/[0.08] px-4 py-3">
                <div className="flex flex-wrap items-center gap-2">
                    <label className="sr-only" htmlFor="logs-service">
                        Service
                    </label>
                    <select
                        id="logs-service"
                        value={service ?? ""}
                        onChange={(event) =>
                            setPicked({ under: selectedId, service: event.target.value || null })
                        }
                        disabled={!enabled}
                        className="border border-white/10 bg-void px-2 py-1 font-mono text-xs text-ink focus:border-signal/60 focus:outline-none disabled:opacity-40"
                    >
                        <option value="">
                            {selected ? `All of ${selected.name}` : "All services"}
                        </option>
                        {serviceOptions.map((name) => (
                            <option key={name} value={name}>
                                {name}
                            </option>
                        ))}
                    </select>

                    <div
                        role="group"
                        aria-label="Time range"
                        className="flex border border-white/10 bg-void"
                    >
                        {LOG_RANGES.map((value) => (
                            <button
                                key={value}
                                type="button"
                                onClick={() => setRange(value)}
                                aria-pressed={range === value}
                                disabled={!enabled}
                                className={`px-2 py-1 font-mono text-[11px] transition-colors disabled:opacity-40 ${range === value ? "bg-signal/15 text-signal" : "text-ink-2 hover:text-ink"}`}
                            >
                                {value}
                            </button>
                        ))}
                    </div>

                    <div className="relative min-w-[12rem] flex-1">
                        <Search
                            className="pointer-events-none absolute top-1/2 left-2 h-3.5 w-3.5 -translate-y-1/2 text-ink-3"
                            aria-hidden="true"
                        />
                        <input
                            type="search"
                            value={searchInput}
                            onChange={(event) => setSearchInput(event.target.value)}
                            placeholder="Filter lines (trace id, message…)"
                            aria-label="Search log lines"
                            maxLength={LOG_SEARCH_MAX_LENGTH}
                            disabled={!enabled}
                            className="w-full border border-white/10 bg-void py-1 pr-2 pl-7 font-mono text-xs text-ink placeholder:text-ink-3 focus:border-signal/60 focus:outline-none disabled:opacity-40"
                        />
                    </div>
                </div>

                <div role="group" aria-label="Log levels" className="flex gap-1.5 overflow-x-auto">
                    <button
                        type="button"
                        onClick={() => setLevels([])}
                        aria-pressed={levels.length === 0}
                        disabled={!enabled}
                        className={`shrink-0 border px-2 py-0.5 font-mono text-[10px] tracking-[0.08em] uppercase -outline-offset-2 transition-colors disabled:opacity-40 ${levels.length === 0 ? "border-signal/40 bg-signal/10 text-signal" : "border-white/10 text-ink-3 hover:text-ink"}`}
                    >
                        All levels{" "}
                        {totalCount !== null && <span className="tabular-nums">{totalCount}</span>}
                    </button>
                    {chipLevels.map((level) => {
                        const active = levels.includes(level);
                        return (
                            <button
                                key={level}
                                type="button"
                                onClick={() => toggleLevel(level)}
                                aria-pressed={active}
                                disabled={!enabled}
                                className={`shrink-0 border px-2 py-0.5 font-mono text-[10px] tracking-[0.08em] uppercase -outline-offset-2 transition-colors disabled:opacity-40 ${active ? `${LEVEL_STYLE[level].chip} bg-white/[0.04]` : "border-white/10 text-ink-3 hover:text-ink"}`}
                            >
                                {level}{" "}
                                {countByLevel && (
                                    <span className="tabular-nums">
                                        {countByLevel.get(level) ?? 0}
                                    </span>
                                )}
                            </button>
                        );
                    })}
                </div>
            </div>

            {notice && (
                <p
                    className={`px-4 py-3 font-mono text-xs leading-relaxed ${hasError ? "text-seal" : "text-ink-2"}`}
                >
                    {notice}
                </p>
            )}

            {enabled &&
                data?.status === "ok" &&
                (data.entries.length === 0 ? (
                    <p className="px-4 py-6 text-center font-mono text-xs text-ink-3">
                        No log lines match these filters in the last {data.range}.
                    </p>
                ) : (
                    <ol
                        aria-label="Log lines"
                        className={`max-h-[32rem] divide-y divide-white/[0.05] overflow-y-auto py-1 ${loading ? "opacity-60" : ""}`}
                    >
                        {data.entries.map((entry) => (
                            <LogRow key={entry.id} entry={entry} showService={service === null} />
                        ))}
                    </ol>
                ))}
        </section>
    );
}
