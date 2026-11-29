import type { AirTable, AtmosphereLUTs, AtmosphereModel, GroundGridPass, SkyPass } from "@himmelszelt/dunstkreis";
import {
    airAt,
    airLift,
    airTable,
    clampObserverHeight,
    createAirTexture,
    createGroundGridPass,
    createSkyPass,
    discUncovered,
    liftedDirection,
    seeingUniformData,
} from "@himmelszelt/dunstkreis";
import type { WhiteBalance } from "@himmelszelt/helldunkel";
import { adaptEV100, localAdaptation, NO_WHITE_BALANCE } from "@himmelszelt/helldunkel";
import type { MoonMaps, MoonPass } from "@himmelszelt/nachtgestirn";
import {
    createMoonPass,
    earthshineIlluminance,
    horizonZ,
    loadMoonMaps,
    MOON_MAPS_WHOLE,
    moonEV100,
    moonIlluminance,
    liftedDirection as moonLifted,
    moonOrientation,
    refractionTable,
    SUN_ILLUMINANCE,
} from "@himmelszelt/nachtgestirn";
import type {
    ConstellationLines,
    DeepStars,
    MilkyWay,
    PackedStars,
    StarCatalog,
    StarsPass,
} from "@himmelszelt/sternenheer";
import {
    createStarsPass,
    loadCatalog,
    loadConstellations,
    loadDeepStars,
    loadFaintStars,
    loadMilkyWay,
    MILKY_WAY_MAPS,
    starAt,
} from "@himmelszelt/sternenheer";
import {
    apparentSiderealTime,
    equatorialToVector,
    fromJulianDay,
    julianEphemerisDay,
    moon,
    stars,
    sun,
} from "@himmelszelt/sternzeit";
import { displayPass } from "../display";
import { quality } from "../dunstkreis/atmosphere";
import { createGridPass } from "./grid";
import { METER_FLOATS, meteredEV100, moonSky, type SkySamples, skySamplesFrom, viewCone } from "./meter";
import { type PassStars, STAR_TIERS, type StarSource, starsOf, wantTierFor } from "./tiers";

type Vec3 = readonly [number, number, number];

/** The sky pass' meter samples, read back from its light buffer: 32 KB, once whenever the sky changed. */
async function readSkySamples(device: GPUDevice, lightBuffer: GPUBuffer, sunDirection: Vec3): Promise<SkySamples> {
    const size = METER_FLOATS * 4;
    const staging = device.createBuffer({ size, usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST });
    const encoder = device.createCommandEncoder({ label: "sternwarte:skySamples" });
    encoder.copyBufferToBuffer(lightBuffer, 0, staging, 0, size);
    device.queue.submit([encoder.finish()]);
    await staging.mapAsync(GPUMapMode.READ);
    const data = new Float32Array(staging.getMappedRange().slice(0));
    staging.destroy();
    return skySamplesFrom(data, sunDirection);
}

// The sky pass writes cd/m² when its exposure is 1: EV100 of -log2(1.2).
const UNIT_EV100 = -Math.log2(1.2);
const DEG = Math.PI / 180;
// The strips a setting disc's light is summed over.
const DISC_STRIPS = 32;

export type ToneCurveName = "neutral" | "agx" | "filmic" | "clip";
export type MapSize = "small" | "large" | "8k";

// The air table of an observer's height, kept per model for the last few heights: every bend and transmittance of a
// frame is read from it, as the stars pass reads them. Tracing each ray anew cost more than the frame's GPU work.
const airTables = new WeakMap<AtmosphereModel, Map<number, AirTable>>();
function airTableFor(model: AtmosphereModel, heightM: number): AirTable {
    const tables = airTables.get(model) ?? new Map<number, AirTable>();
    airTables.set(model, tables);
    let table = tables.get(heightM);
    if (!table) {
        table = airTable(model, heightM);
        if (tables.size >= 8) tables.delete(tables.keys().next().value as number);
        tables.set(heightM, table);
    }
    return table;
}

/**
 * The sky at a moment and place, as the figure draws it: the rotation that turns the catalog into it, the Sun and the
 * Moon, and the air towards everything.
 */
