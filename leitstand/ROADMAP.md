# Roadmap to 1.0

Milestones in order. A later one may start early where it does not depend on an earlier one, but an API is frozen only
once the contract it follows is. **Status: the order was approved by Daniel on 2026-11-28.**

## Now

M2, freezing the APIs. M1 is done but for the details of the report (fam-018): the hero is measured, the frame
contract's and the conventions' choices are decided. In work: the star tiers from Tycho-2, the cleanup of
figure-only code, then the contract's adoption package by package.

**Configured in parts, first (Daniel, 2026-12-05).** Every library can be set up from plain, partial config objects
(JSON, YAML), one part per library; the moment and the place are the application's and in no library's part; there is
no single config and no package over all of them (`API.md` D9). It is part of each package's API, so it is settled
before anything else is frozen further: one additive pass over the six frozen packages by the design's table of gaps
(`reviews/2026-12-05-configurator-design.md`), and gewoelk's freeze takes it in from the start.

## M0 Leitstand (done 2026-11-28)

The first round of reviews (API per package, compositing, release readiness, site inventory), this folder, the tasks,
the matrix and the page.

## M1 Measure and agree

What everything after is judged against, and the two documents every API follows. No library API changes.

- The hero measured whole at 2560x1440, per stage (co-001), and the per-frame CPU ray traces gone (co-002).
- `FRAME.md`, the frame contract (co-004), and `API.md`, the family's conventions (co-005, `tasks/family.md`):
  drafted by Claude, approved by Daniel.
- The decisions each review asks of Daniel, answered (`REVIEW-QUEUE.md`).

## M2 Freeze the APIs

Every P0 of the API reviews, package by package, with the contract adopted in the same pass (co-006 to co-010), so
each package breaks once. Order by dependency: helldunkel and rundbild (the others inline them), sternzeit,
dunstkreis, sternenheer, nachtgestirn, gewoelk last, since it changes most.

- Per package: P0 tasks, the family rules, README and chapter examples brought along, tests green, a changelog entry.
- gewoelk in the same milestone but as its own block: old sheets out, one quality system, one description of the low
  place, `createClouds` or its equal, the two-level presets.

## M3 Compose

- The umbrella package and Example 1, the whole sky ray marched (co-011, co-012).
- The fused fast tier: parts, cirrus and one cloud layer with baked light, measured against 1 ms (co-013 to co-015).
- Example 2, a rasterized scene under the sky: lights, IBL, sky fill, aerial perspective, clouds against depth,
  cloud shadows (co-016 to co-021). Both on moep with a cost readout (co-022).

## M4 Weather

The presets worked out, each one checked against photographs at several times of day, in both cloud models and
in both examples. Depends on M2's gewoelk block and on M3's lighting from dunstkreis.

## M5 Harden

Since 2026-11-29 a package's hardening starts as soon as its API is frozen, beside the other packages' freezes; M5
is what is left of it at the end.

Per package, the library criteria that are not API: one more correctness check, a state of the art check (Fable),
tests that would catch a regression (GPU tests in CI or a documented local gate, image comparisons), sources cited
in the code, P1 and P2 tasks, benchmarks on an idle GPU.

## M6 Chapters

Per chapter: missing figures and the end showcase, benchmarks on the page, the text against `WRITING.md` and
`FACTS.md`, the UX redesign finished, downloads, then **Daniel's peer review by hand**, one chapter at a time, in the
site's chapter order. A chapter drops `draft: true` only with his sign-off.

## M7 Release

Licenses and third-party notices, package.json and tarballs, changelogs, the publish workflow with provenance, the
API reference, the landing page redesigned around Example 1, moep removed, a publish dry run, then 1.0.0 of every
package and the site with every chapter. Nothing is published to npm before this point (Daniel, 2026-11-29): not a frozen
package on its own, not before the chapters and the clouds are refined.

## After 1.0

Features parked on purpose, with what was found and the sources: `AFTER-1.0.md`. Nothing of them before the release.
