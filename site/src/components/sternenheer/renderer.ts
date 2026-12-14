import type { AirTable, AtmosphereLUTs, AtmosphereModel, Lights, SkyPass } from "@himmelszelt/dunstkreis";
import {
    airAt,
    airLift,
    airTable,
    createAirTexture,
    createSkyPass,
    discUncovered,
    LENS_VEIL,
    liftedDirection,
} from "@himmelszelt/dunstkreis";
import type { NightVisionModel, WhiteBalance } from "@himmelszelt/helldunkel";
import {
    createMeterPass,
    exposureFromEV100,
    localAdaptation,
    type MeterPass,
    NO_WHITE_BALANCE,
} from "@himmelszelt/helldunkel";
import type { MoonMaps, MoonPass } from "@himmelszelt/nachtgestirn";
import {
    earthshineIlluminance,
    loadMoonMaps,
    MOON_MAPS_WHOLE,
    moonEV100,
    moonIlluminance,
    moonOrientation,
    SUN_ILLUMINANCE,
    sunlight,
} from "@himmelszelt/nachtgestirn";
import type { ConstellationLines, MilkyWay, StarsPass } from "@himmelszelt/sternenheer";
import { loadConstellations, loadMilkyWay } from "@himmelszelt/sternenheer";
import {
    apparentSiderealTime,
    equatorialToVector,
    fromJulianDay,
    julianEphemerisDay,
    moon,
    stars,
    sun,
} from "@himmelszelt/sternzeit";
import { meterWeight, veilUnder } from "../../../../packages/dunstkreis/src/meter.js";
// The Moon's pass over layers in cd/m², with night vision before the display: behind the package's entry.
import {
    createMoonPassWith,
    horizonZ,
    liftedDirection as moonLifted,
} from "../../../../packages/nachtgestirn/src/internal.js";
import { createStarsPassWith, type StarsDebug, starAt } from "../../../../packages/sternenheer/src/internal.js";
import { displayPass } from "../display";
import { quality } from "../dunstkreis/atmosphere";
import { clampObserverHeight } from "../dunstkreis/height";
import { eyeEV100, followingEye } from "../exposure";
import { groundGridPass } from "../groundgrid";
import { ignoreAbort } from "../webgpu";
import { createGridPass } from "./grid";
import { type PassStars, STAR_TIERS, type StarSource, starsOf, wantTierFor } from "./tiers";
import {
    createTodayPass,
    type DeepStars,
    loadCatalog,
    loadDeepStars,
    loadFaintStars,
    type PackedStars,
    type StarCatalog,
} from "./today";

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
        earthshine: earthshineIlluminance(phaseAngle, distanceKm),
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
/** The Milky Way's maps by the names the figures' switches use, and their widths. */
const MAPS = { small: "2k", large: "4k", "8k": "8k" } as const;
const WIDTHS = { small: 2048, large: 4096 } as const;
const loadedMaps = new Map<MapSize, Promise<MilkyWay | null>>();
/** A map of the Milky Way, fetched once a page for every figure that asks; null where it is missing, as the 8K map is
 *  until `pnpm assets` makes it. */
export function milkyWayOnce(device: GPUDevice, size: MapSize) {
    const map = loadedMaps.get(size) ?? loadMilkyWay(device, { size: MAPS[size] }).catch(() => null);
    loadedMaps.set(size, map);
    return map;
}

/** The angle in radians a texel of a map `width` texels around spans: a finer map shows more once a pixel spans less. */
export const texelAngle = (width: number) => (2 * Math.PI) / width;

/** The map a view needs whose pixel at its center spans `pixel` radians: the 8K map, 18.5 MB, only once a pixel spans
 *  less than a texel of the 4K map, 5.3 arcminutes; the 4K map below the 2K map's 10.5. */
