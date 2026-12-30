import type { ReactNode } from "react";

interface SectionLabelProps {
    children: ReactNode;
    className?: string;
}

/** The small line with a gold diamond that opens the cover and every section. */
export default function SectionLabel({ children, className = "" }: SectionLabelProps) {
    return (
        <p
            className={`hero-text-shadow inline-flex items-center gap-2.5 font-mono text-xs font-medium tracking-[0.24em] text-white uppercase ${className}`}
        >
            <span
                className="h-[7px] w-[7px] shrink-0 rotate-45 border-[1.5px] border-sunlit bg-sunlit/30 shadow-[0_1px_6px_rgba(6,20,34,0.45)]"
                aria-hidden="true"
            />
            <span>{children}</span>
        </p>
    );
}
