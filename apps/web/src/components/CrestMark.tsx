import { CREST_OUTLINE } from "../crest.ts";

interface CrestMarkProps {
    className?: string;
    decorative?: boolean;
}

/** The crest, in the colour of the text around it. */
export default function CrestMark({ className = "h-5 w-5", decorative = false }: CrestMarkProps) {
    return (
        <svg
            viewBox="0 0 362 369"
            fill="currentColor"
            role={decorative ? undefined : "img"}
            aria-label={decorative ? undefined : "hsin19 crest"}
            aria-hidden={decorative || undefined}
            className={`inline-block shrink-0 ${className}`}
        >
            <path fillRule="evenodd" d={CREST_OUTLINE} />
        </svg>
    );
}