export function skyAt(
    jd: number,
    observer: { latitude: number; longitude: number; heightM: number },
    model: AtmosphereModel,
) {
    const time = fromJulianDay(jd);
    const jde = julianEphemerisDay(time);
    const heightM = clampObserverHeight(observer.heightM);
    const air = airTableFor(model, heightM);
    const bend = (altitude: number) => airAt(air, altitude)?.bend ?? null;
    const through = (altitude: number) => airAt(air, altitude)?.transmittance ?? null;
    const moonDirection = moon.direction(time, observer);
    const phaseAngle = moon.phaseAngle(jde);
    // What of a body's light reaches the observer: its disc in strips by height, each as wide as the disc is there and
    // through its own air, and of the strip the horizon cuts only the part above it. By its center alone the light went
    // out at once while half the disc still showed, and the exposure jumped with it.
    const lit = (direction: readonly [number, number, number], angularDiameter: number) => {
        const altitude = (Math.asin(direction[2]) * 180) / Math.PI;
        const strip = angularDiameter / DISC_STRIPS;
        let [light, widths] = [0, 0];
        for (let i = 0; i < DISC_STRIPS; i++) {
            const t = ((i + 0.5) / DISC_STRIPS) * 2 - 1;
            const width = Math.sqrt(1 - t * t);
            widths += width;
            const top = altitude + (t * angularDiameter + strip) / 2;
            const seen = Math.min(Math.max((top - air.trueHorizon) / strip, 0), 1);
            if (seen === 0) continue;
            const at = top - (seen * strip) / 2;
            const [r, g, b] = through(at + airLift(air, at)) ?? [0, 0, 0];
            light += seen * width * (0.2126 * r + 0.7152 * g + 0.0722 * b);
        }
        return light / widths;
    };
    const sunDirection = sun.direction(time, observer);
    // Along the line to the Moon's center as it shows, or along the horizon once the center is behind it.
    const moonAltitude = Math.max((Math.asin(moonLifted(moonDirection, bend)[2]) * 180) / Math.PI, air.horizon);
    const [r, g, b] = through(moonAltitude) ?? [1, 1, 1];
    const moonThrough = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    const distanceKm = moon.distance(jde);
    const sunAngularDiameter = sun.angularDiameter(jde);
    const moonAngularDiameter = moon.topocentricAngularDiameter(time, observer);
    const apart = (Math.acos(Math.max(Math.min(dot(sunDirection, moonDirection), 1), -1)) * 180) / Math.PI;
    return {
        jd,
        time,
        jde,
        heightM,
        model,
        bend,
        through,
        skyRotation: stars.horizontalMatrix(time, observer),
        years: (jde - 2451545) / 365.25,
        siderealTime: apparentSiderealTime(time) + observer.longitude,
        sunDirection,
        // The Sun's and the Moon's light at the eye, in lux: the Sun's by what the Moon leaves of its disc, in an eclipse.
        sunAtEye:
            SUN_ILLUMINANCE *
            lit(sunDirection, sunAngularDiameter) *
            discUncovered(sunAngularDiameter / 2, moonAngularDiameter / 2, apart),
        moonAtEye: moonIlluminance(phaseAngle, distanceKm) * lit(moonDirection, moonAngularDiameter),
        sunAngularDiameter,
        moonDirection,
        moonAngularDiameter,
        moonSunDirection: moon.sunDirection(time, observer),
        moonOrientation: moonOrientation({
            direction: moonDirection,
            libration: moon.topocentricLibrations(time, observer),
            positionAngleOfAxis: moon.topocentricPositionAngleOfAxis(time, observer),
            parallacticAngle: moon.parallacticAngle(time, observer),
        }),
        moonIlluminance: moonIlluminance(phaseAngle, distanceKm),
        earthshine: earthshineIlluminance(180 - phaseAngle, distanceKm),
        moonLit: moon.illuminatedFraction(jde),
        moonEV100: moonEV100(phaseAngle, moon.illuminatedFraction(jde), 1, 2),
        // The stops the air takes from the Moon's light on its way down.
        moonAirStops: Math.log2(Math.max(moonThrough, 1e-4)),
        distanceKm,
    };
}
export type SkyAt = ReturnType<typeof skyAt>;

// The catalog and the maps once per page, however many figures draw the stars; the Moon's small maps, as the disc
// stays small in a view of the whole sky.
// The faint stars null where `pnpm assets` has not made them: the package does not ship ESA's catalogues.
let sharedCatalog: Promise<[StarCatalog, ConstellationLines, PackedStars | null]> | null = null;
const sharedMoonMaps = new Map<MoonMapSize, Promise<MoonMaps | null>>();
export type MoonMapSize = keyof typeof MOON_MAPS_WHOLE;

/** The Moon's maps a disc `pixels` across needs, a texel to a pixel at its middle: the sizes `MOON_MAPS_WHOLE` names. */
export const moonMapsForDisc = (pixels: number): MoonMapSize =>
    pixels <= 163 ? "512" : pixels <= 326 ? "1k" : pixels <= 652 ? "2k" : "4k";