export function mapForPixel(pixel: number): MapSize {
    return pixel < texelAngle(WIDTHS.large) ? "8k" : pixel < texelAngle(WIDTHS.small) ? "large" : "small";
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
    /** Null to meter the frame as drawn, sky, stars, Moon and whatever goes `over` them, weighted to the middle. */
    ev100: number | null;
    /** Stops added to the metered exposure, +1 twice as bright, at once rather than followed; 0 by default. */
    exposureCompensation?: number;
    stars: boolean;
    /** The stars as `loadStars` gives them where the site serves them (tiers.ts): Tycho-2's tiers, each fetched as the
     *  view's limit nears it, or Yale's catalog whole; `faintStars` and `deepStars` then count for nothing. */
    starSource?: StarSource;
    /** Which of the tiers held are drawn, for looking at each alone: all by default. Tier 1 off leaves one faint star.
     *  Tier 4, an experiment, is fetched and drawn only where asked for. */
    starTiers?: readonly [boolean, boolean, boolean, boolean];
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
    /** The width of a star's core in device pixels, sternenheer's `psfPixels`: 0.7 by default; a camera's own. */
    psfPixels?: number;
    /** The spread's width in arcminutes of the viewer's field, sternenheer's `spreadWidth`: 8 by default, an eye's glare,
     *  so a bright star stays a point in a soft halo; 0.1, the library's, a camera's, a bright star a small disc. */
    spreadWidth?: number;
    /** A lens's veil around the Sun and the Moon, dunstkreis' default; on by default. */
    veil?: boolean;
    /** The air in front of what `over` draws, as far as this many km: the sky pass then makes dunstkreis' aerial
     *  perspective volume for the frame's camera, handed to `over` with the pass. None by default. */
    aerialReachKm?: number;
    /** Artistic offsets in stops on the stars' and the Milky Way's light, 0 by default, physical. */
    starCompensation?: number;
    milkyWayCompensation?: number;
    /** The eye at night, by one of helldunkel's models, in the Moon pass; `false` as a camera sees. */
    nightVision: NightVisionModel | false;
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
    ground?: { eastKm: number; northKm: number } | null;
    /** The white balance of the whole frame, sky, stars and Moon alike, applied once by the display pass, which finishes
     *  it: none by default, and none with `nightVision`, where the tint is the eye's shift alone. */
    whiteBalance?: WhiteBalance;
    /**
     * Something to put over the sky, the stars and the Moon before the display: clouds. It gets the frame exposed but
     * linear, and records into the frame's encoder what it composes over it, the light to show, exposed alike.
     */
    over?: (encoder: GPUCommandEncoder, exposed: GPUTexture, light: FrameLight) => GPUTexture;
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
    /** The sky pass the frame was drawn with, its aerial perspective volume with `aerialReachKm`, and its lights as last
     *  read back, null until they are. */
    sky: SkyPass;
    lights: Lights | null;
}

/**
 * The stars over dunstkreis' sky, under nachtgestirn's Moon, into a canvas' texture: the sky pass in cd/m² into a float
 * texture, the stars pass over it into a second, the Moon pass composing and exposing into a third, with the eye's
 * night vision if asked, and helldunkel's display pass finishing that into the canvas.
 * `requestRender` is called whenever something it waited for arrived.
 */
