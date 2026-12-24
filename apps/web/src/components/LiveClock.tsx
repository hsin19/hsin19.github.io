import { useEffect, useState } from "react";

interface LiveClockProps {
    timezone: string;
    showDate?: boolean;
    className?: string;
}

function formatClock(date: Date, timezone: string, showDate: boolean): string {
    const time = new Intl.DateTimeFormat("en-GB", {
        timeZone: timezone,
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
        hour12: false,
    }).format(date);

    if (!showDate) return time;

    const day = new Intl.DateTimeFormat("en-CA", {
        timeZone: timezone,
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
    }).format(date);

    return `${day} · ${time}`;
}

export default function LiveClock({ timezone, showDate = false, className = "" }: LiveClockProps) {
    const [now, setNow] = useState(() => new Date());

    useEffect(() => {
        const timer = window.setInterval(() => setNow(new Date()), 1000);
        return () => window.clearInterval(timer);
    }, []);

    return (
        <time className={`font-mono tabular-nums ${className}`}>
            {formatClock(now, timezone, showDate)}
        </time>
    );
}
