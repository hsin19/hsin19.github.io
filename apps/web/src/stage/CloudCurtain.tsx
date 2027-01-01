import { useElementScrollRestoration } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import cloudsBankImg from "../assets/clouds-bank.avif";

/** Plenty for pictures the browser still has, also on a phone, where decoding them takes longer. */
const PATIENCE_MS = 3000;

/**
 * Brings visitors who start further down, as after a reload, in through the clouds too, like the dive from the cover. The
 * sky of the first paint stays over the page until the world is there, so that the page doesn't come in piece by piece. For
 * those who come from another page of the site, that page does (index.css).
 * On a slow network it opens without the world, because the text shouldn't wait for long. The stage has the same sky, so
 * that nothing else shows in between, not even when the clouds are missing too.
 */
export default function CloudCurtain({ worldArrived }: { worldArrived: boolean }) {
    // Where the router is about to scroll to. The window only gets there later, and how much later is up to the browser.
    const start = useElementScrollRestoration({ getElement: () => window });
    // The cover has an entrance of its own.
    const [there, setThere] = useState(() =>
        start
            ? start.scrollY > window.innerHeight / 2
            : !["", "#top"].includes(window.location.hash),
    );
    const [waitedLong, setWaitedLong] = useState(false);

    useEffect(() => {
        const timer = window.setTimeout(() => setWaitedLong(true), PATIENCE_MS);
        return () => window.clearTimeout(timer);
    }, []);

    if (!there) return null;
    return (
        <div className="past-bars relative z-[45]">
            <div
                className="cloud-curtain"
                data-opening={worldArrived || waitedLong ? "" : undefined}
                aria-hidden="true"
            >
                <div className="cloud-curtain-sky" />
                <img src={cloudsBankImg} alt="" decoding="sync" />
                <img
                    src={cloudsBankImg}
                    alt=""
                    decoding="sync"
                    onAnimationEnd={() => setThere(false)}
                />
            </div>
        </div>
    );
}
