# gewoelk: one light for all clouds, attempt C

2026-12-13. Work tree `.claude/worktrees/agent-a618dbf19a17e5224`, branch `worktree-agent-a618dbf19a17e5224`, nothing
committed. Pictures and logs in `/tmp/claude-1000/s/654950109509/scratchpad/onelight/C/`.

## Architecture, and why

The three marches stay: voxels, the deep layer's map march, the high sheet's read. What is new is that none of them
lights a cloud itself any more.

1. **One function lights every cloud.** `cloudlight.wgsl` has `gwCloudLight(phases, multiScatter, GwLit)`. A source
   only gathers what stands between a point and its lights (`GwLit`: optical depth to the sun, how open the point is
   to the sky and to the ground, the sunlight there) and hands it over. Phase lobes, octaves of scattering, the
   diffused floor, the ambient term and the albedo are the cloudscape's parameters for all three.
2. **Each source shades the others.** A voxel point adds the deep layer's cloud on its way to the sun
   (`gwLayerSunward`) and is closed to the sky by the deep layer's column over it (`gwLayerOpen`). A deep point adds
   the voxels' cloud from their light grid (`gwCloudscapeSunward`) and their ambient grid (`gwCloudscapeOpen`).
3. **Composite by depth, not by order.** The deep march writes three moments of its opacity along the ray (sum,
   distance, distance squared). The voxel march reads them as a slab of opacity, dims what it has behind that slab,
   and reports how much of the deep light its own clouds in front leave. Compose adds the two. No "which is in
   front" decision per pixel is left, so nothing can flip.
4. **Same air.** Beside a cloudscape the deep layer fades through the same aerial perspective and the same shade
   under the deck as the voxels. The veil of shaded air is taken up to a ray's first cloud only.

Why not one march: it was the prototype's route and costs the voxel march its distance field stepping wherever a
tower stands. Separate marches keep the cheap case cheap (no deep layer: no cost at all), and the moments make the
composite exact enough that no seam shows in any of the nine cases.

## What changed per source

- **Voxel cloudscape** (`clouds.comp.wgsl`): own octave code replaced by `gwCloudLight`. Deep layer's shade and
  openness asked every 0.25 km or 4% of the distance along a ray, not every step. Ordering by mean distance,
  `gwDeepOutside` and `gwDeepPassed` removed.
- **Deep layer** (`layers.comp.wgsl`): its own phase constants and the fixed `0.1 * horizonLuminance` ambient are
  gone. Openness comes from its map: a column's optical depth over and under the point, and the slope of the top. A
  flank sees half the sky past its own cloud (Q-143). The ground under a layer is in its shadow, so a tower's base
  gets less ground light. New `spread` texture for the third moment.
- **High sheet** (`highsheet.comp.wgsl`): lit in four pieces through its depth by `gwCloudLight`, with the same
  phases, `multiScatter` and ambient. Its own air fade is kept.
- **Compose**: adds deep light times the share the voxels leave. `GW_ORDER_APART` and the mean distance test removed.

