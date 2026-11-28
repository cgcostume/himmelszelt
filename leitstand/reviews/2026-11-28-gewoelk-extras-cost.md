# gewoelk extras: what they cost, what they reach, what to do (2026-11-28)

Audit for gw-090 and gw-091 (also gw-021, gw-042, gw-048, gw-072, gw-080). No source file was changed. The code read and
measured is the tree at 3a44e87, the commit that removed the old sheets.

**The rule for an extra in 1.0:** really cheap when on, free when off, light on memory. The sparse sky gets under 1 ms at
2560x1440 on the RX 7900 XT, so one extra gets a few hundredths of a millisecond.

**Labels:** **M** means measured, **E** means estimated from the code.

## How it was measured

- Dawn through the `webgpu` package in Node, `disable-dawn-features=timestamp_quantization`, RX 7900 XT (RADV). Per pass
  timestamps from `createLayeredCloudPass(..., { quality: "medium" })` at **2560x1440**. The march runs at half scale,
  1280x720 rays. The high sheet and the composition run at full size.
- All cases were interleaved frame by frame in one process. I ran 31 runs per case, three processes in a row, and give
  the three medians. The p10 to p90 band is about ±10 % of a pass. Other agents were using the GPU at the same time.
  By the house rule, a difference under 15 % of a pass counts as noise.
- Off-cost variants were made by string edits to scratch copies of `dist`: contrail calls removed, the bow table read
  replaced by a constant, god rays put in a pass of their own. The scripts are under the session scratchpad
  (`bench/bench.mjs`, `gr.mjs`, `cpu.mjs`), which a reboot clears.
- The camera looks north, pitched up 10°, 60° tall. The Sun stands 20° high ahead of it, or behind it for the bows. Up
  to 16 trails, 12 minutes old, as `contrailBehind` lays them.
- CPU numbers are from Node 24 on a Ryzen 7 7800X3D.

## Inventory

| Extra | Where | Pass | Default |
|---|---|---|---|
| Contrails | `contrails.ts`, `highsheet.comp.wgsl:57-82, 226-278, 295, 329, 376` | high sheet read | none |
| Cloud corona (Sun and Moon) | `corona.ts`, `corona.wgsl`, `layered.comp.wgsl:90-96`, `compose.comp.wgsl:121-127` | composition, both models | **on** (`DEFAULT_CORONA`) |
| Rainbows (bows in rain) | `rainbow.ts`, `rainbow.wgsl`, `layerpass.ts:278-298, 358-359`, `layers.comp.wgsl:20, 519-560` | layered march, rain block | on whenever it rains |
| God rays | `godrays.comp.wgsl`, `layerpass.ts:60-63, 299-312, 471-481`, `layers.comp.wgsl:415-424, 508-511` | layered march (2 extra dispatches) | off |
| Ice halos | none | n/a | not built (README:177 "not yet") |
| Flocks of birds | none | n/a | not built (README:177 "not yet") |

The rain itself is weather, not an extra. It costs up to 43 % of the march (perf review 2026-11-23), but only the bows in
it are counted here.

## Measured GPU cost at 2560x1440 (medians of three processes, ms)

| Case | high sheet | march | compose |
|---|---|---|---|
| fair (mackerel sheet), 0 trails | 0.093 / 0.094 / 0.093 | 0.94 / 0.93 / 0.92 | 0.095 / 0.097 / 0.095 |
| fair, 4 trails | 0.114 / 0.114 / 0.113 | | |
| fair, 16 trails | 0.191 / 0.189 / 0.189 | | |
| fair, contrail code stripped | 0.092 / 0.093 / 0.093 | | |
| no sheet, 0 trails | pass skipped | 0.66 / 0.66 / 0.65 | 0.065 / 0.065 / 0.064 |
| no sheet, 4 trails | 0.079 / 0.079 / 0.078 | | 0.082 / 0.082 / 0.081 |
| no sheet, 16 trails | 0.157 / 0.156 / 0.155 | | 0.095 / 0.092 / 0.092 |
| fair, corona on / off | | | 0.099/0.098, 0.103/0.103, 0.100/0.103 |
| overcast, corona on / off (Moon also ahead) | | | 0.099/0.101, 0.099/0.100, 0.099/0.098 |
| fair, god rays off / on | | 0.927/0.935, 0.935/0.949, 0.900/0.929 | |
| towering, god rays off / on | | 1.638/1.729, 1.672/1.713, 1.675/1.741 | |
| showers, bows from table / constant phase | | 1.927/1.959, 1.928/1.923, 1.951/1.954 | |

