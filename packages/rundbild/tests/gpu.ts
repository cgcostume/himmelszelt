/**
 * A minimal WebGPU harness for the tests, backed by Dawn through the `webgpu` package rather than a browser.
 *
 * Browser-based GPU tests would need a Chromium with WebGPU flags and a real GPU behind it. Dawn in-process avoids
 * that: these stay plain Playwright tests that never touch the `page` fixture, while executing real, compiled WGSL.
 *
 * Opt-in, via RUNDBILD_GPU=1 (`pnpm test:gpu`), since a CI runner has no GPU; the pure-TypeScript tests carry the
 * baseline there. Run them when touching WGSL.
 */
import { readFileSync } from "node:fs";

/**
 * Reads a shader by name from `src/wgsl/`, a compute pass by its `.comp.wgsl`. The tests load the files directly rather
 * than importing the `src/wgsl/*.ts` wrappers, because those go through the rolldown plugin that inlines them and the
 * test runner has no equivalent. Same bytes either way, so this still tests the shipped shader.
 */
export function wgslSource(name: string): string {
    const read = (file: string) => readFileSync(new URL(`../src/wgsl/${file}`, import.meta.url), "utf8");
    try {
        return read(`${name}.wgsl`);
    } catch {
        return read(`${name}.comp.wgsl`);
    }
}

let devicePromise: Promise<GPUDevice | null> | undefined;
// The binding's GPU instance, held for the life of the process: collected, it takes the device with it, and the next
// call into Dawn crashes the worker.
let instance: GPU | undefined;

/** True when the GPU tests are enabled. See the note above. */
export const GPU_ENABLED = process.env.RUNDBILD_GPU === "1";

/** The shared test device, or null if the GPU tests are disabled or no adapter is available. */
export function gpuDevice(): Promise<GPUDevice | null> {
    devicePromise ??= (async () => {
        if (!GPU_ENABLED) return null;

        // Imported lazily so a default run never loads the native binding at all.
        const { create, globals } = await import("webgpu");
        Object.assign(globalThis, globals);

        instance = create([]);
        const adapter = await instance.requestAdapter();
        if (!adapter) return null;

        // BC6H for the encoder's tests, where the adapter has it.
        const bc: GPUFeatureName = "texture-compression-bc";
        return adapter.requestDevice({ requiredFeatures: adapter.features.has(bc) ? [bc] : [] });
    })();

    return devicePromise;
}

/** A second device on the test adapter with `features` where it has them, or null as `gpuDevice` gives it. */
export async function gpuDeviceWith(features: GPUFeatureName[]): Promise<GPUDevice | null> {
    if (!(await gpuDevice()) || !instance) return null;
    const adapter = await instance.requestAdapter();
    if (!adapter || !features.every((f) => adapter.features.has(f))) return null;
    return adapter.requestDevice({ requiredFeatures: features });
}

/** Compiles `code` and returns its error messages, empty when it compiled cleanly. */
export async function compileWgsl(device: GPUDevice, code: string): Promise<string[]> {
    const module = device.createShaderModule({ code });
    const info = await module.getCompilationInfo();

    return info.messages.filter((m) => m.type === "error").map((m) => `${m.lineNum}: ${m.message}`);
}

/**
 * Compiles `source` plus a generated entry point that evaluates `expression` once per input, and returns the
 * results. `expression` sees the input as `input`, a `vec4f`, and must evaluate to a `vec4f`.
 *
 * This keeps a test to the shape "here is a WGSL expression, here are inputs, here are the outputs", so the
 * WGSL under test can be compared against its TypeScript twin value by value.
 *
 * `options.atmosphere` binds a `DkAtmosphere` uniform, exposed to the expression as `atmosphere`, the same
 * way a real pass would: the tests exercise the uniform path rather than a separate baked-constant one, so
 * what they verify is what ships. `options.constants` sets pipeline overrides.
 *
 * Capped at one dispatch over one set of resources, 4096 inputs.
 */
export const MAX_INPUTS = 4096;

export interface EvaluateOptions {
    /** Packed `DkAtmosphere` data; the source must declare the struct. Bound as `atmosphere`. */
    atmosphere?: Float32Array;
    /** Pipeline-overridable constants, for `override` declarations in the source. */
    constants?: Record<string, number>;
}

