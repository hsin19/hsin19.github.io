import { useEffect, useState } from "react";
import cloudsBankImg from "../assets/clouds-bank.avif";

/** Enough for pictures the browser still has, which only need decoding. */
const PATIENCE_MS = 1500;

/**
 * Brings visitors who start further down, as after a reload, in through the clouds too, like the dive from the cover. The
 * haze of the first paint stays over the page until the world is there, so that the page doesn't come in piece by piece.
 * On a slow network it opens without the world, because the text shouldn't wait for long.
 */
export default function CloudCurtain({ worldArrived }: { worldArrived: boolean }) {
    // Set by index.html when the page loads, and gone once the visitor moves on inside the app.
    const [there, setThere] = useState(() => document.documentElement.dataset.sky === "haze");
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
                <div className="cloud-curtain-haze" />
                <img src={cloudsBankImg} alt="" />
                <img src={cloudsBankImg} alt="" onAnimationEnd={() => setThere(false)} />
            </div>
        </div>
    );
}
