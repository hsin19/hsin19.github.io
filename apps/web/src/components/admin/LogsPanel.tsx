import { ownsLogs, type ServiceItem } from "@hsin19/content";
import {
    LOG_ENTRY_LIMIT,
    LOG_LEVELS,
    LOG_RANGES,
    LOG_SEARCH_MAX_LENGTH,
    type LogEntry,
    type LogLevel,
    type LogRange,
    type LogsResponse,
} from "@hsin19/worker/contracts";
import { ChevronDown, RefreshCw, ScrollText, Search } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { AdminApi } from "../../services/admin-api.ts";
import { Panel, SourceState } from "./Panel.tsx";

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
    critical: { chip: "border-red-400/70 text-red-400", text: "text-red-400 font-semibold" },
    error: { chip: "border-red-400/60 text-red-400", text: "text-red-400" },
    warn: { chip: "border-amber-400/50 text-amber-400", text: "text-amber-400" },
    info: { chip: "border-aether/50 text-aether", text: "text-aether" },
    debug: { chip: "border-white/35 text-white/80", text: "text-white/65" },
    trace: { chip: "border-white/35 text-white/80", text: "text-white/50" },
    unknown: { chip: "border-white/35 text-white/80", text: "text-white/50" },
};

const FIELD =
    "h-8 rounded-full border border-white/15 bg-sky-deep/60 text-xs text-white focus:border-aether/70 focus:outline-none disabled:opacity-40";

interface LevelChipProps {
    label: string;
    /** `null` while nobody knows it. */
    count: number | null;
    active: boolean;
    activeStyle: string;
    disabled: boolean;
    onClick: () => void;
}

