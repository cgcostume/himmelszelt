// The Moon's phase law as the pass draws it, for the meter: `wgsl/reflectance.wgsl`'s law, written again here, summed
// over a sphere of even albedo at a few dozen phase angles, into `src/disclaw.ts`. Rerunnable, `pnpm data:phase`, after
// any change to the law; the tests hold this copy against the shader and the table against this copy.
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const DEG = Math.PI / 180;
// Sato et al.'s 2014 parameters, as reflectance.wgsl names them, and the thin crescent's gain.
const [W, B, C, BS0, HS, SLOPE] = [0.3231, 0.2366, 0.3344, 1.75, 0.05309, 23.657];
const [THIN_FROM, THIN] = [132 * DEG, 4.8];
const TAN = Math.tan(SLOPE * DEG);
const CHI = 1 / Math.sqrt(1 + Math.PI * TAN * TAN);
const [E1, E2] = [2 / (Math.PI * TAN), 1 / (Math.PI * TAN * TAN)];
const R0 = (1 - Math.sqrt(1 - W)) / (1 + Math.sqrt(1 - W));

function h(x) {
    const y = Math.max(x, 1e-4);
    return 1 / (1 - W * y * (R0 + (1 - 2 * R0 * y) * 0.5 * Math.log((1 + y) / y)));
}
function e(cosY, sinY) {
    if (sinY < 1e-4) return [0, 0];
    const cotY = cosY / sinY;
    return [Math.exp(-E1 * cotY), Math.exp(-E2 * cotY * cotY)];
}
function radianceFactor(mu0, mu, cosG) {
    const [sinI, sinE] = [Math.sqrt(Math.max(1 - mu0 * mu0, 0)), Math.sqrt(Math.max(1 - mu * mu, 0))];
    const [ei, ee] = [e(mu0, sinI), e(mu, sinE)];
    const cosPsi = sinI * sinE > 1e-6 ? Math.min(Math.max((cosG - mu0 * mu) / Math.max(sinI * sinE, 1e-6), -1), 1) : 1;
    const psi = Math.acos(cosPsi) / Math.PI;
    const half2 = 0.5 - 0.5 * cosPsi;
    const f = Math.exp(-2 * Math.sqrt(half2 / Math.max(1 - half2, 1e-6)));
    const etaI = CHI * (mu0 + (sinI * TAN * ei[1]) / (2 - ei[0]));
    const etaE = CHI * (mu + (sinE * TAN * ee[1]) / (2 - ee[0]));
    let mu0e;
    let mue;
    let shadow;
    if (mu0 >= mu) {
        const d = 2 - ee[0] - psi * ei[0];
        mu0e = CHI * (mu0 + (sinI * TAN * (cosPsi * ee[1] + half2 * ei[1])) / d);
        mue = CHI * (mu + (sinE * TAN * (ee[1] - half2 * ei[1])) / d);
        shadow = (((mue / etaE) * mu0) / etaI) * (CHI / (1 - f + (f * CHI * mu0) / etaI));
    } else {
        const d = 2 - ei[0] - psi * ee[0];
        mu0e = CHI * (mu0 + (sinI * TAN * (ei[1] - half2 * ee[1])) / d);
        mue = CHI * (mu + (sinE * TAN * (cosPsi * ei[1] + half2 * ee[1])) / d);
        shadow = (((mue / etaE) * mu0) / etaI) * (CHI / (1 - f + (f * CHI * mu) / etaE));
    }
    const b2 = B * B;
    const [back, forth] = [1 - 2 * B * cosG + b2, 1 + 2 * B * cosG + b2];
    const p = (1 - b2) * ((0.5 * (1 + C)) / back ** 1.5 + (0.5 * (1 - C)) / forth ** 1.5);
    const surge = 1 / (1 + Math.sqrt(Math.max(1 - cosG, 0) / Math.max(1 + cosG, 1e-6)) / HS);
    const past = Math.max(Math.acos(Math.max(cosG, -1)) - THIN_FROM, 0);
    const single = p * (1 + BS0 * surge);
    return (
        ((W * 0.25 * mu0e) / Math.max(mu0e + mue, 1e-6)) *
        (single + h(mu0e) * h(mue) - 1) *
        shadow *
        Math.exp(THIN * past * past)
    );
}
const NORM = 1 / radianceFactor(1, 1, 1);

/** `ngReflectance` of reflectance.wgsl, in doubles: luminance over the illuminance along the light, for normal albedo 1. */
export function reflectance(mu0, mu, cosG) {
    return mu0 <= 0 || mu <= 0 ? 0 : (Math.max(radianceFactor(mu0, mu, cosG), 0) * NORM) / Math.PI;
}

/**
 * The light of a sphere of even albedo at a phase angle in degrees, over that of a flat disc of the same albedo lit and
 * seen straight on: the law summed over the lit lune in luminous longitude and latitude, `n` steps each way.
 */
export function discLight(phaseAngle, n = 400) {
    const g = phaseAngle * DEG;
    const [from, to] = [g - Math.PI / 2, Math.PI / 2];
    let sum = 0;
    for (let i = 0; i < n; i++) {
        const longitude = from + ((i + 0.5) / n) * (to - from);
        for (let j = 0; j < n; j++) {
            const c = Math.cos(((j + 0.5) / n - 0.5) * Math.PI);
            sum +=
                reflectance(c * Math.cos(longitude - g), c * Math.cos(longitude), Math.cos(g)) *
                c *
                c *
                Math.cos(longitude);
        }
    }
    return (sum * (to - from) * Math.PI) / (n * n);
}

/** The table's phase angles in degrees: close where the surge bends the curve, and where the thin crescent drops away. */
export const ANGLES = [
    0, 0.5, 1, 2, 3, 5, 7.5, 10, 15, 20, 30, 45, 60, 75, 90, 105, 120, 130, 135, 140, 150, 160, 165, 168, 170, 172, 174,
    175, 176, 177, 178, 179,
];

/** The disc's light at each of `ANGLES`, in stops under the flat disc, to a ten thousandth. */
export const table = () => ANGLES.map((angle) => Math.round(Math.log2(discLight(angle)) * 1e4) / 1e4);

if (process.argv[1] === fileURLToPath(import.meta.url)) {
    const rows = (values) => {
        const lines = [""];
        for (const value of values) {
            const item = `${value}, `;
            if (lines.at(-1).length + item.length > 116) lines.push("");
            lines[lines.length - 1] += item;
        }
        return lines.map((line) => `    ${line.trimEnd()}`).join("\n");
    };
    const source = `// The disc's light over the phase angle under \`wgsl/reflectance.wgsl\`'s law, made by \`pnpm data:phase\`
// (scripts/phase.mjs): not edited by hand.

/** Phase angles in degrees. */
export const DISC_LAW_ANGLES = [
${rows(ANGLES)}
];

/** At each, the light of a sphere of even albedo, in stops under a flat disc of that albedo lit and seen straight on. */
export const DISC_LAW_STOPS = [
${rows(table())}
];
`;
    writeFileSync(new URL("../src/disclaw.ts", import.meta.url), source);
    console.log(`src/disclaw.ts: ${ANGLES.length} phase angles`);
}
