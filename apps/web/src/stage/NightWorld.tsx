import worldGroundBlurImg from "../assets/world-ground-blur.avif";
import { SPIRE_LIGHT } from "./world-landmarks.ts";

const { x, core, tip } = SPIRE_LIGHT;

interface NightWorldProps {
    className: string;
    /** Shows the whole scene, with the light of the spire on. Without it there is mostly sky, which leaves what is in front easy to read. */
    lit?: boolean;
}

/** The painted world at night, at the top of pages that are not about it. Runs out into their colour. */
export default function NightWorld({ className, lit = false }: NightWorldProps) {
    return (
        <div
            aria-hidden="true"
            className={`pointer-events-none absolute inset-x-0 top-0 overflow-hidden ${className}`}
        >
            {/* Fills the box like object-fit: cover does. Where a phone cuts off the sides, it keeps the one with the spire. */}
            <svg
                viewBox="0 0 3840 2160"
                preserveAspectRatio={lit ? "xMaxYMid slice" : "xMidYMin slice"}
                className="h-full w-full"
            >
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
                <image href={worldGroundBlurImg} width="3840" height="2160" />
                <rect width="3840" height="2160" fill="#2a4f86" className="mix-blend-multiply" />
                <rect width="3840" height="2160" fill="#07121d" opacity="0.38" />
                {lit && (
                    <>
                        <path
                            d={`M${x - 34} ${core}L${x} ${tip}L${x + 34} ${core}Z`}
                            fill="url(#night-beam)"
                            filter="url(#night-glow)"
                        />
                        <path
                            d={`M${x - 9} ${core}L${x} ${tip}L${x + 9} ${core}Z`}
                            fill="url(#night-beam)"
                        />
                        <circle cx={x} cy={core} r="150" fill="url(#night-core)" />
                    </>
                )}
            </svg>
            <div className="absolute inset-0 bg-linear-to-b from-transparent from-25% to-void" />
        </div>
    );
}
