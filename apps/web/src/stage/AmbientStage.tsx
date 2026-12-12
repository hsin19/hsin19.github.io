/**
 * Minimal architectural backdrop for v1.
 * Isolated inside `src/stage/` so a future Three.js / WebGPU scene can drop in cleanly.
 */
export default function AmbientStage() {
    return (
        <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
            <div className="ambient-glow absolute inset-0" />
            <div className="hairline-grid absolute inset-0 [mask-image:radial-gradient(ellipse_78%_68%_at_50%_38%,black_30%,transparent_100%)]" />
            <div className="absolute inset-x-0 bottom-0 h-40 bg-gradient-to-t from-void to-transparent" />
        </div>
    );
}
