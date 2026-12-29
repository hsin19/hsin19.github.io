import { useEffect, useState } from "react";
import { scrollBehavior } from "../../lib/scroll-behavior.ts";

interface ActStop {
    id: "top" | "path" | "work" | "contact";
    label: string;
}

const ACTS: readonly ActStop[] = [
    { id: "top", label: "Home" },
    { id: "path", label: "Path" },
    { id: "work", label: "Work" },
    { id: "contact", label: "Contact" },
];

export default function SceneRail({ locked = false }: { locked?: boolean }) {
    const [activeId, setActiveId] = useState<ActStop["id"]>("top");

    useEffect(() => {
        const update = () => {
            const pivot = window.innerHeight * 0.45;
            let current: ActStop["id"] = "top";
            for (const act of ACTS) {
                const el = document.getElementById(act.id);
                if (!el) continue;
                const rect = el.getBoundingClientRect();
                if (rect.top <= pivot) {
                    current = act.id;
                }
            }
            setActiveId(current);
        };
        update();
        window.addEventListener("scroll", update, { passive: true });
        window.addEventListener("resize", update, { passive: true });
        return () => {
            window.removeEventListener("scroll", update);
            window.removeEventListener("resize", update);
        };
    }, []);

    const jumpTo = (targetId: ActStop["id"]) => {
        if (locked && targetId !== "top") return;
        document.getElementById(targetId)?.scrollIntoView({ behavior: scrollBehavior() });
    };

    return (
        <nav
            aria-label="Sections"
            className="fixed top-1/2 right-5 z-30 hidden -translate-y-1/2 flex-col items-end gap-3 lg:flex"
        >
            {ACTS.map((act) => {
                const active = act.id === activeId;
                const disabled = locked && act.id !== "top";
                return (
                    <button
                        key={act.id}
                        type="button"
                        disabled={disabled}
                        onClick={() => jumpTo(act.id)}
                        className="group flex items-center gap-2.5 py-0.5 font-mono text-xs tracking-[0.14em] uppercase disabled:cursor-wait disabled:opacity-45"
                    >
                        <span
                            className={`hero-text-shadow transition-colors duration-200 ${
                                active ? "text-white" : "text-white/75 group-hover:text-white"
                            }`}
                        >
                            {act.label}
                        </span>
                        <span
                            className={`block rounded-full border transition-all duration-200 ${
                                active
                                    ? "h-2.5 w-2.5 border-white bg-aether shadow-[0_0_12px_rgba(98,229,255,0.95)]"
                                    : "h-2 w-2 border-white/55 bg-sky-deep/50 group-hover:border-white"
                            }`}
                            aria-hidden="true"
                        />
                    </button>
                );
            })}
        </nav>
    );
}
