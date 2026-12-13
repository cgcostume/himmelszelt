import { SUNLIGHT_ENTRIES, type SunlightRow } from "./params.js";
import * as wgsl from "./wgsl/internal.js";

/**
 * The air for the sunlight table: dunstkreis' `DkAtmosphere` uniform, its transmittance table and the sampler for it,
 * as its `AtmosphereLUTs` hold them, of the dunstkreis version gewoelk was built with. The table is read by the sun's
 * true direction: it bends the light itself. Where the bent light comes from, a face lit at a grazing angle needs for
 * how much falls on it: `apparentElevation` lifts a true elevation in radians at an altitude in km to it, none by
 * default, as dunstkreis' `refractionAngle` traces it.
 */
export interface SunlightAtmosphere {
    atmosphereBuffer: GPUBuffer;
    transmittance: GPUTexture;
    sampler: GPUSampler;
    apparentElevation?: (altitudeKm: number, elevation: number) => number;
}

const ENTRIES = 4 * SUNLIGHT_ENTRIES;

/** The sunlight table computed on the GPU from `air`, both models' passes: per entry an altitude and the sines of
 *  the sun's true and apparent elevations in, the illuminance and the apparent sine out, copied into the table's place
 *  in a `GwSunlight` uniform. */
export async function createSunlightTable(device: GPUDevice, air: SunlightAtmosphere) {
    const pipeline = await device.createComputePipelineAsync({
        label: "gewoelk:sunlight",
        layout: "auto",
        compute: {
            module: device.createShaderModule({
                label: "gewoelk:sunlight",
                code: [wgsl.airLookup, wgsl.sunlight].join("\n"),
            }),
            entryPoint: "gwSunlightTable",
        },
    });
    const query = device.createBuffer({
        label: "gewoelk:sunlightQuery",
        size: ENTRIES * 16,
        usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST,
    });
    const values = device.createBuffer({
        label: "gewoelk:sunlightTable",
        size: ENTRIES * 16,
        usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC,
    });
    const group = device.createBindGroup({
        layout: pipeline.getBindGroupLayout(0),
        entries: [
            { binding: 0, resource: { buffer: air.atmosphereBuffer } },
            { binding: 1, resource: air.transmittance.createView() },
            { binding: 2, resource: air.sampler },
            { binding: 3, resource: { buffer: query } },
            { binding: 4, resource: { buffer: values } },
        ],
    });
    const lift = air.apparentElevation ?? ((_: number, e: number) => e);
    return {
        /** Computes the table for `rows` into `target`'s table, in `encoder`. */
        encode(encoder: GPUCommandEncoder, rows: readonly SunlightRow[], target: GPUBuffer) {
            const data = new Float32Array(ENTRIES * 4);
            rows.forEach((row, i) => {
                for (let k = 0; k < SUNLIGHT_ENTRIES; k++) {
                    const elevation = row.fromRad + ((row.toRad - row.fromRad) * k) / (SUNLIGHT_ENTRIES - 1);
                    const sines = [Math.sin(elevation), Math.sin(lift(row.altitudeKm, elevation))];
                    data.set([row.altitudeKm, ...sines], (i * SUNLIGHT_ENTRIES + k) * 4);
                }
            });
            device.queue.writeBuffer(query, 0, data);
            const pass = encoder.beginComputePass({ label: "gewoelk:sunlight" });
            pass.setPipeline(pipeline);
            pass.setBindGroup(0, group);
            pass.dispatchWorkgroups(Math.ceil(ENTRIES / 64));
            pass.end();
            encoder.copyBufferToBuffer(values, 0, target, 64, ENTRIES * 16);
        },
        destroy() {
            query.destroy();
            values.destroy();
        },
    };
}
export type SunlightTable = Awaited<ReturnType<typeof createSunlightTable>>;
