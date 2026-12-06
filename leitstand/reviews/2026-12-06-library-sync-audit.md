# Library sync audit before the freeze, 2026-12-06

Task `lib-audit`, shared main tree, read-only but this file. Six libraries: helldunkel, rundbild, sternzeit, dunstkreis,
nachtgestirn, sternenheer; gewoelk left out. Sources: the six reports of 12-05 and 12-06, commits `781589f^..HEAD`,
`leitstand/` (tasks, DECISIONS, cards, API.md, FRAME.md, LOG, BRAINDUMP, status.json), the packages' code and docs.

## How it was checked

- `pnpm --filter @himmelszelt/<name> test` for each of the six (builds each dist first, in the order hd, rb, sz, dk,
  ng, sh, so every bundled copy is fresh): all pass. hd 27 passed / 47 skipped, rb 21 / 66, sz 259 / 0, dk 64 / 95,
  ng 38 / 44, sh 47 / 58. sternenheer ran against its **uncommitted** tree (stars.ts, loaders, tests, README,
  CHANGELOG, package.json). The surface and API snapshots (rb `tests/surface`, sz `tests/surface.ts`, dk and sh
  `tests/surface.d.ts.txt`, ng `tests/api.d.ts.txt`) match `dist`; helldunkel has no surface snapshot, only
  `readme.spec.ts` and `dist-types.spec.ts`. No GPU test run.
- `pnpm -r --no-bail typecheck`: the six packages clean; gewoelk 3 errors in `tests/softness.spec.ts` (expected, the
  other agent's); the site 5 errors, all in `site/src/components/gewoelk/*` (`softness`, `profileDepthKm`: gewoelk's
  dist against its in-progress source, also the other agent's). Nothing in the site calls a renamed or removed name of
  the six. (The plain `pnpm typecheck` stops at gewoelk and never reaches the site; `--no-bail` was needed.)
- Tasks sampled in the code, not by the tick: hd-059 (`pending`), hd-060, rb-052 (`rbFinite` in 4 of 7 pass shaders,
  mip/bc6h/splitsum rightly not), dk-066 (`cube?: { size? }`), dk-070 (`raymarch.wgsl:187`), E4/E8 in dk, ng-017
  (`vec.ts`, aliases gone), ng-051 (`ngSunUncovered`), ng-057's `memoryBytes`, sh-105, sh-108, sh-109
  (`compose.comp.wgsl`, 35b33e3), sz-073 (`seasonalDeltaT`), sz-074 (28 export keys), Q-91, Q-106, Q-109, Q-111, Q-112.

## A. Planned library fixes that are missing

1. **hd-047, nachtgestirn's copy of `ev100FromLuminance`** (floor 1e-6 against helldunkel's 2^-32):
   `packages/nachtgestirn/src/orientation.ts:221-225`, caller `:240`. Still there. helldunkel's report gave the exact
   edit; ng's report recommended it "with pictures"; no task in `tasks/nachtgestirn.md`. The annotation in
   `tasks/helldunkel.md:224` names lines 230-234 and 249, moved since c61afdb.
