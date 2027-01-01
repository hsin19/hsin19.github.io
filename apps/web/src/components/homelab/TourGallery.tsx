import { type ReactNode, useEffect, useRef, useState } from "react";

interface TourGalleryProps {
    title: string;
    slides: { label: string; content: ReactNode }[];
    className?: string;
    /** Set when slides differ a lot in height: the row then follows the one in view instead of leaving a gap below it. */
    fitHeight?: boolean;
}

/** Space between slides in px, so a fraction of a pixel never shows the edge of the previous one. */
const GAP = 16;

/** Slides in one row: swipe or scroll sideways, or jump with the buttons. */
export default function TourGallery({
    title,
    slides,
    className = "",
    fitHeight = false,
}: TourGalleryProps) {
    const track = useRef<HTMLDivElement>(null);
    const [current, setCurrent] = useState(0);
    const [height, setHeight] = useState<number>();

    useEffect(() => {
        const slide = track.current?.children[current];
        if (!fitHeight || !slide) return;
        const observer = new ResizeObserver(() =>
            setHeight(Math.ceil(slide.getBoundingClientRect().height)),
        );
        observer.observe(slide);
        return () => observer.disconnect();
    }, [current, fitHeight]);

    return (
        <section aria-label={title} className={`min-w-0 ${className}`}>
            <div className="mb-4 flex w-fit max-w-full overflow-x-auto rounded-full border border-white/12 bg-white/[0.06] p-1 [scrollbar-width:none]">
                {slides.map(({ label }, index) => (
                    <button
                        key={label}
                        type="button"
                        aria-current={index === current}
                        onClick={() =>
                            track.current?.scrollTo({
                                left: index * (track.current.clientWidth + GAP),
                            })
                        }
                        className={`shrink-0 rounded-full px-3.5 py-1.5 font-mono text-xs tracking-[0.08em] uppercase -outline-offset-2 transition-colors sm:px-4 ${
                            index === current
                                ? "bg-white/15 text-white"
                                : "text-white/65 hover:text-white"
                        }`}
                    >
                        {label}
                    </button>
                ))}
            </div>

            <div
                ref={track}
                tabIndex={0}
                role="group"
                aria-label={`${title}, scrolls sideways`}
                onScroll={(event) =>
                    setCurrent(
                        Math.round(
                            event.currentTarget.scrollLeft /
                                (event.currentTarget.clientWidth + GAP),
                        ),
                    )
                }
                style={{ columnGap: GAP, height }}
                className="flex snap-x snap-mandatory items-start overflow-x-auto overflow-y-hidden overscroll-x-contain scroll-smooth transition-[height] duration-300 [scrollbar-width:none]"
            >
                {slides.map(({ label, content }, index) => (
                    // Without h-0 the row starts as tall as its tallest slide until the observer runs, and the page below jumps.
                    <div
                        key={label}
                        className={`w-full shrink-0 snap-start ${fitHeight && index !== current ? "h-0" : ""}`}
                    >
                        {content}
                    </div>
                ))}
            </div>
        </section>
    );
}
