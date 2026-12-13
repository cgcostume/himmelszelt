/**
 * Coverage is the share of the ground under cloud, in both models: each shapes its noise by a threshold of its own, and
 * these tables hold the share each threshold leaves under cloud, at every twentieth of it, so a kind's area turns into
 * its threshold by the inverse. Measured by `research/coverage/area.mjs`, the mean of eight seeds: the voxel map's
 * columns, the layered low and middle layers' (one noise, one table), the towers' cells with a tower, about 0.42 of a
 * cell each, and the high sheet's patches, where at least half of the sheet stays, before flakes thin them.
 */

export const VOXEL_COVERED: readonly number[] = [
    ...[0, 0, 0.0004, 0.0069, 0.0287, 0.0705, 0.129, 0.2016, 0.2885, 0.3848, 0.4926],
    ...[0.6049, 0.7069, 0.7994, 0.8761, 0.9332, 0.9734, 0.994, 0.9995, 1, 1],
];

export const LAYER_COVERED: readonly number[] = [
    ...[0, 0.0049, 0.0122, 0.0276, 0.0525, 0.0901, 0.1424, 0.2097, 0.2925, 0.3882, 0.4967],
    ...[0.6075, 0.7054, 0.79, 0.859, 0.9104, 0.9478, 0.973, 0.988, 0.9952, 0.9982],
];

export const TOWERS_COVERED: readonly number[] = [
    ...[0, 0.0206, 0.0417, 0.062, 0.0849, 0.1076, 0.1304, 0.1503, 0.1708, 0.191, 0.2099],
    ...[0.2332, 0.2573, 0.2788, 0.2942, 0.3131, 0.338, 0.3572, 0.3768, 0.3935, 0.4133],
];

export const HIGH_COVERED: readonly number[] = [
    ...[0, 0.0029, 0.0083, 0.0198, 0.0396, 0.0751, 0.126, 0.1885, 0.2738, 0.3687, 0.4924],
    ...[0.6174, 0.718, 0.8124, 0.8821, 0.9343, 0.9666, 0.9831, 0.9925, 0.997, 1],
];

/** The share of the ground under cloud at `threshold`, 0 to 1, by `table`. */
export function coveredAt(table: readonly number[], threshold: number): number {
    const x = Math.max(0, Math.min(1, threshold)) * (table.length - 1);
    const i = Math.min(Math.floor(x), table.length - 2);
    return (table[i] as number) + ((table[i + 1] as number) - (table[i] as number)) * (x - i);
}

/** The threshold that leaves `area` of the ground under cloud by `table`: the least that does, 1 past its largest. */
export function thresholdOf(table: readonly number[], area: number): number {
    if (!(area > 0)) return 0;
    const k = table.findIndex((f) => f >= area);
    if (k < 0) return 1;
    const [low, high] = [table[k - 1] as number, table[k] as number];
    return (k - 1 + (area - low) / (high - low)) / (table.length - 1);
}
