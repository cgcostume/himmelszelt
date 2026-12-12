# Braindump

Loose thoughts, questions and ideas. Daniel dumps anything under **Inbox**, in any form, no ID needed. Claude triages
at the start of a session: each entry gets an ID and moves to **Triaged** with one line on where it went (a task in
`tasks/`, a decision in `DECISIONS.md`, a review, or "parked"). Nothing is deleted, answered entries move to **Closed**.

## Inbox

(dump here)

## Triaged

- **B-001** (2026-11-28) Could star rendering be simpler or faster if constellations ("star signs") were not
  supported? It felt like they shaped the shader and pass design a lot.
  Where: asked in the sternenheer API review, see `reviews/2026-11-28-api-sternenheer.md`, section "Constellations:
  cost and options". Decision pending.
- **B-002** (2026-11-28) Redesign the main landing page.
  Where: site task, after the compositing examples exist, since the whole-sky figure is the landing page's natural hero.
- **B-003** (2026-11-28) Remove the moep page, later.
  Where: follows B-002 and the two compositing examples; moep is the test bed until then.
- **B-004** (2026-11-28) The UX redesign of 2026-11-22/23 may not be finished everywhere.
  Where: site inventory, `reviews/2026-11-28-site-inventory.md`, part B.3; becomes per-chapter tasks.
- **B-005** (2026-11-28) gewoelk is highly customizable, but no weather preset is fully worked out yet.
  Where: gewoelk API review, section 5; becomes the preset work in gewoelk's tasks.
- **B-006** (2026-11-28) The sparse tier: atmosphere, one 2.5D/3D cloud layer plus cirrus, stars and a small Moon in
  under a millisecond at 1440p (RX 7900 XT), and the same libraries scaling to a full simulation.
  Where: compositing study, `reviews/2026-11-28-compositing.md`, section 4.
- **B-007** (2026-11-28) Two reference integrations with all basics on, one ray marched and one rasterized, on the moep
  page for testing.
  Where: compositing study, section 7.
- **B-008** (2026-11-28) Assets as another layer: some packages take assets from the releases of the assets repo; a
  final check of those, and of the licenses again, before 1.0.
  Where: a criterion "Assets" in the matrix, a track for the mirror, `tasks/assets.md`.
- **B-009** (2026-11-28) Sample integrations with the major open source 3D engines: three.js, Cesium, Babylon.js,
  Autodesk's Viewer SDK, perhaps others. Pretty late.
  Where: `tasks/compositing.md`, co-023 to co-026, P3, after the rasterized reference example in plain WebGPU, which
  they are ports of. It is also the strongest reason for one composing layer (Q-02): without it every engine sample
  repeats the glue.
- **B-010** (2026-12-12) Stars with the characteristic glare of a space telescope (Hubble, Webb, Roman), after the
  video on Limitless Bloom (power law as a sum of Gaussians, energy kept, spikes as 1D power laws, baked kernels).
  Where: parked after 1.0 by Daniel (2026-12-12), with the discussion and the sources in `AFTER-1.0.md`.

## Closed

(none yet)
