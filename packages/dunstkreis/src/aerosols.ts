import type { AtmosphereModel, Spectral } from "./model.js";

/**
 * The air's aerosols, haze, dust, smoke and sea salt, by the numbers a measurement gives: how much of the light the
 * column takes out, how that depends on the wavelength, how high the layer reaches and what its particles do with
 * the light. `aerosolLayer` makes the model's `mie` block of them.
 */
export interface Aerosols {
    /**
     * The aerosol optical depth of the vertical column at 550 nm, what a sun photometer such as AERONET's reports: the
     * Sun overhead keeps e to the minus that of its light. 0.05 by default, a clear day; about 0.02 to 1, from polar air
     * to a polluted city's.
     */
    opticalDepth: number;
    /**
     * Ångström's exponent, α: the optical depth goes as the wavelength to the power of minus α (Ångström 1929). 1.3 by
     * default, between OPAC's 1.1 and 1.4 for haze over land; 0 gives every wavelength the same, OPAC's dust and sea
     * salt have 0.1 to 0.4, AERONET's city haze and smoke 1.2 to 2.5 (Dubovik et al. 2002).
     */
    angstromExponent: number;
    /** Altitude over which the layer's density falls by a factor of e, in km. 1.2 by default. */
    scaleHeightKm: number;
    /**
     * The share of the light the particles take out that they scatter rather than absorb, in (0, 1]: 0.97 by default,
     * clean air's, down to some 0.8 for a city's soot.
     */
    singleScatteringAlbedo: number;
    /**
     * The Cornette-Shanks asymmetry factor of the model's `mie` block, in [-1, +1]. 0.65 by default: the phase function's
     * mean cosine is then 0.71, measured haze's asymmetry parameter, where Cornette-Shanks' g itself is not one.
     */
    g: number;
}

/**
 * Named airs from the cleanest to the dirtiest, each by its source: `polar` the summer background of polar air
 * (Tomasi et al. 2007); `clear` a clear day over land, the model's default; `continentalAverage`,
 * `continentalPolluted` and `urban` OPAC's aerosol types of those names at 80 % humidity (Hess, Koepke and Schult
 * 1998, Table 3). OPAC's types take their optical depth, Ångström exponent (0.5 to 0.8 µm), single scattering albedo
 * and asymmetry parameter from it; their scale height is the column's optical depth over the extinction on the
 * ground, so both match OPAC's; and their `g` is the Cornette-Shanks factor whose mean cosine is OPAC's asymmetry.
 */
export const AEROSOL_TYPES: Readonly<
    Record<"polar" | "clear" | "continentalAverage" | "continentalPolluted" | "urban", Readonly<Aerosols>>
> = /* @__PURE__ */ Object.freeze({
    /** Polar air in summer: an optical depth of 0.03, inside Tomasi et al.'s "often less than 0.05" at 500 nm. */
    polar: Object.freeze({
        opticalDepth: 0.03,
        angstromExponent: 1.3,
        // OPAC's arctic profile, 0.063 over 0.023 per km on the ground.
        scaleHeightKm: 2.7,
        // Over 0.97 at Barrow from July to September (Tomasi et al. 2007, after Delene and Ogren 2002).
        singleScatteringAlbedo: 0.97,
        g: 0.66,
    }),
    /**
     * A clear day over land, the default: an optical depth of 0.05, under OPAC's continental clean 0.064, and an Ångström
     * exponent of 1.3, between OPAC's continental 1.1 and 1.4; the scale height Bruneton's and Hillaire's; the particles
     * OPAC's continental clean, a single scattering albedo of 0.972 and an asymmetry of 0.709.
     */
    clear: Object.freeze({
        opticalDepth: 0.05,
        angstromExponent: 1.3,
        scaleHeightKm: 1.2,
        singleScatteringAlbedo: 0.97,
        g: 0.65,
    }),
    /** OPAC's continental average, land touched by people: 0.151, 1.42, 0.925, asymmetry 0.703; 0.075 per km. */
    continentalAverage: Object.freeze({
        opticalDepth: 0.151,
        angstromExponent: 1.42,
        scaleHeightKm: 2,
        singleScatteringAlbedo: 0.925,
        g: 0.64,
    }),
    /** OPAC's continental polluted: 0.327, 1.45, 0.892, asymmetry 0.698; 0.175 per km. */
    continentalPolluted: Object.freeze({
        opticalDepth: 0.327,
        angstromExponent: 1.45,
        scaleHeightKm: 1.9,
        singleScatteringAlbedo: 0.892,
        g: 0.63,
    }),
    /** OPAC's urban, a city's strong pollution: 0.643, 1.43, 0.817, asymmetry 0.689; 0.353 per km. */
    urban: Object.freeze({
        opticalDepth: 0.643,
        angstromExponent: 1.43,
        scaleHeightKm: 1.8,
        singleScatteringAlbedo: 0.817,
        g: 0.63,
    }),
});

