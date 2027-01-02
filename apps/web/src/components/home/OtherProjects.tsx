import type { Project, Stats } from "@hsin19/content";
import { Plus } from "lucide-react";
import { type TransitionEvent, useRef, useState } from "react";
import { stayOnPage } from "../../lib/page-turns.ts";
import { remeasure } from "../../lib/use-motion.ts";
import { Highlights } from "./DetailLists.tsx";
import { LinkButton } from "./ProjectDetails.tsx";
import ProjectStatus from "./ProjectStatus.tsx";

/** One line each, which opens in place. Only the buttons in there leave the site, so that a touch while scrolling doesn't. */
export default function OtherProjects({
    projects,
    stats,
}: {
    projects: Project[];
    /** Null while they are being looked up. */
    stats: Stats | null;
}) {
    const [openId, setOpenId] = useState<string | null>(null);
    const pressed = useRef<Element | null>(null);

    /** Once for each click, although the one that was open closes at the same time. */
    const onTransitionEnd = ({ target, currentTarget, propertyName }: TransitionEvent) => {
        if (target !== currentTarget || propertyName !== "grid-template-rows") return;
        if (!pressed.current || pressed.current !== currentTarget.previousElementSibling) return;
        remeasure();
        stayOnPage(pressed.current);
    };

    return (
        <ul className="divide-y divide-white/12">
            {projects.map((project) => {
                const open = project.id === openId;
                const detailsId = `other-${project.id}`;
                return (
                    <li key={project.id}>
                        <button
                            type="button"
                            aria-expanded={open}
                            aria-controls={detailsId}
                            onClick={(event) => {
                                pressed.current = event.currentTarget;
                                setOpenId(open ? null : project.id);
                            }}
                            className="group grid w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1.5 py-4 text-left sm:grid-cols-[minmax(0,1fr)_minmax(0,2fr)_auto]"
                        >
                            <span className="font-sans text-lg font-semibold tracking-tight text-white">
                                {project.name}
                            </span>
                            <span className="text-sm text-white/80 max-sm:col-span-2 max-sm:row-start-2">
                                {project.kicker}
                                {project.status && (
                                    <ProjectStatus
                                        parts={project.status}
                                        stats={stats}
                                        className="mt-1.5"
                                    />
                                )}
                            </span>
                            <Plus
                                className={`h-4 w-4 transition-all duration-200 group-hover:text-aether ${
                                    open ? "rotate-45 text-aether" : "text-white/75"
                                }`}
                                aria-hidden="true"
                            />
                        </button>
                        <div
                            id={detailsId}
                            inert={!open}
                            onTransitionEnd={onTransitionEnd}
                            className={`grid transition-[grid-template-rows,opacity] duration-300 ease-out ${
                                open ? "grid-rows-[1fr]" : "grid-rows-[0fr] opacity-0"
                            }`}
                        >
                            <div className="min-h-0 overflow-hidden">
                                <div className="grid gap-x-4 pb-5 sm:grid-cols-[minmax(0,1fr)_minmax(0,2fr)_1rem]">
                                    <div className="space-y-4 sm:col-start-2">
                                        {project.highlights && (
                                            <Highlights items={project.highlights} />
                                        )}
                                        <p className="font-mono text-xs leading-relaxed tracking-[0.08em] text-white/75 uppercase">
                                            {[project.year, ...project.stack].join(" · ")}
                                        </p>
                                        <div className="flex flex-wrap gap-2.5">
                                            {project.links.map((link) => (
                                                <LinkButton key={link.href} link={link} />
                                            ))}
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </li>
                );
            })}
        </ul>
    );
}
