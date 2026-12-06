# Release tasks

Sources: reviews/2026-11-28-release-readiness.md (release N: section 11, item N), the site inventory (site), PLAN.md.

## Licenses

- [x] **rel-001** [P0] Decide whether sternenheer may ship the Yale BSC's derived csv and bin, and record it in `packages/sternenheer/data/LICENSE.md`
      Closed 2026-12-06: decided by Q-11, no derived file ships, the unaltered catalog is read at load (sh-057). What is left in git is as-008.
      Source: release 1, section 5.
- [ ] **rel-002** [P0] Verify the terms of Khronos PBR Neutral, Wrensch's AgX fit, Narkowicz's ACES fit and Bruneton's spectral tables
      PBR Neutral reference code is Apache-2.0 (check whether hd's is a port); AgX matrices are verbatim; the ACES blog
      code states no license; dk's `spectral.ts` tables follow Bruneton's BSD-3 code, maybe facts only. Source: release
      2.
- [ ] **rel-003** [P0] Add third-party notices to the LICENSE of rb, hd, dk, gw, ng, sh, or ship a `THIRD_PARTY_NOTICES.md` in `files`
      rb: BC6H (MIT, Narkowicz 2015) and webgl-operate's golden sets (MIT, CG Internals); hd and every package inlining
      its tone curves (dk, gw, ng, sh): what rel-002 finds. MIT, BSD-3 and Apache-2.0 notices must travel with the
      copies, and must not live only in WGSL comments once rel-010 strips them. Source: release 3, section 5.

## package.json and tarballs

- [x] **rel-004** [P0] Add `publishConfig: { access: "public", provenance: true }` to all seven package.json files
      Done 2026-11-28 (551cacb). Provenance works only from CI with OIDC: a local publish fails by design (rel-023).
      A scoped package's first publish needs `access: public`. Source: release 7.
- [ ] **rel-038** [P1] nachtgestirn ships no license file for NASA's maps, only `maps/README.md`: add one as sternenheer's `data/LICENSE.md`
- [ ] **rel-039** [P2] sternenheer ships its whole `scripts/` folder; list what the `data` bin needs, as nachtgestirn does
- [ ] **rel-040** [P1] The GPU packages' d.ts need WebGPU types: say so in each README, or add `@webgpu/types` as an optional peer
      The declarations check passes on TypeScript 7, whose DOM library has WebGPU; older compilers need the types.
- [ ] **rel-005** [P1] Rewrite the `description` of sz and dk without "a TypeScript port of osgHimmel"; drop dk's `bruneton` and sz's `webgpu` keywords
      dk's description also says "Bruneton precomputed model", wrong: the tables are Hillaire's. sz's omits ΔT, eclipses
      and librations. Source: release 4, section 1.
- [ ] **rel-006** [P1] Add `bugs: { url: "https://github.com/cgcostume/himmelszelt/issues" }` to all seven package.json files
      Source: release 8.
- [ ] **rel-007** [P1] Add `engines: { node: ">=22" }` to sh and ng (their `data` bins), or to all seven
      Source: release 9. See decision 4.
- [ ] **rel-008** [P1] Point `homepage` of each package to `https://himmelszelt.dev/<name>/` once its chapter leaves draft
      Until then keep the GitHub README. Source: release 10.
- [ ] **rel-009** [P2] Drop `data/brightstars.csv` (374 kB, loaded by nothing) from sternenheer's `files`, or say in its README why it ships
      Source: release 18, section 2. See decision 5.

## dist and types

- [x] **rel-010** [P0] Emit d.ts for the WGSL string chunks so dist d.ts imports resolve (dk, gw, hd, ng, rb, sh)
      Done 2026-11-28 (551cacb): in a declaration a `.wgsl` import resolves to a string declaration, so no d.ts imports a chunk; `tests/dist-types.spec.ts` in every package typechecks a consumer of every entry with `skipLibCheck: false`.
      Seven d.ts files import `./spiral-*.js`, `./voxel.comp-*.js`, `./whitebalance-*.js` with no d.ts: TS7016 under
      `skipLibCheck: false`, and the `wgsl` namespace's members are `any` otherwise. Fix in rolldown-plugin-dts or emit
      one d.ts per entry. Affected: dk index and wgsl, gw index, hd wgsl, ng index, rb index and wgsl, sh index. Source:
      release 11, section 3.
- [ ] **rel-011** [P1] Strip WGSL comments at build time with a rolldown plugin in hd, rb, dk, gw, sh, ng; the source keeps them
      Comments are 16 to 29% of dist js (dk 105 kB). `rolldown.config.ts:24` has only `wgsl()` and `dts()`. Do it after
      rel-003 so no notice lives only in a comment. Source: release 12, PLAN (Tooling), site B.8.
- [ ] **rel-012** [P1] Make dk's `TRAINING_SPECTRA` loop and the spectral and color matrices lazy or `/* @__PURE__ */`
      Importing only `exposureFromEV100` keeps 2.5 kB min (`spectral.ts:113` `push`, helldunkel's sRGB/LMS matrices).
      PLAN's second case, the WGSL `.join()` in `wgsl/index.ts`, no longer survives. Source: release 13, PLAN, site B.8.
- [ ] **rel-013** [P1] Make gw's and ng's module-level `prefixed(...)` and `.join()` WGSL compositions and ng's `typicalUmbra` lazy or pure
      One small import costs gw 85 kB and ng 25 kB minified. Source: release 14, section 3.
- [ ] **rel-014** [P2] Make sternzeit's nutation `flatTable(terms)` lazy so `julianDay` alone tree-shakes
      4.4 kB minified for one function today. Source: release 15.

## Docs and API reference

- [ ] **rel-015** [P1] Generate the API reference with TypeDoc and typedoc-plugin-markdown into the site, linked from each chapter
      Nothing exists: no dependency, config, script, page or `/api` link; `site/WRITING.md:23` defers details to it. Or
      drop the claim from CLAUDE.md. Source: release 28, site B.2. See decision 3.
- [ ] **rel-016** [P1] Rewrite the intros of `packages/sternzeit/README.md`, `packages/dunstkreis/README.md` and the root README without the port framing
      All three open with "a (TypeScript) port of osgHimmel". Source: release 5, section 4.
- [ ] **rel-017** [P1] Fix `packages/dunstkreis/README.md`'s `http://localhost:4321/himmelszelt/dunstkreis/` to `/dunstkreis/`
      The site has no `/himmelszelt/` base. Source: release 6.
- [ ] **rel-018** [P1] Add an `npm install @himmelszelt/<name>` line, a chapter link and a License section to all seven READMEs
      Only sh has a License section; none has an npm install line (ng only `npm install sharp`). Source: release 21.
- [ ] **rel-019** [P1] State in the READMEs of hd, rb, dk, gw, sh, ng that TypeScript before 7 needs `@webgpu/types`, or add it as an optional peer
      The d.ts use `GPUDevice` with no reference directive. Source: release 20, section 1.
- [ ] **rel-020** [P1] Document in the sh and ng READMEs that on-demand data lands in the installed package folder and may not survive reinstalls
      Exported URLs (sh `milkyway-8k.webp`, Hipparcos, Tycho; ng `MOON_MAPS_WHOLE`, `MOON_ROUGHNESS_WHOLE`, 2K/4K seen
      maps) point to files made by `npx @himmelszelt/<name> data`. Consider an `--out` default in the project. Source:
      release 19, section 2.
- [ ] **rel-021** [P2] Cite the source papers in the uncited files of rb, dk, gw, sh, ng, gw's march and up-rez and rb's `ibl.ts` first
      gw: `clouds.ts`, `layers.comp.wgsl`, `sheet.wgsl`, `voxel.comp.wgsl` (Nubis3, jump flood); rb: `ibl.ts`
      (Ramamoorthi and Hanrahan 2001), `rgbe.ts` (Ward), `ground.wgsl`, `panorama.wgsl`, `cube.wgsl`; dk:
      `transmittance.comp.wgsl`, `air.wgsl`, `atmosphere.wgsl`, `shimmer.*`, `exposure.comp.wgsl`, `groundgrid`; sh:
      `constellations.ts`, `halo.comp.wgsl`, `lines.comp.wgsl`; ng: `shadows.ts`, `shadow.comp.wgsl`, `surface.*`.
      Source: release 22, section 6.

## Release process

- [ ] **rel-022** [P0] Adopt changesets (or an equivalent) for versions and a CHANGELOG.md per package, shipped in the tarball
      No changelog and no version management exist. Write the 1.0.0 entries. Source: release 24, section 8. See decision
      2.
- [ ] **rel-023** [P0] Add a publish workflow: build, test, `pnpm publish -r --provenance` with `id-token: write`, tags and GitHub releases
      Run on a tag or the changesets release PR; needs an npm token or trusted publishing. Source: release 25, section
      8.
- [ ] **rel-024** [P0] Add a prepublish check: `prepublishOnly` build and test, publint, arethetypeswrong, a tarball file list snapshot
      Include an assertion that no `hipparcos*` or `tycho*` data is packed into sh. Source: release 26, section 8.
- [ ] **rel-025** [P0] Bump all seven packages to 1.0.0 together, pack, inspect the tarballs, publish
      Source: release 32.

## CI and tests

- [ ] **rel-026** [P1] Decide and set up GPU tests in CI (self-hosted GPU runner, or Dawn/SwiftShader on CPU for compile and readback)
      157 of 393 tests (40%) skip without a GPU, in CI too. Otherwise state in the release notes that they run locally
      only. Source: release 27, section 7. See decision 6.
- [ ] **rel-027** [P1] Add specs for ng `shadows.ts` and `umbra.ts`, rb `ibl.ts` (`createIrradiancePass`, `mixCoefficients`), dk `requirements.ts`
      Also dk `pass.ts`, which no spec references. ng has 3 spec files for 21 sources. Source: release 23, section 7.
- [ ] **rel-028** [P1] Add a consumer typecheck with `skipLibCheck: false` importing every package's dist entries
      Catches rel-010 regressions. Source: release 11.
- [ ] **rel-029** [P2] Add a tree-shaking check to the tests: one import per package bundled with `--minify` against a size budget
      Source: release 16, section 3.
- [ ] **rel-030** [P2] Add image comparison tests (`toHaveScreenshot`) for the GPU passes of hd, rb, dk, gw, sh, ng
      None exist anywhere. Source: section 7, section 10 gap 13.
- [ ] **rel-031** [P2] Run the site's Playwright tests (`pnpm --filter @himmelszelt/sternwarte test:browser`) in CI
      They need a real GPU and a dev server and are not part of `pnpm test`. Source: sections 7, 8.
- [ ] **rel-032** [P2] Make sternzeit's `test` script build first, or test against dist rather than src
      Source: section 1.

## Repo hygiene

- [ ] **rel-033** [P1] Add `.claude/` (or `.claude/worktrees/`) and `.bench/` to `.gitignore`, and exclude `.claude` in `biome.json`
      `pnpm lint` fails with "Found a nested root configuration" when an agent worktree exists; `.bench/` is ignored
      only by `.git/info/exclude`, so another clone would track `site/src/components/nachtgestirn/.bench/`. Source:
      release 30.
- [ ] **rel-034** [P2] Remove the unreferenced `site/src/components/sternenheer/moon/flicker-*.png` and the empty `packages/nachtgestirn/research/`
      The PNGs are 7 files, 1.2 MB. `site/src/pages/moep.astro` is site-001. Source: release 29, section 9.
- [ ] **rel-035** [P2] Fix the 23 site CSS lint warnings (21 `noDescendingSpecificity`, 2 `noImportantStyles` in `resolutions.css`)
      Source: release 31, section 9.
- [ ] **rel-036** [P2] Replace the deprecated `z` import in `site/src/content.config.ts` (10 `astro check` hints)
      Source: release 31, section 9.
- [ ] **rel-037** [P3] Review the lines over 120 columns per package (dk 127, gw 168, ng 74, sh 62) and wrap those Biome leaves that can be
      Mostly WGSL tables, URLs and strings. Source: section 9.

## Decisions for Daniel

1. Are the Yale Bright Star Catalogue's terms ("not altered") compatible with shipping derived csv and bin files in
   sternenheer? Recommended: HEASARC calls it a U.S. Government work, so ship the derived files and state the derivation
   and that question in `data/LICENSE.md`.
2. Which versioning tool: changesets, or versions and changelogs by hand? Recommended: changesets, since seven packages
   release together from one pnpm workspace and it writes the per-package CHANGELOG.md.
3. Is the API reference generated TypeDoc pages on the site, or a table of exports per chapter? Recommended: TypeDoc
   with typedoc-plugin-markdown into the site, as CLAUDE.md already promises, linked from each chapter.
4. `engines` on all seven packages, or only on sh and ng, whose bins need Node? Recommended: all seven, `>=22`, as CI
   runs Node 22.
5. Does sternenheer ship `data/brightstars.csv`, the human-readable source of truth that no code loads? Recommended:
   drop it from `files` and link it on GitHub from the README.
6. GPU tests in CI: a self-hosted GPU runner, Dawn or SwiftShader on CPU for the compile and readback subset, or local
   only? Recommended: try SwiftShader for the compile and readback subset first, and say in the release notes which run.
7. Does gewoelk get a `./wgsl` export like dk, hd and rb? It exports a `wgsl` namespace from `.` only.
