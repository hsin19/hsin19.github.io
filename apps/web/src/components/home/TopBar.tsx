import { profile } from "@hsin19/content";
import { Command } from "lucide-react";
import { useEffect, useState } from "react";
import { fetchSession } from "../../services/admin-api.ts";
import LiveClock from "../LiveClock.tsx";
import { usePortal } from "../portal-context.tsx";
import SealMark from "../SealMark.tsx";

const NAV_ITEMS = [
    { href: "#path", label: "Path" },
    { href: "#work", label: "Work" },
    { href: "#contact", label: "Contact" },
];

export default function TopBar() {
    const { openPortal } = usePortal();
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
        <header className="fixed inset-x-0 top-0 z-40 border-b border-white/[0.08] bg-void/75 backdrop-blur-md">
            <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-4 px-5 sm:px-8">
                <a
                    href="#top"
                    className="group inline-flex items-center gap-2.5 font-mono text-xs font-medium tracking-[0.14em] text-ink uppercase"
                >
                    <SealMark
                        className="h-4 w-4 transition-transform duration-300 group-hover:rotate-6"
                        decorative
                    />
                    <span>{profile.handle}</span>
                </a>

                <div className="hidden items-center gap-2 font-mono text-[11px] tracking-[0.08em] text-ink-3 lg:flex">
                    <span>{profile.coordinates}</span>
                    <span className="text-white/20">/</span>
                    <span>TPE</span>
                    <span className="text-white/20">/</span>
                    <LiveClock timezone={profile.timezone} className="text-ink-2" />
                </div>

                <div className="flex items-center gap-1 sm:gap-2">
                    <nav aria-label="Sections" className="hidden items-center gap-1 sm:flex">
                        {NAV_ITEMS.map((item) => (
                            <a
                                key={item.href}
                                href={item.href}
                                className="px-2.5 py-1.5 font-mono text-[11px] tracking-[0.1em] text-ink-2 uppercase transition-colors hover:text-ink"
                            >
                                {item.label}
                            </a>
                        ))}
                    </nav>

                    <span
                        className="mx-1 hidden h-3.5 w-px bg-white/12 sm:block"
                        aria-hidden="true"
                    />

                    <button
                        type="button"
                        onClick={openPortal}
                        aria-label="Open portal"
                        className="inline-flex items-center gap-1.5 border border-white/12 bg-surface px-2.5 py-1 font-mono text-[11px] text-ink-2 transition-colors hover:border-white/25 hover:text-ink"
                    >
                        <Command className="h-3 w-3 text-signal" />
                        <span>K</span>
                    </button>

                    {/* A shortcut for the signed-in owner only; signing in starts from the footer or the portal. */}
                    {signedIn && (
                        // Full navigation lets Cloudflare Access renew a session that expired while this page was open.
                        <a
                            href="/admin"
                            className="inline-flex items-center gap-1.5 border border-white/12 px-2.5 py-1 font-mono text-[11px] tracking-[0.08em] text-ink-2 uppercase transition-colors hover:border-signal/50 hover:text-ink"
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