**God rays table alone** (its own pass, 96 runs, median and p10 to p90):

| Quality | Table | fair | towering |
|---|---|---|---|
| low | 64x256 | 0.038 (0.033 to 0.043) | 0.039 (0.035 to 0.052) |
| medium | 128x512 | 0.066 (0.053 to 0.103) | 0.072 (0.069 to 0.097) |
| high | 256x1024 | 0.39 (0.31 to 0.44) | 0.58 (0.48 to 0.63) |

The table does not depend on the screen's resolution. Reading it in the march adds 1 to 5 % to the march, which is
under the noise line.

## Contrails

### How they work

- A `Contrail` is one straight ground segment with a width at each end and an optical depth.
  - `contrailBehind` (`contrails.ts:44-58`) lays one behind an aircraft. Its length is speed times persistence, less
    the wind's drift. Its width grows linearly from 0.03 km at 1.5 m/s.
  - Up to 16 go into a 528 B uniform (`contrailsData`, `contrails.ts:61-74`). It is written on every `update`
    (`highsheet.ts:199`) and bound at binding 5 (`highsheet.ts:246`).
- Per pixel, `gwContrailDepth` (`highsheet.comp.wgsl:242-278`) loops over every trail.
  - Each trail is tested with an early out at 3 widths.
  - Each trail is two Gaussian lines 1.5 young widths apart that spread into one, with a gap of 50 m behind the aircraft.
  - Puffs are two octaves of value noise sized 1.3 times the local width. They are blended in over the first 35 % of
    the length and fade out over the last third.
  - The width is clamped to the pixel's footprint, and the depth is scaled so the energy stays.
- The loop runs twice for pixels whose ray ends on the ground: once for the sheet along the ray (`:329`), once for its
  shadow (`:295`).
- The trail's depth is added to the sheet's tau. From there it is lit as part of the sheet.
- With contrails and no sheet, the facade still runs the full-screen sheet pass (`layered.ts:236`, `clouds.ts:948`).

### Off

- Measured free. With 0 trails the pass takes 0.0929 / 0.0938 / 0.0929 ms. With the code stripped it takes 0.0922 /
  0.0929 / 0.0927 ms (**M**).
- What is left: a 528 B uniform buffer and its binding, a 528 B write and an ArrayBuffer per `update`, and two loops
  with zero trips.

### On

| Case at 2560x1440 | Cost (**M**) |
|---|---|
| With a sheet, 4 trails | +0.020 to 0.022 ms (+23 %) |
| With a sheet, 16 trails | +0.096 to 0.098 ms (+105 %) |
| Per trail, full screen | about 0.006 ms |
| No sheet, 4 trails | 0.078 ms for the pass that would otherwise be skipped, plus 0.017 ms in compose |
| No sheet, 16 trails | 0.155 ms, plus 0.028 ms in compose |

- The site's routes use 16 trails (`site/src/components/gewoelk/lab/routes.ts:27`). That is **4 to 7 times the budget**.
- CPU cost is negligible: 16 `contrailBehind` calls take under 1 µs (**M**).

### Scale against real contrails

The literature numbers below are from memory of the cited papers. They should be fact checked before anything goes into
the chapter.

| Quantity | Code | Literature |
|---|---|---|
| Flight level | the high sheet's altitude, 7 km by default (`layers.ts:152`); every trail at one level | cruise at 9 to 12 km (FL 300 to 390); contrails form where it is colder than about -40 °C (Schmidt-Appleman criterion, Schumann 1996); flight levels 300 m apart |
| Width just behind | 0.03 km: two lines 15 m wide, 45 m apart | the engine plumes are taken up into the wake vortex pair within seconds; the pair spacing is b0 = π/4 times the span, about 47 m for a 60 m span |
| Width after 2 min | 0.21 km (site hero: 0.39 km at 3 m/s) | about 100 to 300 m after the vortex phase, which also sinks the trail 100 to 300 m below flight level (Gerz et al. 1998, Sussmann and Gierens 1999, Unterstrasser 2016) |
| Spreading | linear, 1.5 m/s (0.09 km/min) | lidar shows 18 to 140 m/min, 0.3 to 2.3 m/s (Freudenthaler et al. 1995), driven mostly by vertical wind shear; 1 to 3 km after half an hour to an hour |
| Length | 230 m/s times persistence: 166 km at 12 min | seconds and 1 to 2 km in dry air; hundreds of km in ice-supersaturated air, whose regions are typically about 150 km across (Gierens and Spichtinger 2000) |
| Optical depth | 0.3 at the young end, thinning as width^-0.25 | typically 0.1 to 0.5 when young, about 0.1 to 0.3 for spreading contrail cirrus (Kärcher 2018 review) |
| Speed across the sky, overhead | 230 m/s at 7 km: **1.9°/s** | the same aircraft at 10.5 km: 1.25°/s |

