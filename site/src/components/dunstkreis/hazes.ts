import type { Aerosols } from "@himmelszelt/dunstkreis";
import { AEROSOL_TYPES } from "@himmelszelt/dunstkreis";

/** The haze slider's ends, as the logarithm of the optical depth at 550 nm: 0.01, the Antarctic plateau's, to 1. */
export const HAZE_RANGE = [-2, 0] as const;

/** The named airs on the slider, cleanest first: their marks' words and titles. */
export const HAZE_NAMES = {
    polar: ["polar", "Polar air in summer, after Tomasi et al. 2007"],
    clear: ["clear", "A clear day over land, dunstkreis' default"],
    continentalAverage: ["average", "OPAC's continental average: land touched by people"],
    continentalPolluted: ["polluted", "OPAC's continental polluted"],
    urban: ["urban", "OPAC's urban: a city's strong pollution"],
} as const;

const AIRS = (Object.keys(HAZE_NAMES) as (keyof typeof HAZE_NAMES)[]).map((key) => ({ key, ...AEROSOL_TYPES[key] }));

/**
 * The aerosols at an optical depth: between two named airs every other number goes from one to the other along the
 * logarithm of the depth, beyond the first and the last it stays theirs. With the name of the air it is on, if any.
 */
export function hazeAt(opticalDepth: number): Aerosols & { name: string | null } {
    const x = Math.log(opticalDepth);
    const above = AIRS.findIndex((air) => air.opticalDepth > opticalDepth);
    const i = above < 0 ? AIRS.length - 1 : Math.max(above, 1);
    const [a, b] = [AIRS[i - 1], AIRS[i]] as [(typeof AIRS)[number], (typeof AIRS)[number]];
    const t = Math.min(Math.max((x - Math.log(a.opticalDepth)) / Math.log(b.opticalDepth / a.opticalDepth), 0), 1);
    const mix = (key: "angstromExponent" | "scaleHeightKm" | "singleScatteringAlbedo" | "g") =>
        a[key] + t * (b[key] - a[key]);
    const on = AIRS.find((air) => Math.abs(Math.log(air.opticalDepth / opticalDepth)) < 0.01);
    return {
        opticalDepth,
        angstromExponent: mix("angstromExponent"),
        scaleHeightKm: mix("scaleHeightKm"),
        singleScatteringAlbedo: mix("singleScatteringAlbedo"),
        g: mix("g"),
        name: on ? HAZE_NAMES[on.key][0] : null,
    };
}
