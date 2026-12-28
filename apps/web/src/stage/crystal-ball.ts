/** Light leaving a ball of radius 1 around (0, 0), with y pointing down as on screen. */
export interface LeavingLight {
    x: number;
    y: number;
    /** Radians away from straight up; positive leans right. */
    turn: number;
    /** How much of the light goes this way, 0..1. */
    share: number;
}

/**
 * Follows light that goes straight up into a clear ball, `offset` radii right of its middle (-1..1): what gets through
 * (Snell's law at both surfaces) and what bounces off the outside (Fresnel's equations). `index` is the refractive
 * index; glass is about 1.5, a little more for blue than for red.
 */
export function traceBall(
    offset: number,
    index: number,
): { through: LeavingLight; reflected: LeavingLight } {
    const outside = Math.asin(offset);
    const inside = Math.asin(offset / index);
    const cosOutside = Math.cos(outside);
    const cosInside = Math.cos(inside);

    const crosswise = (cosOutside - index * cosInside) / (cosOutside + index * cosInside);
    const lengthwise = (index * cosOutside - cosInside) / (index * cosOutside + cosInside);
    const bounced = (crosswise ** 2 + lengthwise ** 2) / 2;

    const bend = inside - outside;
    const chord = 2 * cosInside;
    return {
        through: {
            x: offset + chord * Math.sin(bend),
            y: cosOutside - chord * Math.cos(bend),
            turn: 2 * bend,
            share: (1 - bounced) ** 2,
        },
        reflected: {
            x: offset,
            y: cosOutside,
            turn: (offset < 0 ? -Math.PI : Math.PI) - 2 * outside,
            share: bounced,
        },
    };
}
