import { useState } from "react";
import rootMistFgImg from "../assets/root-mist-fg.webp";
import worldGroundBlurImg from "../assets/world-ground-blur.avif";
import worldTreeImg from "../assets/world-tree.avif";
import { SPIRE_LIGHT, TREE_PLACE } from "./world-landmarks.ts";

const { x, core, tip } = SPIRE_LIGHT;

/** The beam of the spire, without the shader of SpireBeam.tsx, because nothing here moves. */
function SpireLight() {
    return (
        <svg viewBox="0 0 3840 2160" className="absolute inset-0 h-full w-full">
            <defs>
                <linearGradient id="night-beam" x1="0" y1="1" x2="0" y2="0">
                    <stop stopColor="#d8fffb" />
                    <stop offset="0.35" stopColor="#62e5ff" stopOpacity="0.85" />
                    <stop offset="1" stopColor="#62e5ff" stopOpacity="0" />
                </linearGradient>
                <radialGradient id="night-core">
                    <stop stopColor="#b5f6ff" stopOpacity="0.9" />
                    <stop offset="0.3" stopColor="#62e5ff" stopOpacity="0.4" />
                    <stop offset="1" stopColor="#62e5ff" stopOpacity="0" />
                </radialGradient>
                {/* Not the CSS blur(), which Safari may leave out inside an SVG. */}
                <filter
                    id="night-glow"
                    filterUnits="userSpaceOnUse"
                    x={x - 100}
                    y={tip - 100}
                    width="200"
                    height={core - tip + 200}
                >
                    <feGaussianBlur stdDeviation="14" />
                </filter>
            </defs>
            <path
                d={`M${x - 34} ${core}L${x} ${tip}L${x + 34} ${core}Z`}
                fill="url(#night-beam)"
                filter="url(#night-glow)"
            />
            <path d={`M${x - 9} ${core}L${x} ${tip}L${x + 9} ${core}Z`} fill="url(#night-beam)" />
            <circle cx={x} cy={core} r="150" fill="url(#night-core)" />
        </svg>
    );
}

interface NightWorldProps {
    className: string;
    /** For pages that are about the view: brighter, and with the light of the spire on. */
    lit?: boolean;
}

/** The end of the home page at night, for the pages around it. Runs out into their colour. */
export default function NightWorld({ className, lit = false }: NightWorldProps) {
    const [arrived, setArrived] = useState(0);
    const onLoad = () => setArrived((count) => count + 1);

    return (
        <div
            aria-hidden="true"
            className={`world-frame pointer-events-none absolute inset-x-0 top-0 flex justify-center overflow-hidden ${lit ? "items-center" : "items-start"} ${className}`}
        >
            {/* All at once, because the tree is the last to arrive, and the land looks wrong without it. */}
            <div
                className={`world-camera relative isolate motion-safe:transition-opacity motion-safe:duration-700 ${arrived < 3 ? "opacity-0" : ""}`}
            >
                <img
                    src={worldGroundBlurImg}
                    alt=""
                    onLoad={onLoad}
                    className="absolute inset-0 h-full w-full"
                />
                <div className={TREE_PLACE.shadow} />
                <img src={worldTreeImg} alt="" onLoad={onLoad} className={TREE_PLACE.tree} />
                <img src={rootMistFgImg} alt="" onLoad={onLoad} className={TREE_PLACE.mist} />
                <div className="absolute inset-0 bg-[#2a4f86] mix-blend-multiply" />
                <div className={`absolute inset-0 ${lit ? "bg-void/25" : "bg-void/55"}`} />
                {lit && <SpireLight />}
            </div>
            <div className="absolute inset-0 bg-linear-to-b from-transparent from-35% to-void" />
        </div>
    );
}
