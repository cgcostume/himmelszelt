import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import {
    CAMERA_OFFSETS,
    CAMERA_SIZE,
    type Camera,
    cameraData,
    cameraRay,
    LIGHTS_OFFSETS,
    LIGHTS_SIZE,
    type Lights,
    lightsData,
    lightsFromData,
    projectDirection,
    skyCamera,
    type Vec3,
} from "../../../reisszeug/hz.js";
import { compileWgsl, evaluateWgsl, gpuDevice, wgslSource } from "./gpu.js";

const hz = readFileSync(new URL("../../../reisszeug/hz.wgsl", import.meta.url), "utf8");
const DEG = Math.PI / 180;

/** A struct's byte offsets and size by WGSL's layout rules, for the types `hz.wgsl` uses. */
function wgslLayout(source: string, name: string) {
    const body = source.match(new RegExp(`struct ${name} \\{([^}]*)\\}`))?.[1] ?? "";
    const types: Record<string, [align: number, size: number]> = {
        f32: [4, 4],
        u32: [4, 4],
        vec2f: [8, 8],
        vec3f: [16, 12],
        vec4f: [16, 16],
        mat4x4f: [16, 64],
    };
    const offsets: Record<string, number> = {};
    let end = 0;
    let structAlign = 0;
    for (const [, field, type] of body.matchAll(/^\s*(\w+):\s*(\w+),/gm)) {
        const [align, size] = types[type ?? ""] ?? [0, 0];
        if (!size) throw new Error(`unknown type ${type}`);
        const offset = Math.ceil(end / align) * align;
        offsets[field ?? ""] = offset;
        end = offset + size;
        structAlign = Math.max(structAlign, align);
    }
    return { offsets, size: Math.ceil(end / structAlign) * structAlign };
}

const lights: Lights = {
    sunIlluminance: [98000, 101000, 103000],
    sunDirection: [0.1, 0.8, Math.sqrt(1 - 0.65)],
    moonIlluminance: [0.21, 0.24, 0.26],
    moonDirection: [-0.6, 0, 0.8],
    skyIrradiance: [17000, 21000, 28000],
    meteredLuminance: 3200,
    meteredEV100: 14.6,
    exposure: 2.1e-5,
    environmentScale: 1e-3,
};

/** The inverse of a column-major 4x4 matrix. */
function invert(m: readonly number[]): number[] {
    const a = (r: number, c: number) => m[c * 4 + r] ?? 0;
    const minor = (r: number, c: number) => {
        const rows = [0, 1, 2, 3].filter((i) => i !== r);
        const cols = [0, 1, 2, 3].filter((i) => i !== c);
        const e = (i: number, j: number) => a(rows[i] ?? 0, cols[j] ?? 0);
        return (
            e(0, 0) * (e(1, 1) * e(2, 2) - e(1, 2) * e(2, 1)) -
            e(0, 1) * (e(1, 0) * e(2, 2) - e(1, 2) * e(2, 0)) +
            e(0, 2) * (e(1, 0) * e(2, 1) - e(1, 1) * e(2, 0))
        );
    };
    const cofactor = (r: number, c: number) => ((r + c) % 2 ? -1 : 1) * minor(r, c);
    const det = [0, 1, 2, 3].reduce((sum, c) => sum + a(0, c) * cofactor(0, c), 0);
    // Column-major inverse: element (r, c) is cofactor(c, r) / det.
    return Array.from({ length: 16 }, (_, i) => cofactor(Math.floor(i / 4), i % 4) / det);
}

/** An engine's camera: a look-at view without translation times a perspective with depth in [0, 1], inverted. */
function engineCamera(forward: Vec3, fovY: number, aspect: number, near: number, far: number): number[] {
    const n = Math.hypot(...forward);
    const f = forward.map((c) => c / n);
    const s = [f[1] ?? 0, -(f[0] ?? 0), 0].map((c, _, v) => c / Math.hypot(...v));
    const u = [
        (s[1] ?? 0) * (f[2] ?? 0) - (s[2] ?? 0) * (f[1] ?? 0),
        (s[2] ?? 0) * (f[0] ?? 0) - (s[0] ?? 0) * (f[2] ?? 0),
        (s[0] ?? 0) * (f[1] ?? 0) - (s[1] ?? 0) * (f[0] ?? 0),
    ];
    // View: rows s, u, -f (looking down -z), column-major.
    const view = [
        s[0],
        u[0],
        -(f[0] ?? 0),
        0,
        s[1],
        u[1],
        -(f[1] ?? 0),
        0,
        s[2],
        u[2],
        -(f[2] ?? 0),
        0,
        0,
        0,
        0,
        1,
    ].map((c) => c ?? 0);
    const t = 1 / Math.tan(fovY / 2);
    const projection = [
        t / aspect,
        0,
        0,
        0,
        0,
        t,
        0,
        0,
        0,
        0,
        far / (near - far),
        -1,
        0,
        0,
        (near * far) / (near - far),
        0,
    ];
    const product = Array.from({ length: 16 }, (_, i) => {
        const [c, r] = [Math.floor(i / 4), i % 4];
        return [0, 1, 2, 3].reduce((sum, k) => sum + (projection[k * 4 + r] ?? 0) * (view[c * 4 + k] ?? 0), 0);
    });
    return invert(product);
}

