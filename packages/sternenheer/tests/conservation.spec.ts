import { expect, test } from "@playwright/test";
import {
    type Camera,
    cameraRay,
    createStarsPassWith,
    illuminanceFromMagnitude,
    projectDirection,
    skyCamera,
} from "../dist-internal/internal.js";
import { gpuDevice } from "./gpu.js";

const DEG = Math.PI / 180;
const Y = [0.2126, 0.7152, 0.0722] as const;
// An exposure of 1: the pass writes cd/m².
const UNIT_EV100 = -Math.log2(1.2);
type V3 = readonly [number, number, number];

/** The sky a pixel spans in steradians, whatever the projection: the quadrilateral between the rays through its
 *  corners, half the cross product of its diagonals. */
function solidAngle(camera: Camera, x: number, y: number): number {
    const ray = (i: number, j: number) => cameraRay(camera, [x + i, y + j]);
    const [a, b, c, d] = [ray(0, 0), ray(1, 0), ray(1, 1), ray(0, 1)];
    const e: V3 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const f: V3 = [d[0] - b[0], d[1] - b[1], d[2] - b[2]];
    return 0.5 * Math.hypot(e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]);
}

/** A frame's light as an illuminance at the eye, in lux: each pixel's luminance in cd/m² times the sky it spans. */
function frameLux(camera: Camera, pixels: Float32Array): number {
    const [width, height] = camera.size;
    let lux = 0;
    for (let y = 0; y < height; y++)
        for (let x = 0; x < width; x++) {
            const at = (y * width + x) * 4;
            const luminance = Y.reduce((sum, c, k) => sum + c * (pixels[at + k] ?? 0), 0);
            if (luminance > 0) lux += luminance * solidAngle(camera, x, y);
        }
    return lux;
}

/** The views one white star due east at the equinox is drawn in: the camera turned `yaw` and `pitch` degrees away
 *  from it, so the star stands off the axis. */
const VIEWS = [
    { name: "rectilinear 90°, on the axis", fovY: 90, size: [256, 256], fisheye: 0, yaw: 0, pitch: 0 },
    { name: "rectilinear 90°, at an edge", fovY: 90, size: [256, 256], fisheye: 0, yaw: 0, pitch: 40 },
    { name: "rectilinear 90°, in a corner", fovY: 90, size: [256, 256], fisheye: 0, yaw: 38, pitch: 30 },
    { name: "rectilinear 85° by 16:9, far out", fovY: 85, size: [384, 216], fisheye: 0, yaw: 55, pitch: 10 },
    { name: "half bent 150°, 60° out", fovY: 150, size: [256, 256], fisheye: 0.5, yaw: 60, pitch: 0 },
    { name: "stereographic 180°, 80° out", fovY: 180, size: [256, 256], fisheye: 1, yaw: 0, pitch: 80 },
] as const;

function cameraOf(view: (typeof VIEWS)[number], jitter: readonly [number, number]): Camera {
    const [yaw, pitch] = [view.yaw * DEG, view.pitch * DEG];
    const forward: V3 = [Math.cos(pitch) * Math.cos(yaw), Math.cos(pitch) * Math.sin(yaw), Math.sin(pitch)];
    const { fovY, fisheye, size } = view;
    return { ...skyCamera({ forward, fovY, aspect: size[0] / size[1], fisheye }), size, jitter, ev100: UNIT_EV100 };
}

const THRESHOLD = 1 / 2048;
const SIGMA = 0.7;

test("a star's light in the frame is its catalog light, wherever it stands in the view", async () => {
    const device = await gpuDevice();
    test.skip(device === null, "GPU tests disabled; run pnpm test:gpu");
    if (!device) return;
    test.setTimeout(120_000);
    const magnitude = 3;
    const light = illuminanceFromMagnitude(magnitude);
    const catalog = { count: 1, data: new Float32Array([magnitude, 0, 0, 0, 0, 1, 1, 1]), compact: false };
    const set = { catalog, faint: null, deep: null, depth: null };
    // The knee and the threshold out of reach: the geometry alone, at three exposures. And as shipped, at the
    // exposures that put the star's peak at these shares of the knee: all its light but what the threshold cuts, the
    // Gaussian's skirt under it, the threshold over the peak. And past the knee, where the core keeps the knee's share
    // and the spread light the rest, linear: the same, the core's skirt alone cut.
    const cases = [
        { options: { threshold: 1e-12 }, params: { knee: 1e12 }, exposures: [-9, -6.5, -2], peaks: null },
        { options: {}, params: {}, exposures: null, peaks: [1 / 2, 1 / 8, 1 / 32] },
        { options: {}, params: {}, exposures: null, peaks: [8, 64, 512] },
    ];
    for (const { options, params, exposures, peaks } of cases) {
        const pass = await createStarsPassWith(
            device,
            { output: "scene", format: "rgba32float", ...options },
            { set, debug: true },
        );
        for (const view of VIEWS) {
            const [width, height] = view.size;
            const usage = GPUTextureUsage.STORAGE_BINDING | GPUTextureUsage.COPY_SRC;
            const target = device.createTexture({ size: [width, height], format: "rgba32float", usage });
            const read = device.createBuffer({
                size: width * height * 16,
                usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ,
            });
            for (const jitter of [
                [0, 0],
                [0.5, 0.5],
                [0.25, -0.37],
            ] as const)
                for (let k = 0; k < 3; k++) {
                    const camera = cameraOf(view, jitter);
                    const at = projectDirection(camera, [1, 0, 0]);
                    if (!at) throw new Error("the star is out of view");
                    expect(Math.min(at[0], at[1], width - at[0], height - at[1])).toBeGreaterThan(8);
                    // The star's peak in cd/m², its light over the Gaussian's area on the sky.
                    const span = solidAngle(camera, Math.floor(at[0]), Math.floor(at[1]));
                    const peak = light / (2 * Math.PI * SIGMA * SIGMA * span);
                    const exposed = peaks?.[k] ?? 0;
                    const displayEV100 = exposures?.[k] ?? -Math.log2((1.2 * exposed) / peak);
                    pass.update({ camera, displayEV100, ...params });
                    const encoder = device.createCommandEncoder();
                    pass.encode(encoder, target);
                    encoder.copyTextureToBuffer({ texture: target }, { buffer: read, bytesPerRow: width * 16 }, [
                        width,
                        height,
                    ]);
                    device.queue.submit([encoder.finish()]);
                    await read.mapAsync(GPUMapMode.READ);
                    const pixels = new Float32Array(read.getMappedRange().slice(0));
                    read.unmap();
                    const where = `${view.name}, jitter ${jitter}, EV100 ${displayEV100.toFixed(2)}`;
                    const [star] = await pass.readStars(0, 1);
                    if (exposed <= 1) expect(star?.core, `${where}: under the knee`).toBeCloseTo(1, 6);
                    else
                        expect(Math.abs((star?.core ?? 0) * exposed - 1), `${where}: past the knee`).toBeLessThan(0.01);
                    const kept = peaks ? 1 - THRESHOLD / exposed : 1;
                    expect(Math.abs(frameLux(camera, pixels) / light - kept), where).toBeLessThan(0.01);
                }
            target.destroy();
            read.destroy();
        }
        pass.destroy();
    }
});
