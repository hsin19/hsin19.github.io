/** For scrollIntoView() and friends: browsers play a scripted smooth scroll even when the visitor prefers reduced motion. */
export function scrollBehavior(): ScrollBehavior {
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth";
}