const size = [1280, 720] as const;
const cameras: Record<string, Camera> = {
    rectilinear: {
        ...skyCamera({ forward: [0, Math.cos(10 * DEG), Math.sin(10 * DEG)], fovY: 70, aspect: 16 / 9 }),
        size,
    },
    bent: {
        ...skyCamera({
            forward: [Math.sin(40 * DEG), Math.cos(40 * DEG), 0.3],
            fovY: 140,
            aspect: 16 / 9,
            fisheye: 0.4,
        }),
        size,
        jitter: [0.25, -0.375],
    },
    stereographic: { ...skyCamera({ forward: [0, 0, 1], up: [0, 1, 0], fovY: 200, aspect: 16 / 9, fisheye: 1 }), size },
    engine: { inverseViewProjection: engineCamera([0.3, 1, 0.2], 50 * DEG, 16 / 9, 0.1, 1000), size },
};
const pixels = [0, 0.25, 0.5, 0.75, 1].flatMap((u) =>
    [0, 0.3, 0.5, 0.9, 1].map((v) => [u * size[0], v * size[1]] as [number, number]),
);

test("HzCamera and HzLights are 128 and 80 bytes, their offsets as the WGSL structs lay them out", () => {
    const camera = wgslLayout(hz, "HzCamera");
    const lightsLayout = wgslLayout(hz, "HzLights");
    expect(camera.size).toBe(CAMERA_SIZE);
    expect(lightsLayout.size).toBe(LIGHTS_SIZE);
    expect(CAMERA_SIZE).toBe(128);
    expect(LIGHTS_SIZE).toBe(80);
    for (const [field, offset] of Object.entries(CAMERA_OFFSETS)) expect(camera.offsets[field], field).toBe(offset);
    for (const [field, offset] of Object.entries(LIGHTS_OFFSETS))
        expect(lightsLayout.offsets[field], field).toBe(offset);
    expect(Object.keys(camera.offsets)).toEqual([...Object.keys(CAMERA_OFFSETS), "reserved0", "reserved1"]);
    expect(cameraData({ inverseViewProjection: new Float32Array(16), size }).byteLength).toBe(CAMERA_SIZE);
    expect(lightsData(lights).byteLength).toBe(LIGHTS_SIZE);
});

test("cameraData writes every field at its offset", () => {
    const camera: Camera = {
        inverseViewProjection: Array.from({ length: 16 }, (_, i) => i + 1),
        size: [1920, 1080],
        projectionDistance: 0.5,
        position: [100, -200, 3000],
        metersPerUnit: 0.5,
        originKm: [1, 2, 0.04],
        ev100: 10,
        clearDepth: 0,
        jitter: [0.5, -0.25],
        frame: 4000000001,
    };
    const data = cameraData(camera);
    const f = (offset: number) => data[offset / 4];
    expect([...data.slice(0, 16)]).toEqual(camera.inverseViewProjection);
    expect(Math.max(...[1.05, 1.9, 1.54].map((value, i) => Math.abs(value - (data[16 + i] ?? 0))))).toBeLessThan(1e-6);
    expect(f(CAMERA_OFFSETS.projectionDistance)).toBe(0.5);
    expect([...data.slice(20, 22)]).toEqual([1920, 1080]);
    expect([...data.slice(22, 24)]).toEqual([0.5, -0.25]);
    expect(f(CAMERA_OFFSETS.exposure)).toBeCloseTo(1 / (1.2 * 1024), 9);
    expect(f(CAMERA_OFFSETS.unitKm)).toBeCloseTo(0.0005, 9);
    expect(f(CAMERA_OFFSETS.clearDepth)).toBe(0);
    expect(new Uint32Array(data.buffer)[CAMERA_OFFSETS.frame / 4]).toBe(4000000001);
    expect([...data.slice(29, 32)]).toEqual([0, 0, 0]);
});

