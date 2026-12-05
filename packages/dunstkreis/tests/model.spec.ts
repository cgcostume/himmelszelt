import { expect, test } from "@playwright/test";
import { AEROSOL_TYPES, aerosolLayer, aerosolsOf, visualRangeKm } from "../src/aerosols.js";
import {
    atmosphereTopRadiusKm,
    DEFAULT_ATMOSPHERE_MODEL,
    DEFAULT_TEXTURE_CONFIG,
    OSGHIMMEL_ATMOSPHERE_MODEL,
    RGB_ATMOSPHERE_MODEL,
    spectrumToRgb,
    TEXTURE_CONFIGS,
} from "../src/model.js";
import {
    DEFAULT_WAVELENGTHS,
    fitSpectrumToRgb,
    luminanceOf,
    ozoneAbsorptionAt,
    rayleighAt,
    rgbOfSpectrum,
    skySpectrum,
    solarIrradianceAt,
} from "../src/spectral.js";

test("the osgHimmel preset reproduces the original's t_modelCfg defaults", () => {
    const m = OSGHIMMEL_ATMOSPHERE_MODEL;

    // Three wavelengths taken as R, G and B, the fourth repeating the third.
    expect(m.wavelengths).toEqual([680, 550, 440, 440]);
    expect(m.colorConversion).toBe("samples");
    expect(m.groundAlbedo).toEqual([0.15, 0.15, 0.15]);
    expect(m.rayleigh.scaleHeightKm).toBe(8);
    expect(m.rayleigh.beta).toEqual([5.8e-3, 1.35e-2, 3.31e-2, 3.31e-2]);
    expect(m.mie.scaleHeightKm).toBe(6);
    expect(m.mie.betaScattering).toEqual([20e-3, 20e-3, 20e-3, 20e-3]);
    expect(m.mie.betaExtinction[0]).toBeCloseTo(20e-3 / 0.9, 10);
    expect(m.mie.g).toBe(0.6);
    // The original had no ozone term at all, hence the zeroed coefficient rather than a missing layer.
    expect(m.ozone.betaAbsorption).toEqual([0, 0, 0, 0]);
    // Earth::meanRadius() + Earth::atmosphereThicknessNonUniform(), matching sternzeit's earth constants.
    expect(m.planet).toEqual({ groundRadiusKm: 6371, thicknessKm: 85 });
});

test("the spectral data give the model's coefficients at Bruneton's wavelengths as before", () => {
    // Bruneton's and Hillaire's values at 680, 550 and 440 nm, which the three-wavelength model used.
    expect([680, 550, 440].map(rayleighAt).map((v) => Number(v.toPrecision(3)))).toEqual([5.8e-3, 1.36e-2, 3.31e-2]);
    expect([680, 550, 440].map(ozoneAbsorptionAt).map((v) => Number(v.toPrecision(3)))).toEqual([
        6.5e-4, 1.88e-3, 8.5e-5,
    ]);
    expect([680, 550, 440].map(solarIrradianceAt)).toEqual([1.474, 1.8504, 1.91198]);
});

// The fit's last bits follow the machine's exp and pow, so the baked matrix is held to 1e-9, far below a display step.
function expectMatrix(found: readonly (readonly number[])[], expected: readonly (readonly number[])[]): void {
    expect(found.length).toBe(expected.length);
    found.forEach((row, i) => {
        row.forEach((value, j) => {
            expect(value).toBeCloseTo(expected[i]?.[j] ?? Number.NaN, 9);
        });
    });
}

test("the default matrix is baked as the fit gives it, and the presets are what they were", () => {
    expectMatrix(spectrumToRgb(DEFAULT_ATMOSPHERE_MODEL), fitSpectrumToRgb(DEFAULT_WAVELENGTHS));
    expectMatrix(
        spectrumToRgb({ ...DEFAULT_ATMOSPHERE_MODEL, wavelengths: [640, 580, 510, 440] }),
        fitSpectrumToRgb([640, 580, 510, 440]),
    );
    expect(spectrumToRgb(RGB_ATMOSPHERE_MODEL)[0]).toEqual([1, 0, 0, 0]);
    expect(TEXTURE_CONFIGS.medium).toBe(DEFAULT_TEXTURE_CONFIG);
    expect(OSGHIMMEL_ATMOSPHERE_MODEL.wavelengths).toEqual(RGB_ATMOSPHERE_MODEL.wavelengths);
    expect(OSGHIMMEL_ATMOSPHERE_MODEL.mie.scaleHeightKm).toBe(6);
});