export async function evaluateWgsl(
    device: GPUDevice,
    source: string,
    expression: string,
    inputs: readonly (readonly [number, number, number, number])[],
    options: EvaluateOptions = {},
): Promise<[number, number, number, number][]> {
    const count = inputs.length;
    if (count === 0) return [];
    if (count > MAX_INPUTS) {
        throw new Error(`evaluateWgsl takes at most ${MAX_INPUTS} inputs, got ${count}`);
    }

    const byteLength = count * 4 * 4;

    const atmosphereBinding = options.atmosphere ? "@group(0) @binding(2) var<uniform> atmosphere: DkAtmosphere;" : "";

    const module = device.createShaderModule({
        code: `${source}
@group(0) @binding(0) var<storage, read> inputs: array<vec4f>;
@group(0) @binding(1) var<storage, read_write> outputs: array<vec4f>;
${atmosphereBinding}

@compute @workgroup_size(64)
fn main(@builtin(global_invocation_id) id: vec3u) {
    if (id.x >= ${count}u) { return; }
    let input = inputs[id.x];
    outputs[id.x] = ${expression};
}`,
    });

    // Surfaces WGSL compile errors as test failures with the shader log, rather than as a later validation
    // error on a pipeline that is missing its entry point.
    const info = await module.getCompilationInfo();
    const errors = info.messages.filter((m) => m.type === "error");
    if (errors.length > 0) {
        throw new Error(`WGSL compilation failed:\n${errors.map((m) => `  ${m.lineNum}: ${m.message}`).join("\n")}`);
    }

    const inputBuffer = device.createBuffer({
        size: byteLength,
        usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST,
    });
    device.queue.writeBuffer(inputBuffer, 0, new Float32Array(inputs.flat()));

    const outputBuffer = device.createBuffer({
        size: byteLength,
        usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC,
    });
    const readBuffer = device.createBuffer({
        size: byteLength,
        usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ,
    });

    let atmosphereBuffer: GPUBuffer | undefined;
    if (options.atmosphere) {
        atmosphereBuffer = device.createBuffer({
            size: options.atmosphere.byteLength,
            usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
        });
        device.queue.writeBuffer(atmosphereBuffer, 0, options.atmosphere);
    }

    // An explicit layout rather than "auto", because "auto" derives the layout from what the shader actually
    // uses: an expression that ignores the atmosphere uniform would drop binding 2, and creating a bind group
    // with an entry the layout does not have fails validation. Declaring it makes the layout independent of
    // the expression under test.
    const bindGroupLayout = device.createBindGroupLayout({
        entries: [
            { binding: 0, visibility: GPUShaderStage.COMPUTE, buffer: { type: "read-only-storage" } },
            { binding: 1, visibility: GPUShaderStage.COMPUTE, buffer: { type: "storage" } },
            ...(atmosphereBuffer
                ? [{ binding: 2, visibility: GPUShaderStage.COMPUTE, buffer: { type: "uniform" as const } }]
                : []),
        ],
    });

    const pipeline = device.createComputePipeline({
        layout: device.createPipelineLayout({ bindGroupLayouts: [bindGroupLayout] }),
        compute: {
            module,
            entryPoint: "main",
            ...(options.constants ? { constants: options.constants } : {}),
        },
    });
    const bindGroup = device.createBindGroup({
        layout: bindGroupLayout,
        entries: [
            { binding: 0, resource: { buffer: inputBuffer } },
            { binding: 1, resource: { buffer: outputBuffer } },
            ...(atmosphereBuffer ? [{ binding: 2, resource: { buffer: atmosphereBuffer } }] : []),
        ],
    });

    const encoder = device.createCommandEncoder();
    const pass = encoder.beginComputePass();
    pass.setPipeline(pipeline);
    pass.setBindGroup(0, bindGroup);
    pass.dispatchWorkgroups(Math.ceil(count / 64));
    pass.end();
    encoder.copyBufferToBuffer(outputBuffer, 0, readBuffer, 0, byteLength);
    device.queue.submit([encoder.finish()]);

    await readBuffer.mapAsync(GPUMapMode.READ);
    const values = new Float32Array(readBuffer.getMappedRange()).slice();
    readBuffer.unmap();

    for (const buffer of [inputBuffer, outputBuffer, readBuffer, atmosphereBuffer]) buffer?.destroy();

    return Array.from({ length: count }, (_, i) => [
        values[i * 4] as number,
        values[i * 4 + 1] as number,
        values[i * 4 + 2] as number,
        values[i * 4 + 3] as number,
    ]);
}

/**
 * A plain rgba16float cube map of `size` texels a face, every texel what `expression` gives for `d`, the ENU direction
 * through it, as a `vec4f`. With `mips`, the levels below are there, unwritten.
 */