Widths and spreading are in the right range. The altitude is wrong by a third. Overhead, everything in a trail is 1.5
times too large and too fast in the picture: aircraft speed, trail width and puff size. The fix is cheap: contrails get
their own altitude, about 10.5 km by default, and the sheet keeps its 7 km. The trail then floats above a cirrus deck
instead of inside it. That is physically fine, but it leaves the sheet's world (see "Does a trail belong to the high
sheet's world").

### Puffiness, and the Crow instability

- **Nothing like Crow is there.** A trail's wake vortex pair is unstable, and the pair links into rings (Crow 1970).
  The wavelength is about 8.6 b0, roughly 400 m for a 60 m span. The rings form after about 1 to 3 minutes, 15 to 40 km
  behind the aircraft at 230 m/s. The result is a regular row of puffs and loops at near-constant spacing, which is the
  look people recognize.
- The code instead uses **isotropic random value noise**, two octaves, sized 1.3 times the local width
  (`GW_CONTRAIL_PUFF`). Its features grow with the trail and have no period along it.
  - At 2 minutes the trail is 0.21 km wide and the puffs are about 270 m: right order, but random, not periodic.
  - At 12 minutes they are about 1.4 km blobs.
  - Puffs appear only past 35 % of the length (`smoothstep(0, 0.35, s)`), which is 4 minutes for a 12-minute trail.
    The ramp is tied to the share of the length, not to age. A short-lived trail therefore puffs within seconds and a
    long one only after minutes. That is backwards.
- What is missing:
  - The regular Crow row.
  - The vortex descent that leaves a faint secondary wake above the sinking primary.
  - Fall streaks hanging from old trails.
  - Waviness from shear.

### How spread and puffiness vary

- **Along one trail:** width is linear in position. Puffiness is a fixed ramp over 35 % of the length. The fade-out
  starts at 67 % of the length, also position based. Depth is linear in position and does not depend on the air the
  trail passes through.
- **Between trails:** the recipe is identical. Only the noise offset (`7.3 * i`) differs, plus whatever the caller
  passes.
  - Every trail is laid by the same aircraft at the same level in the same air.
  - Real skies show a short trail next to a persistent one, different spans (Crow wavelength, initial width),
    different flight levels, and different spreading by local humidity and shear.

### Does a trail belong to the high sheet's world

Four checks:

- **Carried by its wind:** only if the caller passes the same wind to `contrailBehind`. The sheet drifts by `highWind`
  in `highSheetData` (`highsheet.ts:78-81`). Trails take `ContrailAir.wind`, default none, and are placed in observer
  coordinates, not in the sheet's drifted frame.
- **Sheared and widened over time:** widened, yes. Sheared, no. Every trail stays one straight segment, so old parts
  never curve or tilt away.
- **Eroded by the same noise:** no. The trail's own value noise is added outside `gwHighDensity`. The billows, fibers
  and flakes never touch it. `gwHighDensity` is also what feeds the sunward shading and the relief (`:343, :346`), so a
  trail has none of the sheet's shading either.
- **Lasting only where the air is moist enough:** no. Persistence is a caller's number. A trail crossing clear sky lives
  as long as one inside a cirrus patch. Contrails persist exactly where cirrus would (ice supersaturation), so the
  sheet's broad field is the natural moisture mask, and it is not used.

### Light and shadow

- **Lit as a flat sheet patch.** At grazing views the sheet's slant path tau/mu (mu down to 0.03) makes a trail up to 33
  times denser. A trail is a tube: seen across, the path through it is about its own diameter at any elevation. Trails
  near the horizon therefore come out too opaque and too bright.
