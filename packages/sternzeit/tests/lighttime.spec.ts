// The planets' light time: the first distance comes from the series' largest terms alone (`LIGHT_TIME_FLOOR`, 747 of the seven planets' 3,076), so the
// whole series runs once. Against the whole series for that distance, and against the light time iterated until it
// holds, over 1000 to 3000, every 11.3 days.
import { expect, test } from "@playwright/test";
import type { Vector3 } from "../src/coords.js";
import jupiter from "../src/data/vsop87-jupiter.json" with { type: "json" };
import mars from "../src/data/vsop87-mars.json" with { type: "json" };
import mercury from "../src/data/vsop87-mercury.json" with { type: "json" };
import neptune from "../src/data/vsop87-neptune.json" with { type: "json" };
import saturn from "../src/data/vsop87-saturn.json" with { type: "json" };
import uranus from "../src/data/vsop87-uranus.json" with { type: "json" };
import venus from "../src/data/vsop87-venus.json" with { type: "json" };
import { ASTRONOMICAL_UNIT_KM } from "../src/math.js";
import { precisePlanet } from "../src/planets.js";
import { EARTH_B, EARTH_L, EARTH_R, vsopBody, vsopVector } from "../src/vsop87.js";

const TABLES = { mercury, venus, mars, jupiter, saturn, uranus, neptune };
const DAYS_PER_AU = ASTRONOMICAL_UNIT_KM / 299_792.458 / 86_400;
const sub = (a: Vector3, b: Vector3): Vector3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const arcsec = (a: Vector3, b: Vector3) => (Math.hypot(...sub(a, b)) / Math.hypot(...b)) * (180 / Math.PI) * 3600;

for (const [name, table] of Object.entries(TABLES)) {
    test(`${name}'s place by the cut first distance is the whole series' within 0.003"`, () => {
        const series = vsopBody(table);
        const planet = precisePlanet(name, series, 1, () => 0);
        let [worstWhole, worstHeld] = [0, 0];
        for (let jde = 2_086_302.5; jde < 2_816_788; jde += 11.3) {
            const tau = (jde - 2_451_545) / 365_250;
            const earth = vsopVector([EARTH_L, EARTH_B, EARTH_R], tau);
            const at = (lightDays: number) => sub(vsopVector(series, tau - lightDays / 365_250), earth);
            const whole = at(DAYS_PER_AU * Math.hypot(...at(0)));
            let held = whole;
            for (let i = 0; i < 4; i++) held = at(DAYS_PER_AU * Math.hypot(...held));
            const ours = planet.geometry(jde).geocentric;
            worstWhole = Math.max(worstWhole, arcsec(ours, whole));
            worstHeld = Math.max(worstHeld, arcsec(ours, held));
        }
        expect(worstWhole).toBeLessThan(0.003);
        expect(worstHeld).toBeLessThan(0.02);
    });
}
