import type { AerialPerspectiveVolume } from "@himmelszelt/dunstkreis";
import { aerial } from "@himmelszelt/dunstkreis/wgsl";
import { lighting } from "@himmelszelt/rundbild/wgsl";
import type { Basis } from "../dunstkreis/skycamera";
import type { GlbModel } from "./glb";
import copyCode from "./model.copy.wgsl";
import fragment from "./model.frag.wgsl";
import lightCode from "./model.light.wgsl";
import sceneCode from "./model.scene.comp.wgsl";
import shadowCode from "./model.shadow.wgsl";
import vertex from "./model.vert.wgsl";

// `ModelFrame` in model.vert.wgsl and `ModelLight` in model.light.wgsl, in floats.
const FRAME_FLOATS = 4 * (9 + 9 + 2);
const LIGHT_FLOATS = 4 * 6;
// The nearest a surface is drawn, in meters.
const NEAR_M = 0.05;
// The shadow map's side in texels, and the tangent of the Sun's and the Moon's angular radius, about 0.265 degrees.
const SHADOW_SIZE = 2048;
const LIGHT_SPREAD = Math.tan((0.265 * Math.PI) / 180);
// How far a shadow reaches over the ground at most, in the model's widths: a low sun's shadow ends there.
const SHADOW_REACH = 4;
// Samples a pixel the models are drawn with; `setSamples(false)` draws them with one, for comparisons.
const SAMPLES = 4;
export const MATERIALS = ["textured", "grey", "white", "glossy"] as const;
export type MaterialMode = (typeof MATERIALS)[number];
type Writes = (name: string) => GPURenderPassTimestampWrites | undefined;

/** What a frame of the models is drawn with: the camera, the lights exposed, the sky's air and its environment. */
export interface ModelFrame {
    basis: Basis;
    /** The eye in meters, ENU over the ground at the origin, and the planet's radius in meters. */
    eyeM: readonly [number, number, number];
    planetRadiusM: number;
    /** Where the model stands in meters and the meters of a unit of its file. */
    placed: readonly [number, number, number, number];
    sunDirection: readonly number[];
    sunLight: readonly number[];
    moonDirection: readonly number[];
    moonLight: readonly number[];
    /** The sky's nine coefficients, rgb each, of luminance, exposed. */
    sky: Float32Array;
    material: MaterialMode;
    /** The air in front, and what its cd/m² are multiplied by to be exposed. */
    aerial: AerialPerspectiveVolume | null;
    exposure: number;
    /** rundbild's specular pass over the sky's cube map, and what its light is multiplied by to be exposed. */
    specular: { prefiltered: GPUTexture; splitSum: GPUTexture; scale: number } | null;
}

const dot = (a: readonly number[], b: readonly number[]) =>
    (a[0] ?? 0) * (b[0] ?? 0) + (a[1] ?? 0) * (b[1] ?? 0) + (a[2] ?? 0) * (b[2] ?? 0);
const normalized = (a: number[]) => a.map((v) => v / (Math.hypot(...a) || 1));
const cross = (a: readonly number[], b: readonly number[]) => [
    (a[1] ?? 0) * (b[2] ?? 0) - (a[2] ?? 0) * (b[1] ?? 0),
    (a[2] ?? 0) * (b[0] ?? 0) - (a[0] ?? 0) * (b[2] ?? 0),
    (a[0] ?? 0) * (b[1] ?? 0) - (a[1] ?? 0) * (b[0] ?? 0),
];

/**
 * `ModelLight` for a light from `l`, toward it, over the box from `min` to `max` in meters: an orthographic map fitted
 * over the box and over the ground its shadow falls on, which reaches `SHADOW_REACH` widths at most.
 */
