// Earthshine as a share of sunlight, with no imports, so that a renderer can inline it on its own.

/**
 * Earth's geometric albedo in visible light, 0.4 to 0.7 µm: how bright the full Earth is against a white Lambert disc
 * of its size. 0.242, Robinson's fit to 531 measurements from the ground and four spacecraft (Planetary Science
 * Journal 7, 12, 2026, https://doi.org/10.3847/PSJ/ae2ec6), which DSCOVR alone, near full phase, puts at 0.23. NSSDC's
 * fact sheet gives 0.434, the V band value of Mallama, Krobusek and Pavlov (Icarus 282, 2017): EPOXI's view of Earth
 * from 57.7° of phase on, carried to full phase along a model whose azimuth was flipped by 180°, forward and backward
 * scattering swapped, so the full Earth came out too bright; Mallama and Hilton (Astronomy and Computing 25, 2018)
 * call Earth's magnitude uncertain themselves.
 */
export const GEOMETRIC_ALBEDO = 0.242;

/** Earth's volumetric mean radius in km, as `earth.MEAN_RADIUS_KM`. */
const EARTH_RADIUS_KM = 6371;

/**
 * Earthshine on the Moon as a share of the sunlight on it, dimensionless: Earth as a Lambert sphere of geometric albedo
 * `geometricAlbedo`, at its phase angle as the Moon sees it, `earthPhaseAngle` in degrees (0 for a full Earth, which
 * the Moon sees at new moon), and at `distanceKm` from the Moon's center: p Φ(α) (R / Δ)², with the Lambert phase law
 * Φ(α) = (sin α + (π - α) cos α) / π. Some 6.6e-5 at new moon; times the sunlight's illuminance it is earthshine's.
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
