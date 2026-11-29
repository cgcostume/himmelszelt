// What a depth input would save, without touching the packages: their per-pixel entry points patched to return at once
// where the faked scene covers the pixel, read from a mask bound at a group of its own. The mask is the frame's size and
// the passes below it read it scaled by their own dispatch, so a pass at half size skips by the same mask.

// The per-pixel entry points of the passes that have no depth input today, all of workgroup size 8 by 8.
export const SKIPPED = [
    "dkSky",
    "shCompose",
    "ngCompose",
    "gwLayers",
    "gwHighSheet",
    "gwLayeredCompose",
    "gwClouds",
    "gwCompose",
];
const GROUP = 3;
const MASK = `
@group(${GROUP}) @binding(0) var rzMask: texture_2d<u32>;

fn rzCovered(id: vec2u, groups: vec2u) -> bool {
    let size = textureDimensions(rzMask);
    return textureLoad(rzMask, min(id * size / (groups * 8u), size - 1u), 0).r != 0u;
}
`;
const ENTRY = /fn (\w+)\(@builtin\(global_invocation_id\) (\w+): vec3u\) \{/g;

function patch(code) {
    let changed = false;
    const out = code.replace(ENTRY, (whole, name, id) => {
        if (!SKIPPED.includes(name)) return whole;
        changed = true;
        const head = `fn ${name}(@builtin(global_invocation_id) ${id}: vec3u, @builtin(num_workgroups) rzGroups: vec3u) {`;
        return `${head}\n    if (rzCovered(${id}.xy, rzGroups.xy)) {\n        return;\n    }`;
    });
    return changed ? `${out}\n${MASK}` : null;
}

/** The patcher for `tracked(device, account, skip)`: `mask` is the texture the patched passes skip by, r32uint, 1 covered. */
export function createSkip(device) {
    const layouts = new WeakMap();
    const modules = new WeakSet();
    const pipelines = new WeakMap();
    const groups = new WeakMap();
    const maskLayout = device.createBindGroupLayout({
        entries: [{ binding: 0, visibility: GPUShaderStage.COMPUTE, texture: { sampleType: "uint" } }],
    });
    const empty = device.createBindGroupLayout({ entries: [] });
    let mask = null;
    let patched = 0;
    const groupFor = (pipeline, layout) => {
        let held = groups.get(pipeline);
        if (held?.mask !== mask) {
            const bindLayout = layout === "auto" ? pipeline.getBindGroupLayout(GROUP) : layout;
            const group = device.createBindGroup({
                layout: bindLayout,
                entries: [{ binding: 0, resource: mask.createView() }],
            });
            held = { mask, group };
            groups.set(pipeline, held);
        }
        return held.group;
    };
    const { setPipeline } = GPUComputePassEncoder.prototype;
    GPUComputePassEncoder.prototype.setPipeline = function (pipeline) {
        setPipeline.call(this, pipeline);
        const layout = pipelines.get(pipeline);
        if (layout && mask) this.setBindGroup(GROUP, groupFor(pipeline, layout));
    };
    const pipelineOf = (target, method) => (descriptor) => {
        const { module, entryPoint } = descriptor.compute;
        if (!modules.has(module) || (entryPoint && !SKIPPED.includes(entryPoint))) return target[method](descriptor);
        let layout = descriptor.layout;
        if (layout !== "auto") {
            const bindGroupLayouts = [...(layouts.get(layout) ?? [])];
            for (let g = 0; g < GROUP; g++) bindGroupLayouts[g] ??= empty;
            bindGroupLayouts[GROUP] = maskLayout;
            layout = target.createPipelineLayout({ bindGroupLayouts });
        }
        const note = (pipeline) => {
            pipelines.set(pipeline, descriptor.layout === "auto" ? "auto" : maskLayout);
            patched++;
            return pipeline;
        };
        const made = target[method]({ ...descriptor, layout });
        return method.endsWith("Async") ? made.then(note) : note(made);
    };
    return {
        set mask(texture) {
            mask = texture;
        },
        get patched() {
            return patched;
        },
        intercept(target, property) {
            if (property === "createShaderModule")
                return (descriptor) => {
                    const code = patch(descriptor.code);
                    const module = target.createShaderModule(code ? { ...descriptor, code } : descriptor);
                    if (code) modules.add(module);
                    return module;
                };
            if (property === "createPipelineLayout")
                return (descriptor) => {
                    const layout = target.createPipelineLayout(descriptor);
                    layouts.set(layout, descriptor.bindGroupLayouts);
                    return layout;
                };
            if (property === "createComputePipeline" || property === "createComputePipelineAsync")
                return pipelineOf(target, property);
            return null;
        },
    };
}