function fitLight(l: readonly number[], min: readonly number[], max: readonly number[], which: number) {
    const corners = [...Array(8)].map((_, c) => [0, 1, 2].map((k) => ((c >> k) & 1 ? max[k] : min[k]) ?? 0));
    const width = Math.max((max[0] ?? 0) - (min[0] ?? 0), (max[1] ?? 0) - (min[1] ?? 0));
    const lz = Math.max(l[2] ?? 0, 1e-3);
    const reach = Math.min(SHADOW_REACH * width, (Math.max(max[2] ?? 0, 0) / lz) * Math.hypot(l[0] ?? 0, l[1] ?? 0));
    const sideways = normalized([l[0] ?? 0, l[1] ?? 0]);
    const ground = corners.map((p) => {
        const along = Math.min((Math.max(p[2] ?? 0, 0) / lz) * Math.hypot(l[0] ?? 0, l[1] ?? 0), reach);
        return [(p[0] ?? 0) - (sideways[0] ?? 0) * along, (p[1] ?? 0) - (sideways[1] ?? 0) * along, 0];
    });
    const points = [...corners, ...ground];
    const rect = [0, 1].map((k) => [
        Math.min(...points.map((p) => p[k] ?? 0)),
        Math.max(...points.map((p) => p[k] ?? 0)),
    ]);
    const [[e0, e1], [n0, n1]] = rect as [[number, number], [number, number]];
    points.push([e0, n0, 0], [e1, n0, 0], [e0, n1, 0], [e1, n1, 0]);
    const forward = l.slice(0, 3).map((v) => -v);
    const right = normalized(Math.abs(l[2] ?? 0) > 0.999 ? [1, 0, 0] : cross(forward, [0, 0, 1]));
    const up = cross(right, forward);
    const span = (axis: number[]) => {
        const d = points.map((p) => dot(axis, p));
        return [Math.min(...d), Math.max(...d)] as [number, number];
    };
    const [[x0, x1], [y0, y1], [z0, z1]] = [span(right), span(up), span(forward)];
    // A few texels around, so the filter does not read past the edge.
    const pad = (a: number, b: number) => [(a + b) / 2, ((b - a) / 2) * (1 + 8 / SHADOW_SIZE) + 1e-3] as const;
    const [cx, hx] = pad(x0, x1);
    const [cy, hy] = pad(y0, y1);
    const depth = Math.max(z1 - z0, 1e-3) * 1.01;
    const near = z0 - depth * 0.005;
    const row = (axis: number[], centre: number, half: number) => [...axis.map((v) => v / half), -centre / half];
    return new Float32Array([
        ...row(right, cx, hx),
        ...row(up, cy, hy),
        ...forward.map((v) => v / depth),
        -near / depth,
        2 * hx,
        2 * hy,
        depth,
        LIGHT_SPREAD,
        e0,
        n0,
        e1,
        n1,
        which,
        0,
        0,
        0,
    ]);
}

/**
 * The hero's test models as a render pass over the frame's background, depth-tested among themselves: their light, exposed,
 * into the background, and beside it the scene gewoelk's passes take, how far each pixel's surface is and the sun's
 * share of its light. Before it, the stronger of the Sun and the Moon draws a shadow map over the model and the ground
 * around it, again only when the light or the model changed; after it, the ground in the shadow is darkened. The draws are
 * recorded once into render bundles, again when a texture or the sky's inputs change.
 */
