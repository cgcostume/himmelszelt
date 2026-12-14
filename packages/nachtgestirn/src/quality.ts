// The quality levels of the Moon pass, the family's four names.

/** The family's quality levels: "low" the sparse tier, "medium" the default, "high" the full one. */
export type QualityLevel = "low" | "medium" | "high" | "ultra";

/** What a quality level sets, each also an option of the pass by the same name, which then overrides the level. */
export interface MoonQuality {
    /** Rays per pixel on and around the disc, through R2 points of the pixel, the first its center: the maps are
     *  filtered over the pixel and the limb covered by its distance whatever the count, more resolve the relief's
     *  shading within a pixel. */
    readonly samples: number;
    /** Rays per pixel along the terminator, where the Sun stands low over the relief and a crater rim turns from lit
     *  to dark within a texel, there only where a pixel spans more than a texel of the relief, and along a displaced
     *  limb; `samples` or less for none extra. */
    readonly terminatorSamples: number;
    /** Whether the relief casts shadows, true always, false never, or a number: from that many pixels across the disc
     *  on. Marched through the heights into a shadow map, once for the Sun where it stands and the part of the Moon the
     *  view shows, kept while neither moves on. Smaller discs, the Moon as a sky shows it, take none and need no map. */
    readonly shadows: boolean | number;
    /** Whether the relief is displaced where it shows, true always, false never, or from that many pixels across the
     *  disc on: each ray marched through the heights near the limb, so the limb shows its mountains and the terrain
     *  hides what lies behind it, rather than only shading a smooth sphere. */
    readonly displacement: boolean | number;
    /** Whether the shadows are soft, true always, false never, or from that many pixels across the disc on: the share
     *  of the Sun's half degree above the terrain, so an edge is sharp near the rim that casts it and widens farther
     *  off. Below, the Sun is a point. It costs the march nothing measurable; without `shadows`, nothing to soften. */
    readonly softShadows: boolean | number;
    /** The most texels the shadow map may hold, four bytes each: the texel coarsens past it. */
    readonly shadowMapTexels: number;
}

/**
 * The Moon pass' quality levels. "low": one ray a pixel, the relief shading a smooth sphere without shadows, for the
 * Moon as a sky shows it; "medium", the default: four rays along the terminator, shadows from a disc of 128 pixels on,
 * the limb displaced from 1024; "high": four rays a pixel and eight along the terminator, shadows from 64 pixels,
 * displaced from 512, a finer shadow map; "ultra": sixteen rays, shadows and displacement at any size. The maps are
 * not part of a level: `moonMapsFor` says which a disc needs.
 */
export const MOON_QUALITY: Readonly<Record<QualityLevel, MoonQuality>> = {
    low: {
        samples: 1,
        terminatorSamples: 1,
        shadows: false,
        displacement: false,
        softShadows: false,
        shadowMapTexels: 1_048_576,
    },
    medium: {
        samples: 1,
        terminatorSamples: 4,
        shadows: 128,
        displacement: 1024,
        softShadows: true,
        shadowMapTexels: 4_194_304,
    },
    high: {
        samples: 4,
        terminatorSamples: 8,
        shadows: 64,
        displacement: 512,
        softShadows: true,
        shadowMapTexels: 16_777_216,
    },
    ultra: {
        samples: 16,
        terminatorSamples: 16,
        shadows: true,
        displacement: true,
        softShadows: true,
        shadowMapTexels: 16_777_216,
    },
};
