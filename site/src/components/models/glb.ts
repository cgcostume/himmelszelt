/**
 * A small reader of binary glTF 2.0 (.glb) for the hero's test models, on the GPU: meshes of triangles under their
 * nodes' transforms, positions, normals, tangents and texture coordinates read by the vertex shader from the file's own
 * buffer views, indices as they are, the base colors with their textures, KHR_materials_pbrSpecularGlossiness' diffuse
 * among them, and the normal maps. glTF is y-up; the figure is ENU, z up: a point (x, y, z) of the file is (x, -z, y).
 * No Draco, meshopt or KTX2: the owner's files use none.
 */

const GLB_MAGIC = 0x46546c67;
const CHUNK_JSON = 0x4e4f534a;
const CHUNK_BIN = 0x004e4942;
const TRIANGLES = 4;
const UNSIGNED_SHORT = 5123;
const UNSIGNED_INT = 5125;
const FLOAT = 5126;
// The largest texture's side: larger ones are scaled down as they are decoded.
const TEXTURE_MOST = 4096;
// Cells across the grid of the surface's heights.
const SURFACE_CELLS = 256;
// glTF's y-up to ENU, column-major.
const Y_UP_TO_ENU = [1, 0, 0, 0, 0, 0, 1, 0, 0, -1, 0, 0, 0, 0, 0, 1];
// A draw's record, `ModelDraw` in model.vert.wgsl: two matrices, five attributes' first float and stride, flags.
export const DRAW_FLOATS = 44;

interface Accessor {
    bufferView?: number;
    byteOffset?: number;
    componentType: number;
    count: number;
    type: string;
    min?: number[];
    max?: number[];
}
interface TextureRef {
    index: number;
    texCoord?: number;
    scale?: number;
}
interface Material {
    name?: string;
    pbrMetallicRoughness?: { baseColorFactor?: number[]; baseColorTexture?: TextureRef };
    extensions?: { KHR_materials_pbrSpecularGlossiness?: { diffuseFactor?: number[]; diffuseTexture?: TextureRef } };
    normalTexture?: TextureRef;
    alphaMode?: "OPAQUE" | "MASK" | "BLEND";
    alphaCutoff?: number;
}
interface Node {
    children?: number[];
    mesh?: number;
    matrix?: number[];
    translation?: number[];
    rotation?: number[];
    scale?: number[];
}
interface Gltf {
    asset: { extras?: { author?: string; license?: string } };
    extensionsUsed?: string[];
    extensionsRequired?: string[];
    scene?: number;
    scenes: { nodes: number[] }[];
    nodes: Node[];
    meshes: {
        primitives: { attributes: Record<string, number>; indices?: number; material?: number; mode?: number }[];
    }[];
    accessors: Accessor[];
    bufferViews: { byteOffset?: number; byteLength: number; byteStride?: number }[];
    materials?: Material[];
    textures?: { source?: number }[];
    images?: { bufferView?: number; mimeType?: string }[];
}

/** A material as the pass shades it: its base color and the image of its texture, its alpha, its normal map. */
export interface ModelMaterial {
    color: [number, number, number, number];
    image: number | null;
    cutoff: number;
    normalImage: number | null;
    normalScale: number;
}

/** A primitive under one node: where its attributes and indices are, and which material and record it takes. */
export interface ModelDraw {
    /** The views of the positions, normals, base color's coordinates, tangents and normal map's coordinates. */
    views: [number, number, number, number, number];
    indices: { view: number; offset: number; format: GPUIndexFormat } | null;
    count: number;
    material: number;
}

/** A model on the GPU, as `loadGlb` reads it: in the file's units, ENU, z up. */
export interface GlbModel {
    /** The buffer views the vertex shader reads, storage buffers, and those holding indices; null for those unused. */
    views: (GPUBuffer | null)[];
    draws: ModelDraw[];
    /** The draws' records, `DRAW_FLOATS` each, the matrices in the file's units, ENU. */
    records: Float32Array;
    materials: ModelMaterial[];
    /** The textures with their levels, base colors sRGB, normal maps linear, filled in as `textures` decodes them. */
    images: (GPUTexture | null)[];
    textures: Promise<void>;
    min: [number, number, number];
    max: [number, number, number];
    /** The highest point of the model over (east, north), in the file's units, within its bounds; NaN elsewhere. */
    surfaceAt(east: number, north: number): number;
    stats: { vertices: number; triangles: number; draws: number; extensions: string[]; credit: string };
    destroy(): void;
}

