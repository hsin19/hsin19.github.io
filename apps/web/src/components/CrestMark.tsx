import { ICONS } from "../lib/icons.ts";

/** The crest in white, whatever the colour of its file. */
export default function CrestMark({ className }: { className: string }) {
    return (
        <img
            src={ICONS.crest}
            alt=""
            draggable={false}
            className={`inline-block shrink-0 brightness-0 invert select-none ${className}`}
        />
    );
}
