/**
 * The light inside Earth's umbra: sunlight the atmosphere bends around the planet into its shadow, the light of every
 * sunrise and sunset on Earth at once, which leaves the eclipsed Moon copper. Integrated here over the ring of air
 * around Earth's limb as a point in the shadow sees it, after Link's model of lunar eclipses, from two functions of the
 * height a ray grazes the ground at, which the caller brings (`@himmelszelt/dunstkreis`' `refractionAngle` and
 * `airTransmittance` on the himmelszelt site): how far the air bends the ray in all, and what it lets through of it.
 */

import { EARTH_RADIUS_KM, type Rgb } from "./orientation.js";
import { DEFAULT_UMBRA } from "./umbratable.js";

/** Entries of the umbra's table, from the shadow's axis to the penumbra's edge: NG_UMBRA_SAMPLES in params.wgsl. */
export const UMBRA_SAMPLES = 64;

/** Below which height a ray grazing Earth is taken as blocked, by the weather and the ground's unevenness, in km:
 *  `refractedSunlight`'s default, and what the default table is made with. It sets how bright a total eclipse is. */
export const UMBRA_CLOUDS_KM = 2;

/**
 * How bright the umbra's light is drawn where an `EarthShadow` does not say, over its table's: a plain factor, 0.25, two
 * stops, for what a table of clear air leaves out, the clouds along Earth's limb and the dust of the stratosphere. With
 * it the eclipses of December 31, 2028 and May 16, 2022 come out at magnitude -1.7 and -1.2, where -1.5 to -2.2 and
 * -0.5 to -1.5 are computed and observed; at 1 they come out 1 to 2 magnitudes brighter. Clouds alone, `cloudsKm`,
 * cannot do it: at 9 km they darken the first by 1.2 stops and the second, nearer the axis, by 2.7.
 */
export const UMBRA_LIGHT = 0.25;

const DEG = Math.PI / 180;

/**
 * Earth and the Sun as the pass draws Earth's shadow, from the shadow's two radii `alongKm` behind Earth's center: the
 * radius of the sphere and the Sun's angular radius, in radians, with which the direct light ends at `umbraKm` from the
 * axis and is whole from `penumbraKm` on, to the meter, the Sun taken as infinitely far. The sphere is Earth with its
 * air as far up as the radii take it as opaque: some 88 km over the mean radius with Danjon's enlargement.
 */
export function shadowGeometry(umbraKm: number, penumbraKm: number, alongKm: number) {
    const sunAngularRadius = Math.atan((penumbraKm - umbraKm) / (2 * alongKm));
    return { earthRadiusKm: (Math.cos(sunAngularRadius) * (umbraKm + penumbraKm)) / 2, sunAngularRadius };
}

/** What `refractedSunlight` integrates over. */
export interface RefractedSunlightOptions {
    /** How far the air turns a ray that grazes the ground `heightKm` up, in degrees, over its whole way through: twice
     *  what an observer there sees a body on the horizon lifted by. About 1.2 at sea level, a tenth of that 20 km up. */
    deflection: (heightKm: number) => number;
    /** What the air lets through of sunlight along that whole way, per channel of linear sRGB: what an observer at
     *  `heightKm` sees a body on the horizon dimmed by, through twice the air (dunstkreis' `airTransmittance` with
     *  `passes` 2). Not the square of that color: squared per channel, the umbra comes out greener. */
    transmittance: (heightKm: number) => Rgb;
    /** The umbra's and the penumbra's radii at the Moon's distance, in km, `eclipse.lunar` of `@himmelszelt/sternzeit`,
     *  as the pass' `EarthShadow` takes them: the table runs from the axis to the penumbra's edge, and the Sun's size
     *  follows from the two. */
    umbraKm: number;
    penumbraKm: number;
    /** The Moon's distance from Earth's center, in km. */
    distanceKm: number;
    /** Up to which height the air is counted, in km. By default as far as the radii take Earth as opaque, some 88 km
     *  over its mean radius with Danjon's enlargement, held to 0 to 120: above it the pass lets the light pass
     *  straight, below it blocks it, so the air's ring is counted once. */
    topKm?: number;
    /** In how many steps of height, 320 by default. */
    steps?: number;
    /** Below this height, in km, a ray is taken as blocked, by the weather and the ground's unevenness; 2 by default. */
    cloudsKm?: number;
    /** Earth's radius in km, 6371 by default. */
    earthRadiusKm?: number;
}

