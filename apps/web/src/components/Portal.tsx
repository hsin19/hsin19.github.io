import { experience, profile, projects, services } from "@hsin19/content";
import { useLocation, useNavigate } from "@tanstack/react-router";
import {
    ArrowUpRight,
    Check,
    Compass,
    Copy,
    CornerDownLeft,
    House,
    LayoutDashboard,
    MapIcon,
    Search,
    X,
} from "lucide-react";
import { type ReactNode, useEffect, useState } from "react";
import { getClipboard } from "../lib/browser-apis.ts";
import { ICONS } from "../lib/icons.ts";
import { goTo } from "../lib/page-turns.ts";
import { GitHubIcon, LinkedInIcon } from "./BrandIcons.tsx";

const homelab = projects.find(({ id }) => id === "homelab");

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
    icon: ReactNode;
    /** Opens in a new tab. */
    external?: boolean;
    run: () => void;
}

/** Where the navigation leads, less the page it is opened on. */
const PAGES = [
    { to: "/", label: "Home", detail: "/", keywords: "home public", badge: "PUBLIC", icon: House },
    {
        to: "/homelab",
        label: "Homelab Tour",
        detail: homelab?.kicker ?? "",
        keywords: `homelab tour mac mini ${homelab?.stack.join(" ")}`.toLowerCase(),
        badge: "PUBLIC",
        icon: MapIcon,
    },
    {
        to: "/admin",
        label: "Admin",
        detail: "/admin — Sign in via Cloudflare Access",
        keywords: "admin dashboard control room desk console login signin",
        badge: "ACCESS",
        icon: LayoutDashboard,
    },
] as const;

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

    // The demo is the admin page over sample data.
    const path = location.pathname.replace(/(?<=.)\/$/, "").replace("/demo", "/admin");

    const scrollToSection = (id: string) => {
        document.documentElement.style.overflow = "";
        onClose();
        if (path !== "/") {
            void navigate({ to: "/" }).then(() => {
                window.setTimeout(() => goTo(id), 80);
            });
            return;
        }
        goTo(id);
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
                          icon: service.icon && (
                              <img
                                  src={ICONS[service.icon]}
                                  alt=""
                                  className="h-full w-full rounded-lg object-contain"
                              />
                          ),
                          external: true,
                          run: () => {
                              window.open(href, "_blank", "noopener,noreferrer");
                              onClose();
                          },
                      },
                  ],
        ),
        ...PAGES.filter(({ to }) => to !== path).map<CommandItem>(
            ({ to, icon: Icon, ...page }) => ({
                ...page,
                id: `nav-${to}`,
                group: "Navigation",
                icon: <Icon className="h-4 w-4" />,
                run: () => {
                    onClose();
                    void navigate({ to });
                },
            }),
        ),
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
            icon: <Compass className="h-4 w-4" />,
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
            icon: <Compass className="h-4 w-4" />,
            run: () => scrollToSection("work"),
        },
        {
            id: "nav-contact",
            group: "Navigation",
            label: "Contact",
            detail: profile.email,
            keywords: "contact email github reach out",
            icon: <Compass className="h-4 w-4" />,
            run: () => scrollToSection("contact"),
        },
        {
            id: "act-copy-email",
            group: "Actions",
            label: copied ? "Email Copied" : "Copy Email Address",
            detail: profile.email,
            keywords: "copy email mail clipboard",
            icon: copied ? <Check className="h-4 w-4 text-aether" /> : <Copy className="h-4 w-4" />,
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
            icon: <LinkedInIcon className="h-4 w-4" />,
            external: true,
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
            icon: <GitHubIcon className="h-4 w-4" />,
            external: true,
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
        return () => {
            document.documentElement.style.overflow = prevOverflow;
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
                className="fixed inset-x-0 -top-(--bleed-top) -bottom-(--bleed-bottom) flex items-start justify-center overscroll-contain bg-sky-deep/45 px-4 pt-[calc(12svh+var(--bleed-top))] backdrop-blur-md motion-safe:transition-opacity motion-safe:duration-150 motion-safe:starting:opacity-0"
                role="dialog"
                aria-modal="true"
                aria-label="Portal"
                onClick={onClose}
            >
                {/* No blur of its own: inside a blurred box it would only see that box, which has blurred the page already. */}
                <div
                    className="w-full max-w-xl overflow-hidden rounded-2xl border border-white/20 bg-sky-deep/80 shadow-[0_24px_64px_-16px_rgba(3,10,18,0.7)]"
                    onClick={(event) => event.stopPropagation()}
                >
                    <div className="flex items-center gap-3 border-b border-white/12 px-5 py-3.5">
                        <Search className="h-4 w-4 shrink-0 text-aether" />
                        {/* Below 16px Safari on iOS zooms in on a field that gets the focus. */}
                        <input
                            autoFocus
                            type="text"
                            value={query}
                            onChange={(event) => {
                                setQuery(event.target.value);
                                setActiveIndex(0);
                            }}
                            placeholder="Jump to a service or section..."
                            className="w-full bg-transparent text-base text-white placeholder:text-white/50 focus:outline-none"
                        />
                        <button
                            type="button"
                            onClick={onClose}
                            aria-label="Close portal"
                            className="-mr-2 rounded-full p-2 text-white/60 transition-colors hover:bg-white/10 hover:text-white"
                        >
                            <X className="h-4 w-4" />
                        </button>
                    </div>

                    <div className="max-h-[58svh] overflow-y-auto overscroll-contain p-2">
                        {filtered.length === 0 ? (
                            <div className="px-4 py-10 text-center text-sm text-white/60">
                                No matches for &ldquo;{query}&rdquo;
                            </div>
                        ) : (
                            groups.map((group) => {
                                const groupItems = filtered.filter((item) => item.group === group);
                                if (groupItems.length === 0) return null;

                                return (
                                    <div key={group} className="mb-2 last:mb-0">
                                        <div className="px-3 pt-2 pb-1.5 font-mono text-[11px] tracking-[0.18em] text-white/60 uppercase">
                                            {group}
                                        </div>
                                        <ul>
                                            {groupItems.map((item) => {
                                                const globalIndex = filtered.indexOf(item);
                                                const active = globalIndex === safeIndex;
                                                const Arrow = item.external
                                                    ? ArrowUpRight
                                                    : CornerDownLeft;

                                                return (
                                                    <li key={item.id}>
                                                        <button
                                                            type="button"
                                                            onMouseEnter={() =>
                                                                setActiveIndex(globalIndex)
                                                            }
                                                            onClick={item.run}
                                                            className={`flex w-full items-center gap-3.5 rounded-xl px-3 py-2.5 text-left transition-colors ${active ? "bg-white/12" : ""}`}
                                                        >
                                                            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white/10 text-white/85">
                                                                {item.icon}
                                                            </span>
                                                            <span className="min-w-0 flex-1">
                                                                <span className="block truncate text-sm font-medium text-white">
                                                                    {item.label}
                                                                </span>
                                                                <span className="block truncate text-xs text-white/65">
                                                                    {item.detail}
                                                                </span>
                                                            </span>
                                                            {item.badge && (
                                                                <span className="font-mono text-[10px] tracking-[0.12em] text-white/55">
                                                                    {item.badge}
                                                                </span>
                                                            )}
                                                            <Arrow
                                                                className={`h-3.5 w-3.5 shrink-0 ${active ? "text-aether" : "text-white/35"}`}
                                                            />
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

                    {/* Only for who has a keyboard. */}
                    <div className="hidden items-center gap-4 border-t border-white/12 px-5 py-2.5 font-mono text-[11px] text-white/55 pointer-fine:flex">
                        <span>↑↓ Navigate</span>
                        <span>↵ Open</span>
                        <span>Esc Close</span>
                    </div>
                </div>
            </div>
        </div>
    );
}