Shared files: `cloudlight.wgsl` (the light), `layershape.wgsl` (the deep layer's shade and openness from its map,
for both marches), `between.wgsl` (the voxels' shade and openness for the deep march), `gwVeiled` moved to `ray.wgsl`.

The LIGHT toggles now act on all three alike: sun off leaves ambient only on every cloud, ambient off leaves no
sky or ground light on the tower either, multiple off drops to single scattering for all (one `multiScatter`).

## Default scale and the flight option

`cloudQuality` has a fourth dial, `view`: `"ground"` (default) or `"flight"`. It returns `steps` for the
cloudscape's parameters. Ground: first step 24 m, growth 2% of the distance. Flight: the parameters' defaults, 15 m
and 1%. The deep layer's steps follow the cloudscape's (4 and 3 times), so one dial sets both marches. The library's
parameter defaults are unchanged, so nothing changes for a caller who does not use the dial. The chapter's figures
use ground below 600 m of observer height and flight above. Cloud sizes are not touched.

## Costs

Dawn, 1920 x 1080, sampling medium, median of 30 frames each, base and new build interleaved in one process, ms on the
GPU for all cloud passes of a frame. Base is the tree's state before this work.

| Case | Base | New, flight | New, ground |
|---|---|---|---|
| Hero scattered (gw Fig. 1) | 1.10 | 1.12 | 0.77 |
| Hero scattered with towers | 2.19 | 2.63 | 1.80 |
| Hero front ahead | 1.44 | 1.69 | 1.28 |
| Hero under the front | 2.71 | 3.11 | 2.52 |
| Scene beside (gw Fig. 15) | 0.91 | 1.13 | 0.70 |
| Scene merging | 0.90 | 1.06 | 0.69 |
| Scene field | 0.97 | 1.27 | 0.81 |
| Scene sheet | 1.19 | 1.51 | 1.02 |
| Scene shadows | 0.93 | 1.07 | 0.70 |

At equal steps the one light costs nothing without a deep layer and 15 to 30% with one, most of it the voxel
march asking the deep layer for its shade (nine map reads each time). With the ground view the frame is 7 to 30%
cheaper than the base. Logs: `bench6-flight.log`, `bench6-ground.log`. Base differs by a few percent between runs.

## Pictures

All in `/tmp/claude-1000/s/654950109509/scratchpad/onelight/C/shots/`. Single pictures are
`before-<moment>-<case>.png` and `after-<moment>-<case>.png`, moments `day`, `low`, `twilight`, `moon`, cases `apart`,
`beside`, `shadow`, `merging`, `front`, `behind`, `field`, `sheet`, `shadows`. Contact sheets, before on top:

- Day: `sheet-day-a.png` (apart, beside, shadow, merging, front), `sheet-day-b.png` (behind, field, sheet, shadows)
- Low sun: `sheet-low-a.png`, `sheet-low-b.png`
- Twilight: `sheet-twilight-a.png`, `sheet-twilight-b.png`
- Moonlit night: `sheet-moon-a.png`, `sheet-moon-b.png`
- Hero: `sheet-hero.png` (scattered, front ahead, under the front), `after-moon-hero-start.png`
- LIGHT toggles, after only: `sheet-toggles.png` (sun off, multiple off, ambient off, each for beside and field)

What they show:

- Tower under the Moon: lit like the puffs beside it. Before it was near black.
- Day: puff and tower have the same white. Ambient only, blue to red ratio 1.66 to 1.72 on the puff, 1.67 to 1.81
  on the tower, same brightness.
- Flank and shaded side of the tower: blue grey from the sky. Before brown to black.
- Puff in the tower's shadow: shaded now. Before fully lit.
- Merging, front, behind: no rim, no hole, the nearer cloud hides the farther one.
- Field at low sun: the tower's lower part is dark up to the height of the puffs. This is a cast shadow, of the
  large puff between the tower and the Sun, which stands 7 degrees high. The puff in the "shadow" case is shaded
  the same way. It is not the prototype's band: at 61 degrees it is gone (`after-day-field.png`).

## Tests

- `pnpm test` passes. The kept API surface was updated for the additions (`CloudView`, `view`, `steps`, `spread`,
  `LayerSurroundings`, `beside`, `readTwice`).
- `pnpm test:gpu`: all that ran pass. The 33 reference comparisons are skipped: this work tree has the manifest, not the pictures. No
  reference was reblessed. Expect the references with a deep layer, a high sheet or `cloudQuality`'s default steps
  to differ when they run: that is the intended change of look.
- Tests adapted to the new code, not to new looks: the fragment lists, the lines `throughover` and `direct` patch
  into the march, and one assertion in `layerpass` (ground rows now carry the shaded air's share in the depth).
- Typecheck: gewoelk clean. The site's check reports the same errors as before, from packages not built here.

## Still wrong

1. **Under a front the frame is 4 to 5 stops darker** (`sheet-hero.png`, right). The old picture was grey because
   of the fixed ambient and a fade into 30% of the clear horizon's light. Now the light is what comes through the
   front and the deck under it, 1 to 3% by the two stream estimate, and the fixed EV 14 shows that as near black.
   The model is consistent, the front's optical depth is too high for it. Needs a decision: thinner front, or
   metered exposure in that weather.
2. A lighter streak in the puff's shade (`after-low-shadow.png`): the deep layer's shade is taken from nine
   columns along the way to the Sun, without jitter. Jitter gave dots, fewer columns gave a lit sliver.
3. The high sheet casts no shadow on the clouds below it, and keeps its own air fade.
4. The voxel puffs' ground light does not know a puff's own shadow, only the deck's mean and a deep layer overhead.
5. The deep layer is still marched at half the frame: a tower is softer than a puff beside it.
6. The debug views "order" and "sun" of gw Fig. 15 show the old composite's terms and should go or be rewritten.
7. Fine dots in the shaded air under a tower (`after-day-field.png`), from the march's jitter. Seen before too.

## Next

- Decide on item 1.
- A coarse shadow map of the deep layer by sun direction (a few slices, like the voxels' light grid) would replace
  the nine reads, remove the streak and most of the 15 to 30%.
- Let the sheet shade the lower clouds by one read of its map along the sun.
- Run the reference comparisons where the pictures are, and rebless after a look.

## Fixes 2026-12-13

After the owner's flight through the prototype. Pictures in `/tmp/claude-1000/s/654950109509/scratchpad/fixC/shots/`,
the owner's reproductions beside them in `/tmp/claude-1000/s/654950109509/scratchpad/fixC/` (`C-11-merging-*.png`,
`C-15-merging-*.png`, `set-sheet.png`).

### The dark seam where a puff meets a tower

Cause, found by switching each cross term off in turn: not the composite's moments, but the tower lit as if inside the
puff. The tower's soft flank stands in the puff, and the deep march read the voxels' light grid and ambient grid there:
the grid's sum at the point itself, its own voxel included, and the profile's mound, which reaches past the puff's eroded
surface. So the tower's material at the joint came out in the puff's full shade, and the composite shows that material
where the puff's surface in front of it would hide it in one march. The same on the other side: a puff's voxels inside the
tower took the tower's whole column as shade. The dotted fringe was the voxel march reading the deep layer's opacity from
one grainy texel, while compose reads it from four taps.

Fix:

- `between.wgsl`: one `gwCloudscapeAround`. The sum is read a voxel on towards the sun, as the voxels read it. Where a tower's
  point lies inside a voxel cloud (the density there, from what the sum loses over that voxel), the two make one cloud: the
  point takes the light of that cloud's surface, no voxel shade and an open sky, faded in over the density.
- `layershape.wgsl`: `gwLayerInside`, the same for a voxel point inside the tower's column, a soft edge deep; asked at every
  step in the voxel march (one map read), the deep shade itself still every 0.25 km.
- `clouds.comp.wgsl`: `gwDeepAlong` reads the deep layer's opacity and moments from compose's four taps.
- `gwLayerSunward`: stretches double in length (first one 0.1 km, not 1 km), so a point just behind a tower's sunward face is
  not counted a whole km deep into it.

Pictures: `sheet-merging.png` (rows 11:00Z and 15:05Z, columns before, after, B's build). A faint step in the puff's grey
at the tower's silhouette is left by day; at sunset the joint is gone.

### Too dark spots

- The joint: above.
- Under the front (hero, `underFront`): the light model was right, the meter not. It exposes for the clear sky and only ever
  drew the frame darker for clouds. Now the hero draws it brighter under a closed deck, by what that deck lets through
  diffused, `1 / (1 + 0.75 (1 - g) tau)`, as the clouds have it: decks from 60% coverage on, a front once it stands
  overhead, at most 6 stops (`overcast` in `lab/weather.ts`). The tops' darkening fades out as the deck closes.
  `sheet-underfront.png`: before left, after right, about 2 stops brighter after the tone curve. Still a dark overcast:
  the front's column is some 144 deep, more than most nimbostratus.

### Sunlight from below

Cause in this prototype: `gwLayerSunward` (voxels in a tower's shade) and `gwLayerShade` (the air's and the ground's shade)
lifted a sun under the horizon to some 6 degrees, so its way ran up through the tower's column.

Fix: no lift anywhere. `gwLayerSunward` follows the sun's way where it runs through the layer, up or down, with the
planet's curve; a point under the layer with the sun under its horizontal gets none. `gwLayerShade` reads the column where
the way crosses the base, ever farther off as the sun sinks, none once the sun is under the local horizontal. The rain's
sun likewise. The voxel light grid already follows a sun under the horizon out of the slab's base, and the sunlight table
gives apparent elevations per altitude: both left as they were. The deep layer now passes the sun's height as `level` to
`gwCloudLight`, as the voxels do, and its towers' and fronts' bases are three times crisper (`GW_LAYER_BASE_CRISP`).

New test case `sunward` in gw Fig. 15: from under a puff and a tower, 490 m up, looking towards the sun.
`sheet-sunward.png` (rows 14:55Z and 15:05Z, left with the old lift, right after) and `sheet-sunset-beside.png` (rows
15:00, 15:10, 15:20Z, left before, right after). In these views the lift made no visible difference: neither cloud stands
in the other's way to the sun. The merging case at 15:05Z shows it, where the puff's part beside the tower is lit like
the tower now.

Still wrong: the tower's own base stays dark brown under a sunset sun, its rim orange, while the puff's base glows. Its
light comes through the soft bottom of the tower along a nearly level way, kilometers of cloud; the voxels' bottoms are
thin enough to let it through. B's tower base is a lighter brown. Making the deep layer's bottom thinner still, or
lighting a base from below by its column like `gwLayerSunward`, would change the tower's look by day too; not done.

### Costs

Dawn, 1920 x 1080, medium, median of 30 frames each, the prototype before these fixes against after, interleaved in one
process, ms on the GPU for all cloud passes. Logs `bench-ground.log`, `bench-flight.log` in the scratch folder.

| Case | Ground, before | after | Flight, before | after |
|---|---|---|---|---|
| Hero scattered | 0.78 | 0.76 | 1.13 | 1.13 |
| Hero with towers | 1.83 | 1.88 | 2.64 | 2.67 |
| Hero front ahead | 1.29 | 1.31 | 1.70 | 1.70 |
| Hero under the front | 2.63 | 2.54 | 3.17 | 3.01 |
| Scene beside | 0.70 | 0.71 | 1.12 | 1.14 |
| Scene merging | 0.68 | 0.68 | 1.11 | 1.11 |
| Scene field | 0.80 | 0.81 | 1.27 | 1.28 |
| Scene sheet | 1.00 | 1.01 | 1.53 | 1.54 |
| Scene shadows | 0.70 | 0.72 | 1.06 | 1.08 |

Within 3% everywhere, which is noise at this size.

### Tests

Typecheck clean for gewoelk, and no errors in the site files touched. `pnpm test` passes. `pnpm test:gpu` passes what runs; the
reference comparisons are skipped as before (no pictures in this work tree). `tests/direct.ts` follows the march's new
line for the deep shade. The research figure `lab/formation.comp.wgsl` keeps its own lifted sun: it is not one of the
three sources.
