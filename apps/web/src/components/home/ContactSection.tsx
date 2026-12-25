import { profile, site } from "@hsin19/content";
import { Check, Command, Copy, FileDown, Lock, Mail } from "lucide-react";
import { useState } from "react";
import { getClipboard } from "../../lib/browser-apis.ts";
import { GitHubIcon, LinkedInIcon } from "../BrandIcons.tsx";
import { usePortal } from "../portal-context.tsx";
import SealMark from "../SealMark.tsx";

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
        <footer id="contact" className="border-t border-white/[0.08]">
            <div className="mx-auto max-w-7xl px-5 py-20 sm:px-8 sm:py-28">
                <p className="font-mono text-[11px] tracking-[0.2em] text-signal uppercase">
                    Contact · {profile.location} UTC+8
                </p>

                <h2 className="mt-4 font-display text-4xl font-extrabold tracking-[-0.04em] text-ink sm:text-6xl">
                    {site.contact.title}
                </h2>

                <div className="mt-8 flex flex-col items-start gap-6">
                    <button
                        type="button"
                        onClick={copyEmail}
                        className="group inline-flex flex-wrap items-center gap-3 border border-white/12 bg-surface px-5 py-4 text-left transition-colors hover:border-signal/60 hover:bg-surface-hover"
                    >
                        <span className="break-all font-mono text-base tracking-tight text-ink sm:text-2xl">
                            {profile.email}
                        </span>
                        <span className="inline-flex items-center gap-1.5 border border-white/12 bg-void px-2.5 py-1 font-mono text-[10px] tracking-[0.14em] text-ink-2 uppercase transition-colors group-hover:border-signal/50 group-hover:text-signal">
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

                    <div className="flex flex-wrap items-center gap-5 font-mono text-xs tracking-[0.12em] text-ink-2 uppercase">
                        <a
                            href={`mailto:${profile.email}`}
                            className="group inline-flex items-center gap-1.5 transition-colors hover:text-ink"
                        >
                            <Mail
                                className="h-3.5 w-3.5 text-ink-3 transition-colors group-hover:text-signal"
                                aria-hidden="true"
                            />
                            <span>Mail</span>
                        </a>
                        <a
                            href={profile.github}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="group inline-flex items-center gap-1.5 transition-colors hover:text-ink"
                        >
                            <GitHubIcon className="h-3.5 w-3.5 text-ink-3 transition-colors group-hover:text-signal" />
                            <span>GitHub</span>
                        </a>
                        <a
                            href={profile.linkedin}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="group inline-flex items-center gap-1.5 transition-colors hover:text-ink"
                        >
                            <LinkedInIcon className="h-3.5 w-3.5 text-ink-3 transition-colors group-hover:text-signal" />
                            <span>LinkedIn</span>
                        </a>
                        {/* Built by vite-plugin-resume.ts from the same content as this page. */}
                        <a
                            href="/eric-yeh-resume.pdf"
                            download
                            className="group inline-flex items-center gap-1.5 transition-colors hover:text-ink"
                        >
                            <FileDown
                                className="h-3.5 w-3.5 text-ink-3 transition-colors group-hover:text-signal"
                                aria-hidden="true"
                            />
                            <span>Resume (PDF)</span>
                        </a>
                        <button
                            type="button"
                            onClick={openPortal}
                            className="group inline-flex items-center gap-1.5 transition-colors hover:text-ink"
                        >
                            <span className="inline-flex items-center gap-0.5">
                                <Command
                                    className="h-3.5 w-3.5 text-ink-3 transition-colors group-hover:text-signal"
                                    aria-hidden="true"
                                />
                                <span>K</span>
                            </span>
                            <span>Portal</span>
                        </button>
                    </div>
                </div>
            </div>

            <div className="border-t border-white/[0.08]">
                <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-5 py-5 font-mono text-[11px] text-ink-3 sm:px-8">
                    <div className="flex items-center gap-2.5">
                        <SealMark className="h-3.5 w-3.5" decorative />
                        <span>
                            © {CURRENT_YEAR} {profile.name} ·{" "}
                            <span lang="zh-Hant-TW">{profile.nativeName}</span>
                        </span>
                    </div>
                    <div className="flex items-center gap-4">
                        {/* Full navigation, because Cloudflare Access gates /admin at the edge. */}
                        <a
                            href="/admin"
                            className="inline-flex items-center gap-1.5 transition-colors hover:text-ink"
                        >
                            <Lock className="h-3 w-3" aria-hidden="true" />
                            <span>Admin</span>
                        </a>
                        <a
                            href={profile.source}
                            target="_blank"
                            rel="noopener noreferrer"
                            title="Site source on GitHub"
                            className="inline-flex items-center gap-1.5 transition-colors hover:text-ink"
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
