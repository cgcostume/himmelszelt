// Today's catalogs, Yale's, Hipparcos' and Tycho-2's as the loaders before the tiers gave them: no longer part of
// sternenheer's public surface, read through its internal entry by the figures that still tell their story, and by the
// published site until the tiers are served.
import type { StarsPass, StarsPassOptions } from "@himmelszelt/sternenheer";
import {
    createStarsPassWith,
    type DeepStars,
    type PackedStars,
    type StarCatalog,
    type StarsDebug,
    type StarsInternals,
} from "../../../../packages/sternenheer/src/internal.js";

export type {
    CatalogVariant,
    DeepStars,
    PackedStars,
    StarCatalog,
} from "../../../../packages/sternenheer/src/internal.js";
export {
    BRIGHT_STARS,
    HIPPARCOS,
    loadCatalog,
    loadDeepStars,
    loadFaintStars,
    TYCHO,
} from "../../../../packages/sternenheer/src/internal.js";

/** Today's catalogs for a pass: the bright stars, and with them the faint and the deep ones. */
export interface TodayStars {
    catalog?: StarCatalog | null;
    faintStars?: PackedStars | null;
    deepStars?: DeepStars | null;
}

/** A stars pass over today's catalogs, in place of `stars`. */
export function createTodayPass(
    device: GPUDevice,
    options: StarsPassOptions & TodayStars,
    internals: StarsInternals = {},
): Promise<StarsPass & StarsDebug> {
    const { catalog = null, faintStars = null, deepStars = null, ...rest } = options;
    const set = { catalog, faint: catalog ? faintStars : null, deep: catalog ? deepStars : null, depth: null };
    return createStarsPassWith(device, rest, { ...internals, set });
}
