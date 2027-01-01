import { profile } from "@hsin19/content";
import { Link } from "@tanstack/react-router";
import { Lock } from "lucide-react";
import { GitHubIcon } from "./BrandIcons.tsx";
import CrestMark from "./CrestMark.tsx";

const CURRENT_YEAR = new Date().getFullYear();

/** The last line of the home page and the homelab tour. */
export default function FooterLine() {
    return (
        <div className="mx-auto flex w-full max-w-7xl flex-wrap items-center justify-between gap-4 px-5 py-2.5 font-mono text-xs text-white/80 sm:px-8 sm:py-6">
            <div className="hero-text-shadow flex items-center gap-2.5">
                <CrestMark className="h-4 w-4 opacity-90 max-sm:hidden" />
                <span>
                    <span className="max-sm:hidden">© {CURRENT_YEAR} </span>
                    {profile.name} · <span lang="zh-Hant-TW">{profile.nativeName}</span>
                </span>
            </div>
            <div className="hero-text-shadow flex items-center gap-5">
                <Link
                    to="/admin"
                    className="inline-flex items-center gap-1.5 transition-colors hover:text-white max-sm:py-2.5"
                >
                    <Lock className="h-3 w-3" aria-hidden="true" />
                    <span>Admin</span>
                </Link>
                <a
                    href={profile.source}
                    target="_blank"
                    rel="noopener noreferrer"
                    title="Site source on GitHub"
                    className="inline-flex items-center gap-1.5 transition-colors hover:text-white max-sm:py-2.5"
                >
                    <GitHubIcon className="h-3.5 w-3.5" />
                    <span>Source</span>
                </a>
            </div>
        </div>
    );
}