test("the fitted matrix keeps the sun white and puts the sky within about a percent of its true color", () => {
    const matrix = fitSpectrumToRgb(DEFAULT_WAVELENGTHS);
    const samples = (r: (w: number) => number) => DEFAULT_WAVELENGTHS.map((w) => solarIrradianceAt(w) * r(w));
    const toRgb = (r: (w: number) => number) =>
        matrix.map((row) => row.reduce((sum, m, j) => sum + m * (samples(r)[j] as number), 0));
    // The color error: the distance between the two colors at equal luminance, relative to the true one.
    const error = (r: (w: number) => number) => {
        const want = rgbOfSpectrum(r);
        const got = toRgb(r);
        const k = luminanceOf(want) / luminanceOf(got);
        return Math.hypot(...got.map((v, i) => v * k - (want[i] as number))) / Math.hypot(...want);
    };
    expect(error(() => 1)).toBeLessThan(0.002);
    expect(error(skySpectrum(1.2, 1, 0.1))).toBeLessThan(0.01);
    expect(error(skySpectrum(25, 1, 0.2))).toBeLessThan(0.03);
});

test("the default model deviates from the original only where intended", () => {
    const d = DEFAULT_ATMOSPHERE_MODEL;
    const o = OSGHIMMEL_ATMOSPHERE_MODEL;

    // Unchanged: Rayleigh is settled physics, the same law at other wavelengths, and the ground reflectance was never
    // contentious.
    expect(d.rayleigh.scaleHeightKm).toBe(o.rayleigh.scaleHeightKm);
    d.wavelengths.forEach((w, i) => {
        expect(d.rayleigh.beta[i]).toBeCloseTo(rayleighAt(w), 12);
    });
    expect(d.groundAlbedo).toEqual(o.groundAlbedo);

    // Changed: the aerosol layer is far thinner than the original assumed, a clear day's, and ozone is present. The
    // original's own source carries 1.2 as a commented-out alternative to its 6.
    expect(d.mie.scaleHeightKm).toBe(1.2);
    expect(d.mie.g).toBe(0.65);
    expect(d.mie.betaExtinction[0]).toBeCloseTo((d.mie.betaScattering[0] as number) / 0.97, 12);
    expect(d.ozone.betaAbsorption.some((c) => c > 0)).toBe(true);
});

test("atmosphereTopRadiusKm is the ground radius plus the shell thickness", () => {
    expect(atmosphereTopRadiusKm(DEFAULT_ATMOSPHERE_MODEL)).toBe(6460);
    expect(atmosphereTopRadiusKm(OSGHIMMEL_ATMOSPHERE_MODEL)).toBe(6456);
});

test("the texture config keeps osgHimmel's transmittance resolution", () => {
    expect(DEFAULT_TEXTURE_CONFIG.transmittance).toEqual({ width: 256, height: 64 });

    // Hillaire's tables, which replace Bruneton's 4D one of 32 x 128 x 32 x 8: far smaller.
    const hillaireTexels = 128 * 64 + 128 * 256;
    expect(hillaireTexels).toBeLessThan((32 * 128 * 32 * 8) / 10);
});