export async function createModelPass(device: GPUDevice) {
    const module = device.createShaderModule({
        label: "sternwarte:heroModels",
        code: [vertex, lightCode, aerial, lighting, fragment].join("\n"),
    });
    const shadowModule = device.createShaderModule({
        label: "sternwarte:heroModelShadows",
        code: [vertex, lightCode, shadowCode].join("\n"),
    });
    const V = GPUShaderStage.VERTEX;
    const F = GPUShaderStage.FRAGMENT;
    const layout = (
        label: string,
        entries: (Omit<GPUBindGroupLayoutEntry, "visibility"> & { visibility?: number })[],
    ) =>
        device.createBindGroupLayout({
            label: `sternwarte:${label}`,
            entries: entries.map((e) => ({ visibility: F, ...e })),
        });
    const float = { texture: { sampleType: "float" } } as const;
    const frameLayout = layout("heroModelFrame", [
        { binding: 0, visibility: V | F, buffer: {} },
        { binding: 1, visibility: V, buffer: { type: "read-only-storage" } },
        { binding: 2, sampler: {} },
        { binding: 3, texture: { viewDimension: "3d" } },
        { binding: 4, texture: { viewDimension: "3d" } },
        { binding: 5, sampler: {} },
        { binding: 6, texture: { viewDimension: "cube" } },
        { binding: 7, ...float },
        { binding: 8, visibility: V | F, buffer: {} },
        { binding: 9, texture: { sampleType: "depth" } },
        { binding: 10, sampler: { type: "comparison" } },
        { binding: 11, ...float },
    ]);
    const shadowLayout = layout("heroModelShadowFrame", [
        { binding: 0, visibility: V, buffer: {} },
        { binding: 1, visibility: V, buffer: { type: "read-only-storage" } },
        { binding: 2, sampler: {} },
        { binding: 8, visibility: V, buffer: {} },
    ]);
    const materialLayout = layout("heroModelMaterial", [
        { binding: 0, buffer: {} },
        { binding: 1, ...float },
        { binding: 2, ...float },
    ]);
    const viewsLayout = layout(
        "heroModelViews",
        [0, 1, 2, 3, 4].map((binding) => ({ binding, visibility: V, buffer: { type: "read-only-storage" } })),
    );
    const pipelineLayout = (groups: GPUBindGroupLayout[]) => device.createPipelineLayout({ bindGroupLayouts: groups });
    // With several samples a pixel the scene is drawn in half floats, which take them, and resolved by its nearest.
    const sceneFormat = (count: number): GPUTextureFormat => (count > 1 ? "rgba16float" : "rgba32float");
    // And the frame is not drawn into: the light with its coverage, resolved, is laid over it after, which is the same.
    const targets = (count: number): (GPUColorTargetState | null)[] => [
        count > 1 ? null : { format: "rgba16float" },
        { format: sceneFormat(count) },
        { format: "rgba16float" },
    ];
    const depthStencil: GPUDepthStencilState = {
        format: "depth32float",
        depthWriteEnabled: true,
        depthCompare: "greater",
    };
    const primitive: GPUPrimitiveState = { topology: "triangle-list", cullMode: "none" };
    const shadowDepth: GPUDepthStencilState = {
        format: "depth32float",
        depthWriteEnabled: true,
        depthCompare: "less",
        depthBias: 2,
        depthBiasSlopeScale: 2,
        depthBiasClamp: 0.002,
    };
    const shadowPipeline = (masked: boolean) =>
        device.createRenderPipelineAsync({
            label: `sternwarte:heroModelShadows${masked ? "Masked" : ""}`,
            layout: pipelineLayout([shadowLayout, materialLayout, viewsLayout]),
            vertex: { module: shadowModule, entryPoint: "modelShadowVertex" },
            ...(masked && { fragment: { module: shadowModule, entryPoint: "modelShadowMasked", targets: [] } }),
            primitive,
            depthStencil: shadowDepth,
        });
    const drawing = (count: number) =>
        Promise.all([
            device.createRenderPipelineAsync({
                label: "sternwarte:heroModels",
                layout: pipelineLayout([frameLayout, materialLayout, viewsLayout]),
                vertex: { module, entryPoint: "modelVertex" },
                fragment: { module, entryPoint: "modelFragment", targets: targets(count) },
                primitive,
                depthStencil,
                multisample: { count },
            }),
            device.createRenderPipelineAsync({
                label: "sternwarte:heroModelGround",
                layout: pipelineLayout([frameLayout]),
                vertex: { module, entryPoint: "modelGroundVertex" },
                fragment: {
                    module,
                    entryPoint: "modelGroundFragment",
                    targets: [
                        count > 1
                            ? null
                            : {
                                  format: "rgba16float",
                                  blend: {
                                      color: { srcFactor: "zero", dstFactor: "src" },
                                      alpha: { srcFactor: "zero", dstFactor: "one" },
                                  },
                              },
                        { format: sceneFormat(count) },
                        { format: "rgba16float" },
                    ],
                },
                primitive,
                depthStencil: { ...depthStencil, depthWriteEnabled: false },
                multisample: { count },
            }),
        ]);
    const copyModule = device.createShaderModule({ label: "sternwarte:heroModelCopy", code: copyCode });
    const sceneModule = device.createShaderModule({ label: "sternwarte:heroScene", code: sceneCode });
    const [single, multi, opaqueShadows, maskedShadows, over, keep, resolveScene] = await Promise.all([
        drawing(1),
        drawing(SAMPLES),
        shadowPipeline(false),
        shadowPipeline(true),
        device.createRenderPipelineAsync({
            label: "sternwarte:heroModelOver",
            layout: "auto",
            vertex: { module: copyModule, entryPoint: "modelCopyVertex" },
            fragment: {
                module: copyModule,
                entryPoint: "modelCopyFragment",
                targets: [
                    {
                        format: "rgba16float",
                        blend: {
                            color: { srcFactor: "one", dstFactor: "one-minus-src-alpha" },
                            alpha: { srcFactor: "zero", dstFactor: "one" },
                        },
                    },
                ],
            },
        }),
        device.createComputePipelineAsync({
            label: "sternwarte:heroModelKeep",
            layout: "auto",
            compute: { module: copyModule, entryPoint: "modelKeep" },
        }),
        device.createComputePipelineAsync({
            label: "sternwarte:heroScene",
            layout: "auto",
            compute: { module: sceneModule, entryPoint: "modelSceneResolve" },
        }),
    ]);
    const frame = device.createBuffer({
        size: FRAME_FLOATS * 4,
        usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
    });
    const lightBuffer = device.createBuffer({
        size: LIGHT_FLOATS * 4,
        usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
    });
    const shadowMap = device.createTexture({
        label: "sternwarte:heroModelShadowMap",
        size: [SHADOW_SIZE, SHADOW_SIZE],
        format: "depth32float",
        usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING,
    });
    const sampler = device.createSampler({
        magFilter: "linear",
        minFilter: "linear",
        mipmapFilter: "linear",
        addressModeU: "repeat",
        addressModeV: "repeat",
        maxAnisotropy: 8,
    });
    const clamp = device.createSampler({ magFilter: "linear", minFilter: "linear", mipmapFilter: "linear" });
    const compare = device.createSampler({ magFilter: "linear", minFilter: "linear", compare: "less" });
    const texture = (label: string, descriptor: Partial<GPUTextureDescriptor>) =>
        device.createTexture({
            label: `sternwarte:${label}`,
            size: [1, 1],
            format: "rgba16float",
            usage: GPUTextureUsage.TEXTURE_BINDING,
            ...descriptor,
        });
    const white = texture("heroModelWhite", { format: "rgba8unorm-srgb", usage: 6 });
    device.queue.writeTexture({ texture: white }, new Uint8Array([255, 255, 255, 255]), {}, [1, 1]);
    const noAir = texture("heroModelNoAir", { dimension: "3d", size: [1, 1, 1] });
    const noCube = texture("heroModelNoCube", { size: [1, 1, 6] });
    const noTable = texture("heroModelNoTable", {});

    let model: GlbModel | null = null;
    let draws: GPUBuffer | null = null;
    type Material = { buffer: GPUBuffer; image: number | null; normalImage: number | null; ready: string };
    let materials: Material[] = [];
    let bundles: { main: GPURenderBundle; shadows: GPURenderBundle } | null = null;
    // The scene, its light times its coverage, the frame as it was before them, and with several samples their own.
    type Targets = {
        depth: GPUTexture;
        scene: GPUTexture;
        light: GPUTexture;
        before: GPUTexture;
        samples?: { scene: GPUTexture; light: GPUTexture };
    };
    let targetsMade: Targets | null = null;
    let samples = SAMPLES;
    let inputs = "";
    let shadowFor = "";
    // For comparisons: no shadows and no normal maps.
    let plain = false;
    // The sky's inputs by number, for the key the bundles were recorded with.
    const ids = new WeakMap<object, number>();
    let counted = 0;
    const idOf = (o: object | null | undefined) => {
        if (!o) return 0;
        if (!ids.has(o)) ids.set(o, ++counted);
        return ids.get(o) as number;
    };
    const imageOf = (index: number | null) => (index !== null && model?.images[index]) || null;

    function record(frameGroup: GPUBindGroup, shadowGroup: GPUBindGroup) {
        if (!model) return null;
        const [pipeline, groundPipeline] = samples > 1 ? multi : single;
        const bundle = (shadows: boolean) =>
            device.createRenderBundleEncoder({
                label: `sternwarte:heroModel${shadows ? "Shadows" : "s"}`,
                colorFormats: shadows ? [] : targets(samples).map((t) => t?.format ?? null),
                depthStencilFormat: "depth32float",
                sampleCount: shadows ? 1 : samples,
            });
        const [main, shadows] = [bundle(false), bundle(true)];
        main.setPipeline(pipeline);
        main.setBindGroup(0, frameGroup);
        shadows.setBindGroup(0, shadowGroup);
        const drawsOf = model.draws;
        const order = drawsOf.map((_, i) => i);
        order.sort((a, b) => {
            const [x, y] = [drawsOf[a], drawsOf[b]];
            return (
                (x?.views.join() ?? "").localeCompare(y?.views.join() ?? "") || (x?.material ?? 0) - (y?.material ?? 0)
            );
        });
        const materialGroups = materials.map(({ buffer, image, normalImage }) =>
            device.createBindGroup({
                layout: materialLayout,
                entries: [
                    { binding: 0, resource: { buffer } },
                    { binding: 1, resource: (imageOf(image) ?? white).createView() },
                    { binding: 2, resource: (imageOf(normalImage) ?? white).createView() },
                ],
            }),
        );
        let views = "";
        let material = -1;
        let masked: boolean | null = null;
        for (const i of order) {
            const draw = drawsOf[i];
            if (!draw) continue;
            const key = draw.views.join();
            if (key !== views) {
                views = key;
                const entries = draw.views.map((view, binding) => ({
                    binding,
                    resource: { buffer: model?.views[view] as GPUBuffer },
                }));
                const group = device.createBindGroup({ layout: viewsLayout, entries });
                main.setBindGroup(2, group);
                shadows.setBindGroup(2, group);
            }
            if (draw.material !== material) {
                material = draw.material;
                main.setBindGroup(1, materialGroups[material] as GPUBindGroup);
                shadows.setBindGroup(1, materialGroups[material] as GPUBindGroup);
                const cut = (model.materials[material]?.cutoff ?? -1) >= 0;
                if (cut !== masked) {
                    masked = cut;
                    shadows.setPipeline(cut ? maskedShadows : opaqueShadows);
                }
            }
            for (const encoder of [main, shadows]) {
                if (draw.indices) {
                    encoder.setIndexBuffer(
                        model.views[draw.indices.view] as GPUBuffer,
                        draw.indices.format,
                        draw.indices.offset,
                    );
                    encoder.drawIndexed(draw.count, 1, 0, 0, i);
                } else encoder.draw(draw.count, 1, 0, i);
            }
        }
        // The ground around the model last, where no surface of it stands in front.
        main.setPipeline(groundPipeline);
        main.setBindGroup(0, frameGroup);
        main.draw(6);
        return { main: main.finish(), shadows: shadows.finish() };
    }

    return {
        /** Takes `next` to draw, the one before destroyed; null draws none. */
        /** Draws without shadows and normal maps, for comparisons. */
        setPlain(on: boolean) {
            plain = on;
            shadowFor = "";
            for (const m of materials) m.ready = "";
        },
        /** Draws with `SAMPLES` samples a pixel, or with one, for comparisons. */
        setSamples(on: boolean) {
            samples = on ? SAMPLES : 1;
            bundles = null;
        },
        setModel(next: GlbModel | null) {
            model?.destroy();
            draws?.destroy();
            for (const { buffer } of materials) buffer.destroy();
            model = next;
            bundles = null;
            shadowFor = "";
            materials = [];
            draws = null;
            if (!next) return;
            draws = device.createBuffer({
                label: "sternwarte:heroModelDraws",
                size: Math.max(next.records.byteLength, 16),
                usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST,
            });
            device.queue.writeBuffer(draws, 0, next.records);
            materials = next.materials.map(({ color, image, cutoff, normalImage, normalScale }) => {
                const buffer = device.createBuffer({
                    size: 32,
                    usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
                });
                device.queue.writeBuffer(buffer, 0, new Float32Array([...color, cutoff, 0, 0, normalScale]));
                return { buffer, image, normalImage, ready: "" };
            });
        },
        /**
         * Records the model into `target`, the frame's background, and returns the scene for gewoelk and its light with
         * its coverage, or null. `writes` gives the timestamps of the shadow map's pass and of the model's.
         */
        encode(encoder: GPUCommandEncoder, target: GPUTexture, f: ModelFrame, writes?: Writes) {
            if (!model || !draws) return null;
            const { width, height } = target;
            const made = targetsMade;
            if (made?.scene.width !== width || made.scene.height !== height || made.depth.sampleCount !== samples) {
                for (const t of [made?.depth, made?.scene, made?.light, made?.before]) t?.destroy();
                for (const t of Object.values(made?.samples ?? {})) t.destroy();
                const size = [width, height];
                const attachment = GPUTextureUsage.RENDER_ATTACHMENT;
                const read = GPUTextureUsage.TEXTURE_BINDING;
                const sampled = { size, sampleCount: samples, usage: attachment };
                targetsMade = {
                    light: device.createTexture({ size, format: "rgba16float", usage: attachment | read }),
                    before: device.createTexture({
                        size,
                        format: "rgba16float",
                        usage: GPUTextureUsage.STORAGE_BINDING | read,
                    }),
                    depth: device.createTexture({ ...sampled, format: "depth32float" }),
                    scene: device.createTexture({
                        label: "sternwarte:heroScene",
                        size,
                        format: "rgba32float",
                        usage:
                            GPUTextureUsage.TEXTURE_BINDING |
                            (samples > 1 ? GPUTextureUsage.STORAGE_BINDING : attachment),
                    }),
                    ...(samples > 1 && {
                        samples: {
                            scene: device.createTexture({
                                ...sampled,
                                format: "rgba16float",
                                usage: attachment | read,
                            }),
                            light: device.createTexture({ ...sampled, format: "rgba16float" }),
                        },
                    }),
                };
            }
            const drawn = targetsMade as Targets;
            const data = new Float32Array(FRAME_FLOATS);
            const { basis } = f;
            data.set([...basis.r, basis.tx, ...basis.u, basis.ty, ...basis.f, basis.d], 0);
            data.set([...f.eyeM, f.planetRadiusM, ...f.placed], 12);
            data.set([...f.sunDirection.slice(0, 3), 0, ...f.sunLight.slice(0, 3), 0], 20);
            data.set([...f.moonDirection.slice(0, 3), 0, ...f.moonLight.slice(0, 3), 0], 28);
            for (let k = 0; k < 9; k++) data.set(f.sky.subarray(k * 3, k * 3 + 3), 36 + k * 4);
            data.set([width, height, NEAR_M, MATERIALS.indexOf(f.material)], 72);
            data.set([f.aerial ? 1 : 0, f.exposure, f.specular?.scale ?? 0, 0], 76);
            device.queue.writeBuffer(frame, 0, data);

            // Textures arrived since: their materials take them, and the bundles are recorded again.
            let fresh = false;
            for (const m of materials) {
                const [color, normal] = [imageOf(m.image) !== null, !plain && imageOf(m.normalImage) !== null];
                const ready = `${color},${normal}`;
                if (ready === m.ready) continue;
                m.ready = ready;
                fresh = true;
                device.queue.writeBuffer(m.buffer, 20, new Float32Array([color ? 1 : 0, normal ? 1 : 0]));
            }
            const key = [f.aerial, f.specular?.prefiltered, f.specular?.splitSum, drawn.before].map(idOf).join();
            if (fresh || !bundles || key !== inputs) {
                inputs = key;
                const group = device.createBindGroup({
                    layout: frameLayout,
                    entries: [
                        { buffer: frame },
                        { buffer: draws },
                        sampler,
                        (f.aerial?.luminance ?? noAir).createView(),
                        (f.aerial?.transmittance ?? noAir).createView(),
                        clamp,
                        (f.specular?.prefiltered ?? noCube).createView({ dimension: "cube" }),
                        (f.specular?.splitSum ?? noTable).createView(),
                        { buffer: lightBuffer },
                        shadowMap.createView(),
                        compare,
                        drawn.before.createView(),
                    ].map((resource, binding) => ({ binding, resource })),
                });
                const shadowGroup = device.createBindGroup({
                    layout: shadowLayout,
                    entries: [
                        { binding: 0, resource: { buffer: frame } },
                        { binding: 1, resource: { buffer: draws } },
                        { binding: 2, resource: sampler },
                        { binding: 8, resource: { buffer: lightBuffer } },
                    ],
                });
                const recorded = record(group, shadowGroup);
                if (!recorded) return null;
                bundles = recorded;
                if (fresh) shadowFor = "";
            }

            // The shadow map, from the stronger light while it shines, drawn again only when it or the model moved.
            const strength = (e: readonly number[]) => (e[0] ?? 0) + (e[1] ?? 0) + (e[2] ?? 0);
            const sunUp = (f.sunDirection[2] ?? 0) > 0 && strength(f.sunLight) > 0;
            const moonUp = (f.moonDirection[2] ?? 0) > 0 && strength(f.moonLight) > 0;
            const which = plain ? 0 : sunUp && strength(f.sunLight) >= strength(f.moonLight) ? 1 : moonUp ? 2 : 0;
            const l = which === 2 ? f.moonDirection : f.sunDirection;
            const [x, y, z, s] = f.placed;
            const min = model.min.map((v, k) => [x, y, z][k] + s * v);
            const max = model.max.map((v, k) => [x, y, z][k] + s * v);
            const shadowKey = `${which},${l.slice(0, 3).map((v) => v.toFixed(5))},${min},${max}`;
            if (shadowKey !== shadowFor) {
                shadowFor = shadowKey;
                device.queue.writeBuffer(lightBuffer, 0, fitLight(l, min, max, which));
                if (which) {
                    const timestampWrites = writes?.("model shadows");
                    const pass = encoder.beginRenderPass({
                        label: "sternwarte:heroModelShadows",
                        colorAttachments: [],
                        depthStencilAttachment: {
                            view: shadowMap.createView(),
                            depthClearValue: 1,
                            depthLoadOp: "clear",
                            depthStoreOp: "store",
                        },
                        ...(timestampWrites && { timestampWrites }),
                    });
                    pass.executeBundles([bundles.shadows]);
                    pass.end();
                }
            }

            // The frame kept as it was, for the ground to read.
            const keeping = encoder.beginComputePass({ label: "sternwarte:heroModelKeep" });
            keeping.setPipeline(keep);
            const kept = [target.createView(), drawn.before.createView()].map((resource, binding) => ({
                binding,
                resource,
            }));
            keeping.setBindGroup(0, device.createBindGroup({ layout: keep.getBindGroupLayout(0), entries: kept }));
            keeping.dispatchWorkgroups(Math.ceil(width / 8), Math.ceil(height / 8));
            keeping.end();
            const many = drawn.samples;
            const timestampWrites = writes?.("models");
            const pass = encoder.beginRenderPass({
                label: "sternwarte:heroModels",
                colorAttachments: [
                    many ? null : { view: target.createView(), loadOp: "load", storeOp: "store" },
                    {
                        view: (many?.scene ?? drawn.scene).createView(),
                        loadOp: "clear",
                        clearValue: [0, 0, 0, 0],
                        storeOp: "store",
                    },
                    many
                        ? {
                              view: many.light.createView(),
                              resolveTarget: drawn.light.createView(),
                              loadOp: "clear",
                              storeOp: "discard",
                          }
                        : { view: drawn.light.createView(), loadOp: "clear", storeOp: "store" },
                ],
                depthStencilAttachment: {
                    view: drawn.depth.createView(),
                    depthClearValue: 0,
                    depthLoadOp: "clear",
                    depthStoreOp: "discard",
                },
                ...(timestampWrites && { timestampWrites }),
            });
            pass.executeBundles([bundles.main]);
            pass.end();
            if (many) {
                const resolving = encoder.beginComputePass({ label: "sternwarte:heroScene" });
                resolving.setPipeline(resolveScene);
                const entries = [many.scene.createView(), drawn.scene.createView()];
                const layout = resolveScene.getBindGroupLayout(0);
                const group = device.createBindGroup({
                    layout,
                    entries: entries.map((resource, binding) => ({ binding, resource })),
                });
                resolving.setBindGroup(0, group);
                resolving.dispatchWorkgroups(Math.ceil(width / 8), Math.ceil(height / 8));
                resolving.end();
                // The models over the frame: their light with its coverage, as their samples would resolve into it.
                const pass = encoder.beginRenderPass({
                    label: "sternwarte:heroModelOver",
                    colorAttachments: [{ view: target.createView(), loadOp: "load", storeOp: "store" }],
                });
                pass.setPipeline(over);
                const lit = [{ binding: 0, resource: drawn.light.createView() }];
                pass.setBindGroup(0, device.createBindGroup({ layout: over.getBindGroupLayout(0), entries: lit }));
                pass.draw(3);
                pass.end();
            }
            return { scene: drawn.scene, light: drawn.light };
        },
        destroy() {
            this.setModel(null);
            const made = targetsMade;
            for (const t of [
                white,
                noAir,
                noCube,
                noTable,
                shadowMap,
                made?.depth,
                made?.scene,
                made?.light,
                made?.before,
            ])
                t?.destroy();
            for (const t of Object.values(made?.samples ?? {})) t.destroy();
            frame.destroy();
            lightBuffer.destroy();
        },
    };
}
export type ModelPass = Awaited<ReturnType<typeof createModelPass>>;
