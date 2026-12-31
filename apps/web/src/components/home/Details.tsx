import { X } from "lucide-react";
import { type ReactNode, useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { useEscape } from "../../lib/use-escape.ts";
import { useMotion } from "../../lib/use-motion.ts";

/** How far the picture moves along with the text on upright screens, so that the landmark stays in sight above it. */
const PICTURE_FOLLOWS = 0.35;

const fontSize = (element: Element) => Number.parseFloat(getComputedStyle(element).fontSize);

export function CloseButton({ onClick }: { onClick: () => void }) {
    return (
        <button
            type="button"
            data-fades
            onClick={onClick}
            aria-label="Close details"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-white/20 text-white/75 transition-colors hover:border-white/50 hover:text-white"
        >
            <X className="h-4 w-4" />
        </button>
    );
}

interface DetailsProps {
    label: string;
    /** The side of the screen that the text on the page is on. */
    side: "left" | "right";
    /** Selects the text on the page that the element marked data-heading in here takes over from. */
    from: string;
    /** Selects what leaves the page meanwhile. */
    leaving: string;
    /** On a project's page, where the text has a shade already and there is a landmark to keep in sight. */
    onProject?: boolean;
    /** Everything in it marked data-fades appears once data-heading is on its way. */
    heading: (closeButton: ReactNode) => ReactNode;
    children: ReactNode;
    onClose: () => void;
}

/**
 * Opens out of a text on the page: a shade grows behind it, its heading moves up, and the rest appears below.
 * Visitors who prefer reduced motion get a panel instead. Both looks are in index.css.
 */
export default function Details({
    label,
    side,
    from,
    leaving,
    onProject = false,
    heading,
    children,
    onClose,
}: DetailsProps) {
    const dialogRef = useRef<HTMLDivElement>(null);
    const shadeRef = useRef<HTMLDivElement>(null);
    const textRef = useRef<HTMLDivElement>(null);
    const openingRef = useRef<gsap.core.Timeline | null>(null);

    useMotion(dialogRef, (gsap) => {
        const onPage = document.querySelector(from);
        const inHere = dialogRef.current?.querySelector("[data-heading]");
        if (!onPage || !inHere) return;

        const start = onPage.getBoundingClientRect();
        const end = inHere.getBoundingClientRect();
        const scale = fontSize(onPage) / fontSize(inHere);
        const upright = window.matchMedia("(orientation: portrait)").matches;
        const shadeOnPage = upright
            ? (window.innerHeight - start.top) / (window.innerHeight - end.top)
            : start.width / end.width;

        const opening = gsap.timeline({
            defaults: { duration: 0.6, ease: "power3.inOut" },
            onReverseComplete: onClose,
        });
        opening
            .from(
                textRef.current,
                {
                    x: start.left - end.left,
                    // From middle to middle, because larger text has less room around it.
                    y: start.top + start.height / 2 - (end.top + (end.height * scale) / 2),
                },
                0,
            )
            .from(inHere, { scale, transformOrigin: "0 0" }, 0)
            .from(
                shadeRef.current,
                { [upright ? "scaleY" : "scaleX"]: onProject ? shadeOnPage : 0 },
                0,
            )
            .from(shadeRef.current, { opacity: 0, duration: 0.4, ease: "none" }, 0)
            .to(
                [...document.querySelectorAll(leaving)],
                { opacity: 0, duration: 0.12, ease: "none" },
                0,
            )
            .from("[data-fades]", { opacity: 0, duration: 0.35, ease: "none" }, 0.25);
        if (onProject && upright) {
            const y = (end.top - start.top) * PICTURE_FOLLOWS;
            opening.to(document.querySelector("[data-stage]"), { y }, 0);
        }
        openingRef.current = opening;
        return () => {
            openingRef.current = null;
        };
    });

    useEffect(() => {
        const prevOverflow = document.documentElement.style.overflow;
        document.documentElement.style.overflow = "hidden";
        return () => {
            document.documentElement.style.overflow = prevOverflow;
        };
    }, []);

    const close = () => {
        // One that has not started yet never says that it is back at the start.
        if (openingRef.current?.time()) openingRef.current.timeScale(1.3).reverse();
        else onClose();
    };
    useEscape(close);

    return createPortal(
        <div className="past-bars relative z-50">
            <div
                ref={dialogRef}
                data-lenis-prevent
                data-side={side}
                data-on-project={onProject || undefined}
                className="details fixed inset-x-0 -top-(--bleed-top) -bottom-(--bleed-bottom) flex justify-end overflow-hidden overscroll-contain bg-sky-deep/50 backdrop-blur-[3px]"
                role="dialog"
                aria-modal="true"
                aria-label={label}
                onClick={close}
            >
                <div ref={shadeRef} className="details-shade" aria-hidden="true" />
                <div
                    ref={textRef}
                    className="details-text relative flex h-full w-full max-w-2xl flex-col border-l border-white/18 bg-sky-deep/84 px-6 pt-[calc(1.5rem+var(--bleed-top))] shadow-[0_0_80px_rgba(0,0,0,0.75)] backdrop-blur-2xl sm:px-8 sm:pt-[calc(2rem+var(--bleed-top))]"
                    onClick={(event) => event.stopPropagation()}
                >
                    {heading(<CloseButton onClick={close} />)}
                    <div
                        data-fades
                        data-lenis-prevent
                        className="details-body min-h-0 flex-1 space-y-6 overflow-y-auto overscroll-contain pt-6 pb-[calc(2.5rem+var(--bleed-bottom))]"
                    >
                        {children}
                    </div>
                </div>
            </div>
        </div>,
        document.body,
    );
}
