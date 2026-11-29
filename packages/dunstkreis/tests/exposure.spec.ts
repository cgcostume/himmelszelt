import { expect, test } from "@playwright/test";
import { DEFAULT_ATMOSPHERE_MODEL, luminanceScale, spectrumToRgb } from "../src/model.js";

test("the luminance scale gives the sun its illuminance, once its four wavelengths are turned into RGB", () => {
    const model = DEFAULT_ATMOSPHERE_MODEL;
    const sun = model.solarSpectrum.map((e) => e * luminanceScale(model));
    const [r, g, b] = spectrumToRgb(model).map((row) => row.reduce((sum, m, j) => sum + m * (sun[j] as number), 0));
    expect(0.2126 * (r as number) + 0.7152 * (g as number) + 0.0722 * (b as number)).toBeCloseTo(128_000, 6);
});