// The meter's weight over the frame, a Gaussian of the distance from the middle, half the way to a corner wide, as
// dunstkreis' meter weighs the sky around the view's center.
const MASK_SIZE = 64;
function meterMask(device: GPUDevice, aspect: number) {
    const data = new Uint8Array(MASK_SIZE * MASK_SIZE);
    const corner = Math.hypot(aspect, 1) / 2;
    for (let j = 0; j < MASK_SIZE; j++)
        for (let i = 0; i < MASK_SIZE; i++) {
            const d = Math.hypot(((i + 0.5) / MASK_SIZE - 0.5) * aspect, (j + 0.5) / MASK_SIZE - 0.5) / corner;
            data[j * MASK_SIZE + i] = Math.round(255 * Math.exp(-2 * d * d));
        }
    const texture = device.createTexture({
        label: "sternwarte:meterMask",
        size: [MASK_SIZE, MASK_SIZE],
        format: "r8unorm",
        usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST,
    });
    device.queue.writeTexture({ texture }, data, { bytesPerRow: MASK_SIZE }, [MASK_SIZE, MASK_SIZE]);
    return texture;
}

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
    const eye = followingEye();
    // The meter on the frame as drawn, its weight for the frame's aspect, and its last reading in cd/m², null until one.
    let meter: MeterPass | null = null;
    void createMeterPass(device, { source: "2d" }).then((made) => {
        meter = made;
        requestRender();
    });
    let mask: { texture: GPUTexture; aspect: number } | null = null;
    let metered: number | null = null;
    let reading = false;
    let sky: { pass: SkyPass; luts: AtmosphereLUTs; lens: string } | null = null;
    let skyBuilding: { luts: AtmosphereLUTs; lens: string } | null = null;
    // The lens a pass was made for: the grid, the veil and the aerial volume's reach.
    const lensOf = (frame: StarsFrame) => `${frame.grid ?? false} ${frame.veil ?? true} ${frame.aerialReachKm ?? 0}`;
    let gridPass: ReturnType<typeof createGridPass> | null = null;
    let starsPass: { pass: StarsPass & StarsDebug; key: string } | null = null;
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
    let composed: GPUTexture | null = null;
    let exposed: GPUTexture | null = null;
    // The sky pass' lights as last read back, the view's metered EV100 among them, and what they were read for.
    let lights: Lights | null = null;
    let lightsFor = "";
    // The air table of the observer's height, on the CPU and as the stars pass reads it, and the seeing there.
    let air: { key: string; table: AirTable; texture: GPUTexture; seeing: { speed: number } } | null = null;
    function airFor(heightM: number, model: AtmosphereModel) {
        const key = `${heightM} ${model.refractivity} ${model.planet.groundRadiusKm} ${model.planet.thicknessKm}`;
        if (air?.key === key) return air;
        air?.texture.destroy();
        const table = airTableFor(model, heightM);
        const seeing = { speed: observerSpeed(heightM, model) };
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

    // The pass is made anew for the grid, the veil and the aerial volume, keyed as `lens`.
    function buildSky(luts: AtmosphereLUTs, frame: StarsFrame) {
        const [grid, veil, reach] = [frame.grid ?? false, frame.veil ?? true, frame.aerialReachKm ?? 0];
        const lens = lensOf(frame);
        if (skyBuilding?.luts === luts && skyBuilding.lens === lens) return;
        const building = { luts, lens };
        skyBuilding = building;
        createSkyPass(device, {
            skyGrid: grid,
            luts,
            output: "scene",
            format: "rgba32float",
            moonlight: true,
            groundLight: quality.groundLight,
            // The lens' veil in the layer itself, until the frame's finish draws it.
            veil: veil ? LENS_VEIL : 0,
            // The Moon's disc is drawn as the eye sees it, darker than the night is exposed: no veil over it.
            moonVeil: false,
            ...(reach > 0 && { aerialPerspective: { maxDistanceKm: reach } }),
        }).then((pass) => {
            if (skyBuilding !== building) return pass.destroy();
            sky?.pass.destroy();
            sky = { pass, luts, lens };
            skyBuilding = null;
            lightsFor = "";
            requestRender();
        });
    }
    // Today's catalogs' faint and deep stars are part of the pass: switched, another pass.
    function buildStars(key: string, from: PassStars | null, frame: StarsFrame) {
        if (starsBuilding === key) return;
        starsBuilding = key;
        const on = frame.starTiers ?? [true, true, true];
        // In cd/m², the camera's exposure at 1, as the sky pass before it; "high" for tiles that hold the faint stars
        // crowding the Milky Way in a wide view.
        const shared = { output: "scene", format: "rgba32float", quality: "high", milkyWay } as const;
        const tiers = from?.stars.tiers.filter((tier) => on[tier - 1] ?? true);
        const made = from
            ? createStarsPassWith(
                  device,
                  { ...shared, stars: from.stars, constellations: on[0] ? from.lines : null },
                  tiers ? { tiers } : {},
              )
            : createTodayPass(device, {
                  ...shared,
                  catalog,
                  constellations,
                  faintStars: frame.faintStars ? faintStars : null,
                  deepStars: frame.deepStars ? deepStars : null,
              });
        made.then((pass) => {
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
        const { nightVision } = frame;
        if (moonBuilding === key) return;
        moonBuilding = key;
        createMoonPassWith(
            device,
            { output: "scene", maps: moonMaps, samples: frame.moonSamples ?? 4 },
            // The sky and the stars come in cd/m², and the eye's night vision judges the light before the display.
            { unexposedInputs: true, nightVision },
        ).then((pass) => {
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
        catalog: () => (passStars ? (starsPass?.pass.catalog() ?? null) : catalog),
        /** The stars of `starSource` the pass draws, null on today's catalogs. */
        drawnStars: () => passStars,
        /** The sky pass the frames are drawn by, once made: for an environment built from the same sky. */
        /** Where the pass draws the stars of `starSource`: how deep its last frame went. Null on today's catalogs. */
        depth: () => (passStars ? (starsPass?.pass.report()?.counts ?? null) : null),
        /** Whether the faint stars are missing, once the catalog is there. */
        faintMissing: () => catalog !== null && faintStars === null,
        /** The deep stars once asked for: being fetched, there with their count, or missing. */
        deepStars: () => ({ state: deepState, count: deepStars?.count ?? 0 }),
        /** Draws `frame` into `target`; null while a pass is still being made, which calls `requestRender` when done. */
        draw(target: GPUTexture, frame: StarsFrame) {
            const { sky: s, luts, width, height } = frame;
            const grid = frame.grid ?? false;
            if (!sky || sky.luts !== luts || sky.lens !== lensOf(frame)) {
                buildSky(luts, frame);
                if (!sky || sky.luts !== luts) return null;
            }
            loadMaps(frame.maps === "auto" ? mapForPixel(pixelAngle(frame.inverseViewProjection, height)) : frame.maps);
            const source = frame.starSource && STAR_TIERS ? starsOf(frame.starSource, requestRender) : "missing";
            // Until the first of them are there, nothing; where they are missing, today's catalogs.
            if (source === null) return null;
            const held = source === "missing" ? null : frame.starTiers?.[3] ? source : (source.before ?? source);
            if (!held) loadToday();
            if (!held && frame.deepStars) loadDeep();
            const tiers = frame.starTiers ?? [true, true, true];
            const starsKey = held
                ? `${held.key} ${mapsBound} ${tiers.join()}`
                : `${catalog ? "stars" : "none"} ${mapsBound} ${frame.faintStars} ${frame.deepStars && deepStars ? "deep" : ""}`;
            if (!starsPass || starsPass.key !== starsKey) {
                buildStars(starsKey, held, frame);
                if (!starsPass) return null;
            }
            const discPixels = (s.moonAngularDiameter * DEG) / pixelAngle(frame.inverseViewProjection, height);
            loadMoon(frame.moonMaps === "auto" ? moonMapsForDisc(discPixels) : (frame.moonMaps ?? "512"));
            // What the pass writes, and by what: other maps or samples are drawn by the pass before until theirs is made.
            const moonTarget = `${frame.nightVision}`;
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
                    // Drawn into too: the clouds figure's test models.
                    usage:
                        GPUTextureUsage.STORAGE_BINDING |
                        GPUTextureUsage.TEXTURE_BINDING |
                        GPUTextureUsage.RENDER_ATTACHMENT,
                });
            }

            // The air over the sky, rebuilt when the air or the observer changed.
            const theAir = frame.air ? airFor(s.heightM, s.model) : null;
            const ground = frame.air ? horizonZ(s.heightM, s.model.planet.groundRadiusKm) : -1;
            const view = {
                inverseViewProjection: frame.inverseViewProjection,
                projectionDistance: frame.projectionDistance,
            };
            const camera = {
                ...view,
                size: [width, height],
                originKm: [0, 0, s.heightM / 1000],
                ev100: UNIT_EV100,
            } as const;
            // Metered on the frame as drawn, read back after it; until a reading, by the sky pass' view meter, or
            // without the air by the veils the Sun and the Moon lay in the eye.
            let light = metered ?? (lights ? 2 ** (lights.meteredEV100 - 3) : null);
            if (light === null && !frame.air) {
                const weight = meterWeight(camera);
                light = s.sunAtEye * veilUnder(weight, s.sunDirection, s.sunAngularDiameter);
                if (frame.moon) light += s.moonAtEye * veilUnder(weight, s.moonDirection, s.moonAngularDiameter);
            }
            const followed = eye(light === null ? null : eyeEV100(light));
            const adapting = frame.ev100 === null && (followed?.adapting ?? false);
            const ev100 = frame.ev100 ?? (followed?.ev100 ?? eyeEV100(0)) - (frame.exposureCompensation ?? 0);

            const started = performance.now();
            const { timer } = frame;
            const encoder = device.createCommandEncoder({ label: "sternwarte:stars" });
            timer?.mark(encoder, "air tables");
            sky.pass.update({
                camera,
                sunDirection: s.sunDirection,
                sunAngularDiameter: s.sunAngularDiameter,
                // The disc's edge stays smooth through the display's tone curve: twice what it shows as white.
                sunDiscCeiling: 2 * frame.headroom * 1.2 * 2 ** ev100,
                pixelRatio: frame.pixelRatio,
                // The grid in an eighth of what the Moon pass exposes as white, as nachtgestirn's Moon figure draws it.
                skyGridInk: (1.2 * 2 ** ev100) / 8,
                moonDirection: s.moonDirection,
                moonIlluminance: frame.moon ? s.moonIlluminance : 0,
                moonAngularDiameter: frame.moon ? s.moonAngularDiameter : 0,
            });
            // The stars pass writes cd/m² for the Moon pass to expose; its cut-off, knee and spread follow the display's.
            starsPass.pass.update({
                camera,
                skyRotation: s.skyRotation,
                years: s.years,
                displayEV100: ev100,
                // A star's core as bright as the display shows, so on an HDR display the points outshine SDR white.
                knee: frame.headroom,
                horizonZ: ground,
                air: theAir && { texture: theAir.texture, table: theAir.table },
                seeing: frame.twinkle && theAir ? theAir.seeing : null,
                timeS: frame.time,
                spread: frame.glare ? (frame.spread ?? 1) : 0,
                psfPixels: frame.psfPixels ?? 0.7,
                spreadWidth: frame.spreadWidth ?? 8,
                constellations: frame.constellations?.length === 0 ? false : { names: frame.constellations },
                pixelRatio: frame.pixelRatio,
                drawStars: frame.stars,
                drawMilkyWay: frame.milkyWay,
                starCompensation: frame.starCompensation ?? 0,
                milkyWayCompensation: frame.milkyWayCompensation ?? 0,
            });
            moonPass.pass.update({
                camera: { ...camera, ev100 },
                // Switched off, the Moon stands underfoot, where its dark disc hides no star.
                direction: frame.moon ? s.moonDirection : [0, 0, -1],
                angularDiameter: s.moonAngularDiameter,
                sunDirectionFromMoon: s.moonSunDirection,
                sunIlluminance: frame.moon ? sunlight() : [0, 0, 0],
                earthshine: frame.moon ? s.earthshine : [0, 0, 0],
                // As the eye sees the Moon, adapted to it, however long the night around it is exposed.
                exposureCompensation: localAdaptation(ev100, s.moonEV100 + (frame.air ? s.moonAirStops : 0)),
                orientation: s.moonOrientation,
                // The air table bends and dims each ray of the disc, and its horizon hides it.
                air: theAir && { texture: theAir.texture, table: theAir.table },
                albedoMap: true,
                relief: true,
                shadows: true,
                eclipse: null,
                sunAngularDiameter: s.sunAngularDiameter,
                distanceKm: s.distanceKm - s.model.planet.groundRadiusKm * s.moonDirection[2],
            });
            timer?.mark(encoder, "sky");
            let behind = background;
            if (frame.air) {
                sky.pass.encode(encoder, background);
                const ground = frame.ground ? groundGridPass(device, "rgba32float", requestRender) : null;
                if (ground && frame.ground) {
                    ground.update({ camera, planetRadiusKm: s.model.planet.groundRadiusKm, flown: frame.ground });
                    behind = ground.textureLike(background);
                    ground.encode(encoder, background, behind);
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
                // No sky: no light, and nothing hidden.
                encoder
                    .beginRenderPass({
                        colorAttachments: [
                            {
                                view: background.createView(),
                                loadOp: "clear",
                                storeOp: "store",
                                clearValue: [0, 0, 0, 1],
                            },
                        ],
                    })
                    .end();
            }
            timer?.mark(encoder, "stars");
            const starsCompose = timer?.writes("stars compose");
            // The stars alone: the Moon pass lays the sky over them and hides those behind its disc.
            starsPass.pass.encode(encoder, composed, starsCompose ? { timestampWrites: starsCompose } : {});
            timer?.mark(encoder, "moon");
            const moonDisc = timer?.writes("moon disc");
            if (!exposed) return null;
            moonPass.pass.encode(encoder, exposed, {
                background: behind,
                behind: composed,
                ...(moonDisc && { timestampWrites: moonDisc }),
            });
            const finished = frame.over?.(encoder, exposed, { ev100, sky: sky.pass, lights }) ?? exposed;
            // The frame metered as shown, in cd/m², for the next frames.
            const meterNow = frame.ev100 === null && !reading ? meter : null;
            if (meterNow) {
                if (mask?.aspect !== Math.round((width / height) * 100) / 100) {
                    mask?.texture.destroy();
                    const aspect = Math.round((width / height) * 100) / 100;
                    mask = { texture: meterMask(device, aspect), aspect };
                }
                const exposure = exposureFromEV100(ev100);
                meterNow.encode(encoder, finished, { mask: mask.texture, maxSize: 256, exposure, lowLight: false });
            }
            timer?.mark(encoder, "display");
            display.encode(encoder, finished, target, {
                toneMap: frame.toneMap,
                headroom: frame.headroom,
                whiteBalance: frame.nightVision ? NO_WHITE_BALANCE : (frame.whiteBalance ?? NO_WHITE_BALANCE),
            });
            device.queue.submit([encoder.finish()]);
            if (meterNow) {
                reading = true;
                meterNow.readLuminance({ exposure: exposureFromEV100(ev100) }).then((read) => {
                    reading = false;
                    const moved = metered === null || Math.abs(Math.log2((read + 1e-9) / (metered + 1e-9))) > 0.01;
                    metered = read;
                    if (moved) requestRender();
                });
            }
            const passesMs = performance.now() - started;
            const depth = passStars && frame.starSource ? (starsPass.pass.report()?.counts ?? null) : null;
            if (depth && frame.starSource)
                wantTierFor(frame.starSource, depth.cutoffMagnitude, passStars, frame.starTiers?.[3] ? 4 : 3);
            // The lights, read back whenever the sky or the view changed: the meter's reading for the next frames.
            const lightsKey = `${s.jd},${s.heightM},${frame.moon},${frame.projectionDistance},${frame.inverseViewProjection}`;
            if (frame.air && lightsKey !== lightsFor) {
                lightsFor = lightsKey;
                const { pass } = sky;
                pass.readLights().then((read) => {
                    if (sky?.pass !== pass) return;
                    const moved = !lights || Math.abs(read.meteredEV100 - lights.meteredEV100) > 0.01;
                    lights = read;
                    if (moved && frame.ev100 === null) requestRender();
                }, ignoreAbort);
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
