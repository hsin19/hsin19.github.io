import { useSyncExternalStore } from "react";

/** For what a visitor can do that depends on their screen. What only looks different belongs in index.css. */
export function useMediaQuery(query: string): boolean {
    return useSyncExternalStore(
        (onChange) => {
            const list = window.matchMedia(query);
            list.addEventListener("change", onChange);
            return () => list.removeEventListener("change", onChange);
        },
        () => window.matchMedia(query).matches,
    );
}
