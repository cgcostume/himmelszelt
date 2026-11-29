// The shimmer as a pass of its own: a layer of the frame in, the same layer as the air shows it out, for whatever
// composes it next. Requires `hz.wgsl`, `air.wgsl`, `seeing.wgsl`, `shimmer.wgsl` and the output binding for the
// target's format, `dkShimmerOutput`.

struct DkShimmerParams {
    shimmer: DkShimmer,
    seeing: DkSeeing,
}

@group(0) @binding(0) var<uniform> dkShimmerParams: DkShimmerParams;
@group(0) @binding(1) var dkShimmerSource: texture_2d<f32>;
@group(0) @binding(2) var dkShimmerSampler: sampler;
@group(0) @binding(3) var dkShimmerAir: texture_2d<f32>;
@group(0) @binding(4) var<uniform> dkCamera: HzCamera;

// The ray through a point of the target, in pixels from its top left corner: hzCameraRay, by the camera's own size, or
// by the target's where the camera holds none.
fn dkShimmerRay(position: vec2f, size: vec2u) -> vec3f {
    let full = select(dkCamera.size, vec2f(size), dkCamera.size.x <= 0.0);
    let uv = (position + dkCamera.jitter) / full;
    let ndc = vec2f(uv.x * 2.0 - 1.0, 1.0 - uv.y * 2.0);
    return hzProjectRay(dkCamera.inverseViewProjection, ndc, clamp(dkCamera.projectionDistance, 0.0, 1.0));
}

@compute @workgroup_size(8, 8, 1)
fn dkShimmerLayerPass(@builtin(global_invocation_id) id: vec3u) {
    let size = textureDimensions(dkShimmerOutput);
    if (id.x >= size.x || id.y >= size.y) {
        return;
    }
    let pixel = vec2f(id.xy) + 0.5;
    let ray = dkShimmerRay(pixel, size);
    let across = dkShimmerRay(pixel + vec2f(1.0, 0.0), size) - ray;
    let down = dkShimmerRay(pixel + vec2f(0.0, 1.0), size) - ray;
    let shimmered = dkShimmerLayer(
        dkShimmerSource,
        dkShimmerSampler,
        dkShimmerAir,
        dkShimmerParams.seeing,
        dkShimmerParams.shimmer,
        pixel,
        ray,
        across,
        down,
    );
    textureStore(dkShimmerOutput, vec2i(id.xy), shimmered);
}
