// The quality levels of the stars, the family's four names.

/** A tier of Tycho-2's stars: 1 to V 7.0, what the eye sees; 2 to 9.5; 3 to 11.5, where the catalog is complete; 4 the
 *  rest, which the magnitude code clips at 13.875. */
export type StarTier = 1 | 2 | 3 | 4;

/** The family's quality levels: "low" the sparse tier, "medium" the default, "high" the full one. */
export type QualityLevel = "low" | "medium" | "high" | "ultra";

/** What a quality level sets: how many stars a tile holds, the exposed luminance in display white below which a star's
 *  image is cut off, whether the spread grid exists, and the deepest of Tycho-2's tiers worth fetching for it. */
export interface StarsQuality {
    readonly capacity: number;
    readonly threshold: number;
    readonly spread: boolean;
    readonly deepestTier: StarTier;
}

/**
 * The stars' quality levels. "low": the stars to V 7 alone, the tiles small, and no spread grid, so a star brighter
 * than the display shows keeps its core and loses the light beyond it; "medium", the default: to V 9.5; "high": to
 * 11.5, where Tycho-2 is complete, with tiles that hold the crowded Milky Way of a wide view; "ultra": all of Tycho-2
 * and images drawn out to half the threshold. The pass never fetches: the level's `deepestTier` is what `starTierFor`
 * stops at, and the light of the stars not held stays in the Milky Way's map.
 */
export const STARS_QUALITY: Readonly<Record<QualityLevel, StarsQuality>> = {
    low: { capacity: 64, threshold: 1 / 2048, spread: false, deepestTier: 1 },
    medium: { capacity: 64, threshold: 1 / 2048, spread: true, deepestTier: 2 },
    high: { capacity: 256, threshold: 1 / 2048, spread: true, deepestTier: 3 },
    ultra: { capacity: 256, threshold: 1 / 4096, spread: true, deepestTier: 4 },
};
