# rundbild against the state of the art

Review for the "state of the art" criterion of `@himmelszelt/rundbild`, 2026-11-29, on the working tree over 051bdfb
as it stood around 12:30, while another agent was hardening the package: line numbers are of that moment and may have
moved. Read and report only: no source was changed. Every statement carries its origin: **read** (in the named
source, opened during this work), **computed** (here, by running the package or its formulas against a reference),
or **recalled** (from memory, not checked; treat as a pointer, not as a fact).

Run, not quoted: the package's `dist` under Dawn (RADV, Mesa 26.2.6, RX 7900 XT, timestamps unquantized), under the
GPU lock; its own GPU tests for `specular` and `ibl` (15 passed); Poly Haven's `golden_gate_hills` at 1K and 4K, the
one HDRI the package was tuned on (rb-043 still holds: one HDRI, one GPU); brute-force references on the CPU in
double precision. Scripts and outputs are in
`/tmp/claude-1000/-mnt-data-Development-himmel/92ab6b5c-abcd-40c7-be5f-af93432703b6/scratchpad/rb-sota/`
(`hdri.mjs`, `sun.mjs`, `splitsum.mjs`, `splitsum2.mjs`, `levels.mjs`), which a reboot clears.

Verdicts: **at** the state of the art for what the package promises; **ahead** of what engines ship; **inside** (a
correction inside: pictures change, the API does not); **additive** (can come after 1.0 without a break);
**breaks** (only if it matters much); **text** (words only). Priorities: P0 before 1.0, P1 soon after, P2 some day.
Errors are in stops, log2 of the ratio to the reference; 0.1 stops is 7 %, about what an eye sees side by side.

## Ranked findings

