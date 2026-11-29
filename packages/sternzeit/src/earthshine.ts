// Earthshine as a share of sunlight, with no imports, so that a renderer can inline it on its own.

/** Earth's geometric albedo, 0.434, as NSSDC's fact sheet gives it, the visual one its magnitude V(1,0) = -3.99
 *  implies: how bright the full Earth is against a white Lambert disc of its size.
 *  https://nssdc.gsfc.nasa.gov/planetary/factsheet/earthfact.html */
// biome-ignore lint/suspicious/noApproximativeNumericConstant: the fact sheet's albedo, not log10(e)
export const GEOMETRIC_ALBEDO = 0.434;

/** Earth's volumetric mean radius in km, as `earth.MEAN_RADIUS_KM`. */
const EARTH_RADIUS_KM = 6371;

/**
 * Earthshine on the Moon as a share of the sunlight on it, dimensionless: Earth as a Lambert sphere of geometric albedo
 * `geometricAlbedo`, at its phase angle as the Moon sees it, `earthPhaseAngle` in degrees (0 for a full Earth, which
 * the Moon sees at new moon), and at `distanceKm` from the Moon's center: p Φ(α) (R / Δ)², with the Lambert phase law
 * Φ(α) = (sin α + (π - α) cos α) / π. Some 1.2e-4 at new moon; times the sunlight's illuminance it is earthshine's.
 */
export function earthshineRatioOf(
    earthPhaseAngle: number,
    distanceKm: number,
    geometricAlbedo = GEOMETRIC_ALBEDO,
): number {
    const a = (Math.min(Math.max(earthPhaseAngle, 0), 180) * Math.PI) / 180;
    const phase = (Math.sin(a) + (Math.PI - a) * Math.cos(a)) / Math.PI;
    return geometricAlbedo * phase * (EARTH_RADIUS_KM / distanceKm) ** 2;
}
