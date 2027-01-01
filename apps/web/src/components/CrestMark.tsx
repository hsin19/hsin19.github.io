import { ICONS } from "../lib/icons.ts";

export default function CrestMark({ className }: { className: string }) {
    return (
        <img
            src={ICONS.crest}
            alt=""
            draggable={false}
            className={`inline-block shrink-0 select-none ${className}`}
        />
    );
}
