const RADIANS = Math.PI / 180;

/**
 * How high up a dome of `radius`, in degrees, the ground's bend meets it, the twin of `rbGroundedMeets` in
 * `wgsl.ground` for a per-frame constant: a bend `soft` of the widest, from 0, a hard corner where the plane meets the
 * dome, to 1, where the image's horizon meets it, `horizon` degrees up as `rbLiftedHorizonDirection` lifts it.
 * `captureHeight` and `radius` in one unit.
 */
export function groundedMeets(captureHeight: number, radius: number, soft: number, horizon: number): number {
    const r = radius / captureHeight;
    const rises = Math.sin(horizon * RADIANS);
    const widest = Math.min(Math.max((1 + r * rises) / (1 + rises), 0), 0.5 * (r + 1));
    const up = Math.min(Math.max(soft, 0), 1) * widest;
    return Math.asin(Math.min(Math.max((up - 1) / (r - up), -1), 1)) / RADIANS;
}

/**
 * The longest reach of the ground's plane for a bend that meets a dome of `radius` `meets` degrees up, in the unit of
 * `captureHeight` and `radius`: the twin of `rbGroundedReach` in `wgsl.ground`, where the bend is the circle that
 * touches both.
 */
export function groundedReach(captureHeight: number, radius: number, meets: number): number {
    const r = radius / captureHeight;
    const rises = Math.min(Math.max(Math.sin(meets * RADIANS), -1 / r), 0.99);
    const up = (1 + r * rises) / (1 + rises);
    return captureHeight * Math.sqrt(Math.max((r - 1) * (r + 1 - 2 * up), 0));
}