/**
 * What Earth's air adds to the sunlight in its shadow, as a share of the sunlight above the air, per channel, at
 * 64 distances from the shadow's axis, from the axis to the penumbra's edge, as the Moon pass' `EarthShadow.refracted`
 * takes it: four floats an entry, the table's layout the package's own. A ray grazing the ground `h` up at one azimuth of the limb is turned towards the
 * axis by the deflection and lands `distance` times that nearer it, dimmed by the transmittance; a point of the shadow
 * adds up the light of every ring of air and azimuth whose landed ray came from somewhere on the Sun's disc, and gives
 * back what the pass' direct term counted for that ring as if there were no air. Near sea level the air bends the light
 * past the axis to the shadow's far side, dimmed to a red glow; from 10 km up it lands near the umbra's edge, where the
 * ozone of the stratosphere takes the orange out and leaves the rim turquoise.
 */
export function refractedSunlight(options: RefractedSunlightOptions): Float32Array {
    const { deflection, transmittance, umbraKm, penumbraKm, distanceKm } = options;
    const { steps = 320, cloudsKm = UMBRA_CLOUDS_KM, earthRadiusKm = EARTH_RADIUS_KM } = options;
    const shadow = shadowGeometry(umbraKm, penumbraKm, distanceKm);
    const { sunAngularRadius } = shadow;
    const topKm = options.topKm ?? Math.min(Math.max(shadow.earthRadiusKm - earthRadiusKm, 0), 120);
    const table = new Float32Array(UMBRA_SAMPLES * 4);
    // Each ring of air: where its ray lands from the axis, in km, and what it carries over the solid angle it fills
    // seen from the Moon.
    const dh = topKm / steps;
    const rings: { landedKm: number; weight: Rgb }[] = [];
    for (let i = 0; i < steps; i++) {
        const h = (i + 0.5) * dh;
        if (h < cloudsKm) continue;
        const t = transmittance(h);
        const solidAngle = ((earthRadiusKm + h) * dh) / (distanceKm * distanceKm);
        rings.push({
            landedKm: earthRadiusKm + h - distanceKm * deflection(h) * DEG,
            weight: [(t[0] ?? 0) * solidAngle, (t[1] ?? 0) * solidAngle, (t[2] ?? 0) * solidAngle],
        });
    }
    // The Sun's disc as a limit on the ray's direction: a ray landed at `landed` along the limb's azimuth reaches a point
    // `x` out from the axis if the Sun point it came from, their difference over the distance, lies within the disc.
    const sunArea = Math.PI * sunAngularRadius * sunAngularRadius;
    const reach = (sunAngularRadius * distanceKm) ** 2;
    for (let k = 0; k < UMBRA_SAMPLES; k++) {
        const xKm = (k / (UMBRA_SAMPLES - 1)) * penumbraKm;
        const sum = [0, 0, 0];
        for (const ring of rings) {
            // The share of the ring's azimuths whose rays reach the point: |L e(phi) - x|^2 <= reach, closed form, the
            // arc where cos(phi) >= (L^2 + x^2 - reach) / (2 L x).
            const l = ring.landedKm;
            const c = (l * l + xKm * xKm - reach) / Math.max(2 * Math.abs(l) * xKm, 1e-9);
            const share = xKm === 0 ? (l * l <= reach ? 1 : 0) : c <= -1 ? 1 : c >= 1 ? 0 : Math.acos(c) / Math.PI;
            if (share > 0) for (let ch = 0; ch < 3; ch++) sum[ch] = (sum[ch] ?? 0) + (ring.weight[ch] ?? 0) * share;
        }
        for (let ch = 0; ch < 3; ch++) table[k * 4 + ch] = ((sum[ch] ?? 0) * 2 * Math.PI) / sunArea;
    }
    return table;
}

/**
 * The pass' default table: `refractedSunlight` over dunstkreis' default air at the Moon's mean distance, made by `pnpm
 * data:umbra` (scripts/umbra.mjs). An eclipse without a table of its own is drawn by it.
 */
export function defaultUmbra(): Float32Array {
    return new Float32Array(DEFAULT_UMBRA);
}

/** The table read between its entries, at `axisKm` from the axis, the penumbra's radius `penumbraKm`, per channel. */
export function umbraLightAt(table: Float32Array, axisKm: number, penumbraKm: number): Rgb {
    const x = (axisKm / penumbraKm) * (UMBRA_SAMPLES - 1);
    if (x >= UMBRA_SAMPLES - 1 || x < 0) return [0, 0, 0];
    const i = Math.floor(x);
    const f = x - i;
    const at = (c: number) => (table[i * 4 + c] ?? 0) * (1 - f) + (table[(i + 1) * 4 + c] ?? 0) * f;
    return [at(0), at(1), at(2)];
}
