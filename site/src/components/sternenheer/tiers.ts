import {
    type ConstellationLines,
    loadCatalog,
    loadConstellations,
    loadStars,
    matchConstellations,
    STAR_FILES,
    type Stars,
    type StarsDepth,
    type StarTier,
    starsFromList,
    starsPassOptions,
} from "@himmelszelt/sternenheer";

/**
 * Whether the figures draw the stars as `loadStars` gives them, Tycho-2's tiers or Yale's original catalog: under
 * `pnpm dev` alone, served from the package's data directory, since neither is published yet. The deployed site keeps
 * today's catalogs, as does any figure where the files are missing.
 */
export const STAR_TIERS: boolean = import.meta.env.DEV;

let none: ReturnType<typeof starsPassOptions> | null = null;
/** A catalog of one star too faint to matter, at the south celestial pole: what a pass draws for tier 1 switched off. */
export function noStars(): ReturnType<typeof starsPassOptions> {
    none ??= starsPassOptions(
        starsFromList([
            {
                magnitude: 8.2,
                rightAscension: 0,
                declination: -90,
                properMotionRightAscension: 0,
                properMotionDeclination: 0,
                color: [1, 1, 1],
                colorIndex: 0.65,
            },
        ]),
    );
    return none;
}

/** The pass options of `from` with only the tiers switched on, `on[tier - 1]`; tier 1 off leaves one faint star. */
export function drawnOptions(from: PassStars, on: readonly boolean[]): ReturnType<typeof starsPassOptions> {
    const tiers = from.stars.tiers.filter((tier) => on[tier - 1] ?? true);
    const options = tiers.length === from.stars.tiers.length ? from.options : starsPassOptions(from.stars, tiers);
    return on[0] === false ? { ...options, catalog: noStars().catalog } : options;
}

/** How far ahead the next tier is fetched: once the camera's limit comes within half a magnitude of its first star. */
export const TIER_MARGIN = 0.5;

/** "set4", an experiment: Tycho-2 in four tiers cut at 7, 9.5 and 11.5, made by `pnpm data:stars --set4 7,9.5,11.5`. */
export type StarSource = "tycho2" | "yale" | "set4";
const set4File = (tier: StarTier) => new URL(STAR_FILES[1].href.replace("stars-1.", `stars-set4-${tier}.`));

/** Stars as a stars pass takes them, the constellations' lines moved onto them, and a key that changes with them. */
export interface PassStars {
    key: string;
    stars: Stars;
    options: ReturnType<typeof starsPassOptions>;
    lines: ConstellationLines;
    /** With tier 4, an experiment, the same stars without it, for a figure that does not ask for it. */
    before?: PassStars;
}

interface Shared {
    source: StarSource;
    current: PassStars | null;
    missing: boolean;
    fetching: StarTier | null;
    wanted: StarTier;
    /** The deepest tier to fetch: all four, or those before one that failed, not asked for again. */
    deepest: StarTier;
    listeners: Set<() => void>;
}

// Per page, for every figure that draws them: tier 1 at once, the next ones as a view asks, none dropped again.
const shared = new Map<StarSource, Shared>();
let lineSource: Promise<[Awaited<ReturnType<typeof loadCatalog>>, ConstellationLines]> | null = null;

/** Yields to the page between the steps of a tier's arrival, so a frame can be drawn in between. */
const idle = () => new Promise((resolve) => setTimeout(resolve, 0));

async function passStars(stars: Stars): Promise<PassStars> {
    lineSource ??= Promise.all([loadCatalog(), loadConstellations()]);
    const [today, lines] = await lineSource;
    await idle();
    const options = starsPassOptions(stars);
    await idle();
    return {
        key: `${stars.source} ${stars.tiers.join("")} ${stars.count}`,
        stars,
        options,
        lines: matchConstellations(lines, today, options.catalog),
    };
}

function notify(state: Shared) {
    for (const listener of state.listeners) listener();
}