test("cameraData's defaults, the height held within 1 m and 408 km, and a shared target", () => {
    const { inverseViewProjection } = skyCamera({ forward: [0, 1, 0], fovY: 60, aspect: 1 });
    const data = cameraData({ inverseViewProjection, size: [800, 600] });
    expect([...data.slice(16, 20)]).toEqual([0, 0, Math.fround(0.001), 0]);
    expect(data[24]).toBe(Math.fround(1 / (1.2 * 2 ** 14)));
    expect([data[26], data[27], new Uint32Array(data.buffer)[28]]).toEqual([Math.fround(0.001), 1, 0]);
    // A pinhole's center pixel spans 2 atan(tan(fov / 2) / height).
    expect(data[25]).toBeCloseTo(2 * Math.atan(Math.tan(30 * DEG) / 600), 9);
    expect(cameraData({ inverseViewProjection, size, position: [0, 0, -50] })[18]).toBe(Math.fround(0.001));
    expect(cameraData({ inverseViewProjection, size, position: [0, 0, 5e5], metersPerUnit: 1000 })[18]).toBe(408);
    const buffer = new ArrayBuffer(256);
    const target = new Float32Array(buffer, 128, 32);
    expect(cameraData({ inverseViewProjection, size, frame: 7 }, target)).toBe(target);
    expect(new Uint32Array(buffer)[32 + 28]).toBe(7);
    expect(() => cameraData({ inverseViewProjection, size }, new Float32Array(16))).toThrow();
});

test("lightsData and lightsFromData round trip at the struct's offsets", () => {
    const data = lightsData(lights);
    const f = (offset: number) => data[offset / 4];
    expect(f(LIGHTS_OFFSETS.meteredLuminance)).toBe(3200);
    expect(f(LIGHTS_OFFSETS.exposure)).toBe(Math.fround(2.1e-5));
    expect(data[19]).toBe(0);
    const back = lightsFromData(data);
    for (const [key, value] of Object.entries(lights)) {
        const got = back[key as keyof Lights];
        const want = typeof value === "number" ? [value] : value;
        const have = typeof got === "number" ? [got] : got;
        expect(have, key).toEqual(want.map((x: number) => Math.fround(x)));
    }
});

test("skyCamera builds the site's matrix, and projectDirection inverts cameraRay", () => {
    // The site's camera, yaw 30° and pitch 10°: right [cos yaw, -sin yaw, 0], half extents tan(fov / 2).
    const [yaw, pitch] = [30 * DEG, 10 * DEG];
    const f = [Math.cos(pitch) * Math.sin(yaw), Math.cos(pitch) * Math.cos(yaw), Math.sin(pitch)] as const;
    const { inverseViewProjection, projectionDistance } = skyCamera({ forward: f, fovY: 60, aspect: 2 });
    const ty = Math.tan(30 * DEG);
    const r = [Math.cos(yaw), -Math.sin(yaw), 0];
    const [rx, ry] = [Math.cos(yaw), -Math.sin(yaw)];
    const u = [ry * f[2], -rx * f[2], rx * f[1] - ry * f[0]];
    const site = [...r.map((c) => c * ty * 2), 0, ...u.map((c) => c * ty), 0, 0, 0, 0, 1, ...f, 0];
    expect(Math.max(...site.map((c, i) => Math.abs(c - (inverseViewProjection[i] ?? 0))))).toBeLessThan(1e-6);
    expect(projectionDistance).toBe(0);
    // The field of view holds with the bend: the top edge's ray is half of it from the axis.
    for (const [fovY, fisheye] of [
        [60, 0],
        [150, 0.5],
        [200, 1],
    ] as const) {
        const camera = { ...skyCamera({ forward: [0, 1, 0], fovY, aspect: 1, fisheye }), size: [100, 100] as const };
        expect(Math.acos(cameraRay(camera, [50, 0])[1]) / DEG).toBeCloseTo(fovY / 2, 4);
    }
    for (const [name, camera] of Object.entries(cameras)) {
        for (const pixel of pixels) {
            const back = projectDirection(camera, cameraRay(camera, pixel));
            expect(back, name).not.toBeNull();
            expect(back?.[0] ?? 0, name).toBeCloseTo(pixel[0], 5);
            expect(back?.[1] ?? 0, name).toBeCloseTo(pixel[1], 5);
        }
    }
    expect(projectDirection(cameras.rectilinear as Camera, [0, -1, 0])).toBeNull();
    expect(() => skyCamera({ forward: [0, 0, 1], fovY: 60, aspect: 1 })).toThrow();
});

const near = (a: readonly number[], b: readonly number[], tolerance: number) =>
    Math.max(...a.slice(0, 3).map((x, i) => Math.abs(x - (b[i] ?? 0)))) <= tolerance;

