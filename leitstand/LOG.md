# Log

One paragraph per session, newest first: what was done, what is next.

## 2026-11-28

Set up the leitstand. Eight agents reviewed the whole scope (API of all seven packages, compositing and the sparse
tier, npm release readiness, the chapters and the site); their reports are in `reviews/`, turned into task files in
`tasks/`. The matrix in `status.json` is filled from them, the roadmap proposes eight milestones, and the dev-only
page `/leitstand` shows all of it. Headlines: the frame contract is about 80 % there but unwritten, and what is
missing (who exposes, who finishes, what alpha means, where the camera lives, depth) is what composition needs; the
sparse tier is realistic without clouds and needs a cloud path that does not exist yet; no package is publishable
(licenses, types, tooling); gewoelk needs the most. Removed a stale agent worktree and kept its unapplied patch in
`reviews/patches/`. Uncommitted in the repo outside `leitstand/`: the page (`site/src/pages/leitstand/`,
`site/src/lib/leitstand.ts`) and a line in `CLAUDE.md`. Next: Daniel's answers in `REVIEW-QUEUE.md`, then M1: measure
the hero whole (needs an idle GPU), draft `FRAME.md` and `API.md`.

Later the same day. Daniel decided: the roadmap's order, 16-bit floats inside a frame with a precise mode as an
option, one consolidated entry point designed on moep first, no third cloud model but sampling per kind of cloud, and
assets as an eighteenth criterion. Done: the hero's per-frame CPU ray traces are gone (co-002, f29b3dc, some 4 ms a
frame down to 0.1 to 0.3); the page, `CLAUDE.md` and the retiring of `PLAN.md` are committed. Drafted for his reading:
`FRAME.md` (Fable) and `API.md` (Opus). Next: his reading of both (Q-18, Q-19) and the answers still open in
`REVIEW-QUEUE.md`; the hero measured whole once he frees the GPU (co-001); then M2 starts with helldunkel and rundbild.

Evening. Decided by Daniel: `output: "display" | "scene"` on every pass, the meaning of the budgets, presets in every
package, one vocabulary for glows with the veil applied once in the finish, no bloom, every family rule but the
report's shape (fam-018), constellation lines as light in the sky inside the stars pass and free when off, the old
sheets out of gewoelk, and extras (contrails, rainbows) only where they are really cheap. Done and committed: bloom
removed (199eff1), every GPU package publishes binding-free snippets through `./wgsl` only (c15a372). Done, waiting
for the word to commit: the old sheets removed from gewoelk, pictures identical. Started, four agents: sternenheer
(`halo` to `spread`, lines free when off), rundbild and helldunkel (lifecycle, two encodes per submit, the additive
tasks), and an audit of what gewoelk's extras cost. Next: their results reviewed and committed one by one, then
helldunkel's white balance rename (hd-002) across the packages, the WGSL declarations (fam-014), the browser tests
(site-030); still waiting for Daniel: `FRAME.md`, `API.md`, fam-018 and an idle GPU for co-001.
