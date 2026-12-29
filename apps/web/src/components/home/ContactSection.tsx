import { profile, site } from "@hsin19/content";
import { Check, Copy, FileDown, Lock, Mail } from "lucide-react";
import { useState } from "react";
import { getClipboard } from "../../lib/browser-apis.ts";
import { GitHubIcon, LinkedInIcon } from "../BrandIcons.tsx";
import CrestMark from "../CrestMark.tsx";

const CURRENT_YEAR = new Date().getFullYear();

export default function ContactSection() {
    const [copied, setCopied] = useState(false);

    const copyEmail = () => {
        void getClipboard()?.writeText(profile.email);
        setCopied(true);
        window.setTimeout(() => setCopied(false), 1800);
    };

    return (
        <footer
            id="contact"
            data-page-stop
            className="relative flex min-h-[100svh] flex-col justify-between overflow-x-clip pt-16"
        >
            {/* Open floating finale matching HeroSection so the full twin-moon panorama stays unobstructed. */}
            <div className="mx-auto flex w-full max-w-4xl flex-1 flex-col items-center justify-end px-5 pb-16 text-center sm:px-8 sm:pb-20">
                <div className="relative isolate flex max-w-full flex-col items-center">
                    <div
                        className="section-scrim-center pointer-events-none absolute -inset-x-10 -inset-y-12 -z-10 sm:-inset-x-24 sm:-inset-y-16"
                        aria-hidden="true"
                    />
                    <p className="hero-text-shadow inline-flex items-center gap-2.5 font-mono text-xs font-medium tracking-[0.24em] text-white uppercase">
                        <span
                            className="h-[7px] w-[7px] shrink-0 rotate-45 border-[1.5px] border-sunlit bg-sunlit/30 shadow-[0_1px_6px_rgba(6,20,34,0.45)]"
                            aria-hidden="true"
                        />
                        <span>Contact · {profile.location} UTC+8</span>
                    </p>

                    <h2 className="hero-text-shadow mt-3 font-display text-4xl font-semibold tracking-[0.03em] text-white sm:text-6xl">
                        {site.contact.title}
                    </h2>

                    <div className="world-glass-soft mt-7 inline-flex max-w-full flex-wrap items-center justify-center rounded-full border border-white/25 p-1.5 transition-colors hover:border-white/40">
                        <a
                            href={`mailto:${profile.email}`}
                            className="group inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 font-mono text-[13px] tracking-tight text-white transition-colors hover:text-aether sm:px-5 sm:py-2 sm:text-base"
                        >
                            <Mail
                                className="h-3.5 w-3.5 shrink-0 text-white/65 transition-colors group-hover:text-aether sm:h-4 sm:w-4"
                                aria-hidden="true"
                            />
                            <span className="break-all">{profile.email}</span>
                        </a>
                        <span className="h-4 w-px shrink-0 bg-white/15" aria-hidden="true" />
                        <button
                            type="button"
                            onClick={copyEmail}
                            className="group inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 font-mono text-xs tracking-[0.14em] text-white/80 uppercase transition-colors hover:bg-white/10 hover:text-aether sm:px-4 sm:py-2"
                        >
                            {copied ? (
                                <>
                                    <Check className="h-3.5 w-3.5 text-signal" aria-hidden="true" />
                                    <span className="text-signal">Copied</span>
                                </>
                            ) : (
                                <>
                                    <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                                    <span>Copy</span>
                                </>
                            )}
                        </button>
                    </div>

                    <nav
                        aria-label="Links"
                        className="mt-6 flex flex-wrap items-center justify-center gap-x-5 gap-y-2.5 font-mono text-xs tracking-[0.14em] uppercase"
                    >
                        <a
                            href={profile.github}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="hero-text-shadow group inline-flex items-center gap-1.5 py-1 text-white/95 transition-colors hover:text-white"
                        >
                            <GitHubIcon className="h-3.5 w-3.5 text-white/80 transition-colors group-hover:text-aether" />
                            <span>GitHub</span>
                        </a>
                        <span className="text-white/40" aria-hidden="true">
                            ·
                        </span>
                        <a
                            href={profile.linkedin}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="hero-text-shadow group inline-flex items-center gap-1.5 py-1 text-white/95 transition-colors hover:text-white"
                        >
                            <LinkedInIcon className="h-3.5 w-3.5 text-white/80 transition-colors group-hover:text-aether" />
                            <span>LinkedIn</span>
                        </a>
                        <span className="text-white/40" aria-hidden="true">
                            ·
                        </span>
                        {/* Built by vite-plugin-resume.ts from the same content as this page. */}
                        <a
                            href="/eric-yeh-resume.pdf"
                            download
                            className="hero-text-shadow group inline-flex items-center gap-1.5 py-1 text-white/95 transition-colors hover:text-white"
                        >
                            <FileDown
                                className="h-3.5 w-3.5 text-white/80 transition-colors group-hover:text-aether"
                                aria-hidden="true"
                            />
                            <span>Resume</span>
                        </a>
                    </nav>
                </div>
            </div>

            <div className="bg-gradient-to-t from-sky-deep/55 via-sky-deep/20 to-transparent pt-8">
                <div className="mx-auto flex w-full max-w-7xl flex-wrap items-center justify-between gap-4 px-5 py-5 font-mono text-xs text-white/80 sm:px-8 sm:py-6">
                    <div className="hero-text-shadow flex items-center gap-2.5">
                        <CrestMark className="h-4 w-4 text-white/90" decorative />
                        <span>
                            © {CURRENT_YEAR} {profile.name} ·{" "}
                            <span lang="zh-Hant-TW">{profile.nativeName}</span>
                        </span>
                    </div>
                    <div className="hero-text-shadow flex items-center gap-5">
                        {/* Full navigation, because Cloudflare Access gates /admin at the edge. */}
                        <a
                            href="/admin"
                            className="inline-flex items-center gap-1.5 transition-colors hover:text-white"
                        >
                            <Lock className="h-3 w-3" aria-hidden="true" />
                            <span>Admin</span>
                        </a>
                        <a
                            href={profile.source}
                            target="_blank"
                            rel="noopener noreferrer"
                            title="Site source on GitHub"
                            className="inline-flex items-center gap-1.5 transition-colors hover:text-white"
                        >
                            <GitHubIcon className="h-3.5 w-3.5" />
                            <span>Source</span>
                        </a>
                    </div>
                </div>
            </div>
        </footer>
    );
}
