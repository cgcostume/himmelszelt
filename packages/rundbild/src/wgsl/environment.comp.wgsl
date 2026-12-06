// Environments as cube maps: a panorama turned into one, and two of them faded into each other. Requires
// `cube.wgsl`, `panorama.wgsl` and the output, `rbOutput` and `rbFinite`, first. A pass, so it declares its sources.

@group(0) @binding(0) var rbFrom: texture_2d<f32>;
@group(0) @binding(1) var rbSampler: sampler;
@group(0) @binding(2) var rbCubeA: texture_cube<f32>;
@group(0) @binding(3) var rbCubeB: texture_cube<f32>;
@group(0) @binding(5) var<uniform> rbFade: RbFade;

struct RbFade {
    // How far from a to b, and what each cube map's light is multiplied by first.
    t: f32,
    scaleA: f32,
    scaleB: f32,
    free: f32,
}

override RB_PROJECTION: u32 = 1u;
override RB_AZIMUTH_OFFSET: f32 = 0.0;
override RB_SAMPLES: u32 = 1u;
// Whether the cube map written is cubified, and each one read.
override RB_CUBIFY: bool = false;
override RB_A_CUBIFIED: bool = false;
override RB_B_CUBIFIED: bool = false;

fn rbTexelRay(face: u32, position: vec2f, size: u32) -> vec3f {
    let point = rbCubePointAt(face, position, size);
    return select(normalize(point), rbSphereFromCube(point), RB_CUBIFY);
}

// A panorama's texels spread over each of the written ones, by Roberts' R2 sequence.
@compute @workgroup_size(8, 8, 1)
fn rbCubeFromPanorama(@builtin(global_invocation_id) id: vec3u) {
    let size = textureDimensions(rbOutput);
    if (any(id.xy >= size)) {
        return;
    }
    var sum = vec3f(0.0);
    for (var i = 0u; i < RB_SAMPLES; i = i + 1u) {
        let offset = select(fract(vec2f(0.5) + f32(i) * vec2f(0.7548776662466927, 0.5698402909980532)) - 0.5, vec2f(0.0), RB_SAMPLES == 1u);
        let d = rbTexelRay(id.z, vec2f(id.xy) + 0.5 + offset, size.x);
        sum = sum + textureSampleLevel(rbFrom, rbSampler, rbPanoramaUv(RB_PROJECTION, d, RB_AZIMUTH_OFFSET), 0.0).rgb;
    }
    textureStore(rbOutput, vec2i(id.xy), i32(id.z), vec4f(rbFinite(sum / f32(RB_SAMPLES)), 1.0));
}

// The mip level of a source cube map of `source` texels a face whose texels are as large as those of one of `written`.
fn rbBlendLevel(source: u32, written: u32) -> f32 {
    return max(log2(f32(source) / f32(written)), 0.0);
}

// Two environments faded by their light: the mean of two skies, not of their pictures. A source larger than the target
// is read at its level of the target's texel size, so it does not alias.
@compute @workgroup_size(8, 8, 1)
fn rbBlend(@builtin(global_invocation_id) id: vec3u) {
    let size = textureDimensions(rbOutput);
    if (any(id.xy >= size)) {
        return;
    }
    let d = rbTexelRay(id.z, vec2f(id.xy) + 0.5, size.x);
    let la = rbBlendLevel(textureDimensions(rbCubeA).x, size.x);
    let lb = rbBlendLevel(textureDimensions(rbCubeB).x, size.x);
    let a = textureSampleLevel(rbCubeA, rbSampler, select(d, rbCubeFromSphere(d), RB_A_CUBIFIED), la).rgb * rbFade.scaleA;
    let b = textureSampleLevel(rbCubeB, rbSampler, select(d, rbCubeFromSphere(d), RB_B_CUBIFIED), lb).rgb * rbFade.scaleB;
    textureStore(rbOutput, vec2i(id.xy), i32(id.z), vec4f(rbFinite(mix(a, b, rbFade.t)), 1.0));
}
