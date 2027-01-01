import type { HomelabAlerts } from "@hsin19/content";
import { GLASS } from "../admin/Panel.tsx";

export default function AlertList({ alerts }: { alerts: HomelabAlerts }) {
    return (
        <figure>
            <ul className={`grid gap-px overflow-hidden sm:grid-cols-2 ${GLASS.plain}`}>
                {alerts.items.map((item) => (
                    <li
                        key={item.when}
                        className="flex items-baseline justify-between gap-4 px-4 py-2.5 shadow-[0_0_0_1px_rgba(255,255,255,0.08)] sm:px-6 sm:py-6 lg:py-8"
                    >
                        <span className="text-sm text-white sm:text-base">{item.when}</span>
                        <span className="shrink-0 font-mono text-xs text-sunlit">{item.after}</span>
                    </li>
                ))}
            </ul>
            <figcaption className="mt-3 text-sm text-white/65">{alerts.caption}</figcaption>
        </figure>
    );
}
