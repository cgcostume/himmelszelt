// Diffuse image-based lighting from any cube map in cd/m², the sky's or an HDR environment's. Requires
// `workgroupSum(64, ...)` from `reduce.ts`, `cube.wgsl`, `spiral.wgsl`, `lighting.wgsl` and `finite.wgsl` first. A
// pass, so it declares its bindings.
//
// `rbProjectSH` projects the cube map onto the nine real spherical harmonics up to order 2, from directions spread
// evenly over the sphere. Then one of two writes, for every normal, the irradiance a surface facing it receives:
// `rbIrradianceCube` from those nine coefficients, convolved with the cosine lobe, order 2 keeping all but a few
// percent of it (Ramamoorthi & Hanrahan 2001), or, after `rbIrradianceGather` has summed the source into cells,
// `rbIrradianceConvolve` from those, each weighted by its cosine to the normal, which keeps a small bright light where
// order 2 rings. Directions are ENU, like the cube map's.

@group(0) @binding(0) var rbSource: texture_cube<f32>;
@group(0) @binding(1) var rbSourceSampler: sampler;
// Nine coefficients of radiance, rgb each, padded to vec4f: cd/m² times the basis functions' normalization.
@group(0) @binding(2) var<storage, read_write> rbSH: array<vec4f, 9>;
@group(0) @binding(3) var rbIrradiance: texture_storage_2d_array<rgba16float, write>;

// Whether the source cube map is cubified, see cube.wgsl. The irradiance cube map it writes is a plain one either way.
override RB_SOURCE_CUBIFIED: bool = false;

const RB_SH_THREADS: u32 = 64u;
const RB_SH_SAMPLES: u32 = 64u;

@compute @workgroup_size(64)
fn rbProjectSH(@builtin(local_invocation_index) index: u32) {
    let total = f32(RB_SH_THREADS * RB_SH_SAMPLES);
    // The level whose faces hold about as many texels as there are samples, 6 x 26², or the finest there is.
    let levels = f32(textureNumLevels(rbSource) - 1u);
    let level = clamp(log2(f32(textureDimensions(rbSource).x) / 26.0), 0.0, levels);
    var sums: array<vec3f, 9>;
    for (var i = 0u; i < RB_SH_SAMPLES; i = i + 1u) {
        // A Fibonacci spiral over the whole sphere: even in solid angle.
        let j = index * RB_SH_SAMPLES + i;
        let k = f32(j) + 0.5;
        let z = 1.0 - 2.0 * k / total;
        let azimuth = rbGoldenAzimuth(j);
        let horizontal = sqrt(max(1.0 - z * z, 0.0));
        let d = vec3f(horizontal * cos(azimuth), horizontal * sin(azimuth), z);
        let radiance = textureSampleLevel(rbSource, rbSourceSampler, select(d, rbCubeFromSphere(d), RB_SOURCE_CUBIFIED), level).rgb;
        var basis = rbSHBasis(d);
        for (var c = 0u; c < 9u; c = c + 1u) {
            sums[c] = sums[c] + radiance * basis[c];
        }
    }
    // One coefficient at a time, so the sums need 1 KiB of workgroup memory rather than 9.
    for (var c = 0u; c < 9u; c = c + 1u) {
        let sum = rbWorkgroupSum(vec4f(sums[c], 0.0), index);
        if (index == 0u) {
            // Each sample stands for 4 pi / total of the sphere.
            rbSH[c] = vec4f(sum.rgb * (4.0 * 3.14159265358979 / total), 0.0);
        }
    }
}

@compute @workgroup_size(8, 8, 1)
fn rbIrradianceCube(@builtin(global_invocation_id) id: vec3u) {
    let size = textureDimensions(rbIrradiance);
    if (id.x >= size.x || id.y >= size.y) {
        return;
    }
    let normal = rbCubeDirection(id.z, id.xy, size.x);
    textureStore(rbIrradiance, vec2i(id.xy), i32(id.z), vec4f(rbFinite(rbSHIrradiance(rbSH, normal)), 1.0));
}

// The grid of cells `rbIrradianceGather` sums the source into has at most this many a face: as many as the cosine
// lobe needs, as measured.
override RB_CONVOLVE_TEXELS: u32 = 32u;

// Per cell, the light, rgb in cd/m² times its solid angle, and the direction it comes from on average, face after
// face, row after row.
@group(0) @binding(4) var<storage, read_write> rbCells: array<vec4f>;

fn rbCellGrid() -> u32 {
    return min(RB_CONVOLVE_TEXELS, textureDimensions(rbSource).x);
}

fn rbFaceArea(x: f32, y: f32) -> f32 {
    return atan2(x * y, sqrt(x * x + y * y + 1.0));
}

