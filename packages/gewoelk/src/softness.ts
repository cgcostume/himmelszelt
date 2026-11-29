/**
 * How soft the clouds' edges are, one dial from 0 to 1 that means the same in both models: at the same softness and
 * distance their edges are about as wide in degrees. 0 is the edge both models drew before the dial, at its cost, 1
 * the softest that still reads as a cloud. Each model turns it into how many times wider than its crispest its soft
 * edge is; the march widens the edge outwards as well as inwards, so a softer cloud keeps about its size, and lets its
 * density rise more slowly from the outside in.
 */

/** The soft edge's width over the dial's quarters, as a multiple of the model's crispest: the layered model's edge,
 *  which grows with a layer's depth, and the voxel profile's `PROFILE_KM`. Fitted so the edges' widths agree between
 *  the models and grow by about even ratios along the dial, from 0.13° to 0.37°: fair heaps at medium sampling, 2560 x
 *  1440 under a vertical fov of 50°, the 10 to 90 % rise across their strongest edges against clear sky, as in
 *  `leitstand/reviews/2026-11-29-clouds-against-references.md`, above 8° of elevation, the mean of three skies. */
const EDGE_SCALE = {
    layered: [1, 2.61, 4.65, 7.7, 9.37],
    voxel: [1, 1.97, 2.66, 3.23, 3.46],
} as const;

/** The voxel profile's crispest soft edge, in km, at a cloudscape's `size` of 1. */
export const PROFILE_KM = 0.15;

/** How many times wider than its crispest `model`'s soft edge is at `softness`, between the dial's quarters evenly in
 *  ratio. */
export function edgeScale(model: keyof typeof EDGE_SCALE, softness: number): number {
    const table = EDGE_SCALE[model];
    const x = Math.min(Math.max(softness, 0), 1) * (table.length - 1);
    const i = Math.min(Math.floor(x), table.length - 2);
    const [a, b] = [table[i] as number, table[i + 1] as number];
    return a * (b / a) ** (x - i);
}

/** Throws where `softness` is not within 0 to 1; `what` names whose it is. */
export function checkSoftness(softness: number, what: string): void {
    if (!(softness >= 0 && softness <= 1))
        throw new RangeError(`gewoelk: the ${what}'s softness is 0 to 1, not ${softness}`);
}