- **Phase:** the sheet's ice phase, Henyey-Greenstein with the sheet's g. This is fine. Young trails with small
  crystals would scatter forwards more strongly and show iridescence near the Sun, but that is a detail.
- **Shadow:** on the ground, yes, through `gwHighShadow`. No shadow falls on the lower layers or on the haze. The dark
  shadow lines seen from below with the Sun behind are a known look and are missing.

### Cheapest design that does it well

**Trails baked into a trail map in the sheet's wind frame.** Two cascades, rg8: depth and age.

- **Map size and memory:**
  - Near cascade: 2048² over ±30 km, 29 m texels.
  - Far cascade: 1024² or 2048² over ±250 km.
  - About 10 to 21 MiB with mips. That can drop to about 5 MiB at 1024² per cascade, at the price of softer near
    trails.
- **Laying trails:** in the wind frame, a trail once laid stands still, and the wind carries it with the sheet for free.
  A small compute pass splats each trail as aged capsules into the texels it touches.
  - Width comes from age, in the shear-driven spreading law.
  - Puffs are a Crow row: a periodic bulge of about 8.6 b0, from the aircraft's span, phase-jittered, starting at 1 to
    3 minutes of age.
  - Depth is multiplied by the sheet's broad field, which acts as the moisture mask. Trails in dry air die within
    seconds.
- **Reading:** `gwHighDensity` adds the map's depth **before** the billow and fiber erosion. Erosion, relief, sunward
  shading and shadow then all follow for free.
- **Tube optics:** cap the slant factor for the trail's share at about its width over its depth, roughly 1 to 3,
  instead of 1/mu.
- **Bake schedule:** the full splat of 16 trails touches about 1.3 M texels at most, about 0.01 to 0.02 ms (**E**). It
  can go round robin, one trail a frame, or at a few Hz, because a trail widens by only a texel every 10 to 20 s.
- **Read cost:** one to two extra taps per density call, about +5 to 10 % of the sheet read, so +0.005 to 0.01 ms
  (**E**). This replaces 0.02 to 0.1 ms of per-pixel loop.
- **Off:** no map allocated, the taps compiled out by an override. Zero, as now.

What it loses:

- **Sharpness of young trails overhead.** One screen pixel overhead is about 5 m at 7 km. A 29 m texel blurs a fresh
  30 m trail over about 6 pixels, as soft as the sheet's own puffs, and the double line is lost.
  - If the sharp young head matters: keep the analytic evaluation for only the youngest 30 to 60 s of each trail (7 to
    14 km), binned into screen tiles so that only pixels near a head run it. That is about +0.005 ms (**E**).
- **Curvature from shear:** none unless trails are laid as 3 to 4 segment polylines. That is cheap in the splat.
- **Size of the work (**E**):** about 300 to 400 lines of TS and WGSL, 3 to 5 days, plus the figures. Also needed: a
  `contrailAltitudeKm` option, and optionally a Schmidt-Appleman helper (`contrailForms(temperatureK, pressureHpa,
  rhIce)`) on the CPU for whoever wants physics behind persistence.

A cheaper half-step: **tile binning** of the present analytic trails, plus the tube cap. That brings 16 trails to about
0.01 to 0.02 ms (**E**), but none of the "belongs to the sheet" points.

## Cloud corona

### How it works

`gwCorona` (`corona.wgsl:64-67`) is Airy's diffraction lobe of a disc droplet.

- It uses Bessel J1 in its polynomial forms, for R, G and B, with rings fading by the size spread.
- It is weighted by `gwCoronaShare(T) = -ln T * T²`, the once-diffracted share.
- It is evaluated per pixel in both composition passes, for the Sun and the Moon, wherever the clouds' total
  transmittance is under 1.
- It returns at once past its reach, which is 16° for 10 µm droplets.

### Off

- One uniform branch on `coronaRadius > 0`.
- Two uniform words: radius and spread.
- `moonDirection` and `moonIlluminance`, 6 words, exist only for the corona (API review, row "Moon").

### On

- **No measurable cost.** On against off differs by under 3 % of a 0.1 ms pass, in both directions, in all six pairs.
  That is under 0.003 ms (**M**), even with an overcast sky and both sources in view.
- No memory.
- The Moon's corona is evaluated even when `moonIlluminance` is 0, but that costs nothing measurable.

