import type { Project } from "@hsin19/content";
import type { ReactNode, Ref } from "react";

interface ProjectHeadingProps {
    project: Project;
    /** Its place among the featured projects, from 1. */
    number: number;
    /** What goes in the top right corner. */
    corner: ReactNode;
    ref?: Ref<HTMLDivElement>;
}

/** The same on a project's page and in its details, because the details open by moving it from one place to the other. */
export default function ProjectHeading({ project, number, corner, ref }: ProjectHeadingProps) {
    return (
        <div ref={ref} data-project-heading>
            <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 font-mono text-xs tracking-[0.16em] text-sunlit uppercase">
                    <span>{String(number).padStart(2, "0")}</span>
                    <span className="text-white/25">/</span>
                    <span>{project.category}</span>
                </div>
                {corner}
            </div>

            <h3 className="mt-4 font-display text-3xl font-semibold tracking-[0.03em] text-white sm:text-4xl">
                {project.name}
            </h3>

            <p className="mt-2.5 text-sm leading-relaxed text-white/85 sm:text-[15px]">
                {project.kicker}
            </p>
        </div>
    );
}
