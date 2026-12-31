import { profile } from "@hsin19/content";
import { Command } from "lucide-react";
import { useEffect, useState } from "react";
import { fetchSession } from "../../services/admin-api.ts";
import CrestMark from "../CrestMark.tsx";
import { useOpenPortal } from "../portal-context.tsx";

export default function TopBar() {
    const openPortal = useOpenPortal();
    const [signedIn, setSignedIn] = useState(false);

    useEffect(() => {
        let active = true;
        void fetchSession().then((result) => {
            if (active) setSignedIn(result.kind === "authenticated");
        });
        return () => {
            active = false;
        };
    }, []);

    return (
        <header className="pointer-events-none fixed inset-x-0 top-(--top-bar-gap) z-40">
            <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-5 pt-[calc(1rem-var(--top-bar-gap))] pb-4 sm:px-8 sm:pt-[calc(1.25rem-var(--top-bar-gap))] sm:pb-5">
                <a
                    href="#top"
                    className="pointer-events-auto group inline-flex items-center gap-2.5 font-mono text-xs font-medium tracking-[0.18em] text-white uppercase transition-opacity hover:opacity-90"
                >
                    <CrestMark
                        className="h-7 w-7 drop-shadow-[0_2px_10px_rgba(6,24,40,0.65)] transition-transform duration-300 group-hover:scale-105"
                        decorative
                    />
                    <span className="hero-text-shadow">{profile.handle}</span>
                </a>

                <div className="pointer-events-auto flex items-center gap-2">
                    <button
                        type="button"
                        onClick={openPortal}
                        aria-label="Open portal"
                        className="world-glass-soft inline-flex items-center gap-1.5 rounded-full border border-white/20 px-3.5 py-1.5 font-mono text-xs text-white/90 transition-colors hover:border-white/45 hover:text-white"
                    >
                        <Command className="h-3 w-3 text-aether" />
                        <span>K</span>
                    </button>

                    {/* A shortcut for the signed-in owner only; signing in starts from the footer or the portal. */}
                    {signedIn && (
                        // Full navigation lets Cloudflare Access renew a session that expired while this page was open.
                        <a
                            href="/admin"
                            className="world-glass-soft inline-flex items-center gap-1.5 rounded-full border border-white/20 px-3.5 py-1.5 font-mono text-xs tracking-[0.08em] text-white/90 uppercase transition-colors hover:border-aether/60 hover:text-white"
                        >
                            <span
                                className="h-1.5 w-1.5 rounded-full bg-signal"
                                aria-hidden="true"
                            />
                            <span>Admin</span>
                        </a>
                    )}
                </div>
            </div>
        </header>
    );
}
