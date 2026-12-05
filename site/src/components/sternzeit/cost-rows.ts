// What the chapter's "What it costs" measures, the same list for the figure and for `scripts/bench.mjs sternzeit`, which
// writes the measures into bench.json.

/** The rows, in the figure's order: the Sun's and the Moon's direction, the seven planets' in one go, and a frame's
 *  whole sky: all of these with sidereal time and the one rotation that turns a whole star catalog. */
export const COST_ROWS = ["sun", "moon", "planets", "sky"] as const;
export const PLANETS = ["mercury", "venus", "mars", "jupiter", "saturn", "uranus", "neptune"] as const;
/** The whole sky as it builds up, for its bar's segments: the Sun with the Moon, then with the planets too. */
export const STEPS = ["sunMoon", "bodies"] as const;
export type CostKey = (typeof COST_ROWS)[number] | (typeof STEPS)[number];
