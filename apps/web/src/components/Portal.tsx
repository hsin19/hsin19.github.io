import { experience, profile, projects, services } from "@hsin19/content";
import { useLocation, useNavigate } from "@tanstack/react-router";
import {
    ArrowUpRight,
    Check,
    Compass,
    Copy,
    CornerDownLeft,
    LayoutDashboard,
    Search,
    Terminal,
    X,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { getClipboard } from "../lib/browser-apis.ts";
import { ICONS } from "../lib/icons.ts";
import { scrollBehavior } from "../lib/scroll-behavior.ts";
import { GitHubIcon, LinkedInIcon } from "./BrandIcons.tsx";

interface PortalProps {
    open: boolean;
    onClose: () => void;
}

interface CommandItem {
    id: string;
    group: "Services" | "Navigation" | "Actions";
    label: string;
    detail: string;
    keywords: string;
    badge?: string;
    iconUrl?: string;
    brandIcon?: "github" | "linkedin";
    kind: "external" | "route" | "section" | "action";
    run: () => void;
}

const withoutScheme = (url: string) => url.replace(/^https:\/\/(www\.)?|\/$/g, "");

export default function Portal({ open, onClose }: PortalProps) {
    if (!open) return null;
    return <PortalDialog onClose={onClose} />;
}

function PortalDialog({ onClose }: { onClose: () => void }) {
    const navigate = useNavigate();
    const location = useLocation();
    const [query, setQuery] = useState("");
    const [activeIndex, setActiveIndex] = useState(0);
    const [copied, setCopied] = useState(false);
    const inputRef = useRef<HTMLInputElement>(null);

    const onAdminPage = /^\/(admin|demo)(\/|$)/.test(location.pathname);

    const scrollToSection = (id: string) => {
        document.documentElement.style.overflow = "";
        onClose();
        if (onAdminPage) {
            void navigate({ to: "/" }).then(() => {
                window.setTimeout(() => {
                    document.getElementById(id)?.scrollIntoView({ behavior: scrollBehavior() });
                }, 80);
            });
            return;
        }
        document.getElementById(id)?.scrollIntoView({ behavior: scrollBehavior() });
    };

    const items: CommandItem[] = [
        ...services.flatMap<CommandItem>(({ href, ...service }) =>
            !href
                ? []
                : [
                      {
                          id: `svc-${service.id}`,
                          group: "Services",
                          label: service.name,
                          detail: service.note,
                          keywords:
                              `${service.name} ${service.note} ${service.scope} ${href}`.toLowerCase(),
                          badge: service.scope.toUpperCase(),
                          iconUrl: service.icon ? ICONS[service.icon] : undefined,
                          kind: "external",
                          run: () => {
                              window.open(href, "_blank", "noopener,noreferrer");
                              onClose();
                          },
                      },
                  ],
        ),
        {
            id: "nav-toggle-mode",
            group: "Navigation",
            label: onAdminPage ? "Home" : "Admin",
            detail: onAdminPage ? "/" : "/admin — Sign in via Cloudflare Access",
            keywords:
                "admin dashboard control room desk console login signin workspace home public",
            badge: onAdminPage ? "PUBLIC" : "ACCESS",
            kind: "route",
            run: () => {
                onClose();
                if (onAdminPage) {
                    void navigate({ to: "/" });
                } else {
                    // Full navigation triggers Cloudflare Access OAuth directly when /admin is edge-gated.
                    window.location.assign("/admin");
                }
            },
        },
        {
            id: "nav-path",
            group: "Navigation",
            label: "Experience Path",
            detail: "Career timeline & background",
            keywords: [
                "experience timeline path",
                ...experience.map((item) => `${item.id} ${item.org} ${item.group ?? ""}`),
            ]
                .join(" ")
                .toLowerCase(),
            kind: "section",
            run: () => scrollToSection("path"),
        },
        {
            id: "nav-work",
            group: "Navigation",
            label: "Selected Work",
            detail: `${projects
                .filter((p) => p.featured)
                .map((p) => p.name)
                .join(", ")} & archive`,
            keywords: [
                "work projects smy",
                ...projects.map((p) => `${p.id} ${p.name} ${p.category} ${p.stack.join(" ")}`),
            ]
                .join(" ")
                .toLowerCase(),
            kind: "section",
            run: () => scrollToSection("work"),
        },
        {
            id: "nav-contact",
            group: "Navigation",
            label: "Contact",
            detail: profile.email,
            keywords: "contact email github reach out",
            kind: "section",
            run: () => scrollToSection("contact"),
        },
        {
            id: "act-copy-email",
            group: "Actions",
            label: copied ? "Email Copied" : "Copy Email Address",
            detail: profile.email,
            keywords: "copy email mail clipboard",
            kind: "action",
            run: () => {
                void getClipboard()?.writeText(profile.email);
                setCopied(true);
                window.setTimeout(() => {
                    setCopied(false);
                    onClose();
                }, 550);
            },
        },
        {
            id: "act-linkedin",
            group: "Actions",
            label: "Open LinkedIn Profile",
            detail: withoutScheme(profile.linkedin),
            keywords: "linkedin profile career resume experience",
            brandIcon: "linkedin",
            kind: "external",
            run: () => {
                window.open(profile.linkedin, "_blank", "noopener,noreferrer");
                onClose();
            },
        },
        {
            id: "act-source",
            group: "Actions",
            label: "Open Site on GitHub",
            detail: withoutScheme(profile.source),
            keywords: "source code github repository",
            brandIcon: "github",
            kind: "external",
            run: () => {
                window.open(profile.source, "_blank", "noopener,noreferrer");
                onClose();
            },
        },
    ];

    const normalized = query.trim().toLowerCase();
    const filtered = normalized
        ? items.filter(
              (item) =>
                  item.label.toLowerCase().includes(normalized) ||
                  item.detail.toLowerCase().includes(normalized) ||
                  item.keywords.includes(normalized),
          )
        : items;

    const safeIndex = filtered.length === 0 ? 0 : Math.min(activeIndex, filtered.length - 1);

    useEffect(() => {
        const prevOverflow = document.documentElement.style.overflow;
        document.documentElement.style.overflow = "hidden";
        const frame = requestAnimationFrame(() => inputRef.current?.focus());
        return () => {
            document.documentElement.style.overflow = prevOverflow;
            cancelAnimationFrame(frame);
        };
    }, []);

    useEffect(() => {
        const onKeyDown = (event: KeyboardEvent) => {
            if (event.key === "Escape") {
                event.preventDefault();
                onClose();
            } else if (event.key === "ArrowDown") {
                event.preventDefault();
                setActiveIndex((prev) =>
                    filtered.length === 0 ? 0 : (prev + 1) % filtered.length,
                );
            } else if (event.key === "ArrowUp") {
                event.preventDefault();
                setActiveIndex((prev) =>
                    filtered.length === 0 ? 0 : (prev - 1 + filtered.length) % filtered.length,
                );
            } else if (event.key === "Enter" && filtered[safeIndex]) {
                event.preventDefault();
                filtered[safeIndex].run();
            }
        };

        window.addEventListener("keydown", onKeyDown);
        return () => window.removeEventListener("keydown", onKeyDown);
    }, [filtered, safeIndex, onClose]);

    const groups: Array<CommandItem["group"]> = ["Services", "Navigation", "Actions"];

    return (
        <div className="past-bars relative z-50">
            <div
                data-lenis-prevent
                className="fixed inset-x-0 -top-(--bleed-top) -bottom-(--bleed-bottom) flex items-start justify-center overscroll-contain bg-black/72 px-4 pt-[calc(12svh+var(--bleed-top))] backdrop-blur-md"
                role="dialog"
                aria-modal="true"
                aria-label="Portal"
                onClick={onClose}
            >
                <div
                    className="w-full max-w-xl overflow-hidden border border-white/15 bg-surface shadow-[0_30px_90px_-20px_rgba(0,0,0,0.9)]"
                    onClick={(event) => event.stopPropagation()}
                >
                    <div className="flex items-center gap-3 border-b border-white/10 px-4 py-3.5">
                        <Search className="h-4 w-4 shrink-0 text-ink-3" />
                        <input
                            ref={inputRef}
                            type="text"
                            value={query}
                            onChange={(event) => {
                                setQuery(event.target.value);
                                setActiveIndex(0);
                            }}
                            placeholder="Jump to a service or section..."
                            className="w-full bg-transparent font-mono text-sm text-ink placeholder:text-ink-3 focus:outline-none"
                        />
                        <button
                            type="button"
                            onClick={onClose}
                            aria-label="Close portal"
                            className="flex h-6 w-6 items-center justify-center border border-white/10 text-ink-3 transition-colors hover:border-white/25 hover:text-ink"
                        >
                            <X className="h-3.5 w-3.5" />
                        </button>
                    </div>

                    <div className="max-h-[58svh] overflow-y-auto overscroll-contain py-2">
                        {filtered.length === 0 ? (
                            <div className="px-4 py-10 text-center font-mono text-xs text-ink-3">
                                No matches for &ldquo;{query}&rdquo;
                            </div>
                        ) : (
                            groups.map((group) => {
                                const groupItems = filtered.filter((item) => item.group === group);
                                if (groupItems.length === 0) return null;

                                return (
                                    <div key={group} className="mb-2 last:mb-0">
                                        <div className="px-4 py-1.5 font-mono text-[10px] tracking-[0.18em] text-ink-3 uppercase">
                                            {group}
                                        </div>
                                        <ul>
                                            {groupItems.map((item) => {
                                                const globalIndex = filtered.indexOf(item);
                                                const active = globalIndex === safeIndex;

                                                return (
                                                    <li key={item.id}>
                                                        <button
                                                            type="button"
                                                            onMouseEnter={() =>
                                                                setActiveIndex(globalIndex)
                                                            }
                                                            onClick={item.run}
                                                            className={`flex w-full items-center gap-3 px-4 py-2.5 text-left transition-colors ${active ? "bg-white/[0.07] text-ink" : "text-ink-2 hover:bg-white/[0.04]"}`}
                                                        >
                                                            <span className="flex h-7 w-7 shrink-0 items-center justify-center border border-white/10 bg-void">
                                                                {item.iconUrl ? (
                                                                    <img
                                                                        src={item.iconUrl}
                                                                        alt=""
                                                                        className="h-4 w-4 object-contain"
                                                                    />
                                                                ) : item.brandIcon === "github" ? (
                                                                    <GitHubIcon className="h-3.5 w-3.5 text-ink-2" />
                                                                ) : item.brandIcon ===
                                                                  "linkedin" ? (
                                                                    <LinkedInIcon className="h-3.5 w-3.5 text-ink-2" />
                                                                ) : item.kind === "route" ? (
                                                                    <LayoutDashboard className="h-3.5 w-3.5 text-signal" />
                                                                ) : item.kind === "section" ? (
                                                                    <Compass className="h-3.5 w-3.5 text-ink-2" />
                                                                ) : item.id === "act-copy-email" ? (
                                                                    copied ? (
                                                                        <Check className="h-3.5 w-3.5 text-signal" />
                                                                    ) : (
                                                                        <Copy className="h-3.5 w-3.5 text-ink-2" />
                                                                    )
                                                                ) : (
                                                                    <Terminal className="h-3.5 w-3.5 text-ink-2" />
                                                                )}
                                                            </span>
                                                            <span className="min-w-0 flex-1">
                                                                <span className="block truncate text-sm font-medium text-ink">
                                                                    {item.label}
                                                                </span>
                                                                <span className="block truncate font-mono text-[11px] text-ink-3">
                                                                    {item.detail}
                                                                </span>
                                                            </span>
                                                            {item.badge && (
                                                                <span className="border border-white/10 px-1.5 py-0.5 font-mono text-[10px] tracking-wider text-ink-3">
                                                                    {item.badge}
                                                                </span>
                                                            )}
                                                            {item.kind === "external" ? (
                                                                <ArrowUpRight
                                                                    className={`h-3.5 w-3.5 shrink-0 ${active ? "text-signal" : "text-ink-3"}`}
                                                                />
                                                            ) : (
                                                                <CornerDownLeft
                                                                    className={`h-3.5 w-3.5 shrink-0 ${active ? "text-signal" : "text-ink-3"}`}
                                                                />
                                                            )}
                                                        </button>
                                                    </li>
                                                );
                                            })}
                                        </ul>
                                    </div>
                                );
                            })
                        )}
                    </div>

                    <div className="flex items-center justify-between border-t border-white/10 bg-void/70 px-4 py-2 font-mono text-[10px] tracking-wider text-ink-3">
                        <span className="flex items-center gap-3">
                            <span>↑↓ Navigate</span>
                            <span>↵ Execute</span>
                            <span>ESC Close</span>
                        </span>
                        <span className="text-signal/80">PORTAL</span>
                    </div>
                </div>
            </div>
        </div>
    );
}
