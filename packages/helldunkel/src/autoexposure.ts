import { exposureFromEV100 } from "./exposure.js";
import { checkGpuFloat, type GpuFloat } from "./gpufloat.js";
import { DEFAULT_ADAPTATION, type MeterAdaptation } from "./meter.js";
import * as wgsl from "./wgsl/internal.js";

/** Steps that may be pending before a submit, each with its own slot of the parameters. */
const SLOTS = 64;
const PARAMS_BYTES = 32;
/** How far the EV100 shown may lie from its target and the exposure count as settled: one bin of the meter. */
const SETTLED_STOPS = 1 / 32;

/** What an exposure pass starts from. */
export interface ExposurePassOptions {
    /** The EV100 shown until the first reading, 14 by default, a bright overcast day. */
    ev100?: number;
}

/** How one step follows its reading. Every value is free each frame. */
export interface ExposureEncodeOptions {
    /** Seconds since the last step, for `adapt`: 0 by default, which takes the reading at once. */
    seconds?: number;
    /** Stops added to the reading's brightness, +1 twice as bright: 0 by default. */
    exposureCompensation?: number;
    /** The darkest scene followed, as an EV100: -29 by default, the meter's darkest bin. */
    minEV100?: number;
    /** The brightest scene followed, as an EV100: 35 by default, the meter's brightest bin. */
    maxEV100?: number;
    /** The time constants, `DEFAULT_ADAPTATION` by default, 0.4 s towards brighter and 1.5 s towards darker. */
    adapt?: Partial<MeterAdaptation>;
    /** Timestamps of the step's compute pass. */
    timestampWrites?: GPUComputePassTimestampWrites;
}

/** Where an exposure stands, read back late, as a hint: for how deep the stars reach, or a readout. */
export interface ExposureState {
    /** The EV100 shown. */
    ev100: number;
    /** The EV100 it follows: the reading compensated and held within the limits. */
    target: number;
    /** The exposure of `ev100`, `exposureFromEV100(ev100)`, what `apply` copies. */
    exposure: number;
    /**
     * Still adapting: `ev100` more than 1/32 stop, a bin of the meter, from `target`. A renderer that draws on demand
     * draws another frame while it holds (`FRAME.md` R11.3); a frame late, as the state is.
     */
    pending: boolean;
}

/**
 * Auto exposure on the GPU: from a metered EV100 to the one exposure float a frame is drawn with, compensated, held
 * within limits and adapted over time, with no readback in the frame. Off unless made: an application with its own
 * exposure writes the camera's float itself. Each frame, in one encoder:
 *
 * 1. `apply(encoder, camera)` copies the current exposure into the camera's float, after the CPU wrote the camera;
 * 2. the frame is drawn and metered, a `MeterPass` reading the scene with that same float as its `exposure`;
 * 3. `encode(encoder, meter.ev100, { seconds })` follows the reading, for the next frame.
 *
 * Its source may also be another package's analytic value in a buffer, such as dunstkreis' metered EV100, or a number.
 */
export interface ExposurePass {
    /** Copies the exposure into `target`, a `GpuFloat` with `COPY_DST` usage: the camera's float, byte 96 of `FRAME.md`'s. */
    apply(encoder: GPUCommandEncoder, target: GpuFloat): void;
    /**
     * Records one step towards `source`, an EV100 as a number or as a `GpuFloat` with `COPY_SRC` usage, `meter.ev100`
     * for one. A source that is no number, infinite or NaN, keeps the last target. Up to 64 steps before a submit keep
     * their own options.
     */
    encode(encoder: GPUCommandEncoder, source: number | GpuFloat, options?: ExposureEncodeOptions): void;
    /** The state after the steps submitted before the call, read back by a copy of its own: a hint, a frame late or more. */
    readExposure(): Promise<ExposureState>;
    /** Frees the pass' buffers; idempotent, and any later call throws. */
    destroy(): void;
}

