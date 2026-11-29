# The site after rundbild's freeze, 2026-11-29

Scope `site/` only (rb-038, rbc-011, rbc-012). Nothing committed. `pnpm typecheck` 0 errors, `pnpm lint` exit 0 (the
site's 23 CSS warnings, as before). `/rundbild/`, `/dunstkreis/`, `/gewoelk/`, `/` and `/moep` loaded from
http://localhost:4321 under the lock (Chromium, Vulkan): no console errors or exceptions, 23, 39, 66, 0 and 1 canvases.

## 1. rb-038, the adoption

Components: 178 lines removed, 52 added. The chapter and FACTS: 22 changed lines (below).

- **The spherical harmonics irradiance, four copies gone.** `scene.comp.wgsl`'s `skyIrradiance` is
  `rbSHIrradiance(sh, n) / params.skyScale`, `scene.ts` adds rundbild's `lighting` snippet. `harmonics.ts` takes
  `shIrradiance` (the bands it drops are zeroed first), `gewoelk/clouds.ts`'s zenith and nadir irradiance is
  `shIrradiance(sh, [0, 0, ±1])`, `generator.ts`'s "lux on the ground" too. The generator's WGSL download no longer
  bakes its own basis: it writes the coefficients as `const skySH = array<vec4f, 9>(...)` and
  `fn skyIrradiance(n) { return rbSHIrradiance(skySH, n); }`, which needs rundbild's `lighting` snippet; the option's
  title in `Generator.astro` says so.
- **Half floats.** `environment/hdri.ts` takes `decodeRgbe(file, { half: true })`; its own truncating `half()` is gone.
  It rounded down and flushed subnormals, rundbild rounds to the nearest: no pixel in the figures changed by more than 1.
- **Cube textures.** `createCubeTexture` in `atmosphere.ts` (the page's sky cube, `COPY_SRC`), `clocks.ts`,
  dunstkreis' and rundbild's `bench.ts` (labels kept, the memory count goes by label), `grounded-view.ts`, and
  `projections.ts` (the chain, and the per-size source with `mips: false` and `COPY_DST`). The 1-texel placeholder
  `noCube` stays hand-made: it needs no storage usage. The code the figures show (dk generator, rb Environment, rb
  projections) and the chapter's "From one to the other" example now call `createCubeTexture`, `cubeFaceSizeFor` and
  `decodeRgbe(..., { half: true })`; the example typechecks with tsc 6.0.3 strict against the package source, and a
  misspelled `cubeFaceSizeFor` fails.
- **preview.ts** reads `cube` from `@himmelszelt/rundbild/wgsl`, not dunstkreis' internal re-export of the same text.

**Pictures.** Every figure with a canvas on `/rundbild/`, `/dunstkreis/`, `/gewoelk/`, `/helldunkel/` and `/moep` at
noon and dusk (June 21, 2026, Berlin), 1280 by 900, 177 screenshots each, saved twice before the edits
(`S/rb-site/before`, `before2`, for the noise) and once after (`after`); compared per pixel, 0 to 255
(`S/rb-site/compare.py`, results in `after-compare.txt`, `after2-compare.txt`, `noise.txt`).

- Figures that read the changed code, largest difference: rb harmonics 0, rb lighting 0, rb sky 0, rb grounded 1,
  helldunkel's HDRI figures 0 to 1, dk generator, lighting and previews 0.
- rb environment, projections and projection errors are shorter by their code panels (120, 80, 80 px). Aligned past
  the panel, the canvases differ by 0 (environment, projections) and 1 (projection errors).
- What differs beyond 2 differs as much between the two "before" runs: dk shimmer (animated), the dk sky's Sun glint
  (0.04 to 0.4% of pixels), gewoelk's cloud designers and labs (up to 18% of pixels by up to 148 in one run, 0 in the
  next). Against `before2`, noon gewoelk's designers are 0.

## 2. rbc-011, the passage

In `site/src/content/chapters/rundbild.mdx`, "Lighting a scene", right after rb Fig. 2 (the harmonics) and its
controls, before the Environment figure. It says the 99% belongs to the blur, not to every sky; a Sun is a click to a
few low tones; the numbers (7% and 27% on average for Suns 0.53° and 2° across, half to twice the light on the side
away from the Sun; convolved within 0.6% on average, under a hundredth of a stop; 0.13 ms against 0.05 ms, under a
hundredth of a 60 Hz frame); and the rule: the nine coefficients for a sky spread wide, such as dunstkreis' without the
Sun's disc (within 1%), the convolved cube map, `rbCubeIrradiance`, for an HDRI with the Sun in it.

The sentence before it said "nine terms of that blur keep more than 99% of the light it receives, for any sky"; the
freeze's own tests disprove that as a bound per surface, so it now reads "nine terms keep more than 99% of that blur"
(Ramamoorthi & Hanrahan's kernel energy). FACTS: that row marked fixed, one new row for the passage, the code example's
row rechecked. The passage's 0.05 ms (README, Dawn) and "What it costs"' 0.03 ms (the site's bench, an open row) come
from different methods; the bench row stays open as it was.

## 3. rbc-012, rb Fig. 2: a proposal (Q-71)

**As built** (`site/public/leitstand/Q-71/now.png`): a pyramid of the nine basis functions as 3D lobes with rgb bars,
four 3D irradiance shapes (one, two, three bands, the whole sky) with their error, and a plot along the Sun's vertical
circle, all drawn by a software rasterizer in `harmonics.ts` (599 lines), every lobe redrawn on each drag. Three ideas
in one figure, and the lobes' polar shapes are the classic picture of the functions, not of the sky's light.

**What a reader must take from it**, at that point in the chapter: a few numbers hold a diffuse surface's light,
band by band, and nine are enough for the sky (with the passage after it: not for a Sun). That is one concept: the
light converging band by band. The basis' shapes are secondary.

Mock pictures, 1600 px wide, from a synthetic clear sky (`S/rb-site/mocks.py`), in `site/public/leitstand/Q-71/`:

- **A, lit balls** (`a-balls.png`): a white ball lit by one, two, three bands and the whole sky, as seen, with its worst
  error under each; above, the nine basis functions as small balls colored by sign with the sky's coefficient. Build:
  one per-pixel loop (or a tiny compute pass with `rbSHIrradiance` and the convolved cube map as the reference), no
  meshes, no rotation; the basis balls are static. Run: under a millisecond per sky change; the error of the
  nine-coefficient ball is subtle on a clear sky, which is the point but reads quietly.
- **B, unrolled** (`b-unrolled.png`): the irradiance for every normal laid out as four equirectangular strips (azimuth
  across, altitude up) with the Sun marked, and the coefficients as nine bars. Build: a 2D canvas image per strip and an
  SVG of bars, about 100 lines. Run: trivial. Shows the whole sphere at once, but the map of normals is an abstraction
  a reader must learn first.
- **C, one curve** (`c-curve.png`): today's panel (c) alone, larger: the light on a surface turned through the Sun's
  vertical circle, from one, two, three bands and the whole sky. Build: an SVG, the existing plot code. Run: trivial.
  Cheapest and exact, but a section of the sphere only, and no picture of the basis.

**Recommendation: A**, without the basis row if the figure must stay to one idea (the bands are named in the text and
the balls' captions). A lit ball is what a reader recognizes as diffuse light, it is the same object the Lighting
figure shades, and it can show the passage's point too: a fifth ball, the convolved cube map, under an HDRI with the
Sun, where the nine-coefficient ball visibly rings. It replaces the rasterizer and the drag handling, so the figure
should shrink by several hundred lines.
