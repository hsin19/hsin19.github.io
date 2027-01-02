import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import type { RefObject } from "react";

gsap.registerPlugin(useGSAP, ScrollTrigger);

/**
 * Lets each of `cards` rise into view when the visitor scrolls to it. For use inside useMotion. Those on screen from the
 * start stay as they are. Which ones that is shows a frame later, once the router has scrolled back to where the visitor was.
 */
export function riseIntoView(motion: typeof gsap, cards: HTMLElement[]): void {
    motion.delayedCall(0, () => {
        for (const card of cards) {
            if (card.getBoundingClientRect().top <= window.innerHeight * 0.95) continue;
            motion.from(card, {
                y: 24,
                opacity: 0,
                duration: 0.7,
                ease: "power3.out",
                clearProps: "transform,opacity",
                scrollTrigger: { trigger: card, start: "top 88%", once: true },
            });
        }
    });
}

/** For when something on the page changed its height: what scrolling animates further down starts somewhere else now. */
export function remeasure(): void {
    ScrollTrigger.refresh();
}

/**
 * The only way components get GSAP, so an animation cannot leak past unmount, select outside `scope`,
 * or play for visitors who prefer reduced motion: `animate` never runs for them. It may return its own cleanup. Pass
 * `layout`, a media query, when what it does depends on that: it then starts over when the answer changes.
 */
export function useMotion(
    scope: RefObject<HTMLElement | null>,
    animate: (motion: typeof gsap) => unknown,
    layout = "all",
): void {
    useGSAP(
        () => {
            gsap.matchMedia().add(
                { motion: "(prefers-reduced-motion: no-preference)", layout },
                ({ conditions }) => (conditions?.motion ? animate(gsap) : undefined),
            );
        },
        { scope },
    );
}
