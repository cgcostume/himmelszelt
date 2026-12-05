# The landing page as a sky configurator: one configuration for every library, and a first core (2026-12-05)

For Daniel, to decide on. It works from your answer to Q-95: the core now, no exports for other engines. The centre is
what you asked for: ONE full configuration, a section per module, from which every library can initialize. Section 1
is that; the rest is short. Section 8 lists the questions.

**What I read.** `CLAUDE.md`, `FRAME.md`, `API.md`, Q-95, `tasks/compositing.md` (co-011, co-012, co-045, the M3
block), `DECISIONS.md` (entry point, presets, quality, output, budget), the hero measured whole, the head of the
gewoelk freeze plan, `hero.ts` and `sternenheer/renderer.ts` whole (moep's wiring), the public entries and the
options, params and loader types of dunstkreis, sternenheer, nachtgestirn and helldunkel, of gewoelk and rundbild the
options only. Of the compositing study only the headings.

**Marks.** [built] is in the work tree and ran under Chromium with real WebGPU today; [code] read in today's code;
[proposed] design only.

## 0. The recommendation in five lines

1. One plain JSON object, `HimmelConfig`: a `shared` section and one section per library, named after what it draws
   (`sky`, `stars`, `moon`, `clouds`, `display`, `environment`), each in that library's own option names.
2. No library knows it. Each keeps taking its own options as today; the type is composed in the umbrella from the
   libraries' exported types, and the umbrella hands the shared values in. Fourteen gaps, nearly all additive (1.5).
3. One entry point over it: `createHimmel(device)`, `update(config, frame)`, `encode(encoder, target)`, `pending`,
   `destroy()`. It takes plain directions; a small separate function makes them from moment and place by sternzeit.
4. The form is a hand-written list of fields, typed against the libraries' options; the export is the object with
   its defaults left out and the dozen lines that create from it.
5. Built today and running: sky, Sun, stars, Milky Way, Moon and finish from the public entries alone, pre-exposed
   `rgba16float` throughout, 0.09 to 0.24 ms a frame on a 1140x641 canvas.

## 1. The configuration

### 1.1 The type, in full

As built, `site/src/lib/himmel/config.ts` [built]. Every section's fields are `Pick`ed from the owning library's
types, so a renamed option fails the site's typecheck:

```ts
/**
 * A whole sky as one plain object, the umbrella's input: a shared section, and a section per library, named after what
 * it draws. A section absent or `false` is off, and its library is neither made nor fetched. A section's fields are the
 * library's own creation options and per-frame params under their own names, picked from its types, so a renamed
 * option fails the typecheck here; no library knows this type. Only what JSON holds: data is named (a catalog, a
 * map's size), never a texture, a typed array or a function.
 */
export interface HimmelConfig {
    /** The shape's version: a reader of a newer major refuses, of an older one migrates. */
    version: 1;
    /** What every library needs and none owns. */
    shared: SharedSection;
    /** dunstkreis: the air's light, the Sun's disc, the lit ground. */
    sky?: SkySection | false;
    /** sternenheer: the stars, the Milky Way, the constellations' lines. */
    stars?: StarsSection | false;
    /** nachtgestirn: the Moon's disc; with `sky` its light in the air too. */
    moon?: MoonSection | false;
    /** gewoelk: clouds. A name and a model only, until its API is frozen. Not drawn yet. */
    clouds?: CloudsSection | false;
    /** helldunkel: the finish. Always there, since a frame is finished once. */
    display: DisplaySection;
    /** rundbild over dunstkreis' cube: the sky as an environment for an engine. Not built yet. */
    environment?: EnvironmentSection | false;
}

export interface SharedSection {
    /** The moment, ISO 8601 in UTC, or "now"; and the place. The entry point never sees them: `at.ts` turns them into
     *  the plain directions it takes, by sternzeit. */
    time: string;
    place: { latitude: number; longitude: number; heightM: number };
    /** The view of the configurator's own canvas, in degrees: compass azimuth, altitude, vertical field of view, and
     *  the bend towards a fisheye, 0 to 1. An engine passes its own camera instead. */
    view: { azimuth: number; altitude: number; fovY: number; fisheye: number };
    /** The frame's exposure as an EV100, or "auto": metered by the sky, lowered as a dim scene looks, never darker
     *  than a moonless night. And stops added to either, +1 twice as bright. */
    exposure: number | "auto";
    exposureCompensation: number;
    /** The family's quality level for every section that names none of its own. */
    quality: QualityLevel;
}

type SkyOptions = "quality" | "sunDisc" | "veil" | "solarCorona" | "limbDarkening" | "supersample" | "groundLight";
export type SkySection = Pick<SkyPassOptions, SkyOptions | "moonlight" | "rebuildTolerance"> &
    Partial<Pick<SkyParams, "sunDiscCeiling">> & {
        /** `aureole`, or `true` for dunstkreis' default one. */
        aureole?: Aureole | boolean;
        /** One of dunstkreis' named airs, `AEROSOL_TYPES`, in place of a whole model; "clear" by default. */
        aerosols?: keyof typeof AEROSOL_TYPES;
    };
type StarsParamsKept =
    | ("psfPixels" | "spread" | "scintillation" | "glare" | "viewerFov" | "drawStars" | "drawMilkyWay")
    | ("starCompensation" | "milkyWayCompensation");
export type StarsSection = Pick<StarsPassOptions, "quality" | "tileSize" | "capacity" | "threshold"> &
    Partial<Pick<StarsParams, StarsParamsKept>> & {
        /** The constellations' lines, any part of `ConstellationStyle`, or off: they are fetched only when on. */
        constellations?: Partial<ConstellationStyle> | false;
        /** In place of `stars`, `loadStars`' own arguments: the catalog, and the deepest tier fetched, or "auto" by
         *  what the exposure reaches. `false` for the Milky Way alone. */
        catalog?: "tycho2" | "yale" | false;
        tier?: StarTier | "auto";
        /** In place of `milkyWay`, `loadMilkyWay`'s `size`; `false` for the stars alone. */
        milkyWay?: "2k" | "4k" | "8k" | false;
    };
export type MoonSection = Pick<MoonPassOptions, "quality" | keyof MoonQuality> &
    Partial<Pick<MoonParams, "albedoMap" | "relief" | "shadows">> & {
        /** In place of `maps`, a key of `MOON_MAPS`, or "auto": by the disc's size in pixels, `moonMapsFor`. `false`
         *  for a disc of even albedo. */
        maps?: MoonMapSize | "auto" | false;
        /** In place of `exposureCompensation`: how far the disc is drawn as an eye adapted to it sees it, 0 to 1,
         *  helldunkel's `localAdaptation`'s strength. */
        adaptation?: number;
    };
export interface CloudsSection {
    weather?: WeatherName;
    model?: "layered" | "voxel";
}
export type DisplaySection = Pick<DisplayOptions, "toneMap" | "headroom" | "dither" | "nightVision" | "whiteBalance">;
export type EnvironmentSection = Pick<SkyCubePassOptions, "samples" | "cubify" | "scaled"> & {
    /** The cube's edge in texels. */
    size?: number;
};

/** The sections a visitor adds and removes: one per library that draws, `display` aside. */
export const PARTS = ["sky", "stars", "moon", "clouds", "environment"] as const;
export type PartName = (typeof PARTS)[number];

/** What each section is when added: the libraries' own defaults, spelled out where the form shows them. */
export const PART_DEFAULTS = {
    sky: { aerosols: "clear", sunDisc: true, aureole: true, groundLight: true, limbDarkening: true, solarCorona: true },
    stars: { catalog: "tycho2", tier: "auto", milkyWay: "2k", spread: 1, starCompensation: 0, milkyWayCompensation: 0 },
    moon: { maps: "auto", albedoMap: true, relief: true, shadows: true, adaptation: 1 },
    clouds: { weather: "fair", model: "layered" },
    environment: { size: 64 },
} as const satisfies { [K in PartName]: Exclude<HimmelConfig[K], false | undefined> };

/** A section of `config` over its defaults, or null where it is off. */
export type Part<K extends PartName> = Exclude<HimmelConfig[K], false | undefined>;
export function partOf<K extends PartName>(config: HimmelConfig, name: K): Part<K> | null {
    return config[name] ? merged(PART_DEFAULTS[name] as Part<K>, config[name]) : null;
}

/** The sky a visitor meets first: the air and the Sun alone, nothing to fetch. */
export const DEFAULT_CONFIG: HimmelConfig = {
    version: 1,
    shared: {
        time: "now",
        place: { latitude: 52.4, longitude: 13.06, heightM: 40 },
        view: { azimuth: 180, altitude: 20, fovY: 70, fisheye: 0 },
        exposure: "auto",
        exposureCompensation: 0,
        quality: "medium",
    },
    sky: PART_DEFAULTS.sky,
    display: { toneMap: "neutral", headroom: 1, dither: true, nightVision: false },
};
```

### 1.2 Every section, option by option

What each section holds today, with the library's own default, and where each value is used. "Creation": a change
makes the pass anew, in the background, the old one drawing meanwhile. "Per frame": one `update`. The third column
is what the library also needs and the section does not hold, because the umbrella hands it in from `shared`, from
another library's output, or from a loader.

**`shared`**, owned by no library:

| field | default | goes to |
|---|---|---|
| `time` | `"now"` (ISO 8601, UTC) | sternzeit, through `frameAt`: every direction, size, rotation below |
| `place` | `{ latitude: 52.4, longitude: 13.06, heightM: 40 }` | sternzeit; `heightM` also the camera's `originKm` and dunstkreis' air table |
| `view` | `{ azimuth: 180, altitude: 20, fovY: 70, fisheye: 0 }` | the camera, by `skyCamera`; an engine passes its own `Camera` instead |
| `exposure` | `"auto"` | the camera's `ev100`, one for every pass (R3.1) |
| `exposureCompensation` | 0 | stops on it |
| `quality` | `"medium"` | every section's `quality` that is not set |

Plain directions in place of moment and place: the entry point takes them anyway (`HimmelFrame`, 2.1), so an
application sets them per frame and leaves `time` and `place` unused. They are not in the object, since a direction
without its moment is a frame's value, not a sky's.

**`sky`**, dunstkreis, `createSkyPass` and `SkyParams` [code]:

| field | default | when | handed in by the umbrella |
|---|---|---|---|
| `aerosols` | `"clear"` | creation (new tables) | `luts`, made by `precomputeAtmosphere` from it |
| `quality` | `shared.quality` | creation | `output: "scene"` |
| `sunDisc` | true | creation | `camera`, per frame |
| `limbDarkening`, `solarCorona` | true | creation | `sunDirection`, `sunAngularDiameter`, per frame |
| `aureole` | `true`: `{ share: 0.05, g: 0.98 }` | creation | `moonDirection`, `moonIlluminance`, `moonAngularDiameter`, per frame, from the Moon |
| `veil` | `LENS_VEIL`, 0.005 | creation | `moonVeil: false` with the Moon on |
| `supersample` | on from "medium" | creation | `pixelRatio` |
| `groundLight` | true | creation | |
| `moonlight` | on when `moon` is on | creation | |
| `rebuildTolerance` | `{ degrees: 0.01, heightRatio: 0.001 }` | creation | |
| `sunDiscCeiling` | 2 | per frame | |

Not in the section: `format`, `display`, `blueNoise`, `autoExposure` and its range (the frame's finish and exposure
are shared), `skyGrid` (a figure's), `aerialPerspective` (with the rasterized integration, later).

**`stars`**, sternenheer, `createStarsPass` and `StarsParams` [code]:

| field | default | when | handed in by the umbrella |
|---|---|---|---|
| `catalog` | `"tycho2"` | creation | `stars`, by `loadStars` |
| `tier` | `"auto"` | grows in the running pass, `setStars` | |
| `milkyWay` | `"2k"` | creation | `milkyWay`, by `loadMilkyWay` |
| `constellations` | `false`; a style: `{ names: null, opacity: 0.1, color: [0.45, 0.6, 0.85], widthPixels: 1.25, gapPixels: 4 }` | on or off at creation, the style per frame | `constellations`, by `loadConstellations` |
| `quality`, `tileSize`, `capacity`, `threshold` | `shared.quality`, the level's | creation | `output: "scene"` |
| `drawStars`, `drawMilkyWay` | true | per frame | `camera`, `skyRotation`, `years`, per frame |
| `spread` | 1 | per frame | `knee`, from `display.headroom` |
| `psfPixels` | 0.7 | per frame | `air`, dunstkreis' table and texture |
| `scintillation`, `glare`, `viewerFov` | 1, 0, 30 | per frame | `pixelRatio` |
| `starCompensation`, `milkyWayCompensation` | 0 | per frame | |

Not in the section: `magnitudeLimit` (its default, `Infinity`, is not JSON: gap 9), `seeing` and `timeS` (twinkling
needs a running clock), `horizonZ` (gap 10), `points` (the planets, when sternzeit's are wired).

**`moon`**, nachtgestirn, `createMoonPass` and `MoonParams` [code]:

| field | default | when | handed in by the umbrella |
|---|---|---|---|
| `maps` | `"auto"`: `moonMapsFor` the disc's pixels | creation | `maps`, by `loadMoonMaps(device, MOON_MAPS[size])` |
| `quality` | `shared.quality` | creation | `output: "scene"`, `onReady` |
| `samples`, `terminatorSamples`, `shadowsFrom`, `displacementFrom`, `softShadowsFrom`, `shadowMapTexels` | the level's | creation | `camera`, per frame |
| `albedoMap`, `relief`, `shadows` | true | per frame | `direction`, `angularDiameter`, `sunDirection`, `orientation`, `distanceKm`, per frame |
| `adaptation` | 1 | per frame | `exposureCompensation`, by `moonEV100` and `localAdaptation` |
| | | | `sunAngularDiameter`; `air`, dunstkreis' table and texture |

Not in the section: `earthshine` ("auto" as it is), `sunIlluminance`, `eclipse` (from sternzeit's `eclipse.lunar`, to
wire), `roughnessMap`, `earthDirection`.

**`display`**, helldunkel, `DisplayOptions` [code], all per frame, at `encode`: `toneMap` "neutral", `headroom` 1,
`dither` true on 8 bits, `nightVision` false, `whiteBalance` none (nine numbers, which JSON holds). Handed in: the
target's `format` at creation, `exposure` per frame.

**`clouds`**, gewoelk: `weather` "fair", `model` "layered". A name and a model only, on purpose (section 2.4).

**`environment`**, dunstkreis' cube pass and rundbild: `size` 64, `samples` 1, `cubify` false, `scaled` false. Named,
not built. It needs the `sky` section on, since the cube pass is made from the sky pass.

**sternzeit** has no section: it draws nothing and creates nothing. It reads `shared.time` and `shared.place`.

### 1.3 How a library initializes from it without knowing it

The rule stands: no cross-module hard dependencies, so no library imports a family-wide type. Three ways to get
"every library can initialize from the configuration":

| | how | cost |
|---|---|---|
| A | A shared `HimmelConfig` type in `reisszeug`, as the camera is, and `createX(device, config)` in every library | Every library then names every other library's section. That is the dependency the rule forbids, in types. |
| B | Each library takes its own section and a `shared` argument of a type it declares itself: `createX(device, config.x, shared)` | Seven declarations of `shared` to keep alike, and a library must know what "shared" holds for others (the stars need `headroom`, the sky does not). |
| C | Each library keeps taking exactly its own options, as today. The umbrella composes the type from the libraries' exported types and maps `shared` onto each library's own names | The mapping lives in one place, the umbrella. A library used alone is unchanged. |

I recommend C, as built. Its rule, to be precise:

- **A section is the JSON part of `XPassOptions & Partial<XParams>`**, under the library's own names: no GPU object,
  typed array or function. The umbrella writes the section's type as a `Pick` over the library's types, so the
  dependency points from the umbrella to the libraries only.
- **What is not JSON is handed in**, and there are only three kinds: what a loader made from a name in the section
  (`stars`, `milkyWay`, `constellations`, `maps`, `luts`), what the frame shares (`camera`, the directions, `air`,
  `pixelRatio`, later the `lights` buffer and the camera buffer), and what the umbrella sets itself
  (`output: "scene"`, `onReady`).
- **Creation is `createX(device, { ...creationPartOf(config.x), ...loaded })`, the frame is
  `pass.update({ ...paramsPartOf(config.x), ...sharedFor.x })`.** In `himmel.ts` that is one destructuring per
  library, which names the keys that are per-frame, and one spread [built: the stars' and the Moon's sections go
  through this way; the sky's too].

So `createX(device, config.x, shared)` as one literal call is not what I propose: the third argument would be a
second vocabulary inside each library. What I propose makes the same thing true with today's signatures: the section
is the library's own options, and the gaps below are what keeps it from being a plain spread everywhere.

### 1.4 What is per frame, in one place

| library | creation (a new pass) | per frame (`update`, or `encode` for the display) |
|---|---|---|
| dunstkreis | everything of `sky` but `sunDiscCeiling`; the tables on `aerosols` and `quality` | `sunDiscCeiling`, and all that is handed in |
| sternenheer | `quality`, `tileSize`, `capacity`, `threshold`, `catalog`, `milkyWay`, `constellations` on or off | the rest; a deeper `tier` by `setStars`, no new pass |
| nachtgestirn | `quality` and its six dials, `maps` | `albedoMap`, `relief`, `shadows`, `adaptation` |
| helldunkel | the target's `format` only | all of `display` |
| gewoelk | to be said by its freeze: `model` and quality at creation, `weather` per frame | |

### 1.5 The gaps: what today's create options miss or name differently

Each is a follow-up for its package. "Additive" breaks nothing in a frozen API.

| # | package | today [code] | wanted, so that the section spreads in | kind |
|---|---|---|---|---|
| 1 | dunstkreis | `luts` is required and made by a second call, `precomputeAtmosphere` | `luts` optional: without it the pass makes and owns its tables from `model` and `quality` | additive |
| 2 | dunstkreis | the air is a whole `AtmosphereModel`; the named airs are `AEROSOL_TYPES` plus `aerosolLayer(wavelengths, type)` by hand | an `aerosols` option, a name or an `Aerosols` object, on `precomputeAtmosphere` and with gap 1 on the pass | additive |
| 3 | dunstkreis | `aureole: Aureole \| false` | `true` for the default one | additive |
| 4 | dunstkreis | `moonVeil` without `moonlight` throws; `veil` is 0 by default in scene output and `LENS_VEIL` in display output | nothing to change: the umbrella sets both. It goes away when the veil moves to the finish (R7.2) | none |
| 5 | all three passes | creation takes options only; the first frame's params come by a first `update` | creation also takes the params (`Partial<XParams>` as initial values), so a section spreads in whole at creation | additive |
| 6 | dunstkreis, nachtgestirn | the Moon is `moonDirection`, `moonAngularDiameter` in dunstkreis and `direction`, `angularDiameter` in nachtgestirn | as it is, mapped by the umbrella. `API.md` D8 already lists it. | none, or breaking |
| 7 | dunstkreis, nachtgestirn | `sunDirection` means "from the observer to the Sun" in dunstkreis and "from the Moon's center to the Sun" in nachtgestirn | the one real hazard: the same name for two vectors that differ by up to 0.15°. A second name in nachtgestirn (`sunDirectionFromMoon`) with the old one kept | additive, deprecating |
| 8 | sternenheer | `loadStars` fetches one tier; tier 3 means three calls joined by `with` | `loadStars({ through: 3 })`, or a list | additive |
| 9 | sternenheer, nachtgestirn | `magnitudeLimit: Infinity`, and `Infinity` in `shadowsFrom`, `displacementFrom`, `softShadowsFrom` for "never" | `null` accepted for "no limit" and "never", since JSON has no `Infinity` | additive |
| 10 | sternenheer | `horizonZ` must be computed by the caller; the only function for it is nachtgestirn's internal `horizonZ()` | the stars take it from the `air` table when there is one, or the camera carries the eye's height and the pass derives it | additive |
| 11 | sternenheer | `knee` is the display's `headroom` under another name | as it is, mapped; it is a different quantity that only happens to default to the headroom | none |
| 12 | helldunkel | `createDisplayPass(device, { format })`; the options go to every `encode`, there is no `update` | creation takes `DisplayOptions` as the defaults of every `encode` | additive |
| 13 | helldunkel | the exposure policy (`ExposureEncodeOptions`: compensation, limits, adaptation) is plain data but belongs to no options type a section could pick | when the exposure pass is adopted, `shared.exposure` becomes `"auto" \| number \| ExposureEncodeOptions` | the umbrella's |
| 14 | gewoelk | `format` required, two factories, `toneMap`, `headroom`, `dither` outside a `display` group, `sunlightAt` a function among the params | all in its freeze plan (co-010): one factory, `output`, lights as one buffer. No function may remain in what a section holds | its freeze |

Nothing here blocks the core: gaps 1 to 3, 8 to 10 and 12 are each a few lines the umbrella does today in the
libraries' place. They matter for the claim "every library can initialize from its section": with 1, 2, 3, 5, 9 and
12 done, `createSkyPass(device, config.sky)`, `createMoonPass(device, { ...config.moon, maps })` and
`createDisplayPass(device, { ...config.display, format })` are literally true for a library used alone.

### 1.6 Data files, and how the configuration names them

Three sections need files. The section holds the loader's own argument, never a URL, and the packages resolve the
files next to themselves (`STAR_FILES`, `MILKY_WAY_MAPS`, `MOON_MAPS`):

| section | in the object | loader | files |
|---|---|---|---|
| `stars` | `catalog: "tycho2"`, `tier: 1` to `3` or `"auto"` | `loadStars({ tier })`, appended by `Stars.with` and `setStars` | `data/stars-1.bin.gz` 254 kB, `-2` 1.0 MB, `-3` 6.4 MB (ESA's, not in npm) |
| `stars` | `catalog: "yale"` | `loadStars({ catalog: "yale" })` | `data/yale/catalog.gz`, shipped |
| `stars` | `milkyWay: "2k"`, `"4k"`, `"8k"` | `loadMilkyWay(device, { size })` | `data/milkyway-2k.webp` 813 kB, `-4k` 4.0 MB, `-8k` 18.5 MB, and `milkyway-cells.bin` 8 kB |
| `stars` | `constellations` on | `loadConstellations()` | `data/constellations.bin` 13 kB |
| `moon` | `maps: "512"` to `"4k"`, or `"auto"` | `loadMoonMaps(device, MOON_MAPS[size])`, the size by `moonMapsFor` | `maps/moon-color-seen-<size>.webp`, `moon-height-seen-<size>.webp` |

"auto" for the stars follows the last frame's limiting magnitude (`report().counts.cutoffMagnitude`, `starTierFor`),
one tier at a time [built]. Where an application serves the files from elsewhere is not in the configuration, since
it describes a deployment and not a sky: one creation option of the umbrella, `data: { stars?, milkyWay?, moonMaps? }`
as functions from a name to a URL [proposed].

### 1.7 JSON, the link, versions, defaults left out

- **JSON:** the object as it is. No function, GPU object or typed array is in the type.
- **Defaults are left out wherever it is written down** [built]: `withDefaults(partial)` makes it whole again. A
  section that is on is named even when empty (`moon: {}`); a default section that is off is `false`.
- **The link:** `#v1=` and that same partial object as JSON, percent-encoded. The day preset is 137 characters, the
  night with Moon, stars and Milky Way 182.
- **A link holds the difference only,** so a default that improves later improves old links too (question 5).
- **Versions:** `version` is the shape's major. A renamed or removed key bumps it and adds one migration function;
  an added key does not. A reader of a newer version than it knows shows the default sky and says so.
- **Presets** are partial objects laid over the default (`PRESETS.day`, `twilight`, `night`), as `API.md` D7 asks.
  gewoelk's weathers and dunstkreis' airs fit in by name.

## 2. The entry point (co-011)

### 2.1 The surface

As built, `site/src/lib/himmel/himmel.ts` [built]:

```ts
const himmel = createHimmel(device, { format, onChange });   // makes nothing yet
himmel.update(config, frame);     // makes, fetches and lets go what the sections need; holds for every encode
himmel.encode(encoder, target);   // the frame, finished into the canvas' texture
himmel.pending;                   // something is being made, fetched or metered: onChange is called when it came
himmel.report();                  // the EV100 drawn at, the sections drawn, and what could not be given, in words
himmel.destroy();
```

`frame` is `HimmelFrame`: the camera, the Sun's direction and size, the Moon's direction, size, orientation, distance
and phase, the stars' rotation and the years since J2000. `frameAt(config, size)` in `at.ts` makes it from
`shared.time`, `place` and `view` by sternzeit, in 48 lines, and is the only code that needs sternzeit. This departs
from `FRAME.md` section 3's sketch, where `update` takes `time` and `place` itself (question 2).

`update` takes the whole configuration every time and compares each section's creation part by a key. For an editor
that is the natural shape; an application that never changes its sky pays a comparison per section (question 3).
A section that cannot be made (a missing file) is left out, named in `report().notes`, and not tried again until its
options change.

### 2.2 Ownership, order, and what is lazy

- The caller owns the device, the canvas and the target. The entry point owns the tables, the passes, the air table,
  the files it fetched and up to three layers of the frame's size, `rgba16float`, 8 bytes a pixel each: 88 MiB at
  2560x1440 with everything on, 29 MiB for the sky alone. The fused pass of co-013 needs none of them.
- The order is `FRAME.md` R5 with today's passes, each in scene output:

```
on change   dk tables and sky view (in update) | the air table for the eye's height
            sky pass      -> sky layer                              the air, the Sun's disc, the lit ground
            stars pass    -> stars layer                            stars and Milky Way, through the air
            Moon pass     -> scene = over(sky, over(moon, stars))   it composes: background and behind
            display pass  -> the canvas                             night vision, tone curve, dither
after       sky.readLights() -> the next frame's exposure, if the metered EV100 moved
```

  Without the Moon the stars pass composes over the sky itself; with the sky alone its layer goes straight to the
  finish. The entry point has no composing pass of its own yet; the clouds will need one (co-013).
- Each pass sits in a slot keyed by its creation options, made on the first `update` that asks for it. A section
  that goes off clears its slot: the pass and its tables are destroyed, nothing of it is encoded. Files stay once
  fetched, so off and on again fetches nothing.

Measured [built], Chromium headless, Vulkan on the RX 7900 XT, canvas 1140x641, 120 frames in steady state after 30,
one run each, so good to some 15 %:

| sky | sections drawn | files fetched until then | frame, GPU |
|---|---|---|---|
| default, and the day preset | sky | none | 0.085 ms |
| twilight | sky, stars | `stars-1.bin.gz` | 0.16 ms |
| night, Moon up | sky, stars, moon | and `milkyway-2k.webp`, `milkyway-cells.bin`, the Moon's 512 maps, `stars-2.bin.gz` | 0.24 ms |

Not lazy yet: the libraries' code. The page imports all four packages statically. For the landing page each
section's import becomes a dynamic one in its slot's maker; the structure allows it. M6, with sizes measured.

### 2.3 Where it lives, and how it becomes the umbrella

`site/src/lib/himmel/`: `config.ts`, `himmel.ts`, `at.ts`, then the editor's own two, `fields.ts` and `export.ts`.
The first three import nothing of the site or the DOM, and only the packages' public entries: no `internal.js`, no
path into a package's `src` [built]. Today's `renderer.ts` needs both (`createMoonPassWith`, `createStarsPassWith`,
dunstkreis' `meter.js`). That is what "no rewrite" rests on: the umbrella is these three files moved to a package
with the seven as dependencies.

### 2.4 Clouds: the seam

`clouds` is a section with a weather's name and a model's name, and the entry point answers "not drawn yet" in its
report. gewoelk is mid-freeze (gap 14), and moep's wiring of it is 250 lines of stand-in light and exposure
(`hero.ts:393-566`) that co-045 and Q-15 want gone; wiring that now would be built twice. When gewoelk's one factory
lands, clouds are one more slot: made from `model`, updated with `weather` and dunstkreis' `lights`, marched into a
layer, composed over the scene before the finish.

## 3. The form

Two ways to "a form made from the libraries' own options":

| | a schema beside each options type, in the packages | a list of fields in the site |
|---|---|---|
| where | seven packages each gain a data export | one file, `fields.ts` |
| held to the types by | a test per package | the typecheck: a field's key is `keyof` its section |
| cost | a public surface per package, under semver, for one consumer; a slider's range is an editor's choice, not the option's valid range | 29 fields in 135 lines today |
| a new option | appears by itself | appears when someone lists it |

I recommend the list [built]. A schema in the packages is machinery out of proportion, and makes the libraries serve
the editor. That a new option does not appear by itself is right for a landing page. A field is
`{ part, path, label, title, control }`, a control one of three: a range, a choice, a switch; the page builds one
`fieldset` per section that is on, in 45 lines of DOM code.

Layout [proposed; the core is unstyled on purpose]:

- The canvas takes the hero's place and width, dragged to look around, the wheel for the field of view [built].
- Under it one row: "start from" (the presets) and a button per section, pressed when on. A section added shows its
  fieldset.
- The fieldsets in a grid that wraps, sliders in the site's `.figure-slider` markup with `paintRange` [built]; choices
  and switches should become the site's own parts, the core uses plain `select`s and buttons. No shadows.
- Moment and place come from the page's rail, not from fields of the form: your rule against duplicate controls. The
  core has its own only because a dev page has no rail (question 7).
- Phone: the grid falls to one column by itself [built, `page-phone.png`]. The canvas should stick to the top there,
  so a slider's effect stays in view.
- No WebGPU: the form, the link and the code work without a GPU [built]. In the canvas' place the site's notice
  stands today; for the landing page a still picture per preset, made by CI, stands there.

## 4. The export

The box prints the object with its defaults left out and the lines that create from it [built]. For the night
preset, as the page prints it:

```js
// A sky by himmelszelt, as composed in its configurator. Plain WebGPU: one canvas, no engine.
// Open it again: http://localhost:4331/configurator/#v1=%7B%22shared%22%3A%7B%22time%22%3A%222026-11-21T21%3A00%3A00Z%22%2C%22view%22%3A%7B%22azimuth%22%3A135%2C%22altitude%22%3A35%7D%7D%2C%22moon%22%3A%7B%7D%2C%22stars%22%3A%7B%7D%7D
import { createHimmel, frameAt, withDefaults } from "@himmelszelt/himmelszelt";
import { displayCanvasConfiguration } from "@himmelszelt/helldunkel";

// The whole sky: a section per library, each in that library's own option names. What is left out is its default;
// fetched on first use: sternenheer's stars and Milky Way, nachtgestirn's maps of the Moon.
const config = withDefaults({
    version: 1,
    shared: {
        time: "2026-11-21T21:00:00Z",
        view: {
            azimuth: 135,
            altitude: 35
        }
    },
    sky: {},
    stars: {},
    moon: {}
});

const canvas = document.querySelector("canvas");
const adapter = await navigator.gpu.requestAdapter();
const device = await adapter.requestDevice();
const context = canvas.getContext("webgpu");
const configuration = displayCanvasConfiguration(device);
context.configure(configuration);

// Nothing animates: the sky asks for a frame when something it waited for has come, and so does whatever changes it.
const himmel = createHimmel(device, { format: configuration.format, onChange: () => requestAnimationFrame(draw) });
function draw() {
    himmel.update(config, frameAt(config, [canvas.width, canvas.height]));
    const encoder = device.createCommandEncoder();
    himmel.encode(encoder, context.getCurrentTexture());
    device.queue.submit([encoder.finish()]);
}
draw();
```

`@himmelszelt/himmelszelt` is a working name: today those three functions live in the site, so the printed code does
not run from npm yet. It will the day the umbrella is published, and CI should then hold it: the printed code of
every preset checked in as a snapshot, type-checked against the packages' built declarations (which catches a
renamed option without a GPU), and run once under Playwright against the entry point's own picture.

Later, by your answer to Q-95: no exports for other engines now. For the record, checked today: three.js'
WebGPU renderer takes an existing `GPUDevice`, Babylon.js can wrap a `GPUTexture`, Cesium draws with WebGL only and
could take a baked sky at most.

## 5. State of the art, briefly [from memory, not checked today]

- **Engine sky tools** (Unreal's sky atmosphere, Unity's volume overrides): "add an override", then its fields
  appear, time of day as the master control. Take exactly this: it is "add a section", with the rail's moment.
- **three.js editor, Babylon.js playground:** a scene as data plus a small runtime; state as a snippet on a server.
  Take the first (our object and the umbrella), avoid the second (static hosting only, hence the link).
- **Poly Haven:** what each choice weighs stands beside it. Take: download, memory and frame time beside each
  section's button.
- **Shader playgrounds, floating slider panels:** avoid a code editor as the input, and a panel that covers the
  picture on a phone and has neither link nor export.

## 6. Milestones, the cut for 1.0, risks

**M3, with Example 1.** Built today: the object, the entry point for four libraries, the link, the form, the export
box, a dev page. Next, in this order: (1) the hero and moep onto `createHimmel` (co-011's check, co-045); (2)
helldunkel's exposure pass and one shared camera buffer in place of `readLights` (R3.6, R3.7); (3) the Moon's night
vision in the finish (7.2); (4) the gaps of 1.5 as each package's follow-up; (5) the clouds' slot, when gewoelk's
factory exists; (6) the `environment` section; (7) a composing pass, with co-013.

**M6.** The landing page's layout with the rail, the site's own choice and switch parts, phone, still pictures,
dynamic imports per section with measured sizes, the cost beside each section, links from chapter figures into the
configurator, the umbrella package and the CI of its printed code.

**In 1.0:** the sections sky, stars, moon, clouds by weather and model, display; some six presets; the link; the
export box; the umbrella. **After:** engine exports, the baked sky's download, depth and aerial perspective over an
engine's geometry, a designer for single clouds, editing the air beyond the named ones, undo.

**Risks.**

- gewoelk changes under it: held off by the seam.
- The umbrella's mapping of `shared` onto each library is the only code that knows all of them. Every gap closed in
  1.5 makes it thinner; none closed, it stays about a third of `himmel.ts`, by my estimate.
- Printed code rots with every API change: the type check against the built declarations must exist before the
  umbrella is published.
- The landing page gets heavy: seven libraries behind the first thing a visitor loads. Dynamic imports, and a size
  budget for the default sky, at M6.
- Links outlive defaults: question 5.
- "now" under render on demand: the sky is drawn once and stands still. Right by your rule; the configurator should
  take over the hero's play button rather than tick by itself.

## 7. The first core

### 7.1 What it is

Work tree `.claude/worktrees/configurator`, branch `work/configurator`:

| file | lines | what |
|---|---|---|
| `site/src/lib/himmel/config.ts` | 205 | the type, section defaults, three presets, `withDefaults`, the link |
| `site/src/lib/himmel/himmel.ts` | 446 | the entry point |
| `site/src/lib/himmel/at.ts` | 48 | moment, place and view to a frame, by sternzeit |
| `site/src/lib/himmel/fields.ts` | 135 | the form's fields |
| `site/src/lib/himmel/export.ts` | 51 | the printed code |
| `site/src/pages/configurator/[...view].astro` | 248 | the dev page, at `/configurator/` |

The page is a folder with `[...view].astro` and not `configurator.astro`, since that is how the leitstand page keeps
itself out of the build. moep and the libraries are untouched.

Verified under the work tree's own dev server on port 4331, Chromium headless with Vulkan on the RX 7900 XT: the
default sky and the three presets drawn, the times above, the six files fetched only by the presets that need them
and none by the default, the link of the night preset opened in a fresh page restoring the same sky at the same
EV100 (-1.6), no console error or warning. `pnpm typecheck` 0 errors, `pnpm lint` clean.

Pictures, in `site/public/leitstand/configurator/` of the main tree: `day.png`, `twilight.png`, `night.png` (the
canvas), `page-default.png`, `page-night.png` (the whole page), `page-phone.png` (390 px wide). Astro's dev toolbar
shows in the page pictures.

### 7.2 What building it found

1. **The public entries suffice** for sky, Sun, stars, Milky Way, Moon and finish in pre-exposed `rgba16float`.
   moep's renderer still runs sky and stars unexposed in `rgba32float` and exposes at the Moon; this core is the
   first frame in the repository that follows R3 and R4 as written.
2. **Night vision and the Moon.** moep applies night vision in the Moon's pass, judged by the disc's own light before
   it is dimmed for the adapted eye (`createMoonPassWith`). Through the public entries night vision is the display
   pass', which sees the disc after its dimming and may take its color. R7.2 foresees it ("once it knows a frame's
   sources"). Not looked at in pictures yet. A task for helldunkel and nachtgestirn.
3. **Exposure by readback.** The core meters as moep does, by `readLights()` a frame late, without adaptation over
   time. The first frame of a metered sky is held back until its reading is there, so nothing flashes.
4. **The day looks dark with the Sun in the frame** (`day.png`, EV100 16.4): the view's meter weighs the Sun's veil,
   as in moep. It is the exposure policy's to decide, and the look you named to keep is gw Fig. 1's (co-045). Not
   touched here.
5. **A reading must be tied to the pass it came from.** While a new sky pass is made, the old one draws and is
   metered; my first version kept that reading for the new pass, and the night stood at EV100 -6.5 instead of -1.6.
   Fixed, and worth a rule in the umbrella: every derived value is keyed by the pass that made it.
6. **A fetch that arrives after its pass is gone** (a deeper tier of stars after a toggle) threw "the stars pass was
   destroyed". Fixed in the core by a flag; the same will meet every late arrival.

### 7.3 What it does not do

Clouds and the environment (named, not drawn). The veil in the finish (the lens veil is in the sky layer, as in
moep). Twinkling and anything else on a running clock. The constellations' lines are wired but have no field. HDR
output: the canvas is 8 bit. No polish: plain selects and buttons, its own moment and place fields.

## 8. Questions

Each with my recommendation. The Q-numbers are the caller's to assign.

1. **Are the sections named after what they draw, or after the libraries?** After what they draw, one to one with
   the libraries: `sky`, `stars`, `moon`, `clouds`, `display`, `environment`, as built. The object is read by people
   who do not know the German names; the export's comment names the library. The other way is
   `dunstkreis: { ... }`, exact and opaque.
2. **Do moment and place belong in `shared` while the entry point takes directions?** Yes: the object is a whole sky
   and a link reproduces it; `frameAt` turns them into the frame, and only it needs sternzeit. `FRAME.md` section
   3's sketch has `update` take `time` and `place` itself.
3. **The sections at `update`, or at creation as in `FRAME.md`'s sketch?** At `update`, compared by key: an editor
   changes them live. Creation-only is simpler to reason about and makes the editor recreate everything on a toggle.
4. **How a library initializes: C of 1.3, its own options as today and the umbrella mapping `shared`?** Yes. It
   keeps the libraries free of a family type, and the gaps of 1.5 are what makes it a plain spread.
5. **Does a link follow the defaults, or freeze the sky as it was?** Follow: it holds the difference only, and the
   version changes only for renamed keys. Freezing means the whole object in every link and old looks kept forever.
6. **Gap 7, the two meanings of `sunDirection`: a second name in nachtgestirn?** Yes, additive, the old name kept
   and marked deprecated. It is the one place where the libraries' own names, put side by side in one object's
   frame, mislead.
7. **Moment and place on the landing page: the rail's, not the form's own?** The rail's; the link sets them when
   opened.
8. **Is `view` part of the object?** Yes, in `shared`, read only by the configurator's own canvas, so a link shows
   the same picture. An application's camera replaces it.
9. **The form from a hand-written field list in the site, not a schema in the packages?** Yes, the list.
10. **Do the gaps of 1.5 become tasks now, in the freeze follow-ups, or with the umbrella at M6?** Now, the additive
    ones (1, 2, 3, 5, 8, 9, 10, 12): each is small, and each makes a library's Quick start shorter on its own.
11. **Errors of a section: reported and left out, or thrown?** Reported, for the editor, as built. For the umbrella
    as a library: throw from `update` for wrong options, report only what arrives late (a file that fails).
12. **The umbrella's name.** Open since Q-02. Working names here: `createHimmel`, `HimmelConfig`, the package
    `@himmelszelt/himmelszelt`. I did not look the name up on npm, since that would send the project's name out.
13. **Does the landing page keep its text?** Yes: the configurator takes the hero's place, the chapters' list
    follows, the story after.
