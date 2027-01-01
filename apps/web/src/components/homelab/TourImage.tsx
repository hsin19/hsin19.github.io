import type { HomelabImage } from "@hsin19/content";
import { type CSSProperties, useRef } from "react";
import ContentLink from "../ContentLink.tsx";

interface TourImageProps {
    image: HomelabImage;
    className?: string;
    /** Set for an image visible on load. */
    eager?: boolean;
    /** Set for a photo: it has no text to read, so a phone shows all of it at once. */
    photo?: boolean;
}

/** A picture that fills the screen when picked; a click anywhere, or Esc, returns to the same place on the page. */
export default function TourImage({
    image,
    className = "",
    eager = false,
    photo = false,
}: TourImageProps) {
    const fullScreen = useRef<HTMLDialogElement>(null);

    return (
        <figure className={className}>
            <button
                type="button"
                aria-haspopup="dialog"
                title="Fill the screen"
                onClick={() => fullScreen.current?.showModal()}
                className="block w-full cursor-zoom-in overflow-hidden rounded-2xl border border-white/12 transition-colors hover:border-white/35 focus-visible:-outline-offset-2"
            >
                <img
                    src={image.src}
                    alt={image.alt}
                    loading={eager ? "eager" : "lazy"}
                    className="aspect-(--narrow-aspect) w-full object-cover object-left sm:aspect-(--aspect)"
                    style={
                        {
                            "--aspect": image.aspect,
                            "--narrow-aspect": image.narrowAspect ?? image.aspect,
                        } as CSSProperties
                    }
                />
            </button>
            <dialog
                ref={fullScreen}
                aria-label={image.alt}
                className="fixed inset-0 h-dvh max-h-none w-dvw max-w-none overflow-auto overscroll-x-contain bg-void transition-opacity duration-200 starting:open:opacity-0"
            >
                <button
                    type="button"
                    aria-label="Back to the page"
                    onClick={() => fullScreen.current?.close()}
                    className="flex min-h-full w-max min-w-full cursor-zoom-out focus-visible:-outline-offset-2"
                >
                    {/* Fitted to a phone's width, a wide screenshot is too small to read, so there it keeps its own size and scrolls sideways. */}
                    <img
                        src={image.src}
                        alt=""
                        loading="lazy"
                        className={`m-auto max-w-none object-contain ${photo ? "h-dvh w-dvw" : "max-h-dvh sm:h-dvh sm:w-dvw"}`}
                    />
                </button>
            </dialog>
            <figcaption className="mt-3 text-sm text-white/65">
                {image.caption}
                {image.link && (
                    <>
                        {" "}
                        <ContentLink link={image.link} className="text-aether hover:underline">
                            {image.link.label}
                        </ContentLink>
                    </>
                )}
            </figcaption>
        </figure>
    );
}
