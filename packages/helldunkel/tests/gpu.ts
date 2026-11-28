/** The shared test device, Dawn through the `webgpu` package, as in dunstkreis' tests: opt-in, `pnpm test:gpu`. */
let devicePromise: Promise<GPUDevice | null> | undefined;
// Held for the life of the process: collected, it takes the device with it.
let instance: GPU | undefined;

export function gpuDevice(): Promise<GPUDevice | null> {
    devicePromise ??= (async () => {
        if (process.env.HELLDUNKEL_GPU !== "1") return null;
        const { create, globals } = await import("webgpu");
        Object.assign(globalThis, globals);
        instance = create([]);
        const adapter = await instance.requestAdapter();
        return adapter ? adapter.requestDevice() : null;
    })();
    return devicePromise;
}

/** `fn each(v: vec4f) -> vec4f` of `code` over each input once, `data[id.x]` read and written in place, as a vec4f each. */
export async function eachOnGpu(device: GPUDevice, code: string, inputs: number[][]): Promise<number[][]> {
    const shader = `${code}
@group(0) @binding(0) var<storage, read_write> data: array<vec4f>;
@compute @workgroup_size(1) fn entry(@builtin(global_invocation_id) id: vec3u) {
    data[id.x] = each(data[id.x]);
}`;
    const module = device.createShaderModule({ code: shader });
    const pipeline = device.createComputePipeline({ layout: "auto", compute: { module, entryPoint: "entry" } });
    const size = inputs.length * 16;
    const buffer = device.createBuffer({
        size,
        usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC | GPUBufferUsage.COPY_DST,
    });
    device.queue.writeBuffer(buffer, 0, new Float32Array(inputs.flatMap((v) => [0, 1, 2, 3].map((c) => v[c] ?? 0))));
    const staging = device.createBuffer({ size, usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST });
    const encoder = device.createCommandEncoder();
    const pass = encoder.beginComputePass();
    pass.setPipeline(pipeline);
    pass.setBindGroup(
        0,
        device.createBindGroup({
            layout: pipeline.getBindGroupLayout(0),
            entries: [{ binding: 0, resource: { buffer } }],
        }),
    );
    pass.dispatchWorkgroups(inputs.length);
    pass.end();
    encoder.copyBufferToBuffer(buffer, 0, staging, 0, size);
    device.queue.submit([encoder.finish()]);
    await staging.mapAsync(GPUMapMode.READ);
    const out = new Float32Array(staging.getMappedRange().slice(0));
    staging.unmap();
    buffer.destroy();
    staging.destroy();
    return inputs.map((_, i) => Array.from(out.subarray(i * 4, i * 4 + 4)));
}
