import { profile } from "@hsin19/content";
import { Link } from "@tanstack/react-router";
import CrestMark from "./CrestMark.tsx";

/** The crest in the top left corner of the pages around the home page. */
export default function HomeLink() {
    return (
        <Link
            to="/"
            className="group inline-flex shrink-0 items-center gap-2.5 font-mono text-xs font-medium tracking-[0.18em] text-white uppercase transition-opacity hover:opacity-90"
        >
            <CrestMark className="h-7 w-7 transition-transform duration-300 group-hover:scale-105" />
            <span className="max-sm:sr-only">{profile.handle}</span>
            <span className="sr-only">home page</span>
        </Link>
    );
}