type Mat4 = number[];
const multiply = (a: Mat4, b: Mat4): Mat4 => {
    const out = new Array(16).fill(0);
    for (let c = 0; c < 4; c++)
        for (let r = 0; r < 4; r++)
            for (let k = 0; k < 4; k++) out[c * 4 + r] += (a[k * 4 + r] ?? 0) * (b[c * 4 + k] ?? 0);
    return out;
};
function local(node: Node): Mat4 {
    if (node.matrix) return node.matrix;
    const [x, y, z, w] = node.rotation ?? [0, 0, 0, 1];
    const [sx, sy, sz] = node.scale ?? [1, 1, 1];
    const [tx, ty, tz] = node.translation ?? [0, 0, 0];
    return [
        ...[(1 - 2 * (y * y + z * z)) * sx, 2 * (x * y + z * w) * sx, 2 * (x * z - y * w) * sx, 0],
        ...[2 * (x * y - z * w) * sy, (1 - 2 * (x * x + z * z)) * sy, 2 * (y * z + x * w) * sy, 0],
        ...[2 * (x * z + y * w) * sz, 2 * (y * z - x * w) * sz, (1 - 2 * (x * x + y * y)) * sz, 0],
        ...[tx, ty, tz, 1],
    ];
}
/** The inverse transpose of a matrix' upper 3 x 3, column-major in a 4 x 4: for the normals. */
function normalMatrix(m: Mat4): Mat4 {
    const [a, b, c, d, e, f, g, h, i] = [m[0], m[1], m[2], m[4], m[5], m[6], m[8], m[9], m[10]] as number[];
    const det = a * (e * i - f * h) - d * (b * i - c * h) + g * (b * f - c * e) || 1;
    const k = 1 / det;
    // The cofactors, which are the inverse transposed times the determinant.
    return [
        ...[(e * i - f * h) * k, (g * f - d * i) * k, (d * h - g * e) * k, 0],
        ...[(h * c - b * i) * k, (a * i - g * c) * k, (g * b - a * h) * k, 0],
        ...[(b * f - e * c) * k, (d * c - a * f) * k, (a * e - d * b) * k, 0],
        ...[0, 0, 0, 1],
    ];
}

/** The draws' records as the shader reads them: the matrices as floats, the attributes' words and flags as integers. */
function packRecords(records: number[]) {
    const packed = new Float32Array(records.length);
    const words = new Uint32Array(packed.buffer);
    records.forEach((value, i) => {
        if (i % DRAW_FLOATS < 32) packed[i] = value;
        else words[i] = value;
    });
    return packed;
}

/** Fetches a .glb with its progress, 0 to 1, reported as it streams in. */
export async function fetchGlb(url: string, progress: (share: number) => void, signal?: AbortSignal) {
    const response = await fetch(url, signal ? { signal } : {});
    if (!response.ok || !response.body) throw new Error(`${url}: ${response.status}`);
    const total = Number(response.headers.get("Content-Length")) || 0;
    const bytes = new Uint8Array(total);
    const reader = response.body.getReader();
    let at = 0;
    for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        bytes.set(value, at);
        at += value.length;
        progress(total ? at / total : 0);
    }
    return bytes.buffer;
}

/**
 * The model in `file`, a .glb's bytes, onto `device`: its geometry at once, its base colors' textures decoded after,
 * one at a time, `onTexture` called as each arrives. The primitives of the materials named in `skip` are left out: a
 * scene's own sky dome.
 */