// The solid angle of texel `xy` of a face of `size`, exactly, from the area its corners span on the sphere: atan of
// xy / sqrt(x² + y² + 1) from the face's middle to each corner, added and taken away (Driscoll 2012, "Cubemap Texel
// Solid Angle").
fn rbTexelSolidAngle(xy: vec2u, size: u32) -> f32 {
    let a = vec2f(xy) / f32(size) * 2.0 - 1.0;
    let b = vec2f(xy + 1u) / f32(size) * 2.0 - 1.0;
    return rbFaceArea(a.x, a.y) - rbFaceArea(a.x, b.y) - rbFaceArea(b.x, a.y) + rbFaceArea(b.x, b.y);
}

// Each cell's light, the mean of the source's texels in it, and their mean direction weighted by their luminance, so a
// small bright light lies where it is rather than at the cell's center. Read from the coarsest level that has 4 by 4
// texels in a cell, or as many as the source has.
@compute @workgroup_size(8, 8, 1)
fn rbIrradianceGather(@builtin(global_invocation_id) id: vec3u) {
    let grid = rbCellGrid();
    if (id.x >= grid || id.y >= grid) {
        return;
    }
    let finest = textureDimensions(rbSource).x;
    var level = 0u;
    while (level + 1u < textureNumLevels(rbSource) && (finest >> (level + 1u)) >= 4u * grid) {
        level = level + 1u;
    }
    let per = max((finest >> level) / grid, 1u);
    var sum = vec3f(0.0);
    var toward = vec3f(0.0);
    for (var j = 0u; j < per * per; j = j + 1u) {
        let at = vec2f(id.xy * per + vec2u(j % per, j / per)) + 0.5;
        let d = rbCubeDirectionAt(id.z, at / f32(per), grid);
        let looked = select(d, rbCubeFromSphere(d), RB_SOURCE_CUBIFIED);
        let light = textureSampleLevel(rbSource, rbSourceSampler, looked, f32(level)).rgb;
        sum = sum + light;
        toward = toward + d * dot(light, vec3f(0.2126, 0.7152, 0.0722));
    }
    let center = rbCubeDirection(id.z, id.xy, grid);
    let index = (id.z * grid + id.y) * grid + id.x;
    rbCells[2u * index] = vec4f(sum / f32(per * per) * rbTexelSolidAngle(id.xy, grid), 0.0);
    rbCells[2u * index + 1u] = vec4f(select(center, normalize(toward), dot(toward, toward) > 0.0), 0.0);
}

// Texels of the irradiance cube map a workgroup writes, a block of RB_BLOCK by RB_BLOCK, each cell read once for all.
const RB_BLOCK: u32 = 2u;
const RB_BLOCK_TEXELS: u32 = RB_BLOCK * RB_BLOCK;

// A workgroup per block of texels of the irradiance cube map: its 64 invocations sum every 64th cell, weighted by the
// cosine to each texel's normal, and add up their sums.
@compute @workgroup_size(64)
fn rbIrradianceConvolve(@builtin(workgroup_id) block: vec3u, @builtin(local_invocation_index) index: u32) {
    let size = textureDimensions(rbIrradiance).x;
    var normals: array<vec3f, RB_BLOCK_TEXELS>;
    for (var i = 0u; i < RB_BLOCK_TEXELS; i = i + 1u) {
        let texel = min(block.xy * RB_BLOCK + vec2u(i % RB_BLOCK, i / RB_BLOCK), vec2u(size - 1u));
        normals[i] = rbCubeDirection(block.z, texel, size);
    }
    let grid = rbCellGrid();
    let cells = grid * grid;
    var sums: array<f32, RB_BLOCK_TEXELS * 3u>;
    for (var k = index; k < 6u * cells; k = k + 64u) {
        let light = rbCells[2u * k].rgb;
        let d = rbCells[2u * k + 1u].xyz;
        for (var i = 0u; i < RB_BLOCK_TEXELS; i = i + 1u) {
            let add = light * max(dot(normals[i], d), 0.0);
            sums[3u * i] = sums[3u * i] + add.r;
            sums[3u * i + 1u] = sums[3u * i + 1u] + add.g;
            sums[3u * i + 2u] = sums[3u * i + 2u] + add.b;
        }
    }
    var totals: array<f32, RB_BLOCK_TEXELS * 3u>;
    for (var v = 0u; v < RB_BLOCK_TEXELS * 3u; v = v + 4u) {
        let total = rbWorkgroupSum(vec4f(sums[v], sums[v + 1u], sums[v + 2u], sums[v + 3u]), index);
        totals[v] = total.x;
        totals[v + 1u] = total.y;
        totals[v + 2u] = total.z;
        totals[v + 3u] = total.w;
    }
    if (index == 0u) {
        for (var i = 0u; i < RB_BLOCK_TEXELS; i = i + 1u) {
            let texel = block.xy * RB_BLOCK + vec2u(i % RB_BLOCK, i / RB_BLOCK);
            if (all(texel < vec2u(size))) {
                let rgb = vec3f(totals[3u * i], totals[3u * i + 1u], totals[3u * i + 2u]);
                textureStore(rbIrradiance, vec2i(texel), i32(block.z), vec4f(rbFinite(rgb), 1.0));
            }
        }
    }
}