function LevelChip({ label, count, active, activeStyle, disabled, onClick }: LevelChipProps) {
    return (
        <button
            type="button"
            onClick={onClick}
            aria-pressed={active}
            disabled={disabled}
            className={`rounded-full border px-2.5 py-0.5 text-xs transition-colors first-letter:uppercase disabled:opacity-40 ${active ? `${activeStyle} bg-white/10` : "border-white/12 text-white/65 hover:border-white/35 hover:text-white"}`}
        >
            {label} {count !== null && <span className="tabular-nums">{count}</span>}
        </button>
    );
}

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
                className="grid w-full grid-cols-[auto_auto_1fr] gap-x-3 px-3.5 py-1 text-left font-mono text-[11px] leading-snug transition-colors hover:bg-white/[0.06] sm:text-xs sm:grid-cols-[auto_auto_auto_1fr]"
            >
                <time
                    dateTime={entry.timestamp}
                    title={entry.timestamp}
                    className="text-white/50 tabular-nums"
                >
                    {formatTime(entry.timestamp)}
                </time>
                <span className={`w-14 uppercase sm:w-16 ${LEVEL_STYLE[entry.level].text}`}>
                    {entry.level}
                </span>
                {showService && (
                    <span
                        className="hidden max-w-[10rem] truncate text-white/65 sm:block"
                        title={entry.service}
                    >
                        {entry.service}
                    </span>
                )}
                <span
                    className={`min-w-0 text-white/95 [overflow-wrap:anywhere] ${expanded ? "whitespace-pre-wrap" : "line-clamp-2"}`}
                >
                    {showService && (
                        <span className="text-white/65 sm:hidden">{entry.service} </span>
                    )}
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
        <Panel
            id="logs"
            title="Logs"
            icon={ScrollText}
            failed={hasError}
            detail={
                <>
                    Newest {data?.limit ?? LOG_ENTRY_LIMIT} lines
                    {enabled &&
                        data &&
                        data.hidden.length > 0 &&
                        ` · ${data.hidden.join(", ")} hidden`}
                </>
            }
            aside={
                <div className="flex items-center gap-2">
                    <SourceState
                        state={
                            hasError
                                ? "failed"
                                : data?.status === "ok" && enabled
                                  ? "live"
                                  : "waiting"
                        }
                    >
                        {statusBadge}
                    </SourceState>
                    <button
                        type="button"
                        onClick={() => setRefreshTick((value) => value + 1)}
                        disabled={!enabled || loading}
                        aria-label="Refresh logs"
                        className="-my-1 rounded-full p-1.5 text-white/75 transition-colors hover:bg-white/10 hover:text-white disabled:opacity-40"
                    >
                        <RefreshCw
                            className={`h-3.5 w-3.5 ${loading ? "motion-safe:animate-spin" : ""}`}
                            aria-hidden="true"
                        />
                    </button>
                </div>
            }
        >
            <div className="space-y-2 border-b border-white/10 px-3.5 py-2.5">
                <div className="flex flex-wrap items-center gap-2">
                    <label className="sr-only" htmlFor="logs-service">
                        Service
                    </label>
                    {/* With an arrow of its own, because Safari gives its own look to a select that has the native one. */}
                    <div className="relative">
                        <select
                            id="logs-service"
                            value={service ?? ""}
                            onChange={(event) =>
                                setPicked({
                                    under: selectedId,
                                    service: event.target.value || null,
                                })
                            }
                            disabled={!enabled}
                            className={`${FIELD} appearance-none pr-9 pl-3.5`}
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
                        <ChevronDown
                            className="pointer-events-none absolute top-1/2 right-3 h-3.5 w-3.5 -translate-y-1/2 text-white/65"
                            aria-hidden="true"
                        />
                    </div>

                    <div
                        role="group"
                        aria-label="Time range"
                        className="flex h-8 rounded-full border border-white/15 bg-sky-deep/60 p-0.5"
                    >
                        {LOG_RANGES.map((value) => (
                            <button
                                key={value}
                                type="button"
                                onClick={() => setRange(value)}
                                aria-pressed={range === value}
                                disabled={!enabled}
                                className={`rounded-full px-2.5 text-xs transition-colors sm:px-3 disabled:opacity-40 ${range === value ? "bg-white/15 text-white" : "text-white/65 hover:text-white"}`}
                            >
                                {value}
                            </button>
                        ))}
                    </div>

                    <div className="relative min-w-[12rem] flex-1">
                        <Search
                            className="pointer-events-none absolute top-1/2 left-3.5 h-3.5 w-3.5 -translate-y-1/2 text-white/55"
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
                            className={`${FIELD} w-full pr-3 pl-9 placeholder:text-white/50`}
                        />
                    </div>
                </div>

                <div role="group" aria-label="Log levels" className="flex flex-wrap gap-1.5">
                    <LevelChip
                        label="All levels"
                        count={totalCount}
                        active={levels.length === 0}
                        activeStyle="border-aether/60 text-white"
                        disabled={!enabled}
                        onClick={() => setLevels([])}
                    />
                    {chipLevels.map((level) => (
                        <LevelChip
                            key={level}
                            label={level}
                            count={countByLevel && (countByLevel.get(level) ?? 0)}
                            active={levels.includes(level)}
                            activeStyle={LEVEL_STYLE[level].chip}
                            disabled={!enabled}
                            onClick={() => toggleLevel(level)}
                        />
                    ))}
                </div>
            </div>

            {notice && (
                <p
                    className={`px-3.5 py-3 text-sm leading-relaxed ${hasError ? "text-red-400" : "text-white/70"}`}
                >
                    {notice}
                </p>
            )}

            {enabled &&
                data?.status === "ok" &&
                (data.entries.length === 0 ? (
                    <p className="px-4 py-10 text-center text-sm text-white/60">
                        No log lines match these filters in the last {data.range}.
                    </p>
                ) : (
                    <ol
                        aria-label="Log lines"
                        className={`max-h-[max(32rem,calc(100svh-21rem))] divide-y divide-white/[0.06] overflow-y-auto py-1 ${loading ? "opacity-60" : ""}`}
                    >
                        {data.entries.map((entry) => (
                            <LogRow key={entry.id} entry={entry} showService={service === null} />
                        ))}
                    </ol>
                ))}
        </Panel>
    );
}