| # | Part | Finding | Gap, and who sees it | Verdict | Priority |
|---|---|---|---|---|---|
| 1 | Files, a Sun in the map | `decodeRgbe(file, { half: true })`, the README's quick start, holds every channel at 65504. The HDRI's Sun peaks at 89,856 (1K) and 101,120 (4K) | 9.1 % (1K) and 13.2 % (4K) of the light on level ground is gone, silently: every lit surface 0.14 to 0.20 stops dark, the Sun's glint more | additive (a scale, or the peak reported), and a sentence | P0 the sentence, P1 the option |
| 2 | Docs freeze two layouts | The JSDoc promises each level's roughness, 2^(i - levels + 1), and the table's axes, linear in the cosine. Findings 4, 5 and 8 can only be corrected behind `rbSpecularLevel` and `rbSplitSum` | nobody today; it decides whether those stay "inside" after 1.0 | text | P0 |
| 3 | A Sun in the map, specular | One fixed sample set per level and no way to take the Sun out. Around the HDRI's Sun at the default 32 samples the worst texel is 1.55 stops off at roughness 0.125, 0.70 at 0.25; with 128 samples 0.98, with 512 0.58 | ghost Suns on smooth metal and water, a pattern that turns with the surface | additive: the Sun extracted as a light, or clamped | P1 |
| 4 | Roughness to mip level | Halving puts a point light's peak up to 1.24 stops high between two levels, evenly over all roughnesses. Unreal's spacing: 0.89. three.js and Filament: 1.7 below 0.2, 0.2 to 0.7 above 0.3 | only a small strong light, the Sun in an HDRI; a sky without its disc (R9) not at all | at | P2, inside once 2 is done |
| 5 | README's accuracy | It gives means only ("0.044 to 0.14 stops" for the HDRI); the worst is ten times that (finding 3) | readers who pick `samples` by it | text | P1, with rb-043 |
| 6 | Diffuse light | Nine coefficients and a convolved cube: more than three.js, Bevy or Godot offer, and the convolved one is right where order 2 rings. ZH3 does not apply to one sky | nobody | at, ahead with `convolve` | none |
| 7 | Cost of a refresh | 0.068 ms for a 128 cube, all levels and faces; mips of a 512 cube 0.039 ms; coefficients 0.047 ms. Unreal's documentation gives 0.80 ms for the same convolution, time-sliced over frames | nobody; slicing by `level` and `face` is there and not needed on this GPU | ahead | none |
| 8 | Split-sum table | 32 texels: within 0.5 % for cosines above 0.15, 1.3 % down to 0.05, 10 % below, where 64 texels are no better and 128 are (0.8 %). Karis' mobile fit is up to 0.85 stops off the same integral | the outer 0.25 % of a sphere's disc | at | P2 |
| 9 | Multiple scattering | Fdez-Agüera 2019 as three.js has it; gives back 1.70 stops at roughness 1 head-on, 0.67 at 0.75, 0.13 at 0.5. Its diffuse half, the energy a dielectric's specular takes from its diffuse, is left to the caller and not said | rough white dielectrics a few percent bright | at; text | P2 |
| 10 | Missing lobes | No off-specular direction, horizon or specular occlusion, clear coat, anisotropy or sheen. All but sheen are a few lines over `rbPrefilteredLight` and `rbSplitSum`; sheen needs a second prefilter and the table's free blue channel | users with glTF's material extensions | additive | P2 |
| 11 | Formats | rgba16float is the only filterable HDR format a compute pass writes in core WebGPU. rg11b10ufloat needs "texture-formats-tier1" and steps by 1.6 % (blue 3.1 %). The prefiltered cube is 1.0 MiB: nothing to save. BC6H is here already | nobody | at | P2 |
| 12 | Cube maps | Seamless by WebGPU; the mips a box filter per face, as everywhere; `cubify` evens the texels, which nobody else offers | nobody | at | none |
| 13 | Ground | A superset of three.js' GroundedSkybox, model-viewer's `skybox-height` and Babylon's ground projection: their hard corner is `soft` 0 here. Theirs are meshes, so they have depth; here rb-024 is open | a rasterizer that wants fog or contact on the ground | ahead; additive | P2 (rb-024) |
| 14 | Files besides .hdr | 25.6 MB for the 4K HDRI. Ultra HDR JPEGs (gain maps) are a tenth and less; KTX2 carries prefiltered BC6H; EXR is heavy to decode; JPEG XL and AVIF give no floats to WebGPU yet | users on mobile data | additive | P2 |
| 15 | Projections | Equirectangular, octahedral, fisheye, sphere map. No cube cross or strip, no angular map (Debevec's probes) | few | additive | P2 |

No P0 in code. Both P0s are sentences: one that says what half floats do to a Sun, one that stops promising the
layouts of the two maps. One helper would answer findings 1, 3 and the coefficients' ringing at once: the Sun taken
out of an HDRI as a direction and an illuminance (section 3).

## 1. Specular light

**What rundbild does.** Karis' split sum. The prefiltered cube (`specular.ts:125`, `specular.comp.wgsl:45`): per
level one set of GGX samples from the Hammersley set, drawn once on the CPU (`specular.ts:101`), normal, eye and
mirror direction one; each sample reads the source at the mip level whose texels cover its share of the sphere,
with the texel's true solid angle off a face's middle (`specular.comp.wgsl:56-58`) and half a level of bias
(`specular.ts:79`); weighted by the cosine. 128 texels and 5 levels by default: the mirror, then roughness 0.125,
0.25, 0.5, 1 (`specular.ts:129, 206`), with 32, 128, 512, 1024 samples (`specular.ts:204-210`). `rbSpecularLevel`
(`lighting.wgsl:59`) maps roughness to the level by log2 and blends the mirror in linearly below the second
level. The table (`splitsum.comp.wgsl:21`): 32 by 32, rgba16float, height-correlated Smith, Schlick, 4096 samples.

**State of the art.**

- three.js, `PMREMGenerator` on dev (**read**, the source): 256 texels at least, roughness per level
  `1 - sqrt(1 - lod / maxLod)`, the roughest face 8 texels (`LOD_MIN = 3`); the sharp levels by 256 GGX samples
  from the Hammersley set with normal and eye one, each at the source mip of its solid angle; the last 3 levels
  integrated over every texel of a 16 by 16 source mip, no sampling at all; half floats. This replaced its
  Gaussian blurs in r181 (**read**, the pull requests as a search returned them).
- Bevy 0.17, `light_probe/generate.rs` (**read**): filtered every frame, roughness linear in the mip, 32 to 512
  samples by roughness, turned per texel by spatiotemporal blue noise, citing bounded VNDF sampling; mips by a
  single-pass downsampler; a 32 by 32 irradiance cube from 1024 samples; all rgba16float.
- Filament (**read**, its documentation): prefiltered importance sampling with `lod = log4(K Ωs / Ωp)`, K = 4
  "determined empirically", so one level of bias where rundbild measured half a level as better for a sky; the
  table read at `(NoV, perceptualRoughness)`, its third channel for cloth; multiple scattering as
  `1 + f0 (1 / dfg.y - 1)` after Lagarde and Golubev 2018 and Kulla and Conty 2017; horizon occlusion
  `min(1 + dot(r, n), 1)` squared; Lagarde's specular occlusion from ambient occlusion; a bent reflection vector
  for anisotropy; clear coat as a second lookup. Its mapping `lod = maxLod r (2 - r)` and 1024 samples in its
  offline tool are **recalled**.
- Unreal (**recalled**, its source is not public to read here): `mip = maxMip - 1 - (1 - 1.2 log2 r)`, so each
  level holds 0.56 of the next one's roughness, the roughest on 4 texels; a 32 by 32 table.
- Frostbite (**recalled**, Lagarde and de Rousiers 2014): roughness linear in the mip, a lookup along the lobe's
  dominant direction, between mirror direction and normal, in place of the mirror direction.
- Manson and Sloan 2016, "Fast Filtering of Reflection Probes" (**recalled**): the lobes fitted by a few fixed
  taps into the level above, coarse to fine; what Godot's real-time sky mode uses (**recalled**).

**Gaps, computed.**

*The mapping* (`levels.mjs`). A point light through the lobe, analytically, the stored levels blended as each
engine's lookup blends them, against the lobe of the roughness asked for; texel size left out, so the mapping alone:

| Mapping | stored roughnesses | peak too high, 0.1 to 0.3 | 0.3 to 0.6 | 0.6 to 1 |
|---|---|---|---|---|
| rundbild, 128 | 0, 0.125, 0.25, 0.5, 1 | 1.24 stops | 1.14 | 0.72 |
| Unreal, 128 | 0.056, 0.10, 0.18, 0.32, 0.56, 1 | 0.89 | 0.77 | 0.47 |
| three.js, 256 | 0, 0.11, 0.23, 0.37, 0.55, 1 | 1.72 | 0.71 | 0.20 |
| Filament, 256, 9 levels | 0, 0.065, 0.13, 0.21, 0.29, 0.39, 0.5, 0.65, 1 | 1.65 | 0.23 | 0.10 |
| linear, 9 levels | 0, 0.125, ..., 1 | 1.52 | 0.53 | 0.09 |

The package's own test agrees: at roughness 0.7 a bright spot is off by 46 % of its peak at worst, 15 % on
average (**computed**, `tests/specular.spec.ts:294`, run today). Every mip chain has this error, since a lobe is
not the mean of two others. Halving spreads it evenly; Filament and three.js buy accuracy above 0.3 with the
worst of all below 0.2, where highlights are sharpest; Unreal's 1.2 is the best compromise in the table. It shows
only for a light smaller than the lobe: a sky without its disc, what R9 hands over, is smooth at every level, and
the package measured 0.006 to 0.037 stops for it (**read**, README). An HDRI's Sun shows it in full.

*The table* (`splitsum.mjs`, `splitsum2.mjs`). Against a stratified reference of 262,144 samples in double
precision, bilinear between texels, worst of F0 0.04 and 1:

| Cosine to the eye | 32 texels | 64 | Karis' mobile fit |
|---|---|---|---|
| 0.4 to 1 | 0.5 % | 0.1 % | 41 % |
| 0.15 to 0.4 | 0.5 % | 0.1 % | 65 % |
| 0.05 to 0.15 | 1.3 % | 0.3 % | 75 % |
| 0.004 to 0.05 | 10 % | 9.4 % | 81 % |

128 texels bring the last row to 0.8 %. The fit's constants are Karis' (**read**, Epic's post of 2014 as a search
returned it); it was made for his separable masking term, but at roughness 1 head-on both terms give 1 - ln 2 =
0.307 in closed form and the fit gives 0.45. So a table is right and a fit is not an option; Hirvonen et al. 2019
fit better (**recalled**), but a 32 by 32 texture costs 8 KiB. The 4096 samples the package draws are off the
reference by 5e-3 in the first columns and 1e-3 mid-table (rb-041, which the hardening agent was fixing today):
below the interpolation's error there. The grazing error is in the layout, linear in the cosine where the
integral falls steeply; a square root axis would cure it, which is what finding 2 keeps possible.

*Multiple scattering.* A white furnace, single scattering, head-on: 0.996 at roughness 0.25, 0.916 at 0.5, 0.627
at 0.75, 0.307 at 1 (**computed**, the last also the package's test), so the option gives back 0.01, 0.13, 0.67
and 1.70 stops. Fdez-Agüera's form, as three.js and Khronos' sample viewer use it (**recalled**), lights the lost
part by the irradiance; Filament's scales the lobe itself and needs no irradiance. Fdez-Agüera's is the better one
under a sky, whose light is not even. Two things the package leaves out: the paper's roughness-dependent Fresnel,
on purpose and said so (`lighting.wgsl:100-104`); and the diffuse side, `1 - (FssEss + FmsEms)` on a dielectric's
diffuse light, which `rbDiffuseLight` does not apply and no comment mentions.

*What is missing.* The split sum's assumption, normal and eye one, loses the stretch of reflections at grazing
angles; Filament says so in the same words (**read**) and no engine corrects it in the map. Not in the package:
the off-specular direction, horizon occlusion (two lines, Filament's above), specular occlusion, clear coat (a
second `rbSpecularLight` at F0 0.04), anisotropy (a bent direction into `rbPrefilteredLight`), sheen (a cube
prefiltered by the Charlie lobe, **recalled** from Khronos' IBL sampler, and a third table channel, which
`splitSum` has free in blue). None was measured here. The API's parts suffice for all but sheen.

**Verdict.** Prefilter and table: **at**. The mapping: **at**, P2, and a change to Unreal's spacing stays
**inside** if the docs stop promising each level's roughness (`specular.ts:51-53`, README:122-125) and the table's
axes (`specular.ts:57-59`): **text, P0**. Missing lobes: **additive**, P2, horizon occlusion first.

## 2. Diffuse light

**What rundbild does.** `rbProjectSH` (`irradiance.comp.wgsl:25`): 4096 directions on a Fibonacci spiral, read at
the mip with about 26 texels a face, onto order 2, nine coefficients. `rbSHIrradiance` (`lighting.wgsl:30`) after
Ramamoorthi and Hanrahan, held at 0. A 32 by 32 irradiance cube from the coefficients, or with `convolve` from
the source summed into 32 by 32 cells a face, each at its light's mean direction (`irradiance.comp.wgsl:92, 126`).

**State of the art.** Order 2 is what Filament, Unreal's sky light and Babylon use (**recalled**; Babylon
**read** in its forum). three.js keeps "the diffuse irradiance" in its roughest GGX level (**read**, the comment
on `LOD_MIN`), which the README here rightly calls no stand-in. Bevy: a 32 by 32 cube from 1024 samples
(**read**). Against ringing: windowing the bands (Sloan 2008, **recalled**), which blurs all light to tame one
lamp, or taking the lamp out. ZH3 (Roughton, Sloan, Silvennoinen, Shirley 2024; **read**, its abstract): order 1
plus one zonal coefficient of order 2, 15 numbers for 27, for thousands of probes or lightmap texels. One sky has
one set: 27 floats against 15 saves 48 bytes. Ambient cubes (6 colors) are worse than order 2 at the same cost.

**Gaps.** The package's test, run today (**computed**): a clear sky, coefficients 0.29 % mean and 5.1 % worst,
convolved 0.04 % and 0.35 %; with a Sun 2° across, coefficients 27 % and 210 %, convolved 0.10 % and 5.9 %.
Precision: the coefficients are f32, no limit. The cube is rgba16float, 11 bits, so 0.05 % a step, but it tops out
at 65504 lux, and sunlight is some 100,000 lux (**recalled**): an HDRI in cd/m² with its Sun cannot keep its
irradiance in this cube, the coefficients can. A sky without its disc gives 10,000 to 40,000 lux (**recalled**)
and fits by less than three stops. R9's `environmentScale` is what keeps this safe; rundbild's docs do not say so.

**Verdict.** **At**, and **ahead** with `convolve`. No task but a sentence on the cube's ceiling, P2.

## 3. A Sun in the map

**What rundbild does.** Nothing in particular. `decodeRgbe` holds half floats at 65504 (`rgbe.ts:59`) and says
so. The prefilter samples whatever is there; `samples` is the one lever, and the JSDoc says an HDRI with a Sun
"takes more" (`specular.ts:19`). The coefficients ring, and `convolve` is the documented answer. R9 keeps the
discs out of the sky's own cube, so for dunstkreis' sky the question does not arise: the Sun is R8's light.

**State of the art.** Engines with their own sky do what R9 does: the Sun is an analytic light and stays out of
the probe (Unreal, Frostbite, **recalled**). For photographs there is no standard. Unity's HDRI guide advises
taking the Sun out and replacing it with a directional light (**read**, as a search quoted it); offline renderers
clamp (Arnold's indirect clamp, **read** likewise); three.js clips at half floats as rundbild does (**read**, a
forum thread; its loader **recalled**). Bevy turns its samples per texel by blue noise, which trades ghosts for
grain, and grain flickers when a sky is filtered again each frame: the fixed set here is the right choice for a
sky that moves. three.js integrates its three roughest levels over every source texel, which cannot miss a Sun.
Babylon 9 ships shadows from an HDRI, traced through voxels against its brightest directions (**read**, the
type declarations in its package; not its documentation).

**Gaps, computed** (`hdri.mjs`, `sun.mjs`).

| golden_gate_hills | 1K | 4K |
|---|---|---|
| file | 1.63 MB | 25.6 MB |
| brightest channel | 89,856 | 101,120 |
| texels above 65504 | 1 | 30 |
| the Sun (above 1000 medians): texels, share of the light on level ground | 10, 76 % | 140, 76 % |
| light on level ground lost to the half floats | 9.1 % | 13.2 % |
| all light lost | 6.8 % | 9.9 % |

Three quarters of this HDRI's light on the ground come from 140 texels, and the half floats cut an eighth of all
of it. Poly Haven's Suns elsewhere reach "over 100,000" too (**read**, a Babylon forum thread); this is one file.

The prefilter, a 256 cube from the 1K file as the quick start makes it, 128 prefiltered, against every source
texel through the lobe; absolute stops, texels within 60° of the Sun:

| `samples` | roughness 0.125: mean, 95th, worst | 0.25 | 0.5 | 1 |
|---|---|---|---|---|
| 32, the default | 0.18, 0.53, 1.55 | 0.13, 0.35, 0.70 | 0.07, 0.17, 0.37 | 0.06, 0.16, 0.23 |
| 128 | 0.09, 0.26, 0.98 | 0.07, 0.23, 0.51 | 0.06, 0.20, 0.31 | as above |
| 512 | 0.04, 0.14, 0.58 | 0.06, 0.18, 0.41 | as above | as above |

The means match the README's 0.044 to 0.14. The worst texels are single samples landing on the Sun: on a sphere
of roughness 0.125 a ring of spots up to 2.9 times their surroundings. More samples move them closer together
and make them fainter; they do not remove them, and from 128 on the two roughest levels are at their cap of 1024.

**What would close it.** One function on the CPU over `decodeRgbe`'s floats: find the brightest small region,
return its direction, its illuminance and its color, and replace its texels by their surroundings. Then the half
floats lose nothing (finding 1), the prefilter has no Sun to miss (3), order 2 no longer rings so `convolve` is
not needed (section 2), and the user has a directional light that can cast shadows, which no map can. It is what
R8 and R9 already ask of dunstkreis, applied to a photograph. Cheaper and partial: `decodeRgbe` reports the peak,
or takes a scale, so a caller can fit the Sun under 65504 and multiply the light back.

**Verdict.** The sky's own path: **at**, by R9. HDRIs: a sentence in the README and on `half` that a Sun is
clipped and what it costs, **text, P0**; the scale or the peak, **additive, P1**; the extraction, **additive,
P1**; the README's worst cases beside its means, **text, P1** (with rb-043, on more than one HDRI).

## 4. Cube maps

**What rundbild does.** Plain or cubified cubes (`cube.wgsl:37, 56`), rgba16float; mips by the mean of four
texels a face (`mip.comp.wgsl:14`); a refresh of one level or one face (`specular.ts:36-39`); BC6H on the GPU
after Narkowicz (`bc6h.ts:42`).

**State of the art, and the gaps.**

- *Seams.* WebGPU filters across a cube's edges by definition, so the old edge fixups are history. The prefilter
  computes every texel from its own direction, so its levels have no seams of their own. A box filter per face
  ignores that corner texels span a fifth of a middle one's solid angle; everyone's mips do (Filament: "a box
  filter", **read**), and the package's measured 0.006 to 0.037 stops for a sky include it. `cubify` evens the
  texels to 4 : 3, which no engine listed offers. **At.**
- *Octahedral and equal-area maps.* Used where thousands of probes share an atlas (**recalled**: Lumen's
  radiance cache). For one sky a cube keeps hardware filtering across edges and plain mips; an octahedral map
  needs borders per mip. The package lays a cube out as octahedral for those who want one. **At.**
- *Cost of a sky that changes* (**computed**, medians of 41, from a 512 cube): its mips 0.039 ms; prefiltering
  128 texels 0.068 ms, one face 0.041 ms, 256 texels 0.197 ms; coefficients and their cube 0.047 ms; convolved
  0.122 ms. The README's figures hold within 6 %. Unreal's documentation (**read**): a 128 cube "around 1.465
  ms", of which 0.05 ms mips and 0.80 ms the specular convolution, hardware not named, and therefore sliced over
  frames. Bevy filters every frame and has an open request not to (**read**). So the whole chain is 0.15 ms
  here and slicing is a lever for weak GPUs only. **Ahead.** One caveat for whoever slices: `prefiltered` is
  written in place, so between the first and the last face the cube is half old and half new; Unreal fills a
  second cube and swaps (**recalled**). For a sky that drifts nobody sees it; a sentence would do. P2.
- *Formats* (**read**, the WebGPU conformance suite's format table): rgba16float is renderable, filterable and
  writable from compute without any feature. rg11b10ufloat is a storage format only with
  "texture-formats-tier1"; rgb9e5ufloat can be neither rendered nor written from compute, so only uploaded;
  bc6h neither, which is why the BC6H pass goes through a buffer. Bytes (**computed**): the default prefiltered
  cube is 6 x 21,824 texels x 8 = 1.0 MiB; in rg11b10ufloat 0.5 MiB; in BC6H 0.13 MiB. Nothing worth a format
  option. rg11b10ufloat has 6 bits of mantissa in red and green and 5 in blue: steps of 1.6 % and 3.1 %, bands
  in a mirror's sky without dither. A 2048 background cube is 268 MB in rgba16float and 34 MB in BC6H (**read**,
  the API review): the package has the pass, and no browser library reviewed here encodes BC6H itself. **At.**

**Verdict.** **At**, and **ahead** on cost and on BC6H. An rg11b10ufloat option for the large cube: additive, P2.

## 5. Projections and the ground

**What rundbild does.** Four panoramas both ways (`panorama.wgsl`), and `wgsl.ground`: the image on a plane up to
a reach, a sphere beyond, a conic bend between (`ground.wgsl:88`), a lifted horizon (`:225`), and mip levels for
the stretch (`:243`). A function of a ray, not a mesh.

**State of the art.** three.js `GroundedSkybox(map, height, radius)`: a sphere mesh whose lower part is flattened
onto the plane, a hard corner where they meet (**read**, its documentation; the corner **recalled**).
model-viewer: `skybox-height`, "the camera's height when the photo was taken", built on the same mesh (**read**).
Babylon: a ground projection in its background material since 2023 (**read**, the pull request's existence).
Unreal's HDRI Backdrop: a dome mesh with a projection center (**recalled**). Nobody listed lifts a horizon or
picks anisotropic mip levels for the stretch.

**Gaps.** rundbild's `soft` 0 is their geometry; everything above 0 they do not have. What they have for free
is depth: a mesh writes it, so fog, contact shadows and intersection with the scene work. Here that is rb-024,
`rbGroundedHit`, open. Projections: a cube's cross and strip layouts, in which some cube maps are still shipped,
and Debevec's angular map are missing; Poly Haven ships equirectangular only (**recalled**).

**Verdict.** **Ahead**; rb-024 stays P2, the layouts **additive**, P2.

## 6. Files

**What rundbild does.** Radiance RGBE read, flat or run-length encoded, to floats or half floats, and written
flat (`rgbe.ts:7, 84`). Nothing else.

**State of the art.**

| Format | In the browser today | Size, 4K | For rundbild |
|---|---|---|---|
| Radiance .hdr | 150 lines of script, here | 25.6 MB (**computed**) | the common denominator: every HDRI site has it |
| OpenEXR | script decoders for PIZ, ZIP, DWA, some thousand lines (**recalled**, three.js) | about as large | no: heavy, and floats beyond RGBE's 1 % steps buy nothing for light |
| Ultra HDR JPEG, a gain map (ISO 21496-1) | the browser decodes both JPEGs, script reads the metadata and applies the map; three.js has `UltraHDRLoader` (**read**, its documentation) | some 1.6 MB for a 4K gain map in WebP (**read**, one forum report) | the one worth adding: a tenth of the bytes and less; 8 bits a channel, so a Sun is clipped by the file itself |
| KTX2 | a container; HDR as BC6H or, since Basis Universal's HDR modes, UASTC HDR transcoded to BC6H or ASTC (**read**, its README as a search returned it; three.js since r170) | 1 byte a texel | for shipping a prefiltered cube: what Bevy and Filament expect (**read**, **recalled**) |
| JPEG XL | Chrome ships decoding from 155, October 2026 (**read**, Chrome's blog as a search returned it); Safari since 17 (**recalled**) | small | not yet: no way seen here to get its floats into a texture unclipped |
| AVIF, 10 and 12 bit | decoded everywhere (**recalled**) | small | the same |

**Verdict.** RGBE is the right minimum and the one a WebGPU developer reaches for first: **at**. A gain map
decoder: **additive**, P2, and only with the Sun's clipping said. KTX2 reading and writing beside the BC6H pass:
**additive**, P2. EXR: no.

## 7. What current libraries do that rundbild does not

1. Take the Sun out of a photograph, or cast shadows from it (section 3). P1.
2. Lobes beyond GGX and Lambert (section 1). P2.
3. Local probes with parallax correction (**recalled**: every engine). Out of scope: rundbild lights by a sky.
4. An environment as a sampling table for path tracing; three.js documents an `ImportanceSampledEnvironment`
   (**read**, the page's existence). Out of scope.
5. A second cube swapped in while a refresh is spread over frames (section 4). A sentence.

What rundbild does that they do not: fading two environments by their light with their coefficients
(`environment.ts:243, 317`), `cubify`, the convolved irradiance at 0.12 ms, BC6H on the GPU, the bent ground, and
a refresh fast enough to run every frame.

## 8. Questions

For the caller, each with a recommendation:

1. Reword the two JSDocs and the README so the levels' roughness and the table's axes are read through
   `rbSpecularLevel` and `rbSplitSum` and may change in a minor? Recommended: yes, before the freeze.
2. A sentence at `half` and in the quick start that a Sun above 65504 is clipped, with this HDRI's 9 and 13 %?
   Recommended: yes, before the freeze.
3. State the worst cases beside the means in the README's "Quality and cost"? Recommended: yes, with rb-043.

For the owner:

4. Sun extraction for HDRIs (direction, illuminance, color, the map without it) as rundbild's own function after
   1.0, or left to users? It decides whether "an HDRI with the Sun in it" is a supported case or a caveat.
5. If the mapping may change (question 1): stay with halving, or move to Unreal's spacing, 0.56 a level, for
   0.35 stops less at a point light's peak and one level more at the same face size?

## Sources

Read: three.js `src/extras/PMREMGenerator.js` (dev) and its `GroundedSkybox`, `UltraHDRLoader` and
`KTX2Loader` documentation; Bevy `bevy_pbr` 0.17.2 `light_probe/generate.rs`; Filament's "Physically Based
Rendering in Filament" (the lighting sections and the annexes on importance sampling and spherical harmonics);
Epic's documentation "Sky Lights in Unreal Engine" (real time capture); the WebGPU conformance suite's
`format_info.ts`; the abstract of Roughton et al., "ZH3: Quadratic Zonal Harmonics", PACMCGIT 7(1), 2024;
model-viewer's lighting and environment examples; Chrome's blog "Shipping JPEG XL in Chrome", 2026-10-06; Karis'
"Physically Based Shading on Mobile", 2014, for the fit's constants; the package's source, README and tests.

Recalled, not opened: Karis 2013; Lagarde and de Rousiers 2014, "Moving Frostbite to Physically Based
Rendering"; Kulla and Conty 2017; Turquin 2019; Hirvonen et al. 2019; Manson and Sloan 2016; Sloan 2008, "Stupid
Spherical Harmonics Tricks"; Colbert and Křivánek 2007; Unreal's and Godot's source.
