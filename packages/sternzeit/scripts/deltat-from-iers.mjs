#!/usr/bin/env node
// Dev script: writes src/data/deltat.json, the observed ΔT on January 1 of each year since 1962 and on the last day the
// IERS has observed, so the forecast starts from that day: ΔT = 32.184 s + (TAI - UTC) - (UT1 - UTC). Run via
// `pnpm data:deltat`, every January and before each release.
//
// Sources, both free to download with no terms of use stated at the source: UT1 - UTC from the IERS' EOP 20 C04 series
// (Earth Orientation Center, Paris Observatory, consistent with ITRF 2020; https://hpiers.obspm.fr/eoppc/eop/eopc04/),
// TAI - UTC from the U.S. Naval Observatory's tai-utc.dat ("Approved for public release: distribution unlimited").

import { writeFileSync } from "node:fs";

const C04 = "https://hpiers.obspm.fr/iers/eop/eopc04/eopc04.1962-now";
const TAI_UTC = "https://maia.usno.navy.mil/ser7/tai-utc.dat";
const text = async (url) => {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`${url}: ${response.status}`);
    return response.text();
};

// UT1 - UTC, daily at 0h UTC. Columns: year, month, day, hour, MJD, x, y, UT1 - UTC, ...
const c04 = await text(C04);
// TAI - UTC, with the drifting rates of the rubber seconds before 1972. Lines like
// " 1968 FEB  1 =JD 2439887.5  TAI-UTC=   4.2131700 S + (MJD - 39126.) X 0.002592 S".
const taiUtc = [
    ...(await text(TAI_UTC)).matchAll(/=JD\s+([\d.]+)\s+TAI-UTC=\s+([\d.]+)\s*S \+ \(MJD - ([\d.]+)\) X ([\d.]+)/g),
].map(([, jd, offset, mjd0, rate]) => ({ mjd: jd - 2400000.5, offset: +offset, mjd0: +mjd0, rate: +rate }));

const deltaTAt = (mjd, ut1) => {
    const step = taiUtc.findLast((s) => s.mjd <= mjd);
    return Math.round((32.184 + step.offset + (mjd - step.mjd0) * step.rate - ut1) * 100) / 100;
};

const deltaT = [];
let latest;
for (const line of c04.split("\n")) {
    if (line.startsWith("#") || !line.trim()) continue;
    const [year, month, day, , mjd, , , ut1] = line.trim().split(/\s+/).map(Number);
    if (!Number.isFinite(ut1)) continue;
    latest = { date: `${year}-${`${month}`.padStart(2, "0")}-${`${day}`.padStart(2, "0")}`, mjd, ut1 };
    if (month !== 1 || day !== 1) continue;
    deltaT.push(deltaTAt(mjd, ut1));
    if (year !== 1962 + deltaT.length - 1) throw new Error(`missing a year before ${year}`);
}
const fetched = new Date().toISOString().slice(0, 10);

// Ten years to a line, two decimals each, so the columns line up.
const decades = Array.from({ length: Math.ceil(deltaT.length / 10) }, (_, i) => deltaT.slice(10 * i, 10 * i + 10));
const values = decades.map((decade) => `        ${decade.map((v) => v.toFixed(2)).join(", ")}`).join(",\n");
const source = `IERS EOP 20 C04 (UT1 - UTC, ${C04}) and USNO tai-utc.dat (TAI - UTC, ${TAI_UTC}), fetched ${fetched}`;
const last = { date: latest.date, julianDay: latest.mjd + 2400000.5, deltaT: deltaTAt(latest.mjd, latest.ut1) };
const json = `{
    "source": ${JSON.stringify(source)},
    "formula": "ΔT = 32.184 s + (TAI - UTC) - (UT1 - UTC), in seconds, at 0h UTC",
    "firstYear": 1962,
    "deltaT": [
${values}
    ],
    "last": { "date": "${last.date}", "julianDay": ${last.julianDay.toFixed(1)}, "deltaT": ${last.deltaT.toFixed(2)} }
}
`;
writeFileSync(new URL("../src/data/deltat.json", import.meta.url), json);
console.log(`ΔT for January 1, 1962 to ${1962 + deltaT.length - 1}, and ${last.deltaT} s on ${last.date}`);