/** A named air of `AEROSOL_TYPES`. */
export type AerosolType = keyof typeof AEROSOL_TYPES;

/** The aerosols an option names or gives: a type's, or `clear`'s with what an object sets. An unknown name throws. */
export function aerosolsOf(aerosols: AerosolType | Partial<Aerosols>): Partial<Aerosols> {
    if (typeof aerosols !== "string") return aerosols;
    if (!Object.hasOwn(AEROSOL_TYPES, aerosols))
        throw new Error(`dunstkreis: aerosols "${aerosols}"; one of ${Object.keys(AEROSOL_TYPES).join(", ")}`);
    return AEROSOL_TYPES[aerosols];
}

/**
 * The model's `mie` block at `wavelengths`, in nm, from aerosols as a measurement gives them: extinction on the ground
 * the optical depth over the scale height, times (λ / 550 nm) to the minus Ångström's exponent, scattering the single
 * scattering albedo of it. Whatever `aerosols` leaves out is `AEROSOL_TYPES.clear`'s.
 */
export function aerosolLayer(wavelengths: Spectral, aerosols: Partial<Aerosols> = {}): AtmosphereModel["mie"] {
    const { opticalDepth, angstromExponent, scaleHeightKm, singleScatteringAlbedo, g } = {
        ...AEROSOL_TYPES.clear,
        ...aerosols,
    };
    const betaExtinction = wavelengths.map(
        (wavelength) => (opticalDepth / scaleHeightKm) * (wavelength / 550) ** -angstromExponent,
    ) as unknown as Spectral;
    const betaScattering = betaExtinction.map((beta) => beta * singleScatteringAlbedo) as unknown as Spectral;
    return { scaleHeightKm, betaScattering, betaExtinction, g };
}

/**
 * How far one sees through the model's air at `observerHeightM`, held to 1 m and up, in km: Koschmieder's
 * meteorological visual range, 3.912 over the extinction at 550 nm (Koschmieder 1924), where a black target's contrast
 * against the horizon sky falls to 2 %. The extinction is the air's, the aerosols' and the ozone's at that height,
 * between the model's wavelengths on logarithmic scales. 71 km in the default air.
 */
export function visualRangeKm(model: AtmosphereModel, observerHeightM = 1): number {
    const h = Math.max(observerHeightM, 1) / 1000;
    const { rayleigh, mie, ozone, wavelengths } = model;
    const ozoneDensity = Math.max(0, 1 - Math.abs(h - ozone.centerAltitudeKm) / (ozone.widthKm / 2));
    const extinction = wavelengths.map(
        (_, i) =>
            (rayleigh.beta[i] as number) * Math.exp(-h / rayleigh.scaleHeightKm) +
            (mie.betaExtinction[i] as number) * Math.exp(-h / mie.scaleHeightKm) +
            (ozone.betaAbsorption[i] as number) * ozoneDensity,
    );
    // The two wavelengths around 550 nm, or the nearest two at either end.
    const order = wavelengths.map((wavelength, i) => [wavelength, extinction[i] as number] as const);
    order.sort((a, b) => a[0] - b[0]);
    let i = order.findIndex(([wavelength]) => wavelength >= 550);
    i = Math.min(Math.max(i < 0 ? order.length - 1 : i, 1), order.length - 1);
    const [[w0, e0], [w1, e1]] = [order[i - 1], order[i]] as [readonly [number, number], readonly [number, number]];
    const t = w1 === w0 ? 0 : Math.log(550 / w0) / Math.log(w1 / w0);
    return 3.912 / Math.exp(Math.log(e0) + t * (Math.log(e1) - Math.log(e0)));
}
