import { ICONS } from "../lib/icons.ts";

interface SealMarkProps {
    className?: string;
    decorative?: boolean;
}

export default function SealMark({ className = "h-4 w-4", decorative = false }: SealMarkProps) {
    return (
        <img
            src={ICONS.seal}
            alt={decorative ? "" : "葉"}
            aria-hidden={decorative || undefined}
            draggable={false}
            className={`inline-block shrink-0 select-none ${className}`}
        />
    );
}