test("aerosolLayer makes the mie block from an optical depth, Ångström's exponent and a scale height", () => {
    const { wavelengths } = DEFAULT_ATMOSPHERE_MODEL;
    // The default air is the clear day's, made the same way.
    expect(DEFAULT_ATMOSPHERE_MODEL.mie).toEqual(aerosolLayer(wavelengths, AEROSOL_TYPES.clear));
    expect(aerosolLayer(wavelengths)).toEqual(DEFAULT_ATMOSPHERE_MODEL.mie);
    const mie = aerosolLayer([680, 550, 440, 440], { opticalDepth: 0.2, angstromExponent: 1.5, scaleHeightKm: 2 });
    // The column at 550 nm is the optical depth, and other wavelengths go as Ångström's law.
    expect((mie.betaExtinction[1] as number) * 2).toBeCloseTo(0.2, 12);
    expect((mie.betaExtinction[0] as number) / (mie.betaExtinction[2] as number)).toBeCloseTo((680 / 440) ** -1.5, 12);
    expect((mie.betaScattering[1] as number) / (mie.betaExtinction[1] as number)).toBeCloseTo(0.97, 12);
    expect(mie.scaleHeightKm).toBe(2);
    expect(mie.g).toBe(0.65);
    // The named airs from the cleanest to the dirtiest, each complete.
    const depths = Object.values(AEROSOL_TYPES).map((air) => air.opticalDepth);
    expect(depths).toEqual([...depths].sort((a, b) => a - b));
    for (const air of Object.values(AEROSOL_TYPES))
        expect(Object.keys(air).sort()).toEqual(Object.keys(AEROSOL_TYPES.clear).sort());
});

test("OPAC's airs match its extinction on the ground and its asymmetry", () => {
    // Hess, Koepke and Schult 1998, Table 3: optical depth, extinction on the ground per km, asymmetry parameter.
    const opac = {
        continentalAverage: [0.151, 0.075, 0.703],
        continentalPolluted: [0.327, 0.175, 0.698],
        urban: [0.643, 0.353, 0.689],
    } as const;
    // The mean cosine of Cornette-Shanks' phase function at g.
    const meanCosine = (g: number) => (3 * g * (4 + g * g)) / (5 * (2 + g * g));
    for (const [name, [depth, ground, asymmetry]] of Object.entries(opac)) {
        const air = AEROSOL_TYPES[name as keyof typeof opac];
        expect(air.opticalDepth).toBe(depth);
        expect(Math.abs(air.opticalDepth / air.scaleHeightKm / ground - 1), name).toBeLessThan(0.03);
        expect(Math.abs(meanCosine(air.g) - asymmetry), name).toBeLessThan(0.01);
    }
});

test("visualRangeKm is Koschmieder's, 3.912 over the extinction at 550 nm", () => {
    // Bruneton's three wavelengths hold 550 nm itself.
    const m = RGB_ATMOSPHERE_MODEL;
    const sigma = (m.rayleigh.beta[1] as number) + (m.mie.betaExtinction[1] as number);
    expect(visualRangeKm(m)).toBeCloseTo(3.912 / sigma, 1);
    // The default's four wavelengths give about the same, between 580 and 510 nm.
    expect(Math.abs(visualRangeKm(DEFAULT_ATMOSPHERE_MODEL) / visualRangeKm(m) - 1)).toBeLessThan(0.01);
    expect(Math.round(visualRangeKm(DEFAULT_ATMOSPHERE_MODEL))).toBe(71);
    // Hazier air sees less far, and higher up the haze thins out.
    const urban = { ...m, mie: aerosolLayer(m.wavelengths, AEROSOL_TYPES.urban) };
    expect(visualRangeKm(urban)).toBeLessThan(15);
    expect(visualRangeKm(m, 3000)).toBeGreaterThan(visualRangeKm(m) * 3);
});

test("aerosols as a config file holds them: a type's name or its values, and an unknown name throws", () => {
    const fromJson = (part: object) => JSON.parse(JSON.stringify(part)).aerosols;
    expect(aerosolsOf(fromJson({ aerosols: "urban" }))).toBe(AEROSOL_TYPES.urban);
    expect(aerosolsOf(fromJson({ aerosols: { opticalDepth: 0.2 } }))).toEqual({ opticalDepth: 0.2 });
    expect(() => aerosolsOf("smog" as never)).toThrow(/dunstkreis: aerosols "smog"; one of polar, clear/);
    expect(() => aerosolsOf("toString" as never)).toThrow(/aerosols "toString"/);
});
