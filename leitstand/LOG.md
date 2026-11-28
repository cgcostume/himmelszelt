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
