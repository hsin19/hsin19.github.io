import { type RefObject, useEffect } from "react";

/** Comfortably below where the fade in index.css ends, so that nothing changes at once as it starts. */
const NEAR_PX = 120;

/** Where it is once it has come to rest: a card that rises into view goes on moving after the last scroll event. */
function restingTop(element: HTMLElement): number {
    return (element.offsetParent?.getBoundingClientRect().top ?? 0) + element.offsetTop;
}

/**
 * Fades out whatever in `scope` is marked data-fades-at-top where it gets to the logo, which has nothing behind it that
 * would cover the text. For a page that visitors stop in the middle of. Each thing fades by itself, because glass inside
 * something that fades stays clear. It is not motion, so visitors who prefer less of that get it too.
 */
export function useFadeAtTop(scope: RefObject<HTMLElement | null>): void {
    useEffect(() => {
        const update = () => {
            const all = scope.current?.querySelectorAll<HTMLElement>("[data-fades-at-top]") ?? [];
            // Measures all of them before it changes any, or the browser would lay out the page once for each.
            const tops = [...all].map(restingTop);
            for (const [index, element] of [...all].entries()) {
                const top = tops[index] ?? 0;
                element.toggleAttribute("data-at-top", top < NEAR_PX);
                if (top < NEAR_PX) element.style.setProperty("--screen-top", `${-top}px`);
            }
        };
        update();
        window.addEventListener("scroll", update, { passive: true });
        window.addEventListener("resize", update, { passive: true });
        return () => {
            window.removeEventListener("scroll", update);
            window.removeEventListener("resize", update);
        };
    }, [scope]);
}