/** Fetches the tier after those held, if one is wanted: one at a time, the next once a frame has drawn this one. */
async function fetchNext(state: Shared) {
    const last = state.current?.stars.tiers.at(-1);
    if (!state.current || state.fetching || last === undefined || last >= Math.min(state.wanted, state.deepest)) return;
    const tier = (last + 1) as StarTier;
    state.fetching = tier;
    notify(state);
    const started = performance.now();
    try {
        const next = await loadStars(state.source === "set4" ? { from: set4File(tier) } : { tier });
        await idle();
        const before = state.current;
        state.current = { ...(await passStars(before.stars.with(next))), ...(tier === 4 ? { before } : {}) };
        performance.measure(`sternwarte: star tier ${tier}`, { start: started });
    } catch {
        state.deepest = last as StarTier;
    }
    state.fetching = null;
    notify(state);
}

function stateOf(source: StarSource): Shared {
    let state = shared.get(source);
    if (state) return state;
    const made: Shared = {
        source,
        current: null,
        missing: false,
        fetching: null,
        wanted: 1,
        deepest: source === "yale" ? 1 : 4,
        listeners: new Set(),
    };
    shared.set(source, made);
    const started = performance.now();
    (source === "yale"
        ? loadStars({ catalog: "yale", from: STAR_FILES.yale })
        : loadStars(source === "set4" ? { from: set4File(1) } : {})
    )
        .then(passStars)
        .then(
            (stars) => {
                made.current = stars;
                performance.measure(`sternwarte: stars of ${source}`, { start: started });
            },
            () => {
                made.missing = true;
            },
        )
        .finally(() => notify(made));
    state = made;
    return state;
}

/** The stars of `source` a page holds, `onChange` called whenever they change: null while the first are fetched,
 *  "missing" where their file is not served, which leaves the figure on today's catalogs. */
export function starsOf(source: StarSource, onChange: () => void): PassStars | null | "missing" {
    const state = stateOf(source);
    state.listeners.add(onChange);
    return state.missing ? "missing" : state.current;
}

/** Asks for the next tier once a frame's camera limit comes within `TIER_MARGIN` of where the stars held end, `deepest`
 *  at most, once the frame drew all that is held, `drawn`; a tier once held stays. */
export function wantTierFor(source: StarSource, camera: number, drawn: PassStars | null, deepest: StarTier = 3) {
    const state = stateOf(source);
    const held = state.current?.stars;
    const last = held?.tiers.at(-1);
    if (held && last !== undefined && camera + TIER_MARGIN > held.completeTo)
        state.wanted = Math.max(state.wanted, Math.min(last + 1, deepest)) as StarTier;
    if (drawn === state.current) fetchNext(state);
}

/** What the readouts say of the stars: the tiers a frame drew, `drawn`, and the one being fetched, the limit drawn to against the
 *  camera's, and how many stars of the sky that takes. */
export function starsReadout(
    source: StarSource,
    depth: StarsDepth | null,
    drawn: PassStars | null,
    on: readonly boolean[] = [],
): string {
    const state = stateOf(source);
    const held = (drawn?.stars.tiers ?? []).filter((tier) => on[tier - 1] ?? true);
    const names =
        source === "yale"
            ? "Yale's catalog"
            : `${source === "set4" ? "4 tiers: " : ""}tier${held.length > 1 ? "s" : ""} ${held.slice(0, -1).join(", ")}${held.length > 1 ? " and " : ""}${held.at(-1) ?? ""}`;
    const fetching = state.fetching ? `, tier ${state.fetching} fetching` : "";
    // Who sets the limit: the camera, or the stars held, where they end before it.
    const end =
        state.fetching || (source !== "yale" && held.length < 3)
            ? `where tier ${held.at(-1)} ends`
            : "the catalog's end";
    const to = depth
        ? depth.drawn < depth.camera - 0.05
            ? `to V ${depth.drawn.toFixed(1)}, ${end}; the camera would reach ${depth.camera.toFixed(1)}`
            : `to V ${depth.drawn.toFixed(1)}, the camera's limit`
        : "";
    const limit = depth
        ? ` · ${to} · ${Math.round(depth.stars).toLocaleString()} star${Math.round(depth.stars) === 1 ? "" : "s"} to it`
        : "";
    return `${names}${fetching}${limit}`;
}
