import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { DEFAULT_CLOUD_PARAMS, paramsData } from "../src/params.js";
import { composedSource, gpuDevice } from "./gpu.js";

const DEG = Math.PI / 180;

test("the cloudscape's shade counts the clouds within the clearing only, not the tile's beyond its rim", async () => {
    const device = await gpuDevice();
    test.skip(device === null, "GPU tests disabled; run pnpm test:gpu");
    if (!device) return;

    // A sun 10° up in the north over a slab of one density all through, cleared sharply 26 km around the observer.
    const elevation = 10 * DEG;
    const cloudscape = {
        ...DEFAULT_CLOUD_PARAMS.cloudscape,
        clearingKm: 26,
        clearingFromKm: 25.9,
        wind: [0, 0] as const,
    };
    const sunDirection = [0, Math.cos(elevation), Math.sin(elevation)] as const;
    const { baseKm, heightKm, extinction, forwardG } = cloudscape;
    // The light grid of that slab: from each voxel the way to the sun out of its top, an optical depth of 20 from the base.
    const SLICES = 16;
    const toTop = 20 / extinction;
    const half = (value: number) => {
        const exponent = Math.floor(Math.log2(value));
        return ((exponent + 15) << 10) | Math.round((value / 2 ** exponent - 1) * 1024);
    };
    const grid = new Uint16Array(SLICES * 4);
    for (let k = 0; k < SLICES; k++) grid.fill(half(toTop * (1 - (k + 0.5) / SLICES)), k * 4, k * 4 + 4);
    const light = device.createTexture({
        size: [1, 1, SLICES],
        dimension: "3d",
        format: "rgba16float",
        usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST,
    });
    device.queue.writeTexture({ texture: light }, grid, { bytesPerRow: 8, rowsPerImage: 1 }, [1, 1, SLICES]);

    // Points of the ground whose way to the sun enters the slab `north` km north of the observer.
    const enters = [0, 20, 24, 30];
    const back = baseKm / Math.tan(elevation);
    const own = (file: string) => readFileSync(new URL(file, import.meta.url), "utf8");
    const fragments = [
        composedSource("params"),
        own("../../../reisszeug/hz.wgsl"),
        own("../../dunstkreis/src/wgsl/aerial.wgsl"),
        own("../src/wgsl/airshade.wgsl"),
        own("../src/wgsl/ray.wgsl"),
    ];
    const code = `${fragments.join("\n")}
@group(0) @binding(0) var<uniform> gwParams: GwParams;
@group(0) @binding(1) var gwLight: texture_3d<f32>;
@group(0) @binding(2) var gwVolumeSampler: sampler;
@group(0) @binding(3) var<storage, read_write> results: array<f32, ${enters.length}>;
@group(0) @binding(4) var gwAerialLuminance: texture_3d<f32>;
@group(0) @binding(5) var gwAerialTransmittance: texture_3d<f32>;
@group(0) @binding(6) var gwClampSampler: sampler;
@group(0) @binding(7) var<storage, read> gwDeck: array<f32>;

fn onGround(north: f32) -> vec3f {
    let angle = north / gwParams.planetRadius;
    return gwParams.planetRadius * vec3f(0.0, sin(angle), cos(angle));
}

@compute @workgroup_size(1)
fn main() {
${enters.map((north, i) => `    results[${i}] = gwCloudscapeThrough(onGround(${north - back}), normalize(gwParams.sunDirection));`).join("\n")}
}`;
    const module = device.createShaderModule({ code });
    const info = await module.getCompilationInfo();
    expect(info.messages.filter((m) => m.type === "error")).toEqual([]);

    const params = device.createBuffer({ size: 368, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
    device.queue.writeBuffer(params, 0, paramsData({ ...DEFAULT_CLOUD_PARAMS, sunDirection, cloudscape }, 0));
    const size = enters.length * 4;
    const results = device.createBuffer({ size, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC });
    const staging = device.createBuffer({ size, usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST });
    const sampler = device.createSampler({
        magFilter: "linear",
        minFilter: "linear",
        addressModeU: "repeat",
        addressModeV: "repeat",
    });
    const pipeline = device.createComputePipeline({ layout: "auto", compute: { module, entryPoint: "main" } });
    const entries = [
        { binding: 0, resource: { buffer: params } },
        { binding: 1, resource: light.createView() },
        { binding: 2, resource: sampler },
        { binding: 3, resource: { buffer: results } },
    ];
    const encoder = device.createCommandEncoder();
    const pass = encoder.beginComputePass();
    pass.setPipeline(pipeline);
    pass.setBindGroup(0, device.createBindGroup({ layout: pipeline.getBindGroupLayout(0), entries }));
    pass.dispatchWorkgroups(1);
    pass.end();
    encoder.copyBufferToBuffer(results, 0, staging, 0, size);
    device.queue.submit([encoder.finish()]);
    await staging.mapAsync(GPUMapMode.READ);
    const through = new Float32Array(staging.getMappedRange().slice(0));

    // What the slab lets through along `km` of the way inside the clearing, as gwDiffused has it: all of the way where
    // the rim lies beyond the slab's top.
    const within = (km: number) => {
        const depth = 20 * Math.min((km * Math.tan(elevation)) / heightKm, 1);
        return 1 / (1 + 0.75 * (1 - forwardG) * depth);
    };
    for (const [i, north] of enters.entries())
        expect(through[i], `entering ${north} km north`).toBeCloseTo(north < 26 ? within(26 - north) : 1, 1);
    for (const made of [params, results, staging, light]) made.destroy();
});
