import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import {
    continuedMotion,
    DEFAULT_CLOUD_PARAMS,
    drift,
    evolutionAt,
    SUNLIGHT_ENTRIES,
    sunlightRows,
} from "../dist/index.js";
import { PARAMS_SIZE, paramsData, sunlightData } from "../src/params.js";

/**
 * Walks a WGSL struct's members by the uniform layout rules, so the packer and params.wgsl cannot drift apart: nothing
 * in the toolchain would catch it otherwise.
 */
const SIZES: Record<string, [size: number, align: number]> = {
    f32: [4, 4],
    u32: [4, 4],
    vec2f: [8, 8],
    vec3f: [12, 16],
    vec4f: [16, 16],
    mat3x3f: [48, 16],
    mat4x4f: [64, 16],
};

function layout(source: string, name: string, structs: Map<string, [number, number]>) {
    const body = source.match(new RegExp(`struct ${name} \\{([^}]*)\\}`))?.[1] ?? "";
    let offset = 0;
    let align = 0;
    const members: Record<string, number> = {};
    for (const [, member, type] of body.matchAll(/^\s*(\w+):\s*([\w<>, ]+),/gm)) {
        const array = type?.match(/^array<(\w+), (\d+)>$/);
        const inner = array?.[1] ?? type ?? "";
        const [size, a] = SIZES[inner] ?? structs.get(inner) ?? [0, 0];
        const stride = Math.ceil(size / 16) * 16;
        const memberAlign = array ? Math.max(a, 16) : a;
        offset = Math.ceil(offset / memberAlign) * memberAlign;
        members[member ?? ""] = offset;
        offset += array ? stride * Number(array[2]) : size;
        align = Math.max(align, memberAlign);
    }
    const size = Math.ceil(offset / align) * align;
    structs.set(name, [size, align]);
    return { members, size };
}

test("the packer writes GwParams as params.wgsl lays it out", () => {
    const source = readFileSync(new URL("../src/wgsl/params.wgsl", import.meta.url), "utf8");
    const structs = new Map<string, [number, number]>();
    const cloudscape = layout(source, "GwCloudscape", structs);
    const params = layout(source, "GwParams", structs);
    expect(params.size).toBe(PARAMS_SIZE);
    expect(cloudscape.size).toBe(112);

    const p = {
        ...DEFAULT_CLOUD_PARAMS,
        ev100: 0,
        timeS: 3600,
    };
    const data = paramsData(p, 5, 9);
    const f = new Float32Array(data);
    const u = new Uint32Array(data);
    const at = (offset: number) => f[offset / 4];
    expect(at(params.members.sunDirection ?? -1)).toBeCloseTo(p.sunDirection[0]);
    expect(at(params.members.planetRadius ?? -1)).toBe(p.planetRadiusKm);
    expect(at(params.members.exposure ?? -1)).toBeCloseTo(1 / 1.2);
    expect(u[(params.members.frame ?? -4) / 4]).toBe(5);
    expect(at(params.members.layersHigh ?? -1)).toBe(9);
    expect(new Float32Array(paramsData(p, 5))[(params.members.layersHigh ?? -1) / 4]).toBe(0);
    const volume = (params.members.cloudscape ?? 0) + (cloudscape.members.extinction ?? 0);
    expect(at(volume)).toBe(p.cloudscape.extinction);
    // The detail noise's shift lies within one tile of the noise, however far it has moved.
    const shifted = { ...p, cloudscape: { ...p.cloudscape, detailShiftKm: 2.5 * p.cloudscape.noiseScaleKm } };
    const shift = ((params.members.cloudscape ?? 0) + (cloudscape.members.detailShift ?? -4)) / 4;
    expect(new Float32Array(paramsData(shifted, 5))[shift]).toBeCloseTo(0.5 * p.cloudscape.noiseScaleKm);
    expect(f[shift]).toBe(0);
    // The white balance's columns, padded to four floats: the identity by default, a matrix as given.
    const balance = (params.members.whiteBalance ?? -1) / 4;
    expect(Array.from(f.subarray(balance, balance + 12))).toEqual([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0]);
    const m = [1, 2, 3, 4, 5, 6, 7, 8, 9] as const;
    const g = new Float32Array(paramsData({ ...p, whiteBalance: m }, 5));
    expect(Array.from(g.subarray(balance, balance + 12))).toEqual([1, 2, 3, 0, 4, 5, 6, 0, 7, 8, 9, 0]);
    // The Moon and the clearing's center, after it.
    const moonlit = { ...p, moonDirection: [0, 1, 0] as const, moonIlluminance: [0.1, 0.2, 0.3] as const };
    const centered = { ...moonlit, cloudscape: { ...p.cloudscape, clearingCenterKm: [3, 4] as const } };
    const h = new Float32Array(paramsData(centered, 5));
    const offset = (name: string) => (params.members[name] ?? -4) / 4;
    expect(h[offset("moonDirection") + 1]).toBe(1);
    expect(h[offset("moonIlluminance") + 2]).toBeCloseTo(0.3);
    expect([h[offset("clearingCenter")], h[offset("clearingCenter") + 1]]).toEqual([3, 4]);
});