// The deep stars, 14 MB, fetched when a figure first asks for them: null where `pnpm assets` has not made them.
let sharedDeepStars: Promise<DeepStars | null> | null = null;
/** The deep stars, fetched once a page for every figure that asks; null where `pnpm assets` has not made them. */
export function deepStarsOnce() {
    sharedDeepStars ??= loadDeepStars().catch(() => null);
    return sharedDeepStars;
}
const loadedMaps = new Map<MapSize, Promise<MilkyWay | null>>();
/** A map of the Milky Way, fetched once a page for every figure that asks; null where it is missing, as the 8K map is
 *  until `pnpm assets` makes it. */
export function milkyWayOnce(device: GPUDevice, size: MapSize) {
    const map = loadedMaps.get(size) ?? loadMilkyWay(device, MILKY_WAY_MAPS[size]).catch(() => null);
    loadedMaps.set(size, map);
    return map;
}

/** The angle in radians a texel of a map `width` texels around spans: a finer map shows more once a pixel spans less. */
export const texelAngle = (width: number) => (2 * Math.PI) / width;

/** The map a view needs whose pixel at its center spans `pixel` radians: the 8K map, 18.5 MB, only once a pixel spans
 *  less than a texel of the 4K map, 5.3 arcminutes; the 4K map below the 2K map's 10.5. */
export function mapForPixel(pixel: number): MapSize {
    return pixel < texelAngle(MILKY_WAY_MAPS.large.width)
        ? "8k"
        : pixel < texelAngle(MILKY_WAY_MAPS.small.width)
          ? "large"
          : "small";
}

/** One frame: the sky, the view and the switches. */
export interface StarsFrame {
    sky: SkyAt;
    luts: AtmosphereLUTs;
    /** The canvas' format, SDR or HDR, and how many times SDR white the display may show. */
    format: GPUTextureFormat;
    headroom: number;
    toneMap: ToneCurveName;
    width: number;
    height: number;
    inverseViewProjection: Float32Array;
    projectionDistance: number;
    pixelRatio: number;
    /** Null to meter: the sky where it is brighter than the stars' own light, else the Milky Way. */
    ev100: number | null;
    /** Stops added to the metered exposure, +1 twice as bright, at once rather than followed; 0 by default. */
    exposureCompensation?: number;
    stars: boolean;
    /** The stars as `loadStars` gives them where the site serves them (tiers.ts): Tycho-2's tiers, each fetched as the
     *  view's limit nears it, or Yale's catalog whole; `faintStars` and `deepStars` then count for nothing. */
    starSource?: StarSource;
    /** The Hipparcos stars besides the bright star catalog's. */
    faintStars: boolean;
    /** The deep stars, Tycho-2's, fetched once asked for. */
    deepStars: boolean;
    milkyWay: boolean;
    /** The map of the Milky Way, or "auto" for the one the view's pixels need, the next finer drawn once it is there. */
    maps: MapSize | "auto";
    /** The air: refraction, extinction and the horizon it shows. */
    air: boolean;
    /** The stars twinkling, at the time given in seconds. */
    twinkle: boolean;
    time: number;
    /** The spread light around bright stars, and their strength, the share of the light past the knee they show, 1 by default. */
    glare: boolean;
    spread?: number;
    /** A lens's veil around the Sun and the Moon, dunstkreis' default; on by default. */
    veil?: boolean;
    /** Artistic offsets in stops on the stars' and the Milky Way's light, 0 by default, physical. */
    starCompensation?: number;
    milkyWayCompensation?: number;
    darkAdapted: boolean;
    moon: boolean;
    /** The Moon's maps: "512" by default, as the disc stays small in a view of the whole sky, or "auto" for the size the
     *  disc's pixels need, fetched once the view has zoomed that far in. */
    moonMaps?: MoonMapSize | "auto";
    /** Rays per pixel on and around the Moon's disc, 4 by default. */
    moonSamples?: number;
    /** The constellations to draw the lines of, by abbreviation; null for all, empty for none. */
    constellations: readonly string[] | null;
    /** dunstkreis' grid over the sky: altitude lines every 10°, the compass directions and the Sun's symbol. */
    grid?: boolean;
    /** A grid on the ground under the air: how far the view has flown, in km east and north. */
    ground?: { east: number; north: number } | null;
    /** The white balance of the whole frame, sky, stars and Moon alike, applied once by the display pass, which finishes
     *  it: none by default, and none with `darkAdapted`, where the tint is the eye's shift alone. */
    whiteBalance?: WhiteBalance;
    /**
     * Something to put over the sky, the stars and the Moon before the display: clouds. It gets the frame exposed but
     * linear, and records into the frame's encoder what it composes over it: the light to show, and how many stops
     * darker than exposed.
     */
    over?: (encoder: GPUCommandEncoder, exposed: GPUTexture, light: FrameLight) => { light: GPUTexture; stops: number };
    /** Marks between the frame's stages and timestamps on its passes, for timing it; the sky's tables are then
     *  recorded into the frame's encoder rather than submitted on their own. */
    timer?: FrameTimer;
}