### Quality

The optics are good: rings fading with spread, a red rim, the share law. Three faults:

- **One droplet radius for all cloud.** The ice high sheet is lit with a water-droplet corona too. Ice gives halos, and
  coronae on cirrus are rare and small-crystal only. Cumulus edges have mixed droplet sizes.
- **Applied on the total transmittance.** A thick deck under thin cirrus coronas by the deck's T. That is physically
  backwards, though it is near zero there anyway.
- **Iridescence on thin cloud edges** (the same diffraction, off-axis) is not drawn.

### Cheapest good design

What is there, plus three small steps:

- The droplet radius per cloud kind, and none for the high sheet, through a flag in the transmittance.
- The Moon's term skipped on the CPU when its illuminance is 0.
- The TS twins (`diffractionLobe`, `coronaShare`, `CORONA_WAVELENGTHS`) moved to a figure subpath.

Size: about half a day.

## Rainbows

### How they work

- `rainbowTable` (`rainbow.ts:312-377`) builds one 1440 texel row, 0.125° per texel, over the scattering angle. It
  contains:
  - Airy theory for the primary and secondary bows, averaged over a gamma size distribution.
  - 69 wavelengths, the solar disc, reflection and transmission.
  - Colors mapped to linear sRGB.
- On the first update with rain (`layerpass.ts:286-298, 358-359`) the table is built on the CPU, turned into half
  floats and uploaded as a 1440x1 rgba16float.
- In the march's rain block, one tap per pixel (`layers.comp.wgsl:529`) gives the phase. It multiplies the sunlit
  in-scattering of the rain along the ray. This is already the "1D table times rain's in-scattering" design.

### Off

- Binding 6, bound to a 1x1 placeholder.
- The rain block's uniform branch, which is rain's own.
- All of `rainbow.ts`: 14 exports and the Airy machinery, statically imported by `layerpass.ts`. It can never be tree
  shaken.

### On

- **GPU: free.** The table read against a constant phase differs by -1.7 %, +0.3 % and -0.2 % of a 1.93 ms march
  (**M**): noise. It is one texture tap per rainy pixel, outside the rain's 24-step loop.
- **Memory:** 11.25 KiB on the GPU, plus 23 KiB transient on the CPU.
- **CPU is the problem.** Measured on a Ryzen 7 7800X3D: **47 ms warm** (46.6 to 58.5) and **72 ms the first time**,
  inside `update`. On a phone that is easily 200 to 400 ms (**E**).
  - The cost hardly depends on the drop radius: 43 to 45 ms from 0.32 to 0.84 mm.
  - Without the size spread it takes 20 ms. At 360 texels it takes 12 ms.
  - The table always uses 0.5 mm drops, whatever the rain rate (gw-048).

### Quality

Good for what it is. The optics are figure-grade.

- The bows show only where rain is sunlit (`direct` through the deep layer and the rain), as they should.
- The table is normalized to a 5772 K sun and tinted by the RGB illuminance afterwards. A low red Sun is therefore an
  RGB approximation, which is acceptable.
- Missing:
  - Drop size from the rain rate: big drops are flatter and fainter, with fewer supernumeraries.
  - Oblate drops above about 1 mm, which erase the top of the bow's supernumeraries.
  - Multiple scattering in thick rain, which is only ambient.
- Bows exist only in the layered model.

### Cheapest good design

- **Ship the tables:** precomputed rgba16float rows for 3 or 4 drop radii, matched to rain bands by `rainDropRadius`.
  - Size: 11.25 KiB each, about 34 to 45 KiB in the bundle, or half that at 720 texels if 0.25° is fine (the
    supernumerary spacing for 0.5 mm is about 1°).
  - Pick the pair for the rain rate and interpolate.
  - Zero CPU per frame, zero ms in `update`. A script remakes the tables (`pnpm data:rainbow`), as the repo does for
    other data.
- `rainbowTable` and the optics go to `@himmelszelt/gewoelk/rainbow` for the figures (gw-021).
- **Loses:** an arbitrary sun diameter or size spread at run time, which nobody but the figures needs.
- **Size:** about 1 day.
- The alternative of computing the table on the GPU is cheap, but the Airy series in f32 is a precision risk. Not
  recommended.

## God rays

### How they work

An epipolar shadow table in the plane through the observer's sun line (`godrays.comp.wgsl:1-11`).

