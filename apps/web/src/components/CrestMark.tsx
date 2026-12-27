import crestBlue from "../assets/crest-blue.png";
import crestWhite from "../assets/crest-white.png";

interface CrestMarkProps {
    variant?: "white" | "blue";
    className?: string;
    decorative?: boolean;
}

export default function CrestMark({
    variant = "white",
    className = "h-5 w-5",
    decorative = false,
}: CrestMarkProps) {
    return (
        <img
            src={variant === "blue" ? crestBlue : crestWhite}
            alt={decorative ? "" : "hsin19 crest"}
            aria-hidden={decorative || undefined}
            draggable={false}
            className={`inline-block shrink-0 object-contain select-none ${className}`}
        />
    );
}