/** What times a frame: a mark starts the stage `name` in the encoder's order, `writes` times a pass of its own. */
export interface FrameTimer {
    mark(encoder: GPUCommandEncoder, name: string): void;
    writes(name: string): GPUComputePassTimestampWrites | undefined;
}

/** What a frame is exposed by and lit by, for whatever is drawn over it. */
export interface FrameLight {
    ev100: number;
    /** The whole sky's luminance as metered, in cd/m²; 0 until it is. */
    skyLuminance: number;
}

/**
 * The stars over dunstkreis' sky, under nachtgestirn's Moon, into a canvas' texture: the sky pass in cd/m² into a float
 * texture, the stars pass over it into a second, the Moon pass composing and exposing into a third, with the eye's
 * night vision if asked, and helldunkel's display pass finishing that into the canvas.
 * `requestRender` is called whenever something it waited for arrived.
 */
// How fast the metered exposure follows the sky, in seconds: a camera's meter, a little slower towards the dark.
const ADAPTATION = { toBrighter: 0.5, toDarker: 1 };

// Earth's gravitational parameter in m³/s²: how fast a circular orbit runs at a height.
const EARTH_GM = 3.986004418e14;

/** How fast the observer crosses the turbulence's line of sight, in m/s: a circular orbit's speed above the air, none
 *  below its top, where the observer stands or flies slowly next to the wind. */
export function observerSpeed(heightM: number, model: AtmosphereModel): number {
    const { groundRadiusKm, thicknessKm } = model.planet;
    return heightM / 1000 > thicknessKm ? Math.sqrt(EARTH_GM / (groundRadiusKm * 1000 + heightM)) : 0;
}

const dot = (a: ArrayLike<number>, b: ArrayLike<number>) =>
    (a[0] ?? 0) * (b[0] ?? 0) + (a[1] ?? 0) * (b[1] ?? 0) + (a[2] ?? 0) * (b[2] ?? 0);

/** The angle in radians the pixel at a view's center spans, `height` pixels high: as wide for a bent projection, whose
 *  scale at the center is the pinhole's. */
export function pixelAngle(inverseViewProjection: Float32Array, height: number): number {
    const m = inverseViewProjection;
    return 2 * Math.atan(Math.hypot(m[4] ?? 0, m[5] ?? 0, m[6] ?? 0) / height);
}