test("drift and evolution wrap", () => {
    // 25 m/s for an hour is 90 km, 10 km into the third 40 km tile.
    expect(drift([25, 0], 3600)[0]).toBeCloseTo(90);
    expect(drift([-25, 0], 3600)[0]).toBeCloseTo(8192 - 90);
    expect(evolutionAt(1, 9 * 3600)).toBeCloseTo(1);
});

test("a new wind or evolution goes on from where the clouds stand, and moves at its own rate from there", () => {
    const timeS = 8e8;
    const before = { wind: [8, 2] as [number, number], evolution: 0.1 };
    const after = { wind: [-3, 12] as [number, number], evolution: 0.4 };
    const next = { ...after, ...continuedMotion(before, after, timeS) };
    const was = drift(before.wind, timeS);
    const is = drift(next.wind, timeS, next.driftOffsetKm);
    expect(is[0]).toBeCloseTo(was[0], 6);
    expect(is[1]).toBeCloseTo(was[1], 6);
    expect(evolutionAt(next.evolution, timeS, next.evolutionOffset)).toBeCloseTo(
        evolutionAt(before.evolution, timeS),
        9,
    );
    expect(drift(next.wind, timeS + 1000, next.driftOffsetKm)[0] - is[0]).toBeCloseTo(-3, 6);
});

test("a sunlight table keeps the rows it was made for, the current ones without them", () => {
    const p = { ...DEFAULT_CLOUD_PARAMS, sunDirection: [0, 0.8, 0.6] as [number, number, number] };
    const made = sunlightRows({ ...p, sunDirection: [0, 0.6, 0.8] });
    const table = Array.from({ length: 4 * SUNLIGHT_ENTRIES }, () => [1, 1, 1] as [number, number, number]);
    const rowOf = (data: ArrayBuffer) => [...new Float32Array(data, 0, 2)];
    const kept = rowOf(sunlightData({ ...p, sunlight: table, sunlightRows: made }));
    expect(kept[0]).toBeCloseTo(made[0]?.fromRad ?? Number.NaN, 6);
    const current = rowOf(sunlightData({ ...p, sunlight: table }));
    expect(current[0]).toBeCloseTo(sunlightRows(p)[0]?.fromRad ?? Number.NaN, 6);
});

test("a quality is one level for all three dials or one for each, and stepped time holds between its steps", async () => {
    const { cloudQuality } = await import("../src/quality.js");
    const { steppedS } = await import("../src/params.js");
    expect(cloudQuality()).toEqual(cloudQuality("medium"));
    const mixed = cloudQuality({ sampling: "low", motion: "ultra" });
    expect(mixed.voxel.grid).toEqual({ size: 128, layers: 32 });
    expect(mixed.clearing).toEqual(cloudQuality("medium").clearing);
    expect([mixed.evolves, mixed.voxel.keyframes, mixed.evolutionEveryS]).toEqual([true, false, 0]);
    expect(cloudQuality("low").evolves).toBe(false);
    expect([steppedS(7.9, 2), steppedS(8, 2), steppedS(7.9), steppedS(7.9, 0)]).toEqual([6, 8, 7.9, 7.9]);
});
