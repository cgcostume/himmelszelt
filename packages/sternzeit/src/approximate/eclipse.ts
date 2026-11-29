// Eclipses: how deep a solar eclipse is for one observer, and how deep the Moon stands in Earth's shadow. Approximate,
// with the same names and signatures as `../precise/eclipse.ts`.
export { lunarEclipseStateApprox as lunar, solarEclipseStateApprox as solar } from "../eclipse.js";
export {
    nextLunarApprox as nextLunar,
    nextSolarApprox as nextSolar,
    previousLunarApprox as previousLunar,
    previousSolarApprox as previousSolar,
} from "../events.js";
