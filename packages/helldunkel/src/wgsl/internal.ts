// The meter pass, its bindings and entry points: internal, never on the `./wgsl` entry.
export * from "./index.js";
export { default as meter } from "./meter.comp.wgsl";

/**
 * What the meter reads: the source's binding and its entry point, which counts every texel, or one in each cell of a
 * thinned reading, by the share of the sphere or of the image it covers. Each invocation counts `reach` by `reach`
 * cells, 16 apart, so few workgroups merge their histograms. After `exposure`, `meterResult` and `meter`.
 */
export const meterSource = (kind: "cube" | "2d" | "equirectangular") => {
    const declarations =
        kind === "cube"
            ? `@group(0) @binding(0) var hdMeterSource: texture_2d_array<f32>;
// Whether the cube map is cubified, its texels laid out by rundbild's rbSphereFromCube.
override HD_METER_CUBIFIED: bool = false;
fn hdMeterSphereFromCube(p: vec3f) -> vec3f {
    let q = p * p;
    return p * sqrt(max(vec3f(1.0) - 0.5 * (q.yzx + q.zxy) + q.yzx * q.zxy / 3.0, vec3f(0.0)));
}
// The point on the cube through a point of a face, at -1 to 1 across it, faces in WebGPU's order.
fn hdMeterCubePoint(face: u32, uv: vec2f) -> vec3f {
    switch face {
        case 0u: { return vec3f(1.0, -uv.y, -uv.x); }
        case 1u: { return vec3f(-1.0, -uv.y, uv.x); }
        case 2u: { return vec3f(uv.x, 1.0, uv.y); }
        case 3u: { return vec3f(uv.x, -1.0, -uv.y); }
        case 4u: { return vec3f(uv.x, -uv.y, 1.0); }
        default: { return vec3f(-uv.x, -uv.y, -1.0); }
    }
}
fn hdMeterCell(cell: vec2u, face: u32) {
    let texel = hdMeterTexel(cell, face);
    let size = textureDimensions(hdMeterSource).x;
    if (any(texel >= vec2u(size))) {
        return;
    }
    let uv = (vec2f(texel) + 0.5) / f32(size) * 2.0 - 1.0;
    var direction: vec3f;
    var solid: f32;
    if (HD_METER_CUBIFIED) {
        // A texel's solid angle by the Jacobian of the mapping, from its center's neighbors half a texel away.
        let h = 1.0 / f32(size);
        direction = hdMeterSphereFromCube(hdMeterCubePoint(face, uv));
        let ds = hdMeterSphereFromCube(hdMeterCubePoint(face, uv + vec2f(h, 0.0)))
            - hdMeterSphereFromCube(hdMeterCubePoint(face, uv - vec2f(h, 0.0)));
        let dt = hdMeterSphereFromCube(hdMeterCubePoint(face, uv + vec2f(0.0, h)))
            - hdMeterSphereFromCube(hdMeterCubePoint(face, uv - vec2f(0.0, h)));
        solid = length(cross(ds, dt)) / (4.0 * h * h);
    } else {
        // A texel's solid angle falls off towards a face's corners, to 0.19 of its center's.
        direction = normalize(hdMeterCubePoint(face, uv));
        solid = pow(1.0 + dot(uv, uv), -1.5);
    }
    hdMeterCount(textureLoad(hdMeterSource, texel, face, 0).rgb, solid * hdMeterFocus(direction));
}`
            : kind === "equirectangular"
              ? `@group(0) @binding(0) var hdMeterSource: texture_2d<f32>;
@group(0) @binding(3) var hdMeterMask: texture_2d<f32>;
fn hdMeterMasked(texel: vec2u) -> f32 {
    return textureLoad(hdMeterMask, texel * textureDimensions(hdMeterMask) / textureDimensions(hdMeterSource), 0).r;
}
fn hdMeterCell(cell: vec2u, face: u32) {
    let texel = hdMeterTexel(cell, face);
    let size = textureDimensions(hdMeterSource);
    if (any(texel >= size)) {
        return;
    }
    // From the zenith down and from north through east, ENU, as rundbild lays a panorama out.
    let polar = (f32(texel.y) + 0.5) / f32(size.y) * 3.141592653589793;
    let azimuth = (f32(texel.x) + 0.5) / f32(size.x) * 6.283185307179586;
    let direction = vec3f(sin(polar) * sin(azimuth), sin(polar) * cos(azimuth), cos(polar));
    hdMeterCount(textureLoad(hdMeterSource, texel, 0).rgb, sin(polar) * hdMeterFocus(direction) * hdMeterMasked(texel));
}`
              : `@group(0) @binding(0) var hdMeterSource: texture_2d<f32>;
@group(0) @binding(3) var hdMeterMask: texture_2d<f32>;
fn hdMeterMasked(texel: vec2u) -> f32 {
    return textureLoad(hdMeterMask, texel * textureDimensions(hdMeterMask) / textureDimensions(hdMeterSource), 0).r;
}
fn hdMeterCell(cell: vec2u, face: u32) {
    let texel = hdMeterTexel(cell, face);
    if (any(texel >= textureDimensions(hdMeterSource))) {
        return;
    }
    hdMeterCount(textureLoad(hdMeterSource, texel, 0).rgb, hdMeterMasked(texel));
}`;
    return `${declarations}
@compute @workgroup_size(16, 16)
fn hdMeter(
    @builtin(workgroup_id) group: vec3u,
    @builtin(local_invocation_id) local: vec3u,
    @builtin(local_invocation_index) index: u32,
) {
    hdMeterBegin(index);
    let reach = hdMeterParams.reach;
    let origin = group.xy * 16u * reach + local.xy;
    for (var j = 0u; j < reach; j = j + 1u) {
        for (var i = 0u; i < reach; i = i + 1u) {
            hdMeterCell(origin + vec2u(i, j) * 16u, group.z);
        }
    }
    hdMeterEnd(index);
}`;
};

export { default as display } from "./display.comp.wgsl";
export { default as exposureStep } from "./exposure.comp.wgsl";
