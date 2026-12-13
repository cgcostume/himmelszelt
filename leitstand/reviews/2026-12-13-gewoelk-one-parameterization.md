# One parameterization for both cloud models: density, coverage, rain (study, 2026-12-13)

Study by an agent after Q-149 (B), no code changed. Read at main 0ce6e80.

## Findings
1. **Coverage is a threshold, not a share of the ground.** Each model thresholds its noise its own way; the layered `coverage` dial multiplies the threshold, so halving `fair` (0.36 to 0.18) leaves about 1 % of the ground covered, not half of 23 %.
2. **Voxel and layered low/middle layers share one noise** (`gwFbm`, 5 octaves; stretched by `tanh(4.8x)` and `2.4x`), so the measured voxel table `COVERED` (params.ts) gives both curves. Between 0.25 and 0.75 equal coverage covers about equal area.
3. **Towers and fronts use coverage for other things:** towers the share of cells holding one (about 0.43 times the area), the front its shield's density (`0.4 + 0.6c`).
4. **Density is almost unified:** both take `extinction` in 1/km, the high sheet an `opticalDepth`. Only the layered pass has a `density` dial; the voxel model's only density knob is `size`, which divides extinction.
5. **Rain is one number in one place:** `DeepLayer.rain` (mm/h) under the deep layer's dense columns (`smoothstep(0.35, 0.65)` of column value: about 2 to 4 km of column). towers 4, showers 6, storms 20, fronts 4, congestus 0. Low and middle layers never rain; the density dial ignores rain.
6. Physical units exist for all three: area fraction, extinction in 1/km (1.5 LWC / r_e), mm/h (Marshall and Palmer, already in `rainExtinction`).

## Shared in meaning, not in name or effect
V voxel, L layered, H high sheet.

| Concept | V | L | H |
|---|---|---|---|
| Coverage | threshold on tanh-stretched fbm | threshold on 2.4x fbm; towers: share of cells; front: shield density; `SkyDials.coverage` multiplies | smoothstep, `edge` |
| Density | `extinction` 32 / `size` | `extinction` 40 / 50 / 25 to 30 / 10, `density` dial | `opticalDepth` |
| Steepness | `sharpness`, `pow(x, 1-s)` | `pow(x, 1-0.8s)` | none |
| Small structure | `detail` = erosion, `billows` = heap | `detail` = heap | `billows` = eat in |
| Heights, sizes | `baseKm`, `heightKm` x `towerScale`, `cellKm`, `extentKm`, `size`, `noiseScaleKm` | `baseKm`, `depthKm`, `sizeKm`, `tileKm` | `altitudeKm`, `patchKm`, `tileKm` |
| Kinds | `CLOUDSCAPE_TYPES` | `CLOUD_TYPES.low/deep/middle` | `CLOUD_TYPES.high` |
| Wind, evolution, seed | in the cloudscape, plus `highWind`, `highEvolution`, `highSeed`, `deepSeed` | top level, one each, `shear` | from either |
| Base darkness | `multiScatter` 0.7, `albedo`, `forwardG`, `backwardG` | `march.multiScatter` 0.6, constants | `relief`, `forwardG` |
| Clearing | in the cloudscape | top level | `reachKm`, plus `cloudQuality.reach` |
| Horizon fade | `horizonFadeKm` 60 | `march.fadeKm` 90 | the pass' |

Today's coverage as area (derived from `COVERED`): voxel humilis 0.32 is 16 %, layered fair 0.36 is 23 %; mediocris and heaps 33 %; decks 99 to 100 %; the voxel weathers' "few low clouds" (0.10 to 0.15) under 1 %; towers about 13 %, showers 19 %, storms 11 %. The high sheet must be measured.

## Proposal
- **Three dials, the same in both passes, multipliers with default 1:** `coverage` (each kind's area fraction), `density` (every `extinction` and the sheet's `opticalDepth`), `rain` (every kind's mm/h).
- **Coverage as area fraction of the ground**, not as the sky seen from the ground: the latter depends on height, depth, aspect, clearing and observer height and cannot be inverted per kind; area is local, so the mask after 1.0 (B-011) multiplies it point by point. Each model gets an inverse table area to threshold (voxel `COVERED`, layered derived then measured, towers area / 0.435, high sheet measured). One `coverageAt(x)` per model = kind's area x dial x clearing(x) x mask(x): the mask hook, and the clearing's three parameters go with the mask.
- **One name, one meaning:** `coverage`, `extinction` (no division by `size`), `rain` (mm/h, on every kind), `softness` as is (the sheet's renamed `rim`), one `sharpness` exponent, `billows` for heap (layered `detail`), `erosion` (voxel `detail`), `depthKm`, `sizeKm`, `tileKm`. Top level, one each: `wind`, `highWind`, `evolution`, `seed`, `clearing`, `fadeKm`, `multiScatter`.
- **Vanish (knobs on knobs):** `cloudscape.size` (designer convenience only), the cloudscape's own wind/evolution/seed and offsets, `highEvolution`, `highSeed`, `deep`, `deepSeed`, `deepSinceS` (Q-149), the duplicate clearings and fades and `multiScatter`s, `forwardG`/`backwardG` as constants, the front's coverage-as-density.
- **Rain under voxel clouds:** a column-depth map baked with the volume, `gwLayerRain`/`gwLayerWet` ported to read it. Where it rains: one rule for both models, `smoothstep(2.5 km, 5 km)` of column depth (fact check: warm rain from about 2 to 3 km of depth). The rainbow's drop size from the rain rate (gw-048), its table off the frame (gw-072).

## Look changes
1. The coverage dial: fair at 0.5 shows about 11 % instead of about 1 % (intended).
2. The voxel model gains the density dial; its kinds take the layered extinctions: bases a little darker.
3. Voxel weathers mackerel, cirrus, altocumulus keep nothing low or get `few`'s 3 %.
4. frontAhead: gaps in its shield instead of even thinning, unless kept through density.
5. Rain areas shift a little; voxel congestus and `towering` start to rain.

## Migration order
1. Measure the area tables (layered, towers, high sheet) by GPU readback. No API change.
2. `SkyDials` in the voxel pass's update.
3. Coverage to area fraction, presets converted; nothing changes at dial 1.
4. `coverageAt(x)` per model (the mask hook), front coverage as shield share.
5. `rain` on every layer, the column-depth rule, the rainbow table by rate.
6. Voxel rain.
7. Renames, top-level moves, `size` removed: breaking, with gw-003 and gw-024/025.

Steps 1 to 3 are safe now; 4 to 6 wait for the shaded-air and tower-shade trees; 2 and 7 collide textually with onesky's `update()` edits; the GLB tree's `params.wgsl` edits collide with any `GwParams` layout change.
