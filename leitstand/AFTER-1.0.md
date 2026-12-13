# After 1.0

Features parked on purpose until every library is at 1.0 and every chapter is published: wanted, not forgotten, and
no work on them before. Each entry keeps the idea, what was found so far, and its sources, so that it can be picked up
cold.

## Telescope glare on stars (B-010, parked 2026-12-12)

Stars with the characteristic glare of an instrument: Hubble's four spikes, Webb's six plus two, Roman's twelve, or the
eye's own rays. Daniel's idea after the video on Limitless Bloom, parked by him with bloom as an optional feature after
1.0 ("sonst werden wir nie fertig").

What the discussion found:

- Not as bloom in image space: bloom was removed on 2026-11-28 because every bright source in a sky is known and has
  its own exact glow. Stars are points with known flux, so the instrument's point spread is drawn per star, in
  sternenheer, exactly and more cheaply than a convolution of the whole frame.
- The point spread from the instrument's pupil (aperture, central obstruction, struts, segments), |FFT(pupil)|², baked
  once per band of wavelengths. The spikes come out colored by themselves, longer in the red, and the star's B-V
  weighs the bands. Presets per instrument, off by default.
- From the video: a glow moves light and adds none (the spread with its spikes is one normalized PSF, the star's flux
  in sum); a spike is a power law in one dimension; a falloff by a power law is well approximated by a sum of
  Gaussians; sources outside the frame shine in (for stars: a margin in the culling, no mirroring).
- Cost: long spikes do not fit sternenheer's tile binning (16 px tiles, 64 slots). The brightest stars only, on a path
  of their own, a spike's length by the flux against the exposure; all others keep the Gaussian core.
- Against it: the Sun's starburst was removed on 2026-11-22 at Daniel's wish, and this is the same diffraction at the
  aperture. At a sky view's field of a real telescope's spikes are smaller than a pixel: they show because
  sternenheer's spread is set in screen pixels, a sensor's look. A stylization, consistently so.
- Unchecked: Roman's strut geometry (angled struts, twelve spikes by one paper); STPSF's pupils for Webb and Roman as
  the source, their license.
- First step when picked up: a prototype, pupil in and PSF out, for Hubble, Webb, Roman and the eye, pictures beside
  Daniel's reference images (three crops of Hubble and Webb fields, shared in the chat of 2026-12-12), then a Q card.

Sources:

- Limitless Bloom, the video: https://www.youtube.com/watch?v=Bmv-kjw4ZrI
- Diffraction spike: https://en.wikipedia.org/wiki/Diffraction_spike
- Webb's eight spikes: https://www.skyatnightmagazine.com/space-science/why-stars-in-webb-images-have-eight-diffraction-spikes
- NASA on Webb's spikes: https://science.nasa.gov/asset/webb/webbs-diffraction-spikes
- PSFSim, Roman's point spread (twelve spikes): https://arxiv.org/pdf/2609.28821
- Euclid, defocus from spikes (Roman's angled struts): https://arxiv.org/pdf/2606.25625
- STPSF (WebbPSF) for Roman: https://www.stsci.edu/roman/science-planning-toolbox/psf-simulation
- spike, drizzled HST, JWST and Roman PSFs: https://arxiv.org/pdf/2503.02288

## Cloud masks (B-011, parked 2026-12-13, for 1.1)

Masking the kinds of cloud where they are not wanted: around a mountain, over a house, or where other clouds are (no
puffs where towers stand). Clouds dissolve towards the mask. Daniel's idea, parked by him as a 1.1 feature.

What the discussion found:

- Built into the generation, not the render: the voxel cloudscape is built from a 2D coverage map, so the mask
  multiplies the coverage there. Where it falls, the clouds erode away by their noise, with natural edges, no hard cut,
  no artifacts in the march, no cost per frame; rebuilt only when the mask changes.
- One core: a 2D mask texture, one channel per kind (voxel cloudscape, deep layer, high sheet). On top, as a
  convenience, circles and rectangles with a soft edge in km, rasterized by gewoelk on the GPU into the same texture.
  Whoever needs more hands in the texture (from a height model, a site plan).
- No 3D volumes: clouds are a 2D coverage with a height profile, so a volume masks almost exactly like its footprint. If
  ever needed, a height range per shape ("clear under 1 km around the mountain").
- It replaces the clearing (`clearingKm`, `clearingFromKm`, `clearingCenterKm`), which is a circular mask already: three
  parameters fewer.
- Not occlusion: clouds behind a building are the depth's job (the `scene` input of Q-146). The mask is composition:
  a clear sky over the building, a free summit.

## Contrails and the aircraft (B-012, parked 2026-12-13, for 1.1)

Contrails (gewoelk's `contrails.ts`, drawn into the high sheet, routes in the weather lab) and the hero's aircraft
(`site/src/components/hero/planes.comp.wgsl`, `plane.webp`) move to 1.1, by Daniel's wish. The earlier decisions still
hold for when they come back: contrails reworked as a trail map inside the high sheet, after the sheet's own performance
work, and extras in 1.0 only when really cheap (DECISIONS.md). Taking them out of 1.0's surface and figures is part of the
work that follows Q-149.
