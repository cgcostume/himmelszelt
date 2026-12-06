// A cube map prefiltered for GGX reflections, one roughness per mip level. Requires `workgroupSum(64, ...)` from
// `reduce.ts`, `cube.wgsl` and `finite.wgsl` first. A pass, so it declares its bindings.
//
// Each texel holds the environment's light weighted by the GGX lobe about its direction, with normal, eye and mirror
// direction one (Karis 2013): the sum of a level's samples, each weighted by its cosine to the normal. The samples are
// drawn from GGX once on the CPU, the same set for every texel, so a sky filtered again shimmers nowhere. Each looks up
// the source at the mip level whose texels cover its share of the sphere, filtered importance sampling after Colbert &
// Krivanek 2007, GPU Gems 3, ch. 20: a level of 32 samples reads a blurred source rather than 32 sharp points of it.
// `rbPrefilter` takes a texel per invocation, for the sharp levels with many texels and few samples;
// `rbPrefilterSpread` a texel per workgroup, its samples spread over 64 invocations, for few texels and many samples.

@group(0) @binding(0) var rbSource: texture_cube<f32>;
@group(0) @binding(1) var rbSourceSampler: sampler;
@group(1) @binding(0) var rbPrefiltered: texture_storage_2d_array<rgba16float, write>;
// Per sample: the direction in the frame of the normal, z along it, and in w its share of the sphere's log2 level.
@group(1) @binding(1) var<storage, read> rbSamples: array<vec4f>;
@group(1) @binding(2) var<uniform> rbLevel: RbSpecularLevel;

struct RbSpecularLevel {
    // The level's samples in rbSamples, none for the mirror level.
    first: u32,
    count: u32,
    // The face the dispatch's z of 0 writes, 0 for all six.
    face: u32,
    // One over the sum of the samples' cosines.
    weight: f32,
}

// Whether the source cube map is cubified, see cube.wgsl.
override RB_SOURCE_CUBIFIED: bool = false;

fn rbSourceAt(d: vec3f, level: f32) -> vec3f {
    return textureSampleLevel(rbSource, rbSourceSampler, select(d, rbCubeFromSphere(d), RB_SOURCE_CUBIFIED), level).rgb;
}

// Tangent and bitangent to the unit n, without a branch: Duff et al. 2017, "Building an Orthonormal Basis, Revisited".
fn rbTangents(n: vec3f) -> mat2x3f {
    let s = select(-1.0, 1.0, n.z >= 0.0);
    let a = -1.0 / (s + n.z);
    let b = n.x * n.y * a;
    return mat2x3f(vec3f(1.0 + s * n.x * n.x * a, s * b, -s * n.x), vec3f(b, s + n.y * n.y * a, -n.y));
}

// The sum of every `stride`-th sample of the level from `first` on, each weighted by its cosine, about the unit n.
fn rbPrefilteredSum(n: vec3f, first: u32, stride: u32) -> vec3f {
    let tangents = rbTangents(n);
    let coarsest = f32(textureNumLevels(rbSource) - 1u);
    // A source texel's solid angle, (2 / size)² at a face's middle, falls with the cube of the largest component's
    // inverse off it; a cubified one's is about even, 4 pi / (6 size²).
    let even = select(0.0, 0.5 * log2(6.0 / 3.141592653589793), RB_SOURCE_CUBIFIED);
    let finest = log2(f32(textureDimensions(rbSource).x)) + even;
    var sum = vec3f(0.0);
    for (var i = first; i < rbLevel.count; i = i + stride) {
        let s = rbSamples[rbLevel.first + i];
        let l = tangents * s.xy + n * s.z;
        let a = abs(l);
        let distortion = select(-1.5 * log2(max(a.x, max(a.y, a.z))), 0.0, RB_SOURCE_CUBIFIED);
        sum = sum + rbSourceAt(l, clamp(s.w + finest + distortion, 0.0, coarsest)) * s.z;
    }
    return sum;
}

@compute @workgroup_size(8, 8, 1)
fn rbPrefilter(@builtin(global_invocation_id) id: vec3u) {
    let size = textureDimensions(rbPrefiltered).x;
    if (id.x >= size || id.y >= size) {
        return;
    }
    let n = rbCubeDirection(id.z + rbLevel.face, id.xy, size);
    if (rbLevel.count == 0u) {
        let sourceSize = f32(textureDimensions(rbSource).x);
        let level = clamp(log2(sourceSize / f32(size)), 0.0, f32(textureNumLevels(rbSource) - 1u));
        textureStore(rbPrefiltered, vec2i(id.xy), i32(id.z), vec4f(rbFinite(rbSourceAt(n, level)), 1.0));
        return;
    }
    textureStore(rbPrefiltered, vec2i(id.xy), i32(id.z), vec4f(rbFinite(rbPrefilteredSum(n, 0u, 1u) * rbLevel.weight), 1.0));
}

@compute @workgroup_size(64)
fn rbPrefilterSpread(@builtin(workgroup_id) texel: vec3u, @builtin(local_invocation_index) index: u32) {
    let size = textureDimensions(rbPrefiltered).x;
    let n = rbCubeDirection(texel.z + rbLevel.face, texel.xy, size);
    let sum = rbWorkgroupSum(vec4f(rbPrefilteredSum(n, index, 64u), 0.0), index);
    if (index == 0u) {
        textureStore(rbPrefiltered, vec2i(texel.xy), i32(texel.z), vec4f(rbFinite(sum.rgb * rbLevel.weight), 1.0));
    }
}