export function createStarsRenderer(device: GPUDevice, requestRender: () => void) {
    let adapted: { ev100: number; at: number } | null = null;
    let sky: { pass: SkyPass; luts: AtmosphereLUTs; lens: string } | null = null;
    let skyBuilding: { luts: AtmosphereLUTs; lens: string } | null = null;
    let gridPass: ReturnType<typeof createGridPass> | null = null;
    let starsPass: { pass: StarsPass; key: string } | null = null;
    let starsBuilding = "";
    let moonPass: { pass: MoonPass; key: string; target: string } | null = null;
    let moonSize: MoonMapSize | "" = "";
    let moonWanted: MoonMapSize | "" = "";
    let moonBuilding = "";
    let catalog: StarCatalog | null = null;
    let constellations: ConstellationLines | null = null;
    let faintStars: PackedStars | null = null;
    let deepStars: DeepStars | null = null;
    let deepState: "none" | "loading" | "loaded" | "missing" = "none";
    // The stars the pass was made with, where the frame asks for `starSource` and they are served.
    let passStars: PassStars | null = null;
    let moonMaps: MoonMaps | null = null;
    let milkyWay: MilkyWay | null = null;
    let mapsBound: MapSize | "" = "";
    let mapsWanted: MapSize | "" = "";
    let background: GPUTexture | null = null;
    let groundPass: GroundGridPass | null = null;
    let composed: GPUTexture | null = null;
    let exposed: GPUTexture | null = null;
    let skyEV100 = Number.NEGATIVE_INFINITY;
    let skyMeteredFor = "";
    // The sky's light by direction for the meter, read whenever the sky changed: the latest asked for wins.
    let skySamples: SkySamples | null = null;
    let samplesAsked = 0;
    // The air table of the observer's height, on the CPU and as the stars pass reads it, and the seeing there.
    let air: { key: string; table: AirTable; texture: GPUTexture; seeing: Float32Array } | null = null;
    function airFor(heightM: number, model: AtmosphereModel) {
        const key = `${heightM} ${model.refractivity} ${model.planet.groundRadiusKm} ${model.planet.thicknessKm}`;
        if (air?.key === key) return air;
        air?.texture.destroy();
        const table = airTableFor(model, heightM);
        const seeing = seeingUniformData({ speed: observerSpeed(heightM, model) });
        air = { key, table, texture: createAirTexture(device, table), seeing };
        return air;
    }

    // The pass drawing the maps before keeps drawing until the one with the maps wanted is made.
    function loadMoon(size: MoonMapSize) {
        if (moonWanted === size) return;
        moonWanted = size;
        const maps = sharedMoonMaps.get(size) ?? loadMoonMaps(device, MOON_MAPS_WHOLE[size]).catch(() => null);
        sharedMoonMaps.set(size, maps);
        maps.then((loaded) => {
            if (moonWanted !== size || !loaded) return;
            moonMaps = loaded;
            moonSize = size;
            requestRender();
        });
    }
    loadMoon("512");
    // Today's catalogs, fetched once a frame draws them.
    let todayAsked = false;
    function loadToday() {
        if (todayAsked) return;
        todayAsked = true;
        sharedCatalog ??= Promise.all([loadCatalog(), loadConstellations(), loadFaintStars().catch(() => null)]);
        sharedCatalog.then(([loaded, lines, faint]) => {
            catalog = loaded;
            constellations = lines;
            faintStars = faint;
            requestRender();
        });
    }

    // The pass is made anew for the grid and the veil, keyed as `lens`.
    function buildSky(luts: AtmosphereLUTs, grid: boolean, veil: boolean) {
        const lens = `${grid} ${veil}`;
        if (skyBuilding?.luts === luts && skyBuilding.lens === lens) return;
        const building = { luts, lens };
        skyBuilding = building;
        createSkyPass(device, {
            debugGrid: grid,
            luts,
            format: "rgba32float",
            toneMap: false,
            autoExposure: false,
            moonlight: true,
            groundLight: quality.groundLight,
            dither: false,
            ...(veil ? {} : { veil: 0 }),
            // The Moon's disc is drawn as the eye sees it, darker than the night is exposed: no veil over it.
            moonVeil: false,
        }).then((pass) => {
            if (skyBuilding !== building) return pass.destroy();
            sky?.pass.destroy();
            sky = { pass, luts, lens };
            skyBuilding = null;
            skyMeteredFor = "";
            requestRender();
        });
    }
    function buildStars(key: string, from: PassStars | null) {
        if (starsBuilding === key) return;
        starsBuilding = key;
        const stars = from
            ? { ...from.options, constellations: from.lines }
            : { catalog, constellations, faintStars, deepStars, depth: null };
        createStarsPass(device, {
            format: "rgba32float",
            toneMap: false,
            ...stars,
            // The faint stars crowd the Milky Way's tiles in a wide view.
            capacity: 256,
            milkyWay,
            dither: false,
        }).then((pass) => {
            if (starsBuilding !== key) return pass.destroy();
            starsPass?.pass.destroy();
            starsPass = { pass, key };
            passStars = from;
            starsBuilding = "";
            requestRender();
        });
    }
    // The Moon pass judges night vision by the disc's own light, not as it is drawn darker: it keeps its colors.
    function buildMoon(key: string, target: string, frame: StarsFrame) {
        const { darkAdapted } = frame;
        if (moonBuilding === key) return;
        moonBuilding = key;
        createMoonPass(device, {
            format: "rgba16float",
            toneMap: false,
            background: true,
            maps: moonMaps,
            darkAdapted,
            samples: frame.moonSamples ?? 4,
        }).then((pass) => {
            if (moonBuilding !== key) return pass.destroy();
            moonPass?.pass.destroy();
            moonPass = { pass, key, target };
            moonBuilding = "";
            requestRender();
        });
    }
    function loadDeep() {
        if (deepState !== "none") return;
        deepState = "loading";
        deepStarsOnce().then((loaded) => {
            deepStars = loaded;
            deepState = loaded ? "loaded" : "missing";
            requestRender();
        });
    }
    // The pass drawing the map before keeps drawing until the stars pass with the one wanted is made.
    function loadMaps(size: MapSize) {
        if (mapsWanted === size) return;
        mapsWanted = size;
        milkyWayOnce(device, size).then((loaded) => {
            if (mapsWanted !== size || !loaded) return;
            milkyWay = loaded;
            mapsBound = size;
            requestRender();
        });
    }
    function texture(label: string, width: number, height: number) {
        return device.createTexture({
            label,
            size: [width, height],
            format: "rgba32float",
            usage:
                GPUTextureUsage.STORAGE_BINDING | GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.RENDER_ATTACHMENT,
        });
    }

    return {
        /** The catalog, once loaded: the bright stars of those the pass draws. */
        catalog: () => passStars?.options.catalog ?? catalog,
        /** The stars of `starSource` the pass draws, null on today's catalogs. */
        drawnStars: () => passStars,
        /** Where the pass draws the stars of `starSource`: how deep its last frame went. Null on today's catalogs. */
        depth: () => (passStars ? (starsPass?.pass.depth() ?? null) : null),
        /** Whether the faint stars are missing, once the catalog is there. */
        faintMissing: () => catalog !== null && faintStars === null,
        /** The deep stars once asked for: being fetched, there with their count, or missing. */
        deepStars: () => ({ state: deepState, count: deepStars?.count ?? 0 }),
        /** Draws `frame` into `target`; null while a pass is still being made, which calls `requestRender` when done. */
        draw(target: GPUTexture, frame: StarsFrame) {
            const { sky: s, luts, width, height } = frame;
            const grid = frame.grid ?? false;
            const lensVeil = frame.veil ?? true;
            if (!sky || sky.luts !== luts || sky.lens !== `${grid} ${lensVeil}`) {
                buildSky(luts, grid, lensVeil);
                if (!sky || sky.luts !== luts) return null;
            }
            loadMaps(frame.maps === "auto" ? mapForPixel(pixelAngle(frame.inverseViewProjection, height)) : frame.maps);
            const source = frame.starSource && STAR_TIERS ? starsOf(frame.starSource, requestRender) : "missing";
            // Until the first of them are there, nothing; where they are missing, today's catalogs.
            if (source === null) return null;
            const held = source === "missing" ? null : source;
            if (!held) loadToday();
            if (!held && frame.deepStars) loadDeep();
            const starsKey = held
                ? `${held.key} ${mapsBound}`
                : `${catalog ? "stars" : "none"} ${mapsBound} ${deepStars ? "deep" : ""}`;
            if (!starsPass || starsPass.key !== starsKey) {
                buildStars(starsKey, held);
                if (!starsPass) return null;
            }
            const discPixels = (s.moonAngularDiameter * DEG) / pixelAngle(frame.inverseViewProjection, height);
            loadMoon(frame.moonMaps === "auto" ? moonMapsForDisc(discPixels) : (frame.moonMaps ?? "512"));
            // What the pass writes, and by what: other maps or samples are drawn by the pass before until theirs is made.
            const moonTarget = `${frame.darkAdapted}`;
            const moonKey = `${moonTarget} ${moonSize} ${frame.moonSamples ?? 4}`;
            if (!moonPass || moonPass.key !== moonKey) {
                buildMoon(moonKey, moonTarget, frame);
                if (moonPass?.target !== moonTarget) return null;
            }
            if (!background || background.width !== width || background.height !== height) {
                background?.destroy();
                composed?.destroy();
                background = texture("sternwarte:starsBackground", width, height);
                composed = texture("sternwarte:starsComposed", width, height);
            }
            const display = displayPass(device, frame.format, requestRender);
            if (!composed || !display) return null;
            if (exposed?.width !== width || exposed.height !== height) {
                exposed?.destroy();
                exposed = device.createTexture({
                    label: "sternwarte:starsExposed",
                    size: [width, height],
                    format: "rgba16float",
                    usage: GPUTextureUsage.STORAGE_BINDING | GPUTextureUsage.TEXTURE_BINDING,
                });
            }

            // The air over the sky, rebuilt when the air or the observer changed.
            const theAir = frame.air ? airFor(s.heightM, s.model) : null;
            const moonShown = theAir ? liftedDirection(theAir.table, s.moonDirection) : s.moonDirection;
            const ground = frame.air ? horizonZ(s.heightM, s.model.planet.groundRadiusKm) : -1;
            // Metered by the view, `meter.ts`: the sky as the sky pass samples it, the light the Moon lends it, and the
            // veil the Sun and the Moon lay in the eye, weighted towards the view's center.
            const { forward, reach } = viewCone(frame.inverseViewProjection, frame.projectionDistance);
            const shown = (direction: Vec3) => (theAir ? liftedDirection(theAir.table, direction) : direction);
            const goal = meteredEV100({
                forward,
                reach,
                sky: frame.air ? skySamples : null,
                skyMean: frame.air && Number.isFinite(skyEV100) ? 2 ** (skyEV100 - 3) : 0,
                moonSky: frame.moon && frame.air ? moonSky(s.moonIlluminance, Math.asin(s.moonDirection[2]) / DEG) : 0,
                bodies: [
                    { direction: shown(s.sunDirection), angularDiameter: s.sunAngularDiameter, atEye: s.sunAtEye },
                    ...(frame.moon
                        ? [{ direction: moonShown, angularDiameter: s.moonAngularDiameter, atEye: s.moonAtEye }]
                        : []),
                ],
            });
            // Followed over time, each step at most a 30th of a second, so a jump after a pause eases in too.
            const now = performance.now();
            const seconds = adapted ? Math.min((now - adapted.at) / 1000, 1 / 30) : 0;
            const following = adapted ? adaptEV100(adapted.ev100, goal, seconds, ADAPTATION) : goal;
            adapted = { ev100: following, at: now };
            const adapting = frame.ev100 === null && Math.abs(following - goal) > 0.01;
            const ev100 = frame.ev100 ?? following - (frame.exposureCompensation ?? 0);

            const started = performance.now();
            const view = {
                inverseViewProjection: frame.inverseViewProjection,
                projectionDistance: frame.projectionDistance,
            };
            const { timer } = frame;
            const encoder = device.createCommandEncoder({ label: "sternwarte:stars" });
            timer?.mark(encoder, "air tables");
            sky.pass.update(
                {
                    ...view,
                    sunDirection: s.sunDirection,
                    sunAngularDiameter: s.sunAngularDiameter,
                    observerHeightM: s.heightM,
                    // The disc's edge stays smooth through the display's tone curve: twice what it shows as white.
                    sunDiscCeiling: 2 * frame.headroom * 1.2 * 2 ** ev100,
                    pixelRatio: frame.pixelRatio,
                    ev100: UNIT_EV100,
                    // The grid in an eighth of what the Moon pass exposes as white, as nachtgestirn's Moon figure draws it.
                    gridInk: (1.2 * 2 ** ev100) / 8,
                    autoExposureKeys: [],
                    autoExposureRange: [-20, 20],
                    moonDirection: s.moonDirection,
                    moonIlluminance: frame.moon ? s.moonIlluminance : 0,
                    moonAngularDiameter: frame.moon ? s.moonAngularDiameter : 0,
                },
                timer && encoder,
            );
            // The stars pass writes cd/m² for the Moon pass to expose; its cut-off, knee and spread follow the display's.
            starsPass.pass.update({
                ...view,
                skyRotation: s.skyRotation,
                years: s.years,
                ev100: UNIT_EV100,
                displayEV100: ev100,
                // A star's core as bright as the display shows, so on an HDR display the points outshine SDR white.
                knee: frame.headroom,
                horizonZ: ground,
                occluder: frame.moon ? { direction: moonShown, angularDiameter: s.moonAngularDiameter } : null,
                air: theAir && { texture: theAir.texture, horizon: theAir.table.horizon },
                seeing: frame.twinkle && theAir ? theAir.seeing : null,
                time: frame.time,
                spread: frame.glare ? (frame.spread ?? 1) : 0,
                constellations: frame.constellations,
                faintStars: passStars || frame.faintStars ? Number.POSITIVE_INFINITY : 0,
                deepStars: passStars || frame.deepStars ? Number.POSITIVE_INFINITY : 0,
                constellationWidth: 1.25 * frame.pixelRatio,
                constellationGap: 4 * frame.pixelRatio,
                starLight: frame.stars ? 1 : 0,
                milkyWay: frame.milkyWay ? 1 : 0,
                starCompensation: frame.starCompensation ?? 0,
                milkyWayCompensation: frame.milkyWayCompensation ?? 0,
            });
            const refraction = frame.air
                ? refractionTable(s.moonDirection, s.moonAngularDiameter, s.bend, s.through)
                : null;
            moonPass.pass.update({
                ...view,
                direction: s.moonDirection,
                angularDiameter: s.moonAngularDiameter,
                sunDirection: s.moonSunDirection,
                sunIlluminance: frame.moon ? SUN_ILLUMINANCE : 0,
                earthshine: frame.moon ? s.earthshine : 0,
                // As the eye sees the Moon, adapted to it, however long the night around it is exposed.
                exposureCompensation: localAdaptation(ev100, s.moonEV100 + (frame.air ? s.moonAirStops : 0)),
                orientation: s.moonOrientation,
                ev100,
                horizonZ: ground,
                albedoMap: true,
                relief: true,
                shadows: true,
                eclipse: null,
                whiteBalance: NO_WHITE_BALANCE,
                sunAngularDiameter: s.sunAngularDiameter,
                refraction,
                distanceKm: s.distanceKm - s.model.planet.groundRadiusKm * s.moonDirection[2],
            });
            timer?.mark(encoder, "sky");
            let behind = background;
            if (frame.air) {
                sky.pass.encode(encoder, background);
                if (frame.ground) {
                    groundPass ??= createGroundGridPass(device);
                    const radiusKm = s.model.planet.groundRadiusKm;
                    behind = groundPass.encode(encoder, background, {
                        inverseViewProjection: frame.inverseViewProjection,
                        projectionDistance: frame.projectionDistance,
                        heightM: s.heightM,
                        radiusKm,
                        flown: frame.ground,
                    });
                }
            } else if (grid) {
                gridPass ??= createGridPass(device);
                gridPass.encode(encoder, background, {
                    ...view,
                    pixelRatio: frame.pixelRatio,
                    sunDirection: s.sunDirection,
                    sunAngularDiameter: s.sunAngularDiameter,
                    ink: (1.2 * 2 ** ev100) / 8,
                });
            } else {
                encoder
                    .beginRenderPass({
                        colorAttachments: [{ view: background.createView(), loadOp: "clear", storeOp: "store" }],
                    })
                    .end();
            }
            timer?.mark(encoder, "stars");
            const starsCompose = timer?.writes("stars compose");
            starsPass.pass.encode(encoder, composed, {
                background: behind,
                ...(starsCompose && { timestampWrites: starsCompose }),
            });
            timer?.mark(encoder, "moon");
            const moonDisc = timer?.writes("moon disc");
            if (!exposed) return null;
            moonPass.pass.encode(encoder, exposed, {
                background: composed,
                ...(moonDisc && { timestampWrites: moonDisc }),
            });
            const skyLuminance = Number.isFinite(skyEV100) ? 2 ** (skyEV100 - 3) : 0;
            const finished = frame.over?.(encoder, exposed, { ev100, skyLuminance }) ?? { light: exposed, stops: 0 };
            // A frame drawn darker than exposed by a gain in the balance's matrix, which the display applies first.
            const balance = frame.darkAdapted ? NO_WHITE_BALANCE : (frame.whiteBalance ?? NO_WHITE_BALANCE);
            const gain = 2 ** -finished.stops;
            timer?.mark(encoder, "display");
            display.encode(encoder, finished.light, target, {
                toneMap: frame.toneMap,
                headroom: frame.headroom,
                whiteBalance: balance.map((c) => c * gain) as unknown as WhiteBalance,
            });
            device.queue.submit([encoder.finish()]);
            const passesMs = performance.now() - started;
            const depth = passStars && frame.starSource ? starsPass.pass.depth() : null;
            if (depth && frame.starSource) wantTierFor(frame.starSource, depth.camera, passStars);
            const skyKey = `${s.jd},${s.heightM},${frame.moon}`;
            if (frame.air && skyKey !== skyMeteredFor) {
                skyMeteredFor = skyKey;
                const { pass } = sky;
                pass.meteredEV100().then((value) => {
                    if (sky?.pass !== pass || Math.abs(value - skyEV100) < 0.05) return;
                    skyEV100 = value;
                    if (frame.ev100 === null) requestRender();
                });
                const asked = ++samplesAsked;
                readSkySamples(device, pass.lightBuffer, s.sunDirection).then((samples) => {
                    if (sky?.pass !== pass || asked !== samplesAsked) return;
                    skySamples = samples;
                    if (frame.ev100 === null) requestRender();
                });
            }
            return { ev100, adapting, passesMs, air: theAir?.table ?? null };
        },
    };
}

