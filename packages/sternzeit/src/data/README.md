# Data

## Tables

- `nutation.json`: the 63 terms of the IAU 1980 nutation, Meeus table 22.A.
- `moon.json`: the Moon's periodic terms for longitude, distance and latitude, Meeus tables 47.A and 47.B.
- `vsop87.json`: Earth's heliocentric longitude, latitude and radius of VSOP87D (Bretagnon & Francou 1988), the
  terms whose amplitude times 3^α reaches 2e-7: 209 of 2,425, within 0.6" of JPL's Sun from 1900 to 2100 and 0.3" of
  the whole series from -1000 to 3000. Regenerate with `pnpm data:vsop87`, from IMCCE's file or a local copy.
- `vsop87-<planet>.json`, Mercury to Neptune: the same series of each planet, the terms whose amplitude times 3^α
  reaches the planet's ε (1.6e-6 for Mercury, 1.6e-7 Venus, 1.25e-7 Mars, 5e-7 Jupiter, 6.3e-7 Saturn, 4e-7 Uranus,
  6.3e-7 Neptune), each number rounded to the digits that move its term by under a thirtieth of ε: 133, 193, 779, 575,
  723, 507 and 166 terms, 1.1, 1.6, 5.8, 4.2, 5.3, 3.9 and 1.3 kB minified and compressed by brotli. Each ε is about
  the largest that keeps the planet within 1.8" of JPL's from 1900 to 2100 (half a pixel at 3.6", a telescope's
  view), or within 0.5" of the whole series where that is further off: 1.6", 1.6", 1.4", 1.6", 1.5", 2.0" and 2.9"
  more than 2° from the Sun, against the whole series' 0.6", 1.3", 0.8", 0.6", 0.6", 1.6" and 2.6". Regenerate with
  `pnpm data:planets`, from IMCCE's files or a directory of local copies.
- `deltat.json`: the observed ΔT on January 1 of each year since 1962, on the last day observed and 365 days before it
  (the forecast's rate), from the IERS' EOP 20 C04 series (UT1 - UTC,
  https://hpiers.obspm.fr/iers/eop/eopc04/eopc04.1962-now) and the USNO's tai-utc.dat (TAI - UTC,
  https://maia.usno.navy.mil/ser7/tai-utc.dat), fetched 2026-12-05. The IERS states no terms of use; the
  USNO's page says "Approved for public release: distribution unlimited". Regenerate with `pnpm data:deltat` every
  January and before each release.

Each table names its source and columns. Earth's, the Moon's, the nutation's and ΔT's are cross-checked in
`tests/astronomia.spec.ts`, the planets' against JPL's Horizons in `tests/planets.spec.ts`.