- **Table:** `mapSize/4 x mapSize` texels. The layers' shade is marched towards the sun at 8 or 16 steps per layer
  (`gwGodRaysShade`). A serial prefix mean then runs along each row (`gwGodRaysMeans`, one thread per row walking
  every column).
- **March:** the march replaces its 6 air samples with 8 stretch reads of the table (`gwGodRaysAir`). It also reads the
  table once per lit step (`gwGodRaysBefore`, `layers.comp.wgsl:508-511`).

### Off

- Pipelines are not created, and `GW_GOD_RAYS` compiles the reads out.
- Left: two 1x1 rgba16float textures, binding 7 in the march's layout, and the code in the bundle.

### On

- **Table:** 0.066 to 0.072 ms at medium, 0.038 at low, 0.39 to 0.58 ms at high (**M**). That is **over budget at
  every level but low**.
- **March reads:** +1 to 5 % of the march, under the noise line (**M**).
- **Memory:** +256 KiB at low, +1 MiB at medium, +4 MiB at high (`layerpass.ts:301-304`, `memoryBytes` 61.5 against
  62.5 MiB, **M**).

### Quality

- The 2026-11-22 A/B found the picture hardly changes. The cause is structural: the march has no in-scattered air light
  of its own. It mixes the horizon's luminance towards a "murk". A table of exact shade then shades a light that was
  never computed by phase and density.
- Shafts towards the Sun depend on forward-scattering haze. `gwGodRaysShares` weighs Mie against Rayleigh, but it
  scales a constant, not dunstkreis' air.

### Cheapest good design

The shafts belong in the air, which is dunstkreis' aerial perspective volume.

- gewoelk exposes a sun-view shadow texture of the layers' column optical depth. The layer maps nearly are this
  already: one tap per layer along the sun's way.
- dunstkreis' 32³ aerial volume reads it per froxel. Estimated +0.005 to 0.01 ms (**E**), and it shades the real
  in-scattering.
- **Loses:** shafts finer than a froxel near the camera.
- This crosses packages as a plain texture input, which keeps the decoupling, but it is post-1.0 work.

## Halos and birds

- **Neither exists** in code. Only README:177 names them as "not yet".
- A 22° and 46° halo would be as cheap as the bows if it followed their pattern: a 1D table by angle from the Sun,
  multiplied onto the sheet's single scattering where the sheet is ice. The +0.002 ms read cost and 6 KiB of memory
  are both (**E**).
- Parhelia, arcs and pillars need tables in sun elevation as well.
- Birds are a scene feature, not a sky one.
- Both are out of 1.0.

## Recommendations

| Extra | Off today | On today, 2560x1440 | Verdict | Work |
|---|---|---|---|---|
| Contrails | free (**M**); 528 B uniform, 1 binding | +0.02 ms at 4 trails, +0.10 ms at 16 with a sheet; 0.08 to 0.18 ms without one (**M**) | **Rework** as aged segments baked into a trail map in the sheet's wind frame: Crow puffs, shear spreading, the sheet's erosion and moisture, tube optics, own flight level. Target +0.01 ms on (**E**). If not done for 1.0, cut it, or keep it off and document it as a preview | 3 to 5 days |
| Cloud corona | a uniform branch, 8 words | under 0.003 ms (**M**), no memory | **Keep.** Droplet radius per cloud kind, none on the ice sheet; skip the Moon at 0 lux; TS twins to the figure subpath | half a day |
| Rainbows | 1x1 texture, binding; 14 exports bundled | GPU free (**M**); **47 to 72 ms CPU in `update`** (**M**); 11 KiB | **Keep the GPU part; rework the CPU part.** Ship precomputed tables per drop size band (gw-048, gw-072); optics and `rainbowTable` to `@himmelszelt/gewoelk/rainbow` (gw-021) | 1 day |
| God rays | two 1x1 textures, binding, dead code | 0.07 ms table at medium, 0.4 to 0.6 at high (**M**); +1 to 4 MiB; no visible gain | **Cut from 1.0** (gw-042). Later as a cloud shadow texture fed to dunstkreis' aerial volume | removal: 1 hour |
| Ice halos | n/a | n/a | out of 1.0; design as a bow-style table on the ice sheet | later |
| Birds | n/a | n/a | out of 1.0; the engine's business | n/a |
