# himmelszelt workspace

Porting [osgHimmel](https://github.com/cgcostume/osghimmel) (a C++/OpenSceneGraph sky-rendering
library the user, Daniel Limberger, github: cgcostume, wrote as his own HPI master's thesis,
2011-2012) to modern TypeScript + WebGPU (compute-first), as a family of small, independent,
composable libraries. Goal: drop any single one into an existing WebGPU renderer without pulling
in the rest.

The original is public at the link above and is no longer kept in this repo: read it there when a
question about the original algorithm comes up, don't guess from memory.

## Repo topology

**Monorepo** at `cgcostume/himmelszelt` (this directory is the repo root), pnpm workspace. What stays
independent are the **npm packages**, not the repos: each library under `packages/*` is its own
published `@himmelszelt/*` package (the `@himmel` npm scope was taken, hence the name) with its own `package.json`, `dist`, README and version. The earlier
polyrepo (`cgcostume/himmel-sternzeit`, `cgcostume/himmel-dunstkreis`) was dropped without history
and is to be deleted by the user.

```
packages/<name>/   one directory per published @himmelszelt/* package
reisszeug/         shader math two or more packages need, inlined into each at build time, never published
site/              sternwarte: the single website (Astro), private, never published to npm
leitstand/         the road to 1.0: status matrix, tasks, braindump, review queue; shown at /leitstand under `pnpm dev`
```