test("the hz snippet compiles alone, and hzCameraRay casts dunstkreis' rays", async () => {
    const device = await gpuDevice();
    test.skip(device === null, "GPU tests disabled; run pnpm test:gpu");
    if (!device) return;

    expect(await compileWgsl(device, hz)).toEqual([]);
    // The harness binds one uniform as `atmosphere` of type DkAtmosphere: here the camera.
    const source = `${hz}\n${wgslSource("camera")}\nalias DkAtmosphere = HzCamera;`;
    const dk = `dkProjectRay(atmosphere.inverseViewProjection, vec2f(uv.x * 2.0 - 1.0, 1.0 - uv.y * 2.0), clamp(atmosphere.projectionDistance, 0.0, 1.0))`;
    for (const [name, camera] of Object.entries(cameras)) {
        const uniform = cameraData(camera);
        const inputs = pixels.map(([x, y]) => [x, y, 0, 0] as const);
        const ours = await evaluateWgsl(device, source, "vec4f(hzCameraRay(atmosphere, input.xy), 0.0)", inputs, {
            atmosphere: uniform,
        });
        // dunstkreis' dkPixelRayAt, with the jitter added as hzCameraRay adds it.
        const theirs = await evaluateWgsl(
            device,
            source.replace(
                "alias DkAtmosphere",
                `fn dkRef(p: vec2f) -> vec3f { let uv = (p + atmosphere.jitter) / atmosphere.size; return ${dk}; }\nalias DkAtmosphere`,
            ),
            "vec4f(dkRef(input.xy), 0.0)",
            inputs,
            { atmosphere: uniform },
        );
        const projected = await evaluateWgsl(
            device,
            source,
            "vec4f(hzCameraProject(atmosphere, input.xyz), 0.0)",
            ours.map(([x, y, z]) => [x, y, z, 0] as const),
            { atmosphere: uniform },
        );
        pixels.forEach((pixel, i) => {
            const ray = ours[i] ?? [];
            expect(near(ray, theirs[i] ?? [], 1e-6), `${name} ${pixel} ${ray} ${theirs[i]}`).toBe(true);
            // f32 against double: 1e-7 but next to the axis of a bent view, where sqrt(1 - cos²) loses digits.
            expect(near(ray, cameraRay(camera, pixel), 5e-5), `${name} ${pixel} against the CPU`).toBe(true);
            const at = projected[i] ?? [];
            // Back to the pixel within f32's reach of 1280 pixels across.
            expect(
                Math.hypot((at[0] ?? 0) - pixel[0], (at[1] ?? 0) - pixel[1]),
                `${name} ${pixel} projected`,
            ).toBeLessThan(0.02);
            expect(at[2] ?? 0).toBeGreaterThan(0);
        });
    }
});

test("the GPU reads every field of HzCamera and HzLights where the packers write it", async () => {
    const device = await gpuDevice();
    test.skip(device === null, "GPU tests disabled; run pnpm test:gpu");
    if (!device) return;

    const camera: Camera = { ...(cameras.bent as Camera), position: [10, 20, 30], ev100: 3, clearDepth: 0, frame: 99 };
    const data = cameraData(camera);
    const read = async (source: string, uniform: Float32Array, expressions: string[]) =>
        Promise.all(
            expressions.map(
                async (e) => (await evaluateWgsl(device, source, e, [[0, 0, 0, 0]], { atmosphere: uniform }))[0] ?? [],
            ),
        );
    const c = "atmosphere";
    const got = await read(`${hz}\nalias DkAtmosphere = HzCamera;`, data, [
        `${c}.inverseViewProjection[0]`,
        `${c}.inverseViewProjection[1]`,
        `${c}.inverseViewProjection[2]`,
        `${c}.inverseViewProjection[3]`,
        `vec4f(${c}.positionKm, ${c}.projectionDistance)`,
        `vec4f(${c}.size, ${c}.jitter)`,
        `vec4f(${c}.exposure, ${c}.pixelAngle, ${c}.unitKm, ${c}.clearDepth)`,
        `vec4f(f32(${c}.frame), ${c}.reserved0, ${c}.reserved1)`,
    ]);
    const want = [...data.slice(0, 28), 99, 0, 0, 0];
    expect(got.flat()).toEqual(want);

    const l = lightsData(lights);
    const gotLights = await read(`${hz}\nalias DkAtmosphere = HzLights;`, l, [
        `vec4f(${c}.sunIlluminance, ${c}.meteredLuminance)`,
        `vec4f(${c}.sunDirection, ${c}.meteredEV100)`,
        `vec4f(${c}.moonIlluminance, ${c}.exposure)`,
        `vec4f(${c}.moonDirection, ${c}.environmentScale)`,
        `vec4f(${c}.skyIrradiance, ${c}.reserved)`,
    ]);
    expect(lightsFromData(gotLights.flat())).toEqual(lightsFromData(l));
});
