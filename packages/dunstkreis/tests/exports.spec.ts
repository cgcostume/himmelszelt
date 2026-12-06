import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
// From the built package: the passes import their `.wgsl` files, which only the bundler inlines; `pnpm test` builds first.
import {
    AIR_CHANNEL_DISPERSION,
    AIR_TABLE_FORMAT,
    airTable,
    createAirTexture,
    DEFAULT_ATMOSPHERE_MODEL,
    DEFAULT_AUREOLE,
    dunstkreisRequirements,
    MAX_OBSERVER_HEIGHT_M,
    MIN_OBSERVER_HEIGHT_M,
    readTexture,
    shaderConstants,
    unmetRequirements,
    writeAirTexture,
} from "../dist/index.js";
import { gpuDevice } from "./gpu.js";

// The exports no other test reads a value of: each against the WGSL it stands for, or what it promises.

const wgsl = (name: string) => readFileSync(new URL(`../src/wgsl/${name}.wgsl`, import.meta.url), "utf8");

test("the constants are the WGSL's and the range the passes hold the observer within", () => {
    const dispersion = /DK_AIR_DISPERSION: vec3f = vec3f\(([^)]*)\)/.exec(wgsl("air"))?.[1]?.split(",").map(Number);
    expect(dispersion).toEqual([...AIR_CHANNEL_DISPERSION]);
    expect(AIR_TABLE_FORMAT).toBe("rgba32float");
    expect(shaderConstants(DEFAULT_ATMOSPHERE_MODEL)).toEqual({
        DK_REFRACTION: 1,
        DK_AUREOLE_SHARE: DEFAULT_AUREOLE.share,
        DK_AUREOLE_G: DEFAULT_AUREOLE.g,
    });
    expect([MIN_OBSERVER_HEIGHT_M, MAX_OBSERVER_HEIGHT_M]).toEqual([1, 408_000]);
});

test("unmetRequirements names what a device lacks, and nothing on a device made by dunstkreisRequirements", async () => {
    const limits = dunstkreisRequirements({ format: "rgba8unorm", outputSize: 4096 }).requiredLimits;
    const enough = { features: new Set<string>(), limits };
    expect(unmetRequirements(enough as never, { format: "rgba8unorm", outputSize: 4096 })).toEqual([]);
    const small = { features: new Set<string>(), limits: { ...limits, maxTextureDimension2D: 2048 } };
    expect(unmetRequirements(small as never, { outputSize: 4096 })).toEqual([
        "maxTextureDimension2D of at least 4096, not 2048",
    ]);
    expect(unmetRequirements(enough as never, { format: "bgra8unorm" })).toEqual([
        'the "bgra8unorm-storage" feature, to write bgra8unorm from a compute pass',
    ]);
    expect(unmetRequirements(enough as never, { format: "r8unorm" })[0]).toMatch(/not r8unorm/);
    const device = await gpuDevice();
    if (device) expect(unmetRequirements(device, { format: "rgba8unorm" })).toEqual([]);
});

test("writeAirTexture fills the texture with the table, entry for entry", async () => {
    const device = await gpuDevice();
    test.skip(device === null, "GPU tests disabled; run pnpm test:gpu");
    if (!device) return;
    const texture = createAirTexture(device);
    const table = airTable(DEFAULT_ATMOSPHERE_MODEL, 408_000);
    writeAirTexture(device, texture, table);
    expect((await readTexture(device, texture)).data).toEqual(table.data);
    texture.destroy();
});