| npm package | Directory | Status |
|---|---|---|
| `@himmelszelt/sternzeit` (astronomy/sidereal time math) | `packages/sternzeit` | Julian Day, sidereal time, sun/moon/earth positions, moon phase, sun direction from the moon, earthshine and librations done (precise + approx), ΔT from IERS observations and Espenak & Meeus; cross-checked against astronomia; stars: proper motion, precession (Meeus ch. 21), `stars.horizontalMatrix` for a whole catalog; the catalog itself lives in sternenheer |
| `@himmelszelt/helldunkel` (from light to pixels: EV100, light meter, tone curves, display encoding) | `packages/helldunkel` | chapter drafted with its figures (withheld); night vision done (off, or one of three models: Wanat and Mantiuk's, Kirk and O'Brien's, Jensen's blue shift); HDRIs come live from Poly Haven's API, cached in OPFS, the site hosts none; gamut mapping and Display P3 pending |
| `@himmelszelt/rundbild` (skies as images: projections and conversions, fading environments, a flat ground and lifted horizon for an image, diffuse IBL, Radiance HDR files) | `packages/rundbild` | chapter drafted (withheld); specular IBL after Karis' split sum (a GGX prefiltered cube map by filtered importance sampling, the split-sum table) and the cube maps' mip pass, which dunstkreis bundles, done; HDRIs in its figures pending, the horizon band dropped. Named after the Rundgemaelde, the 19th century panorama |
| `@himmelszelt/dunstkreis` (WebGPU atmosphere after Hillaire, on Bruneton's model) | `packages/dunstkreis` | tables, sky pass, traced refraction, metering and day ramp, sky cube map, moonlight (a second sky-view table, the Moon's light at the observer and its veil), `airTransmittance` on the CPU and night vision working, live in its chapter under `pnpm dev` (a draft, withheld from the published site); Bruneton as another sky-view filler pending |
| `@himmelszelt/sternwarte` (the website, `private: true`) | `site/` | chapter order helldunkel, rundbild, sternzeit, dunstkreis, then the planned ones; sternzeit done (figures, glossary tooltips, references, TOC); helldunkel, rundbild, dunstkreis and gewoelk drafts, and `planned: true` placeholders for the planned ones, sternenheer drafted; deployed to GitHub Pages by CI from main |
| `@himmelszelt/gewoelk` (clouds, contrails, flocks of birds, rainbows, halos; weather as plain inputs) | `packages/gewoelk` | first draft after Nubis3 (Schneider 2023): a voxel cloudscape built on the GPU from the thesis' cloud map, jump-flood SDF, per-voxel summed light, Nubis' march and up-rez, plus sheets of high cloud; chapter drafted with one live figure; bundles dunstkreis' `camera.wgsl` and helldunkel's tone curves at build time |
| `@himmelszelt/sternenheer` (the stars: the Yale Bright Star Catalogue in lux over the eye's point spread, the Milky Way from NASA's Deep Star Maps calibrated to the integrated starlight, refraction, extinction and scintillation near the horizon) | `packages/sternenheer` | two compute passes (tile binning, compose), Yale's catalog shipped in `packages/sternenheer/data`, the Milky Way's maps made or fetched like the tiers (`pnpm data:milkyway`), deeper stars from Tycho-2 and Hipparcos in four tiers (to V 7, 9.5, 11.5 and all; ESA's terms, so made or fetched, never in npm), the Milky Way's map handing its light to the stars drawn, cell by cell, the live figure over dunstkreis' sky under nachtgestirn's Moon, chapter drafted (withheld); constellations' lines and planets as `points` in (sternzeit computes them). The old poetic word for the host of stars |
| `@himmelszelt/nachtgestirn` (the Moon's disc: Hapke's reflectance law over NASA's maps, earthshine, lunar eclipses, over a sky in cd/m²) | `packages/nachtgestirn` | pass (supersampled, rays bent and dimmed by a table of the air over the disc, soft shadows marched through LOLA's heights, the map tinted to the Moon's color), maps shipped in `packages/nachtgestirn/maps` (`pnpm data:maps` from the CGI Moon Kit, color and 64 ppd heights at 512, 1K and 4K), metering, the live figure, whose sky dunstkreis lights by the Moon, and sternzeit's Moon view textured, done; chapter drafted (withheld) |

**sternwarte** is one site for all libraries, structured like a blog with one chapter per library:
explains the techniques, showcases them, makes them explorable (WebGPU canvases, zdog
visualizations, sliders/buttons, code examples). Plus a generated API reference (TypeDoc to
Markdown). Terms are explained only as hover tooltips, in the text (`<Term>`) and in tables, from one
site-wide glossary (`site/src/data/glossary.json`); no glossary pages, no per-package GLOSSARY.md.
Sources are cited with `<Cite>` and listed at the end of each chapter (`site/src/data/references.ts`).

**sternzeit is the blueprint for every chapter.** How a chapter is structured and written (voice, spelling, numbers,
terms, figures, captions, code examples) is in `site/WRITING.md`: read it before writing or editing any chapter text.

Final showpiece: one comprehensive demo
combining sun, moon, atmosphere, stars, clouds. Audience: developers who want to use the
libraries; should be a joy to read, educational, and nerdy. Hard requirements, non-negotiable:
runs locally with a single command, deploys as static files to GitHub Pages, no other hosting.
No per-package dev pages: a library is developed and debugged in its chapter, which imports its source directly.
`pnpm dev` and the published site differ on purpose: a chapter with `draft: true` in its frontmatter (all but sternzeit
for now) is shown in full under `pnpm dev` and published as a placeholder like a planned one, and `<Planned>` figure notes
render under `pnpm dev` only. Both switch on `import.meta.env.DEV` (see `site/src/lib/chapters.ts`).

**No cross-module hard dependencies.** `dunstkreis` doesn't depend on `sternzeit`, it takes a
sun/moon direction vector + time as plain inputs. Whoever embeds it computes that vector however
they like. Keep this decoupling for every future module too. One exception, at build time only: a package may bundle a small
piece another owns, as a dev dependency inlined into its `dist` (dunstkreis: helldunkel's tone curves and EV100 math,
rundbild's cube map layout and mip pass, through their `/wgsl` entries or as functions its bundler inlines; gewoelk: dunstkreis' camera rays and helldunkel's tone curves). One source, and npm users still install one package.
Generic math with no natural owner that a second package needs (hashes, noise, turbulence, phase functions, a workgroup's
sum) moves to `reisszeug/` instead: plain files, no package, imported by relative path and inlined by each build. Its
identifiers are prefixed `rz`/`Rz`/`RZ_`, and each package renames them to its own with `prefixed(chunk, "gw")`; see
`reisszeug/README.md`.

**Directions are ENU** (x east, y north, z up, right-handed) in every package: sternzeit's
`horizontalToDirection` and `moon.sunDirection`, dunstkreis' `sunDirection` input and view rays. Azimuths are
compass azimuths (from north through east). A y-up engine converts with `(x, z, -y)`.

**Dropped from the port:** the original's stateful OOP facade (`AbstractAstronomy` to
`Astronomy`/`Astronomy2`, holding mutable time/lat/lon). Everything is plain functions instead,
simpler, tree-shakeable, no hidden state. Don't reintroduce a class hierarchy when porting more of
`astronomy.cpp`.

**Precise + fast variants.** The original ships both a Meeus-precision implementation and a
cheaper Jensen et al. approximation for sun/moon/earth/sidereal-time math (`sun.cpp` vs
`sun2.cpp`, etc.). Port both as a pair of functions (see `meanSiderealTime` /
`meanSiderealTimeApprox` in `sternzeit` for the established naming pattern), not just the precise
one.

## Local dev setup

Open this directory as a plain VS Code folder (single root). `pnpm install` at the root installs
everything; one `pnpm-lock.yaml`, one `biome.json`, one `tsconfig.base.json` (each package's
`tsconfig.json` extends it). Cross-package dependencies use `workspace:*` (e.g. dunstkreis' tests
use sternzeit), which pnpm rewrites to real version ranges on publish.

Root scripts: `pnpm dev` (site at http://localhost:4321/), `pnpm build`, `pnpm typecheck`, `pnpm test` (recursive), `pnpm assets` (downloads the data files not checked in), `pnpm data` (remakes the shipped data from its sources; one file each by a package's `data:*` scripts, e.g. `pnpm data:tycho`), `pnpm lint`, `pnpm format`, `pnpm clean` (removes everything generated, including `node_modules`).

## Tooling (same across every `@himmelszelt/*` package)

- **TypeScript**, strict, ESM-only (`type: module`, no CJS output).
- **pnpm** as the only package manager (no npm/yarn).
- **Rolldown** (+ `rolldown-plugin-dts`) as the bundler, chosen over tsup after comparing
  GitHub activity/stars; Vite itself is migrating to Rolldown internally.
- **Playwright** as the *only* test runner, including pure-math unit tests (no Vitest). Test files
  that never touch the `page`/`browser` fixtures run with zero browser overhead, so this doesn't
  cost anything for e.g. `sternzeit`'s golden-value tests, and it unifies with visual-regression
  tests once there's something to render.
- **Biome** (not Prettier/ESLint) for formatting + linting. Needs the `biomejs.biome` VS Code
  extension installed manually. Config: 4-space indent, 120-column line width, `formatOnSave` on.
- **Shared config lives at the root** (`biome.json`, `tsconfig.base.json`), not in a config package.
- **Astro** for the site (`site/`): content collections + MDX per chapter, zero JS by default,
  every interactive demo is an island. Only acceptable as long as it stays static-exportable to
  GitHub Pages and runs locally with one command. The site pins TypeScript 6: `astro check` needs the
  programmatic compiler API, which TypeScript 7 (native) does not ship yet.
- **MIT license**, no NOTICE/BSD-carryover needed. The user is the sole author/rights-holder of
  the original osgHimmel work (his own thesis, not employer-commissioned), so relicensing is his
  call. All code is MIT (libraries, site code, the chapters' code examples); the chapters' prose, the figures' captions
  and the figures themselves are CC BY 4.0; material by others keeps its own terms. `site/LICENSE.md` spells it out:
  list any new third-party asset there.

## Working conventions

- **Never commit without explicit approval in the moment**, even for setup/scaffolding work.
- No em-dash characters anywhere: not in code, comments, docs, or commit messages. Use a comma,
  colon, parentheses, or split into two sentences instead.
- Prefer one-line code and comments (including JSDoc) whenever it fits ~120 columns and stays
  readable; don't wrap just because that's how it was first typed.
- Large binary/data assets (e.g. the ~9k-star catalog in `sternzeit`): keep a checked-in CSV as
  the human-readable source of truth, generate a binary (flat `Float32Array`, matching whatever
  precision the original C data actually had, don't over-precision to float64) via a dedicated,
  rerunnable package script. One-shot conversions (e.g. extracting data out of vendored original
  C++ source) don't need to stay as a repo script once their output is checked in.
