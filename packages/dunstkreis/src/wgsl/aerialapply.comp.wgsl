// The aerial perspective laid over a rendered scene: every pixel of a color texture seen through the air in front of
// it, as far away as its depth says. Requires `hz.wgsl`, `features.wgsl` and `aerial.wgsl`, plus the output at group 1
// from `skyOutput(format)`. A pass, so it declares its bindings.
//
// The color is pre-exposed scene-linear light, as the sky pass' scene output holds it, with the sky behind the scene.
// Where the depth is still what it was cleared to, the camera's `clearDepth`, nothing was drawn, and the pixel stays as
// it is: the sky holds all of its air already. Not white balanced: that is the finish's.

@group(0) @binding(0) var<uniform> dkCamera: HzCamera;
@group(0) @binding(1) var<uniform> dkLights: HzLights;
@group(0) @binding(2) var dkAerialLuminance: texture_3d<f32>;
@group(0) @binding(3) var dkAerialTransmittance: texture_3d<f32>;
@group(0) @binding(4) var dkAerialSampler: sampler;
@group(0) @binding(5) var dkSceneColor: texture_2d<f32>;
@group(0) @binding(6) var dkSceneDepth: texture_depth_2d;

// What the air's light in cd/m² is multiplied by, as the sky pass' dkExposure.
fn dkAerialExposure() -> f32 {
    if (DK_AUTO_EXPOSURE) {
        return dkLights.exposure;
    }
    return dkCamera.exposure;
}

@compute @workgroup_size(8, 8)
fn dkApplyAerialPerspective(@builtin(global_invocation_id) id: vec3u) {
    let size = dkOutputSize();
    if (id.x >= size.x || id.y >= size.y) {
        return;
    }
    let color = textureLoad(dkSceneColor, id.xy, 0);
    let depth = textureLoad(dkSceneDepth, id.xy, 0);
    if (depth == dkCamera.clearDepth) {
        dkOutputStore(id.xy, 0u, color);
        return;
    }
    // The point the pixel shows, from the eye, as hzUnproject finds a pixel's ray: any perspective, reversed or not.
    let uv = (vec2f(id.xy) + 0.5) / vec2f(size);
    let eye = dkCamera.inverseViewProjection[2];
    let point = dkCamera.inverseViewProjection * vec4f(uv.x * 2.0 - 1.0, 1.0 - uv.y * 2.0, depth, 1.0);
    let distance = length(point.xyz / point.w - eye.xyz / eye.w) * dkCamera.unitKm;
    let air = dkAerialPerspective(dkAerialLuminance, dkAerialTransmittance, dkAerialSampler, uv, distance);
    dkOutputStore(id.xy, 0u, vec4f(color.rgb * air.transmittance + air.luminance * dkAerialExposure(), color.a));
}
