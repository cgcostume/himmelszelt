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