/** How many of the catalog's stars stand above the horizon at the moment, and Sirius' altitude, both on the CPU. */
export function starsAbove(catalog: StarCatalog, sky: SkyAt, air: AirTable | null) {
    let above = 0;
    let brightest = 0;
    let siriusAltitude = -90;
    for (let i = 0; i < catalog.count; i++) {
        const star = starAt(catalog, i);
        const v = stars.applyMatrix3(sky.skyRotation, equatorialToVector(star));
        const direction = air ? liftedDirection(air, v) : v;
        const altitude = Math.asin(Math.min(Math.max(direction[2], -1), 1)) / DEG;
        if (altitude > (air ? air.horizon : 0)) above++;
        if (star.magnitude < starAt(catalog, brightest).magnitude) {
            brightest = i;
            siriusAltitude = altitude;
        }
    }
    return { above, siriusAltitude };
}

/** The inverse view-projection of a camera looking along `forward` with `up` up, `tx` and `ty` the tangents of half
 *  its fields of view, as dunstkreis' sky pass takes it. */
export function inverseViewProjection(
    forward: readonly number[],
    right: readonly number[],
    up: readonly number[],
    tx: number,
    ty: number,
) {
    return new Float32Array([...right.map((c) => c * tx), 0, ...up.map((c) => c * ty), 0, 0, 0, 0, 1, ...forward, 0]);
}