/** Creates an exposure pass, its pipeline compiled without blocking. */
export async function createExposurePass(device: GPUDevice, options: ExposurePassOptions = {}): Promise<ExposurePass> {
    const { ev100 = 14 } = options;
    const layout = device.createBindGroupLayout({
        label: "helldunkel:exposure",
        entries: [
            {
                binding: 0,
                visibility: GPUShaderStage.COMPUTE,
                buffer: { type: "uniform", hasDynamicOffset: true, minBindingSize: PARAMS_BYTES },
            },
            { binding: 1, visibility: GPUShaderStage.COMPUTE, buffer: { type: "storage" } },
        ],
    });
    const pipeline = await device.createComputePipelineAsync({
        label: "helldunkel:exposure",
        layout: device.createPipelineLayout({ bindGroupLayouts: [layout] }),
        compute: {
            module: device.createShaderModule({
                label: "helldunkel:exposure",
                code: [wgsl.exposure, wgsl.exposureStep].join("\n"),
            }),
            entryPoint: "hdExposure",
        },
    });
    const state = device.createBuffer({
        label: "helldunkel:exposureState",
        size: 16,
        usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC | GPUBufferUsage.COPY_DST,
    });
    device.queue.writeBuffer(state, 0, new Float32Array([ev100, ev100, exposureFromEV100(ev100), 0]));
    const slotStride = Math.max(PARAMS_BYTES, device.limits.minUniformBufferOffsetAlignment);
    const params = device.createBuffer({
        label: "helldunkel:exposureParams",
        size: SLOTS * slotStride,
        usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
    });
    const group = device.createBindGroup({
        layout,
        entries: [
            { binding: 0, resource: { buffer: params, size: PARAMS_BYTES } },
            { binding: 1, resource: { buffer: state } },
        ],
    });
    const values = new Float32Array(PARAMS_BYTES / 4);
    let slot = 0;
    let destroyed = false;
    const alive = () => {
        if (destroyed) throw new Error("helldunkel: the exposure pass was destroyed");
    };
    const stagings: GPUBuffer[] = [];
    const idle: GPUBuffer[] = [];

    return {
        apply(encoder, target) {
            alive();
            checkGpuFloat(target, "the exposure's target", GPUBufferUsage.COPY_DST);
            encoder.copyBufferToBuffer(state, 8, target.buffer, target.offset ?? 0, 4);
        },
        encode(encoder, source, step = {}) {
            alive();
            const { seconds = 0, exposureCompensation = 0, minEV100 = -29, maxEV100 = 35 } = step;
            if (!(minEV100 <= maxEV100))
                throw new Error(`helldunkel: minEV100 ${minEV100} above maxEV100 ${maxEV100}; at most as high`);
            const { toBrighter, toDarker } = { ...DEFAULT_ADAPTATION, ...step.adapt };
            if (typeof source !== "number") checkGpuFloat(source, "the exposure's source", GPUBufferUsage.COPY_SRC);
            values.set([
                typeof source === "number" ? source : 0,
                Math.max(seconds, 0),
                exposureCompensation,
                minEV100,
                maxEV100,
                toBrighter,
                toDarker,
                0,
            ]);
            const offset = slot * slotStride;
            slot = (slot + 1) % SLOTS;
            device.queue.writeBuffer(params, offset, values);
            if (typeof source !== "number")
                encoder.copyBufferToBuffer(source.buffer, source.offset ?? 0, params, offset, 4);
            const pass = encoder.beginComputePass({
                label: "helldunkel:exposure",
                ...(step.timestampWrites && { timestampWrites: step.timestampWrites }),
            });
            pass.setPipeline(pipeline);
            pass.setBindGroup(0, group, [offset]);
            pass.dispatchWorkgroups(1);
            pass.end();
        },
        async readExposure() {
            alive();
            let staging = idle.pop();
            if (!staging) {
                staging = device.createBuffer({
                    label: "helldunkel:exposureReadback",
                    size: 16,
                    usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST,
                });
                stagings.push(staging);
            }
            const encoder = device.createCommandEncoder({ label: "helldunkel:exposureReadback" });
            encoder.copyBufferToBuffer(state, 0, staging, 0, 16);
            device.queue.submit([encoder.finish()]);
            try {
                await staging.mapAsync(GPUMapMode.READ);
            } catch (error) {
                idle.push(staging);
                throw error;
            }
            const [ev100 = 0, target = 0, exposure = 0] = new Float32Array(staging.getMappedRange().slice(0));
            staging.unmap();
            idle.push(staging);
            return { ev100, target, exposure, pending: Math.abs(ev100 - target) > SETTLED_STOPS };
        },
        destroy() {
            if (destroyed) return;
            destroyed = true;
            state.destroy();
            params.destroy();
            for (const staging of stagings) staging.destroy();
        },
    };
}
