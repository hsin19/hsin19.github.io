import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import type { RefObject } from "react";

gsap.registerPlugin(useGSAP, ScrollTrigger);

/**
 * The only way components get GSAP, so an animation cannot leak past unmount, select outside `scope`,
 * or play for visitors who prefer reduced motion: `animate` never runs for them.
 */
export function useMotion(
    scope: RefObject<HTMLElement | null>,
    animate: (motion: typeof gsap) => void,
): void {
    useGSAP(
        () => {
            gsap.matchMedia().add("(prefers-reduced-motion: no-preference)", () => {
                animate(gsap);
            });
        },
        { scope },
    );
}
