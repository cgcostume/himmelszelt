// The disc's light over the phase angle under `wgsl/reflectance.wgsl`'s law, made by `pnpm data:phase`
// (scripts/phase.mjs): not edited by hand.

/** Phase angles in degrees. */
export const DISC_LAW_ANGLES = [
    0, 0.5, 1, 2, 3, 5, 7.5, 10, 15, 20, 30, 45, 60, 75, 90, 105, 120, 130, 135, 140, 150, 160, 165, 168, 170, 172, 174,
    175, 176, 177, 178, 179,
];

/** At each, the light of a sphere of even albedo, in stops under a flat disc of that albedo lit and seen straight on. */
export const DISC_LAW_STOPS = [
    -0.0101, -0.0828, -0.1485, -0.2633, -0.3608, -0.5199, -0.6753, -0.8015, -1.0071, -1.1826, -1.5073, -2.0037, -2.5391,
    -3.1214, -3.7714, -4.5406, -5.5269, -6.3801, -6.8701, -7.3345, -8.2471, -9.4218, -10.3471, -11.1467, -11.8545,
    -12.783, -14.0697, -14.93, -16.0227, -17.4848, -19.6238, -23.4208,
];
