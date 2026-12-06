// The display output against helldunkel's finish, the passes' own timings, and bind groups kept across frames.
import { createDisplayPass, TONE_CURVE_IDS, type ToneCurve, whiteBalance } from "@himmelszelt/helldunkel";
import { expect, test } from "@playwright/test";
import {
    type Camera,
    colorFromColorIndex,
    createStarsPass,
    createStarsPassWith,
    type Star,
    type StarsPass,
    starsFromList,
} from "../dist-internal/internal.js";
import { gpuDevice, timedDevice } from "./gpu.js";

const DEG = Math.PI / 180;
const SIZE = 64;

/** Looking east, 40° wide, under the default rotation: right ascension 0 on the equator in the middle. */
const camera = (ev100: number): Camera => {
    const t = Math.tan(20 * DEG);
    return { inverseViewProjection: [0, -t, 0, 0, 0, 0, t, 0, 0, 0, 0, 1, 1, 0, 0, 0], size: [SIZE, SIZE], ev100 };
};

/** Stars from magnitude 0 to 6 and B-V -0.2 to 2 strewn over the view, so the curves see every level of light. */
const stars = starsFromList(
    Array.from({ length: 40 }, (_, i): Star => {
        const colorIndex = -0.2 + (i % 8) * 0.3;
        return {
            magnitude: (i * 6) / 39,
            rightAscension: (((i * 37) % 31) - 15) * 1.1,
            declination: (((i * 17) % 29) - 14) * 1.1,
            properMotionRightAscension: 0,
            properMotionDeclination: 0,
            color: colorFromColorIndex(colorIndex),
            colorIndex,
        };
    }),
);

const target = (device: GPUDevice, format: GPUTextureFormat) =>
    device.createTexture({
        size: [SIZE, SIZE],
        format,
        usage: GPUTextureUsage.STORAGE_BINDING | GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_SRC,
    });

async function bytesOf(device: GPUDevice, encoder: GPUCommandEncoder, texture: GPUTexture): Promise<Uint8Array> {
    const read = device.createBuffer({
        size: SIZE * SIZE * 4,
        usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ,
    });
    encoder.copyTextureToBuffer({ texture }, { buffer: read, bytesPerRow: SIZE * 4 }, [SIZE, SIZE]);
    device.queue.submit([encoder.finish()]);
    await read.mapAsync(GPUMapMode.READ);
    const bytes = new Uint8Array(read.getMappedRange().slice(0));
    read.destroy();
    return bytes;
}

test("display output is the scene output finished by helldunkel's display pass, for every tone curve", async () => {
    const device = await gpuDevice();
    test.skip(device === null, "GPU tests disabled; run pnpm test:gpu");
    if (!device) return;
    const scene = await createStarsPass(device, { output: "scene", stars });
    const layer = target(device, "rgba16float");
    let lit = 0;
    for (const balance of [undefined, whiteBalance([1, 0.8, 0.6])])
        for (const toneMap of Object.keys(TONE_CURVE_IDS) as ToneCurve[]) {
            const display = { toneMap, dither: false, ...(balance && { whiteBalance: balance }) };
            const own = await createStarsPass(device, { stars, display });
            const finish = await createDisplayPass(device);
            const [mine, theirs] = [target(device, "rgba8unorm"), target(device, "rgba8unorm")];
            for (const pass of [own, scene]) pass.update({ camera: camera(-6) });
            const encoder = device.createCommandEncoder();
            own.encode(encoder, mine);
            scene.encode(encoder, layer);
            finish.encode(encoder, layer, theirs, display);
            const a = await bytesOf(device, encoder, mine);
            const b = await bytesOf(device, device.createCommandEncoder(), theirs);
            let worst = 0;
            for (let i = 0; i < a.length; i++) worst = Math.max(worst, Math.abs((a[i] ?? 0) - (b[i] ?? 0)));
            lit = Math.max(lit, a.filter((v, i) => i % 4 !== 3 && v > 0).length);
            expect(worst, `${toneMap} ${balance ? "balanced" : ""}`).toBeLessThanOrEqual(1);
            for (const texture of [mine, theirs]) texture.destroy();
            own.destroy();
            finish.destroy();
        }
    expect(lit).toBeGreaterThan(200);
    layer.destroy();
    scene.destroy();
});

test("timings name the passes a frame ran, on the GPU's clock, and are null without it", async () => {
    const plain = await gpuDevice();
    test.skip(plain === null, "GPU tests disabled; run pnpm test:gpu");
    if (!plain) return;
    const untimed = await createStarsPassWith(plain, { stars, output: "scene" }, { debug: true });
    untimed.update({ camera: camera(-6) });
    const texture = target(plain, "rgba16float");
    const encoder = plain.createCommandEncoder();
    untimed.encode(encoder, texture);
    plain.queue.submit([encoder.finish()]);
    expect(await untimed.timings()).toBeNull();
    expect((await untimed.inspect()).milliseconds).toBeNull();
    untimed.destroy();
    texture.destroy();

    const device = await timedDevice();
    test.skip(device === null, "the adapter has no timestamp-query");
    if (!device) return;
    const pass = await createStarsPassWith(device, { stars, output: "scene" }, { debug: true });
    const frame = target(device, "rgba16float");
    const times = async (spread: number) => {
        pass.update({ camera: camera(-6), spread });
        const encoder = device.createCommandEncoder();
        pass.encode(encoder, frame);
        device.queue.submit([encoder.finish()]);
        return (await pass.timings()) ?? {};
    };
    const spreading = await times(1);
    expect(Object.keys(spreading).sort()).toEqual(["bin", "compose", "spread"]);
    // Dawn rounds timestamps to some 65 µs by default: a short pass may read 0.
    for (const ms of Object.values(spreading)) expect(ms >= 0 && ms < 1000, `${ms}`).toBe(true);
    expect(Object.keys(await times(0)).sort()).toEqual(["bin", "compose"]);
    pass.destroy();
    frame.destroy();
    device.destroy();
});

test("a frame drawn again makes no bind group, and one 64 frames later takes the first's", async () => {
    const device = await gpuDevice();
    test.skip(device === null, "GPU tests disabled; run pnpm test:gpu");
    if (!device) return;
    let made = 0;
    const counting = new Proxy(device, {
        get(t, property) {
            if (property === "createBindGroup")
                return (descriptor: GPUBindGroupDescriptor) => {
                    made++;
                    return t.createBindGroup(descriptor);
                };
            const value = Reflect.get(t, property, t);
            return typeof value === "function" ? value.bind(t) : value;
        },
    });
    const pass: StarsPass = await createStarsPass(counting, { stars, output: "scene" });
    const texture = target(device, "rgba16float");
    const encode = () => {
        const encoder = device.createCommandEncoder();
        pass.encode(encoder, texture);
        device.queue.submit([encoder.finish()]);
    };
    pass.update({ camera: camera(-6) });
    encode();
    const first = made;
    expect(first).toBeGreaterThan(0);
    encode();
    expect(made).toBe(first);
    // A camera turning every frame takes another of the ring's 64 slots each time, then the first again.
    for (let frame = 1; frame <= 64; frame++) {
        pass.update({ camera: camera(-6 - frame / 1000) });
        encode();
    }
    const round = made;
    for (let frame = 1; frame <= 64; frame++) {
        pass.update({ camera: camera(-6 - frame / 1000) });
        encode();
    }
    expect(made).toBe(round);
    await device.queue.onSubmittedWorkDone();
    pass.destroy();
    texture.destroy();
});
