import { profile, site } from "@hsin19/content";
import { Check, Command, Copy, FileDown, Lock, Mail } from "lucide-react";
import { useState } from "react";
import { getClipboard } from "../../lib/browser-apis.ts";
import { GitHubIcon, LinkedInIcon } from "../BrandIcons.tsx";
import CrestMark from "../CrestMark.tsx";
import { usePortal } from "../portal-context.tsx";

const CURRENT_YEAR = new Date().getFullYear();

export default function ContactSection() {
    const [copied, setCopied] = useState(false);
    const { openPortal } = usePortal();

    const copyEmail = () => {
        void getClipboard()?.writeText(profile.email);
        setCopied(true);
        window.setTimeout(() => setCopied(false), 1800);
    };

    return (
        <footer
            id="contact"
            data-page-stop
            className="relative flex min-h-[100svh] flex-col justify-between bg-gradient-to-t from-sky-deep/75 via-sky-deep/20 to-transparent pt-16"
        >
            {/* Open floating finale matching HeroSection so the full twin-moon panorama stays unobstructed. */}
            <div className="mx-auto flex w-full max-w-4xl flex-1 flex-col items-center justify-end px-5 pb-12 text-center sm:px-8 sm:pb-16">
                <div className="world-glass-soft inline-flex items-center gap-2 rounded-full border border-white/20 px-4 py-1.5 font-mono text-[11px] tracking-[0.18em] text-white/90 uppercase">
                    <span className="h-1.5 w-1.5 rounded-full bg-aether" aria-hidden="true" />
                    <span>Contact · {profile.location} UTC+8</span>
                </div>

                <h2 className="hero-text-shadow mt-5 font-display text-4xl font-extrabold tracking-[-0.03em] text-white sm:text-6xl">
                    {site.contact.title}
                </h2>

                <button
                    type="button"
                    onClick={copyEmail}
                    className="world-glass-soft group mt-7 inline-flex flex-wrap items-center justify-center gap-3 rounded-full border border-white/25 px-6 py-3 transition-colors hover:border-aether/75 hover:bg-sky-deep/65"
                >
                    <span className="break-all font-mono text-sm tracking-tight text-white sm:text-lg">
                        {profile.email}
                    </span>
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/12 px-2.5 py-0.5 font-mono text-[10px] tracking-[0.14em] text-white/90 uppercase transition-colors group-hover:border-aether/60 group-hover:text-aether">
                        {copied ? (
                            <>
                                <Check className="h-3 w-3 text-signal" />
                                <span className="text-signal">Copied</span>
                            </>
                        ) : (
                            <>
                                <Copy className="h-3 w-3" />
                                <span>Copy</span>
                            </>
                        )}
                    </span>
                </button>

                <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5 font-mono text-[11px] tracking-[0.12em] uppercase">
                    <a
                        href={`mailto:${profile.email}`}
                        className="world-glass-soft group inline-flex items-center gap-1.5 rounded-full border border-white/20 px-4 py-2 text-white/90 transition-colors hover:border-white/50 hover:text-white"
                    >
                        <Mail
                            className="h-3.5 w-3.5 text-white/65 transition-colors group-hover:text-aether"
                            aria-hidden="true"
                        />
                        <span>Mail</span>
                    </a>
                    <a
                        href={profile.github}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="world-glass-soft group inline-flex items-center gap-1.5 rounded-full border border-white/20 px-4 py-2 text-white/90 transition-colors hover:border-white/50 hover:text-white"
                    >
                        <GitHubIcon className="h-3.5 w-3.5 text-white/65 transition-colors group-hover:text-aether" />
                        <span>GitHub</span>
                    </a>
                    <a
                        href={profile.linkedin}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="world-glass-soft group inline-flex items-center gap-1.5 rounded-full border border-white/20 px-4 py-2 text-white/90 transition-colors hover:border-white/50 hover:text-white"
                    >
                        <LinkedInIcon className="h-3.5 w-3.5 text-white/65 transition-colors group-hover:text-aether" />
                        <span>LinkedIn</span>
                    </a>
                    {/* Built by vite-plugin-resume.ts from the same content as this page. */}
                    <a
                        href="/eric-yeh-resume.pdf"
                        download
                        className="world-glass-soft group inline-flex items-center gap-1.5 rounded-full border border-white/20 px-4 py-2 text-white/90 transition-colors hover:border-white/50 hover:text-white"
                    >
                        <FileDown
                            className="h-3.5 w-3.5 text-white/65 transition-colors group-hover:text-aether"
                            aria-hidden="true"
                        />
                        <span>Resume</span>
                    </a>
                    <button
                        type="button"
                        onClick={openPortal}
                        className="world-glass-soft group inline-flex items-center gap-1.5 rounded-full border border-white/20 px-4 py-2 text-white/90 transition-colors hover:border-white/50 hover:text-white"
                    >
                        <span className="inline-flex items-center gap-0.5">
                            <Command
                                className="h-3.5 w-3.5 text-white/65 transition-colors group-hover:text-aether"
                                aria-hidden="true"
                            />
                            <span>K</span>
                        </span>
                        <span>Portal</span>
                    </button>
                </div>
            </div>

            <div className="border-t border-white/12 bg-sky-deep/35 backdrop-blur-sm">
                <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-5 py-4 font-mono text-[11px] text-white/70 sm:px-8">
                    <div className="flex items-center gap-2.5">
                        <CrestMark variant="white" className="h-4 w-4" decorative />
                        <span>
                            © {CURRENT_YEAR} {profile.name} ·{" "}
                            <span lang="zh-Hant-TW">{profile.nativeName}</span>
                        </span>
                    </div>
                    <div className="flex items-center gap-4">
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
                            <span>GitHub</span>
                        </a>
                    </div>
                </div>
            </div>
        </footer>
    );
}
