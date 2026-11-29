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
- `StarsPass`: `update(params, encoder?)` returns a boolean; `encode(encoder, target, { background, timestampWrites })`
  takes a texture or a view; `setStars` for `setCatalog`; `report()` for `depth()`; `destroy()` idempotent, every
  later call throws. `readStars`, `inspect` and `timings` are gone.
- `createMilkyWay(device, image, { luminance, stops, cells })`; `MILKY_WAY_MAPS` keyed "2k", "4k", "8k".
- `starTierFor(view, { margin, quality })`; `StarView.starCompensation` for `starLight`.
- `ConstellationLines` holds places, not catalog rows; `loadConstellations(from)` takes bytes too.
- `limitingMagnitude` is `cutoffMagnitude`, documented as the drawing's cut-off with no sky floor under it.
- `./wgsl` holds `hz` alone.

### Added

- `points`: up to 64 points of the frame's own (planets, satellites), drawn as stars are.
- `sternenheerRequirements`, `STARS_QUALITY`, `MILKY_WAY_CELLS`, the `hz` camera helpers on `.`.
- `StarsPass.memoryBytes`: the GPU bytes the pass holds.
- `encode` throws, naming the limit, where a target's deep sums pass the device's `maxStorageBufferBindingSize`.

### Removed

- The old catalogs' loaders and layouts (`loadCatalog`, `loadFaintStars`, `loadDeepStars`, `BRIGHT_STARS`, `HIPPARCOS`,
  `TYCHO` and their packers) and the Sun's constants (`SUN_ILLUMINANCE`, `SUN_MAGNITUDE`): stars come by `loadStars`,
  the one zero point is `MAGNITUDE_ZERO_ILLUMINANCE`. `brightstars.*` no longer ship.

### Fixed

- The Yale catalog's large-amplitude variables listed near a maximum (Mira at 3.04, T CrB at its outburst, 2.0): 13
  at Hipparcos' V, their usual brightness, 14 fainter than the catalog's faintest left out; 9,082 stars.
- The Yale catalog's unaltered file ships as `files` meant: `data/.gitignore` had kept it out of the tarball.
- Credits: "Gaia DR2: ESA/Gaia/DPAC" for the Milky Way's map, the IAU's charts for the constellations' lines.
