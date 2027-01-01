import { Command } from "lucide-react";
import { useOpenPortal } from "./portal-context.tsx";

/** The small glass buttons, in the top bars and on the admin page. */
export const PILL =
    "world-glass-soft inline-flex items-center gap-1.5 rounded-full border border-white/20 px-3.5 py-1.5 font-mono text-xs text-white/90 transition-colors hover:border-white/45 hover:text-white disabled:cursor-not-allowed disabled:opacity-50";

export default function PortalButton() {
    const openPortal = useOpenPortal();
    return (
        <button type="button" onClick={openPortal} aria-label="Open portal" className={PILL}>
            <Command className="h-3 w-3 text-aether" />
            <span>K</span>
        </button>
    );
}
