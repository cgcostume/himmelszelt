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

## 2026-11-29

Night, stopped for a shutdown. `main` is pushed at its tip and CI green. Frozen today: sternenheer and nachtgestirn,
so six of seven packages; gewoelk has two of six passes. Landed today besides: the Milky Way's swap and four star
tiers, sternzeit's planets, `Date` as UTC and `elongation` as the separation, helldunkel's night vision, the clear-day
air with its haze figure, the twilight table at all heights, the site's ramp off, clouds through clouds, the 32 km
cloud tile read twice, far clouds popping, the night clouds of gw Fig. 1, the Moon's disc at 0.158 and Earth's albedo
at 0.242, sternenheer's hardening pass, the Milky Way's ledger, its map out of the npm tarball, and a star's light
conserved off the view's axis.

To resume:

- **Open with Daniel**: Q-92 (the Moon's shimmer by dunstkreis), Q-93 (night clouds, the extra stop), Q-95 (the editor:
  its core in M3, the milestones' order, the engines), Q-96 (the assets repository's uncommitted changes; blocks
  publishing, sh-083), Q-97 (the softness presets against their cost), Q-98 (the ledger, to look at), Q-99 (the
  umbra's default: the factor of Q-90 puts the 2008 photographs two stops off), Q-100 (stars off the axis, to look
  at), Q-101 (the spread's curve out of the light), Q-61, Q-63, Q-71, Q-87, Q-91.
- **Work trees with unlanded work**: `.claude/worktrees/gw-softness` (`work/gw-softness`, the softness dial, complete,
  waits for Q-97; the 0.3 presets by the script `gw-softness/presets-low.py` in the kept scratch) and
  `.claude/worktrees/gw-dark` (`work/gw-dark`, a WIP commit: the dark clouds of the hero, gw-128). The second one's
  successor starts from `.claude/worktrees/gw-dark/.handover/HANDOVER.md`: both causes are found and built, what is
  left is to verify, remove the debug hooks, pictures and the report.
- **The session's scratchpad was under `/tmp` and is gone after the reboot.** Its scripts and small files are kept at
  `/home/daniel/.claude/projects/-mnt-data-Development-himmel/keep/scratch-2026-11-29/`: `AGENT-RULES.md`,
  `clean-check.sh` (the full check in a detached work tree before a push), `check.mjs`, `card.py` (writes a question
  card only in a shape the page can draw), `ignored-assets.txt` (what a new work tree needs copied in), and the agents'
  folders that the reports cite as S. Copy the first five into the new session's scratchpad and mend the paths inside.
  The cards' pictures are backed up at `/mnt/data/Development/himmelszelt-leitstand-bak/`.
- **Next without Daniel**: finish gw-128; gw-129 (the afterglow under clouds has become less: compare with a commit of
  2026-11-28); sh-106 only after Q-101; gewoelk's pass 3 after Q-61 and Q-63; dk-062 (the night sky's floor);
  sz-067 (tree shaking from dist).

## 2026-12-05

Resumed after the shutdown. Daniel asked for three things: the rows of helldunkel, rundbild and sternzeit brought to
"to check" in what is not API (state of the art, composable, scalable, sources, docs, licenses, assets), sternzeit's
chapter gone through whole before his own reading, and a start on the configurator (Q-95), which is a track in the
matrix now. Five agents: one per row, one for the chapter, one for the configurator's design and a first core in the
work tree `work/configurator`. The scratch scripts are restored into this session's scratchpad.

## 2026-12-06

Decisions on open cards and gewoelk's visible faults. Answered: Q-110 (the lens' veil by default), Q-125
(`dunstkreisRequirements`), Q-134 (no option fit: a test scene first, gw-139), Q-135 (dirty and `prepare()`, merged
as fam-024 for sternenheer, nachtgestirn and dunstkreis; gewoelk follows with its freeze), Q-136 (blue noise and box
filter on), Q-87 (stays for now), Q-96 (the assets repository brought up to date). Committed: gewoelk's fixes of three
review rounds without an approval of the look, gw Fig. 14's own play button, the Yale catalog's terms worded by what
we do.

To resume:

- **First, by Daniel's word**: fam-026, code complexity library by library: metrics first (McCabe, nesting, bindings
  a shader, options a pass), to find outliers and smells, no rules;
  before 1.0 only the very obvious is mended, the rest waits for 1.1. The settled libraries before gewoelk.
- **The assets repository** has one local commit, not pushed: the manifest with every file, README, LICENSES.md,
  notices, scripts. Daniel's word is needed for the push and, apart from it, for publishing four releases (the four
  star tiers, the Milky Way's maps with the cells, Tycho-2's supplement, the Yale catalog). Unchecked: whether the
  README's `hipparcos.bin.gz` and `tycho.bin.gz` are still offered beside the tiers; it also names exact counts and
  sizes, against the rule for docs.
- **The test scene (gw-139)** was an agent's work in progress in the main tree at the session's end: `lab/scene.ts`,
  `lab/scene.comp.wgsl`, and its parts of `Clouds.astro`, the figure's `clouds.ts` and `gewoelk.mdx`, all uncommitted.
  It added a getter `cloudsDepth` to the library's cloud pass, left out of the commit: an API change that needs
  Daniel's ok. Its report was not in yet; check its pictures before any fix of puffs against towers.
- **Open with Daniel**: Q-132 (one ground shadow, the puffs' light), Q-137 (a design review of one march through
  both cloud sources), as-008 (the Yale catalog's derived files are still in the public repository's git), gw-140
  (gewoelk's source is hardly readable, his words), and Q-122, Q-128, Q-99, Q-113, Q-116, Q-61, Q-71, Q-93.
- **Next without Daniel**: gewoelk's reference pictures once from committed sources in a clean work tree; helldunkel's
  veil in the display pass (hd-041) at 0.005, then dk-082; fam-025 (exact numbers out of the READMEs); dk-084; gw-136.