2. **dk-024, the hashes to reisszeug**: not applied; blocker gone (sternenheer's agent done). Prepared in
   `S/dk-row/dk-024-reisszeug-random.wgsl` and `dk-024-NOTES.txt`. Needs sternenheer's two call sites renamed too:
   `packages/sternenheer/src/wgsl/bin.comp.wgsl:344` (`dkHashUniform`) and `:442` (`dkHash`). No picture moves.
3. **rb-013, `spiral.wgsl` to reisszeug**: not done; its blocker (dunstkreis under edit) is gone. The two files are
   the same code up to the prefix and their header comment (`packages/rundbild/src/wgsl/spiral.wgsl`,
   `packages/dunstkreis/src/wgsl/spiral.wgsl`).
4. **dk-056, the stable sine in `hz`** (`reisszeug/hz.wgsl:81-83`), planned "with the next remake of the stars'
   references": sternenheer's references were remade twice today (273a171, 35b33e3) without it. Window missed; the
   next remake must carry it or it waits for M7.
5. **dk-067, the ground-light gather spread out**, planned "with the next remake of the references": dunstkreis'
   references were remade in f3585b2 without it. Same.
6. **The configurator's `sunDirection` rename (Q-106)**: work tree `.claude/worktrees/configurator`, branch
   `work/configurator` (3 commits ahead, 45 behind main), still passes `sunDirection: frame.moon.sunDirection` to the
   Moon pass at `site/src/lib/himmel/himmel.ts:323` (and `at.ts:34` names the field `sunDirection`). It breaks the
   typecheck once rebased onto f3ec50c. No task names it.
7. **API.md wording, D5 and F2** (dk-068, dk-059, both P1, caller-decidable): not written. D5 still has no exception
   (`leitstand/API.md:181-184`), F2 no shape for `rebuildTolerance` (`API.md:305-310`). Text ready in
   `reviews/2026-12-05-dunstkreis-row.md:98-106`.
8. **`scripts/deltat-check.mjs` for sternzeit**: not created; sternzeit's report recommended it as a repo script beside
   `deltat-from-iers.mjs` (the Bulletin A comparison, today only in `S/sz-fixes/work/step.ts`, which a reboot clears).
   sz-071 (`tasks/sternzeit.md:228`) does not mention it.
9. **E4 in nachtgestirn's `update`**: `update(patch, encoder)` records the shadow map's compute pass
   (`packages/nachtgestirn/src/moon.ts:1011`, through `plan()` at `:1070`) but takes no `{ timestampWrites }`. E4 is a
   decided rule (`API.md:253`) and dunstkreis built exactly this on 12-05; ng-057 files it as "the owner's". Additive.
10. **E8 and E11 in helldunkel**: none of `DisplayPass`, `MeterPass`, `ExposurePass` has `memoryBytes`
    (`packages/helldunkel/dist/index.d.ts:255, 417, 496`), and there is no `helldunkelRequirements`. Every other GPU
    package has both. No task in `tasks/helldunkel.md`, not classed in either helldunkel report.
11. **E11's name in dunstkreis**: `skyRequirements`, where E11 says `<package>Requirements` and rb, ng, sh follow it.
    No decision records the exception. A rename of a frozen export: owner's call.
12. **D9's "exports its defaults as one frozen object"** (`API.md:224-226`, co-046 P0 open): only dunstkreis has
    `DEFAULT_*` objects (and not for `SkyParams`); helldunkel (but `DEFAULT_ADAPTATION`), rundbild, nachtgestirn and
    sternenheer export no defaults object for their params. co-047 (the plain-data part) is done; this half sits only
    in `tasks/compositing.md:151`, in no library's file.
13. **nachtgestirn `readme.spec.ts`**: ng's report, question 2, "yes, next" (caller); not built, no task.
14. **dk-077, the README's 408 km costs** (`tasks/dunstkreis.md:209`): measured, the README still states 0.64, 0.92,
    1.79 ms without the view. A docs fix doable now.
15. Low: sternzeit's hardening "Left, as tasks" item, a star's declination passing 90° under linear proper motion near
    the pole (`reviews/2026-11-29-sternzeit-hardening.md:162-164`), was never filed; sz-059 covers parallax and radial
    velocity only. Not reachable for real stars within 1900 to 2100.

## B. Out of sync

### Tasks

- **sh-109 open** (`tasks/sternenheer.md:419`, uncommitted file) though fixed and committed in 35b33e3 (Q-121).
- **dk-070 ticked** (`tasks/dunstkreis.md:194`) but its only annotation says "Prepared, not in the tree"; no done line
  for f3585b2 and the remakes.
- **ng-051** (`tasks/nachtgestirn.md:195`): title still names `typicalUmbra` (gone since the freeze); no line that Q-119
  accepted the limb darkening.
- hd-047's line numbers (A1 above).
- `tasks/family.md:15-37`: fam-003 to fam-009 open P0/P1 with "Today" notes about the six that are no longer true
  (dk encode without timestampWrites, rb passes without destroy, hd/rb/sh writeBuffer in encode). Rightly open for
  gewoelk, but the text misleads.
- Row leftovers with no task: ng's reflow of 40 lines over 120 columns and sh's 44 (the reason both `quality` cells stay
  wip); counted today also hd 33, rb 28, sz 17, dk 81 lines over 120 in `src` (dk's `quality` is "check"). ng's
  `assets.json` hash mismatch, confirmed: `maps/moon-height-seen-2k/4k/8k.webp`, `moon-roughness-seen-2k/4k.webp`.
  ng's `maps/LICENSE.md` says the roughness maps are "made on request, not shipped" while six are in git.

### Matrix (`leitstand/status.json`, uncommitted)

- `:169` helldunkel api: "Left: ... the site's adoption (hd-045)": hd-045 ticked.
- `:197` helldunkel sources: "Unverified: the veil's pigment value 1.2 ... (hd-063, Q-111)": hd-063 ticked, Q-111 took
  the name away.
- `:243` rundbild api: "Left: the site's adoption (rb-038), the chapter's passage (rbc-011)": both ticked.
- `:267` rundbild tests: "86 GPU tests": the report says 87 with the finite test.
- `:341` sternzeit tests: "186 tests": 259 today (report and this run).
- `:391` dunstkreis api: "Open with Daniel: Q-40, Q-48, Q-68": all three answered.
- `:415` dunstkreis tests: "145 GPU tests": 158 passed, 1 skipped (report), 159 total here.
- `:465` nachtgestirn api: "Open with Daniel: the shimmer's look (Q-92)": answered 12-04/05 (DECISIONS:18).
- `:551` sternenheer correct: "found: ... judges the deep stars twice (sh-109, Q-121)": fixed in 35b33e3.
- `:567` sternenheer sources, `:579` npm, `:607` assets: not updated to the 12-06 report's proposals (sources audited
  2026-12-06; npm 28 files, 743 kB, not "33 files, 5.5 MB"; assets "Three tiers ... the site still loads the old
  files" against four tiers and every local file matching `assets.json`).
- Cosmetic: the uncommitted diff also reflowed `"states"` to one value a line.

### Docs

- `leitstand/DECISIONS.md`: "newest first", but every 12-05 and 12-06 decision from line 280 on (Q-104/108, Q-91,
  Q-111, Q-112, Q-105, Q-106, Q-107, Q-118, Q-119, Q-117, Q-109, Q-121, Q-120, Q-98, Q-97) sits at the end under the
  `## 2026-11-28` heading; the `## 2026-12-05` section at the top has only seven of them.
- `leitstand/API.md`: A1 (`:31-33`) still allows sternzeit only `.` and `./approx`; sternzeit now has 28 export keys
  (sz-074 ticked). The "Today:" lines describe 11-28: A1 "gw, sh, ng have none" (sh and ng have `./wgsl`), A2 "all six
  do" (none of the six does now), E4 "none in dk, hd, rb", E7, E8 "only gw", E11 "only dk".
- `leitstand/FRAME.md`: R7.3 (`:195`) still says "else through a render pass" (hd-061). The "Today:" lines at `:24,
  :104, :165, :181, :203, :249, :269` describe the pre-freeze state ("no display pass", rundbild "no specular", dk
  "exact float keys"), against the file's own rule at `:5`.
- `packages/sternenheer/data/README.md:3-30` ships in npm (`files`) and still describes `brightstars.*` with
  `loadCatalog` and `loadFaintStars`, both removed (CHANGELOG "Removed").
- `packages/sternenheer/CHANGELOG.md`: lacks today's sh-108 (round centers) and sh-109 (deep stars judged once), both
  change the look.
- `CLAUDE.md:35`, sternenheer's row: "catalog and maps shipped in `packages/sternenheer/data` (`pnpm data:catalog`,
  `pnpm data:milkyway`)": the Milky Way's maps left npm (Q-86) and `data:catalog` makes the old catalogs only;
  "planets pending (sternzeit computes them)": the library draws planets as `points` since the freeze (README:70, 156).
  The other five rows hold; sternzeit's omits planets and the subpaths, not false.
- `packages/nachtgestirn/README.md:163`: the eclipse example reads `sunDirection` and `geocentricMoonDirection`, defined
  nowhere in the snippet (no README compile test, A13).
- The READMEs otherwise name what `dist` exports and nothing gone: `MeterFocus` (no `MeterFocusRadians` anywhere),
  `SPECULAR_SAMPLES`, `cube: {}` in dk, `sunDirectionFromMoon` in ng; each package's readme test passes.

### Cards

- Owner decisions the reports raised with **no Q-number** (the rule: every decision for Daniel gets one): sz-074 vs
  A1; hd-061's R7.3 sentence; dk-062 airglow and zodiacal light (task says "needs a Q-number"); dk-063; ng-028's limb
  cost; ng-057's rest (report(), dials, tolerances, CHANGELOG); ng's mirror upload and hash mismatch; sh-056
  (`prepareLines()`); Q-91's "0.7 px until judged in motion" has no task or card for the judging.
- Q-99's first picture (`site/public/leitstand/Q-99/umbra-candidates.png`) predates c61afdb: the eclipse row's
  penumbra has since darkened (Q-119); the umbra itself moved 1 step only.
- Every `pictures[].file` of the nine open cards exists under `site/public/leitstand/`. No open card of the six was
  settled by today's work. Every answered card of 12-05/12-06 is in DECISIONS.md; Q-114 and Q-115 (editor) are in
  neither DECISIONS nor a task, site matters.

### Cross-package and references

- Bundled pieces are imports, not copies: dk imports helldunkel's `glare, tonemap, vision, whitebalance` and rundbild's
  `cube` and mip pass; ng and sh import dk's `air` (sh also `seeing`) and helldunkel's snippets; each dist was rebuilt
  in dependency order by this run, so none is stale. Real copies: ng's `ev100FromLuminance` (stale, A1); ng's
  `NG_SUN_LIMB_ALPHA` (`surface.wgsl:71`) equals dk's `dkSunLimbDarkening` alpha (`sun.wgsl:88`) today, no test pins
  them together; helldunkel's meter layouts are pinned to rundbild's by hd-032's test.
- References after dk-070 (f3585b2, made 16:36Z): dunstkreis remade in it; sternenheer remade at 17:46Z, manifest
  `commit` c61afdb, so over the new march (Q-117's answer says so); gewoelk: HEAD's manifest is of 11-29 with the old
  dunstkreis dist (`ecdee8...`), the work tree's (uncommitted, the gewoelk agent's) is remade at 17:52Z on dunstkreis
  dist `d9e22aff...`, the same as dunstkreis' own. nachtgestirn's references draw no dunstkreis sky
  (`tests/reference.ts` imports none), so dk-070 does not touch them; they were remade 12-05 for ng-051.

## C. Open and rightly so, waiting for the owner

- Cards: Q-99 (umbra level, ng-051), Q-110 (veil, hd-041, hd-064, dk-055, ng-058), Q-96 (assets repo, sh-083,
  ng-042/ng-056), Q-113 (sternzeit chapter); Q-61, Q-87, Q-93 (gewoelk), Q-71 (rb Fig. 2), Q-116 (editor).
- Looks: dk-063 (Rayleigh column, horizon refraction), rb-047 (level spacing, after 1.0 recommended), ng-028/ng-053
  (limb cost), sh-055, sh-075, sh-082, sh-092, sh-095, sh-101 (each moves pixels), hd-056.
- API or rule changes: sz-074 vs A1, hd-061 vs R7.3, dk E11 name (A11), sh-056, sh-013 (D1), sh-098, fam-018
  (`report()`), ng-057's rest; caller-decidable but untaken: hd-055 (leave AgX), sh-023 container (no).
- After 1.0 by decision: hd-052, rb-046, rb-048, sz-056 to sz-059, sz-068, dk-032, ng-024, sh-032 to sh-034, sh-060,
  sh-078. Waiting on others: dk-054 (co-045), dk-055 (hd-041), ng-058 (hd-041), sh-068 (dk-027), sh-069 (site).
  Release: sz-071, sz-076, ng-041, sh-054, sh-093, G4 changelogs (only sternenheer has one).
- sternenheer's uncommitted fixes: the owner has not tested them; all CPU tests pass on them.

## D. Not checked

- GPU tests and reference pictures (not run, as asked); the figures on the site.
- The assets mirror and the assets repository (Q-96); the hash mismatch was checked against local files only.
- dk-076 (Baumbach's years), sh-070 (Schmidt-Kaler's table): need the sources.
- Whether the configurator branch builds today (only read).
- The 2026-11-29 state-of-the-art reviews finding by finding: taken from the rows' walks (dk, ng, sh, sz, hd, rb rows)
  plus the five hardening reviews' "Left" sections, which are all filed but sternzeit's polar item (A15).