export function filledCube(device: GPUDevice, size: number, expression: string, usage = 0, mips = false): GPUTexture {
    const cube = device.createTexture({
        size: [size, size, 6],
        mipLevelCount: mips ? Math.log2(size) + 1 : 1,
        format: "rgba16float",
        usage: GPUTextureUsage.STORAGE_BINDING | GPUTextureUsage.TEXTURE_BINDING | usage,
        textureBindingViewDimension: "cube",
    });
    const pipeline = device.createComputePipeline({
        layout: "auto",
        compute: {
            module: device.createShaderModule({
                code: `${wgslSource("cube")}
@group(0) @binding(0) var written: texture_storage_2d_array<rgba16float, write>;
@compute @workgroup_size(1)
fn main(@builtin(global_invocation_id) id: vec3u) {
    let d = rbCubeDirection(id.z, id.xy, ${size}u);
    textureStore(written, vec2i(id.xy), i32(id.z), ${expression});
}`,
            }),
            entryPoint: "main",
        },
    });
    const encoder = device.createCommandEncoder();
    const pass = encoder.beginComputePass();
    pass.setPipeline(pipeline);
    pass.setBindGroup(
        0,
        device.createBindGroup({
            layout: pipeline.getBindGroupLayout(0),
            entries: [{ binding: 0, resource: cube.createView({ dimension: "2d-array", mipLevelCount: 1 }) }],
        }),
    );
    pass.dispatchWorkgroups(size, size, 6);
    pass.end();
    device.queue.submit([encoder.finish()]);
    return cube;
}

/** A half float as a number. */
export function fromHalf(bits: number): number {
    const exponent = (bits >> 10) & 31;
    const mantissa = bits & 1023;
    const sign = bits & 32768 ? -1 : 1;
    if (exponent === 0) return sign * mantissa * 2 ** -24;
    if (exponent === 31) return mantissa ? Number.NaN : sign * Number.POSITIVE_INFINITY;
    return sign * (1 + mantissa / 1024) * 2 ** (exponent - 15);
}

/**
 * Mip level 0 of an rgba16float cube map with `COPY_SRC` usage, its faces' edge a multiple of 32, read back: rgba
 * after rgba, face after face, row after row.
 */
export async function readCube(device: GPUDevice, cube: GPUTexture): Promise<Float32Array> {
    const size = cube.width;
    const bytes = size * size * 6 * 8;
    const read = device.createBuffer({ size: bytes, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ });
    const encoder = device.createCommandEncoder();
    encoder.copyTextureToBuffer({ texture: cube }, { buffer: read, bytesPerRow: size * 8, rowsPerImage: size }, [
        size,
        size,
        6,
    ]);
    device.queue.submit([encoder.finish()]);
    await read.mapAsync(GPUMapMode.READ);
    const halves = new Uint16Array(read.getMappedRange().slice(0));
    read.destroy();
    return Float32Array.from(halves, fromHalf);
}

/** One mip level of an rgba16float or rgba32float 2D texture, every layer, read back: rgba after rgba, row after row. */
export async function readLevel(device: GPUDevice, texture: GPUTexture, level = 0): Promise<Float32Array> {
    const width = Math.max(1, texture.width >> level);
    const height = Math.max(1, texture.height >> level);
    const layers = texture.depthOrArrayLayers;
    const texel = texture.format === "rgba32float" ? 16 : 8;
    const row = Math.ceil((width * texel) / 256) * 256;
    const read = device.createBuffer({
        size: row * height * layers,
        usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ,
    });
    const encoder = device.createCommandEncoder();
    encoder.copyTextureToBuffer(
        { texture, mipLevel: level },
        { buffer: read, bytesPerRow: row, rowsPerImage: height },
        [width, height, layers],
    );
    device.queue.submit([encoder.finish()]);
    await read.mapAsync(GPUMapMode.READ);
    const bytes = read.getMappedRange().slice(0);
    read.destroy();
    const out = new Float32Array(width * height * layers * 4);
    for (let y = 0; y < height * layers; ++y) {
        const values =
            texel === 16
                ? new Float32Array(bytes, y * row, width * 4)
                : Float32Array.from(new Uint16Array(bytes, y * row, width * 4), fromHalf);
        out.set(values, y * width * 4);
    }
    return out;
}

/** The twin of `rbCubeDirection`: the ENU direction through the center of texel (x, y) of a face of `size`. */
export function cubeDirection(face: number, x: number, y: number, size: number): [number, number, number] {
    const s = ((x + 0.5) / size) * 2 - 1;
    const t = ((y + 0.5) / size) * 2 - 1;
    const points: [number, number, number][] = [
        [1, -t, -s],
        [-1, -t, s],
        [s, 1, t],
        [s, -1, -t],
        [s, -t, 1],
        [-s, -t, -1],
    ];
    const [px, py, pz] = points[face] as [number, number, number];
    const length = Math.hypot(px, py, pz);
    return [px / length, py / length, pz / length];
}