export function loadGlb(device: GPUDevice, file: ArrayBuffer, onTexture: () => void, skip: string[] = []): GlbModel {
    const header = new DataView(file);
    if (header.getUint32(0, true) !== GLB_MAGIC || header.getUint32(4, true) !== 2)
        throw new Error("not a glTF 2 .glb");
    const jsonLength = header.getUint32(12, true);
    if (header.getUint32(16, true) !== CHUNK_JSON) throw new Error("a .glb without its JSON first");
    const gltf = JSON.parse(new TextDecoder().decode(new Uint8Array(file, 20, jsonLength))) as Gltf;
    const binAt = 20 + jsonLength;
    if (header.getUint32(binAt + 4, true) !== CHUNK_BIN) throw new Error("a .glb without its binary chunk");
    const bin = new Uint8Array(file, binAt + 8, header.getUint32(binAt, true));
    const unsupported = (gltf.extensionsRequired ?? []).filter((e) => e !== "KHR_materials_pbrSpecularGlossiness");
    if (unsupported.length) throw new Error(`unsupported glTF extensions: ${unsupported.join(", ")}`);

    // The buffer views the draws read, uploaded once each: as storage for the attributes, as indices for the indices.
    const usages = new Map<number, number>();
    const use = (view: number | undefined, usage: number) =>
        view !== undefined && usages.set(view, (usages.get(view) ?? 0) | usage);
    const materials: ModelMaterial[] = (gltf.materials ?? []).map((m) => {
        const pbr = m.pbrMetallicRoughness;
        const gloss = m.extensions?.KHR_materials_pbrSpecularGlossiness;
        const color = gloss?.diffuseFactor ?? pbr?.baseColorFactor ?? [1, 1, 1, 1];
        const ref = gloss?.diffuseTexture ?? pbr?.baseColorTexture;
        const image = ref ? (gltf.textures?.[ref.index]?.source ?? null) : null;
        const cutoff = m.alphaMode === "MASK" ? (m.alphaCutoff ?? 0.5) : m.alphaMode === "BLEND" ? 0.1 : -1;
        const normal = m.normalTexture;
        const normalImage = normal ? (gltf.textures?.[normal.index]?.source ?? null) : null;
        return { color: color as ModelMaterial["color"], image, cutoff, normalImage, normalScale: normal?.scale ?? 1 };
    });
    materials.push({ color: [1, 1, 1, 1], image: null, cutoff: -1, normalImage: null, normalScale: 1 });
    const texCoords = (gltf.materials ?? []).map((m) => {
        const gloss = m.extensions?.KHR_materials_pbrSpecularGlossiness;
        return (gloss?.diffuseTexture ?? m.pbrMetallicRoughness?.baseColorTexture)?.texCoord ?? 0;
    });
    const normalCoords = (gltf.materials ?? []).map((m) => m.normalTexture?.texCoord ?? 0);

    const draws: ModelDraw[] = [];
    const placedPositions: { accessor: Accessor; world: Mat4 }[] = [];
    const records: number[] = [];
    const min: [number, number, number] = [Infinity, Infinity, Infinity];
    const max: [number, number, number] = [-Infinity, -Infinity, -Infinity];
    let vertices = 0;
    let triangles = 0;
    // An attribute's view, and its first float and stride in floats, or none.
    const attribute = (index: number | undefined, size: number) => {
        const a = index === undefined ? undefined : gltf.accessors[index];
        if (!a || a.bufferView === undefined || a.componentType !== FLOAT) return null;
        const view = gltf.bufferViews[a.bufferView];
        if (!view) return null;
        use(a.bufferView, GPUBufferUsage.STORAGE);
        return { view: a.bufferView, first: (a.byteOffset ?? 0) / 4, stride: (view.byteStride ?? size * 4) / 4 };
    };
    const visit = (index: number, parent: Mat4) => {
        const node = gltf.nodes[index];
        if (!node) return;
        const world = multiply(parent, local(node));
        const mesh = node.mesh === undefined ? undefined : gltf.meshes[node.mesh];
        for (const primitive of mesh?.primitives ?? []) {
            if ((primitive.mode ?? TRIANGLES) !== TRIANGLES) continue;
            const material = primitive.material ?? materials.length - 1;
            if (skip.includes(gltf.materials?.[material]?.name ?? "")) continue;
            const position = attribute(primitive.attributes.POSITION, 3);
            const accessor = gltf.accessors[primitive.attributes.POSITION ?? -1];
            if (!position || !accessor) continue;
            const normal = attribute(primitive.attributes.NORMAL, 3);
            const uv = attribute(primitive.attributes[`TEXCOORD_${texCoords[material] ?? 0}`], 2);
            const hasNormalMap = materials[material]?.normalImage !== null;
            const tangent = hasNormalMap ? attribute(primitive.attributes.TANGENT, 4) : null;
            const normalUv = hasNormalMap
                ? attribute(primitive.attributes[`TEXCOORD_${normalCoords[material] ?? 0}`], 2)
                : null;
            const ia = primitive.indices === undefined ? undefined : gltf.accessors[primitive.indices];
            let indices: ModelDraw["indices"] = null;
            if (ia?.bufferView !== undefined && [UNSIGNED_SHORT, UNSIGNED_INT].includes(ia.componentType)) {
                use(ia.bufferView, GPUBufferUsage.INDEX);
                const format = ia.componentType === UNSIGNED_INT ? "uint32" : "uint16";
                indices = { view: ia.bufferView, offset: ia.byteOffset ?? 0, format };
            }
            const count = indices && ia ? ia.count : accessor.count;
            placedPositions.push({ accessor, world });
            vertices += accessor.count;
            triangles += count / 3;
            draws.push({
                views: [position, normal, uv, tangent, normalUv].map(
                    (a) => a?.view ?? position.view,
                ) as ModelDraw["views"],
                indices,
                count,
                material,
            });
            const flags = (normal ? 1 : 0) | (uv ? 2 : 0) | (tangent ? 4 : 0) | (normalUv ? 8 : 0);
            const words = [position, normal, uv, tangent, normalUv].flatMap((a) => (a ? [a.first, a.stride] : [0, 0]));
            records.push(...world, ...normalMatrix(world), ...words, flags, 0);
            // The bounds, of the box's corners: the matrices take the file to ENU.
            for (let corner = 0; corner < 8; corner++) {
                const p = [0, 1, 2].map((k) => ((corner >> k) & 1 ? accessor.max?.[k] : accessor.min?.[k]) ?? 0);
                const w = [0, 1, 2].map((r) => {
                    const m = (c: number) => world[c * 4 + r] ?? 0;
                    return m(0) * (p[0] ?? 0) + m(1) * (p[1] ?? 0) + m(2) * (p[2] ?? 0) + m(3);
                });
                for (let k = 0; k < 3; k++) {
                    min[k] = Math.min(min[k] as number, w[k] as number);
                    max[k] = Math.max(max[k] as number, w[k] as number);
                }
            }
        }
        for (const child of node.children ?? []) visit(child, world);
    };
    for (const root of gltf.scenes[gltf.scene ?? 0]?.nodes ?? []) visit(root, Y_UP_TO_ENU);

    // The highest vertex over every cell of a grid across the bounds: the surface to stand on.
    const surface = new Float32Array(SURFACE_CELLS * SURFACE_CELLS).fill(Number.NaN);
    const cell = (k: 0 | 1, v: number) =>
        Math.min(SURFACE_CELLS - 1, Math.max(0, Math.floor(((v - min[k]) / (max[k] - min[k] || 1)) * SURFACE_CELLS)));
    const floats = new DataView(bin.buffer, bin.byteOffset, bin.byteLength);
    for (const { accessor, world } of placedPositions) {
        const view = gltf.bufferViews[accessor.bufferView ?? -1];
        if (!view) continue;
        const stride = view.byteStride ?? 12;
        const start = (view.byteOffset ?? 0) + (accessor.byteOffset ?? 0);
        const m = (i: number) => world[i] ?? 0;
        for (let i = 0; i < accessor.count; i++) {
            const at = start + i * stride;
            const [x, y, z] = [0, 4, 8].map((o) => floats.getFloat32(at + o, true)) as [number, number, number];
            const e = m(0) * x + m(4) * y + m(8) * z + m(12);
            const n = m(1) * x + m(5) * y + m(9) * z + m(13);
            const u = m(2) * x + m(6) * y + m(10) * z + m(14);
            const c = cell(1, n) * SURFACE_CELLS + cell(0, e);
            if (!(u <= (surface[c] as number))) surface[c] = u;
        }
    }

    const views: (GPUBuffer | null)[] = gltf.bufferViews.map((view, i) => {
        const usage = usages.get(i);
        if (!usage) return null;
        const buffer = device.createBuffer({
            label: `sternwarte:glbView${i}`,
            size: Math.ceil(view.byteLength / 4) * 4,
            usage: usage | GPUBufferUsage.COPY_DST,
            mappedAtCreation: true,
        });
        new Uint8Array(buffer.getMappedRange()).set(
            bin.subarray(view.byteOffset ?? 0, (view.byteOffset ?? 0) + view.byteLength),
        );
        buffer.unmap();
        return buffer;
    });

    // The images, decoded one at a time with their levels, down to TEXTURE_MOST: base colors sRGB, normal maps linear.
    const images: (GPUTexture | null)[] = (gltf.images ?? []).map(() => null);
    const colors = new Set(materials.map((m) => m.image).filter((i): i is number => i !== null));
    const wanted = [
        ...new Set([...colors, ...materials.map((m) => m.normalImage).filter((i): i is number => i !== null)]),
    ];
    let destroyed = false;
    const textures = (async () => {
        for (const index of wanted) {
            const image = gltf.images?.[index];
            const view = image?.bufferView === undefined ? undefined : gltf.bufferViews[image.bufferView];
            if (!view || destroyed) continue;
            const bytes = bin.subarray(view.byteOffset ?? 0, (view.byteOffset ?? 0) + view.byteLength);
            const blob = new Blob([bytes], { type: image?.mimeType ?? "image/png" });
            const decoded = await createImageBitmap(blob, { premultiplyAlpha: "none", colorSpaceConversion: "none" });
            const side = Math.min(Math.max(decoded.width, decoded.height), TEXTURE_MOST);
            const fit = side / Math.max(decoded.width, decoded.height);
            const [width, height] = [decoded.width, decoded.height].map((n) => Math.max(1, Math.round(n * fit)));
            const levels = Math.floor(Math.log2(Math.max(width as number, height as number))) + 1;
            const texture = device.createTexture({
                label: `sternwarte:glbImage${index}`,
                size: [width as number, height as number],
                format: colors.has(index) ? "rgba8unorm-srgb" : "rgba8unorm",
                mipLevelCount: levels,
                usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST | GPUTextureUsage.RENDER_ATTACHMENT,
            });
            for (let level = 0; level < levels; level++) {
                const [w, h] = [width, height].map((n) => Math.max(1, (n as number) >> level)) as [number, number];
                const scaled = await createImageBitmap(decoded, {
                    resizeWidth: w,
                    resizeHeight: h,
                    resizeQuality: level === 0 && fit === 1 ? "pixelated" : "high",
                    premultiplyAlpha: "none",
                    colorSpaceConversion: "none",
                });
                device.queue.copyExternalImageToTexture({ source: scaled }, { texture, mipLevel: level }, [w, h]);
                scaled.close();
            }
            decoded.close();
            if (destroyed) {
                texture.destroy();
                return;
            }
            images[index] = texture;
            onTexture();
        }
    })();

    const { author = "unknown", license = "unknown" } = gltf.asset.extras ?? {};
    return {
        views,
        draws,
        records: packRecords(records),
        materials,
        images,
        textures,
        min,
        max,
        surfaceAt(east, north) {
            if (east < min[0] || east > max[0] || north < min[1] || north > max[1]) return Number.NaN;
            return surface[cell(1, north) * SURFACE_CELLS + cell(0, east)] as number;
        },
        stats: {
            vertices,
            triangles: Math.round(triangles),
            draws: draws.length,
            extensions: gltf.extensionsUsed ?? [],
            credit: `${author}, ${license}`,
        },
        destroy() {
            destroyed = true;
            for (const buffer of views) buffer?.destroy();
            for (const texture of images) texture?.destroy();
        },
    };
}
