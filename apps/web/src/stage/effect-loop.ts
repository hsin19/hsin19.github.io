/** The part of the stage the visitor can see. On iOS that is more than the window: it goes on behind Safari's bars. */
export function visibleStage(canvas: HTMLCanvasElement): DOMRect {
    const stage = canvas.closest("[data-stage]");
    return stage
        ? stage.getBoundingClientRect()
        : new DOMRect(0, 0, window.innerWidth, window.innerHeight);
}

/**
 * Runs `draw` every frame, but only while its canvas can be seen: the stage keeps every scene mounted, and most
 * of them are transparent or outside the camera at any time. The clock stops too, so a scene resumes where it left off.
 * Visitors who prefer reduced motion get one still frame.
 */
export function runEffectLoop(
    canvas: HTMLCanvasElement,
    draw: (timeSec: number) => void,
): () => void {
    const layer = canvas.closest<HTMLElement>(".world-effects-layer, .cover-sun");
    const isHidden = () => layer !== null && Number(getComputedStyle(layer).opacity) < 0.01;

    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        // They only ever see the cover.
        if (!isHidden()) draw(0);
        return () => {};
    }

    let timeSec = 0;
    let lastTs = performance.now();
    let rafId = 0;

    const tick = (now: number) => {
        rafId = requestAnimationFrame(tick);
        const dt = Math.min(0.1, Math.max(0, (now - lastTs) / 1000));
        lastTs = now;
        if (isHidden()) return;
        const rect = canvas.getBoundingClientRect();
        const seen = visibleStage(canvas);
        if (
            rect.right <= seen.left ||
            rect.bottom <= seen.top ||
            rect.left >= seen.right ||
            rect.top >= seen.bottom
        ) {
            return;
        }
        timeSec += dt;
        draw(timeSec);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
}
