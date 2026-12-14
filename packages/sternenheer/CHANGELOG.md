# Changelog

## Unreleased

The API frozen for 1.0: one stars pass under the family's frame contract. Breaking against 0.1.0.

### Changed (breaking)

- `createStarsPass(device, options?)`: every option optional. `output: "display" | "scene"`, `format` by output, one
  `display` group (`toneMap`, `headroom`, `dither`, `nightVision`, `whiteBalance`), `camera` a shared `GPUBuffer`,
  `stars` for the catalogs, `quality: "low" | "medium" | "high" | "ultra"` (default "medium"), `threshold`.
  `background` and `debug` are gone from the options.
- `StarsParams`: `camera` in place of `inverseViewProjection`, `projectionDistance` and `ev100`; `timeS`; `seeing` a
  `Seeing`; `drawStars` and `drawMilkyWay` for the multipliers, in stops; `constellations: ConstellationStyle | false`;
  `pixelRatio`; `points`; `magnitudeLimit` Infinity by default. `occluder`, `faintStars`, `deepStars`, `threshold` and
  `maxRadius` are gone.
- `StarsParams.observerHeightM`: the horizon from the eye's height, nachtgestirn's `horizonZ` formula, where
  `horizonZ`, now `null` by default, is not set; neither gives -1 as before. `magnitudeLimit` and `spreadKnee` take
  `null` for Infinity, as JSON writes it.
- `StarsPass`: `update(params, encoder?)` returns a boolean; `encode(encoder, target, { background, timestampWrites })`
  takes a texture or a view; `setStars` for `setCatalog`; `report()` for `depth()`; `destroy()` idempotent, every
  later call throws. `readStars`, `inspect` and `timings` are gone.
- `createMilkyWay(device, image, { luminance, stops, cells })`; `MILKY_WAY_MAPS` keyed "2k", "4k", "8k", a URL each.
- The Milky Way's maps and `milkyway-cells.bin` no longer ship: NASA's maps are made from Gaia DR2 and the cells hold
  sums of ESA's stars, so they come as the star tiers do, by `npx @himmelszelt/sternenheer data milkyway`, with
  `milkyway-LICENSE.txt`. Out of the box the package draws the Yale catalog's stars and no Milky Way.
- `loadMilkyWay(device, { size, from, cells, luminance, stops })`, the shape of `loadStars`: the package's map of
  `size` with its cells, or one in place of it, `from`; a missing file throws as `loadStars` does. `MilkyWayFiles` is
  gone.
- `StarsParams.air` is `{ texture, table }`, dunstkreis' air texture and its `AirTable`, the object nachtgestirn takes,
  in place of `{ texture, horizon }`; `AirTable` is exported as a type.
- `starTierFor(view, { margin, quality })`; `StarView.starCompensation` for `starLight`.
- `ConstellationLines` holds places, not catalog rows; `loadConstellations(from)` takes bytes too.
- `limitingMagnitude` is `cutoffMagnitude`, documented as the drawing's cut-off with no sky floor under it.
- `./wgsl` holds `hz` alone.

### Added

- `points`: up to 64 points of the frame's own (planets, satellites), drawn as stars are.
- `sternenheerRequirements`, `STARS_QUALITY`, `MILKY_WAY_CELLS`, the `hz` camera helpers on `.`.
- `StarsPass.memoryBytes`: the GPU bytes the pass holds.
- `spreadKnee`: the spread light's logarithmic curve as a named look, the exposed luminance in display white it rises
  towards, in either output. Infinity by default, linear; 0.25 brings back the look of before.
- `spreadWidth`: the spread's width in arcminutes of the viewer's field, 0.1 by default as before; some arcminutes for
  an eye's glare, where a bright star stays a point in a soft halo rather than a disc.
- `encode` throws, naming the limit, where a target's deep sums pass the device's `maxStorageBufferBindingSize`.
- `loadConstellations` takes a response too, and a gzipped file, as `loadStars` does, and names a missing file.

### Removed

- The old catalogs' loaders and layouts (`loadCatalog`, `loadFaintStars`, `loadDeepStars`, `BRIGHT_STARS`, `HIPPARCOS`,
  `TYCHO` and their packers) and the Sun's constants (`SUN_ILLUMINANCE`, `SUN_MAGNITUDE`): stars come by `loadStars`,
  the one zero point is `MAGNITUDE_ZERO_ILLUMINANCE`. `brightstars.*` no longer ship.

### Fixed

- The brightest stars' square white centers: the innermost share of a star's spread light is drawn per star, round.
- Display output with night vision judged the deep stars' light twice; once now, so their faint field is darker there.
- The Milky Way's ledger. NASA's map holds Gaia's stars from G 11.5 on and none of Tycho-2's; the cells had counted
  it as holding Tycho-2's from about 8 to 11.5, so the tiers took their light out of a map that never had it. The
  sky's starlight is now 100 S10 with any tiers, was 75; no cell goes black, were half with tiers 1 to 3;
  `milkyway-cells.bin` is version 2, and an older file is refused. `MILKY_WAY_LUMINANCE` keeps its value; its doc no
  longer names Masana's zenith starlight, which is under the air, as what the map was matched to.
- The spread light keeps a bright star's light. A logarithmic curve held it towards a quarter of display white in
  every frame, scene output too, so a frame's star light depended on the exposure: 39 % of the sky's star light past
  the threshold left the frame at EV100 -9, 19 % at -6.5, 2 % at -2, 94 % in Orion's belt at 10° and -9. It is linear
  now, within 0.13 % at any exposure; `spreadKnee` keeps the curve as a look. The spread grid's half floats held 6e4
  times display white, which clipped Sirius in narrow views at long exposures: each level stores its own scale now, a
  point of light up to 6.7e7 times display white.
- A star's light off the axis of a wide view. Its luminance was set from the pixels a radian spans across the line
  to the view's center, squared, where a rectilinear view stretches along that line by one over the cosine more: a
  star 40° off the axis showed 77 % of its light, one in the corner of an 85° view 47 %, a whole sky drawn as a
  cube's faces 83 %. It is set from the pixels a steradian spans now, in any projection, so the pixels' luminance
  times their solid angles adds up to the star's lux within half a percent. Views of 30° and less move by a few
  percent, wide ones brighten towards their edges.
- The Yale catalog's large-amplitude variables listed near a maximum (Mira at 3.04, T CrB at its outburst, 2.0): 13
  at Hipparcos' V, their usual brightness, 14 fainter than the catalog's faintest left out; 9,082 stars.
- The Yale catalog's unaltered file ships as `files` meant: `data/.gitignore` had kept it out of the tarball. Packing
  without it fails.
- Credits: "Gaia DR2: ESA/Gaia/DPAC" for the Milky Way's map, the IAU's charts for the constellations' lines.
- `STAR_FILES` typed as URLs, was `any` in the declarations.
- `loadMilkyWay` closes the decoded bitmap after its upload.
- `encode` keeps its bind groups: a frame like one of the last 64 makes none, half the CPU's time per frame.
- `scripts/catalog.mjs` and the CLI's `data catalog` no longer ship: they made the old catalogs from a file that left.
