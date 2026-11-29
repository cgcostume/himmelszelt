// Diffuse image-based lighting from any cube map in cd/m², the sky's or an HDR environment's. Requires
// `workgroupSum(64, ...)` from `reduce.ts`, `cube.wgsl`, `spiral.wgsl` and `lighting.wgsl` first. A pass, so it
// declares its bindings.
//
// Two entry points, run one after the other. `rbProjectSH` projects the cube map onto the nine real spherical
// harmonics up to order 2, from directions spread evenly over the sphere. `rbIrradianceCube` then writes, for every
// normal, the irradiance a surface facing it receives, from those nine coefficients: convolved with the cosine lobe,
// order 2 keeps all but a few percent of it (Ramamoorthi & Hanrahan 2001). Directions are ENU, like the cube map's.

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
    textureStore(rbIrradiance, vec2i(id.xy), i32(id.z), vec4f(rbSHIrradiance(rbSH, normal), 1.0));
}
