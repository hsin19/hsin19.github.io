import { useEffect, useState } from "react";
import cloudsBankImg from "../assets/clouds-bank.avif";

/** Enough for pictures the browser still has, which only need decoding. */
const PATIENCE_MS = 1500;

/**
 * Brings visitors who start further down, as after a reload, in through the clouds too, like the dive from the cover. The
 * sky of the first paint stays over the page until the world is there, so that the page doesn't come in piece by piece.
 * On a slow network it opens without the world, because the text shouldn't wait for long.
 */
export default function CloudCurtain({ worldArrived }: { worldArrived: boolean }) {
    const [there, setThere] = useState(true);
    const [waitedLong, setWaitedLong] = useState(false);

    useEffect(() => {
        // A frame later the router has scrolled to where the visitor starts. The cover has an entrance of its own.
        const frame = requestAnimationFrame(() => {
            if (window.scrollY < window.innerHeight / 2) setThere(false);
        });
        const timer = window.setTimeout(() => setWaitedLong(true), PATIENCE_MS);
        return () => {
            cancelAnimationFrame(frame);
            window.clearTimeout(timer);
        };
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
                <img src={cloudsBankImg} alt="" />
                <img src={cloudsBankImg} alt="" onAnimationEnd={() => setThere(false)} />
            </div>
        </div>
    );
}
