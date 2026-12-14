// The hero's test models, rasterized: each vertex read from its buffer views by its draw's record, placed in the ENU
// frame in meters, bent down by the planet's curve as seen from the eye, and projected as the sky is, by the camera's
// basis and its projection distance d: perspective at d = 0, from a point d behind the image plane's center beyond.
// Depth is reversed, near / distance, for a depth32float cleared to 0.

struct ModelFrame {
    // The camera's right, up and forward vectors, with the image plane's half extents and the projection distance d.
    right: vec4f,
    up: vec4f,
    forward: vec4f,
    // The eye in meters, ENU over the ground at the origin, and the planet's radius in meters.
    eye: vec4f,
    // Where the model stands, in meters, and the meters of a unit of its file.
    placed: vec4f,
    // The sun's and the Moon's directions, and their illuminance at the model, exposed, in w whether they shine.
    sunDirection: vec4f,
    sunLight: vec4f,
    moonDirection: vec4f,
    moonLight: vec4f,
    // The sky's light as nine spherical harmonics coefficients of luminance, exposed.
    sky: array<vec4f, 9>,
    // The target's size in pixels, the near distance in meters, the material: 0 textured, 1 grey, 2 white, 3 glossy.
    view: vec4f,
    // x whether the aerial perspective volume is bound, y the exposure its cd/m² are multiplied by, z what the
    // prefiltered sky is multiplied by to be exposed, 0 while there is none.
    air: vec4f,
}

struct ModelDraw {
    model: mat4x4f,
    normal: mat4x4f,
    // The first float and the stride in floats of the positions, normals, texture coordinates of the base color,
    // tangents and texture coordinates of the normal map.
    position: vec2u,
    normals: vec2u,
    uv: vec2u,
    tangents: vec2u,
    normalUv: vec2u,
    // 1 with normals, 2 with the base color's coordinates, 4 with tangents, 8 with the normal map's coordinates.
    flags: u32,
    pad: u32,
}

struct ModelMaterial {
    color: vec4f,
    // x the alpha under which a texel is cut away, -1 for none, y whether there is a base color texture, z whether
    // there is a normal map, w its scale.
    alpha: vec4f,
}

struct ModelVaryings {
    @builtin(position) clip: vec4f,
    // The surface from the eye, in meters, before the planet's curve.
    @location(0) relative: vec3f,
    @location(1) normal: vec3f,
    @location(2) uv: vec2f,
    @location(3) tangent: vec4f,
    @location(4) normalUv: vec2f,
}

@group(0) @binding(0) var<uniform> modelFrame: ModelFrame;
@group(0) @binding(1) var<storage, read> modelDraws: array<ModelDraw>;
@group(1) @binding(0) var<uniform> modelMaterial: ModelMaterial;
@group(1) @binding(1) var modelBaseColor: texture_2d<f32>;
@group(1) @binding(2) var modelNormalMap: texture_2d<f32>;
@group(2) @binding(0) var<storage, read> modelPositions: array<f32>;
@group(2) @binding(1) var<storage, read> modelNormals: array<f32>;
@group(2) @binding(2) var<storage, read> modelUvs: array<f32>;
@group(2) @binding(3) var<storage, read> modelTangents: array<f32>;
@group(2) @binding(4) var<storage, read> modelNormalUvs: array<f32>;

fn modelWorld(d: ModelDraw, vertex: u32) -> vec3f {
    let i = d.position.x + vertex * d.position.y;
    let local = vec3f(modelPositions[i], modelPositions[i + 1u], modelPositions[i + 2u]);
    return modelFrame.placed.xyz + modelFrame.placed.w * (d.model * vec4f(local, 1.0)).xyz;
}

fn modelUv(at: vec2u, has: u32, vertex: u32) -> vec2f {
    if (has == 0u) {
        return vec2f(0.0);
    }
    let i = at.x + vertex * at.y;
    return vec2f(modelUvs[i], modelUvs[i + 1u]);
}

// A point from the eye, `relative` in meters, bent down by the planet's curve and projected.
fn modelClip(relative: vec3f) -> vec4f {
    var p = relative;
    p.z = p.z - dot(p.xy, p.xy) / (2.0 * modelFrame.eye.w);
    let distance = max(length(p), 1e-3);
    let d0 = modelFrame.forward.w;
    let w = d0 * distance + dot(p, modelFrame.forward.xyz);
    let x = (d0 + 1.0) * dot(p, modelFrame.right.xyz) / modelFrame.right.w;
    let y = (d0 + 1.0) * dot(p, modelFrame.up.xyz) / modelFrame.up.w;
    return vec4f(x, y, modelFrame.view.z * w / distance, w);
}

@vertex
fn modelVertex(@builtin(vertex_index) vertex: u32, @builtin(instance_index) draw: u32) -> ModelVaryings {
    let d = modelDraws[draw];
    var out: ModelVaryings;
    out.relative = modelWorld(d, vertex) - modelFrame.eye.xyz;
    out.clip = modelClip(out.relative);
    // None without normals: the fragment takes its triangle's then.
    out.normal = vec3f(0.0);
    if ((d.flags & 1u) != 0u) {
        let i = d.normals.x + vertex * d.normals.y;
        let n = vec3f(modelNormals[i], modelNormals[i + 1u], modelNormals[i + 2u]);
        out.normal = (d.normal * vec4f(n, 0.0)).xyz;
    }
    out.uv = modelUv(d.uv, d.flags & 2u, vertex);
    // None without tangents: the fragment takes a frame from the derivatives then.
    out.tangent = vec4f(0.0);
    if ((d.flags & 4u) != 0u) {
        let i = d.tangents.x + vertex * d.tangents.y;
        let t = vec3f(modelTangents[i], modelTangents[i + 1u], modelTangents[i + 2u]);
        out.tangent = vec4f((d.model * vec4f(t, 0.0)).xyz, modelTangents[i + 3u]);
    }
    out.normalUv = out.uv;
    if ((d.flags & 8u) != 0u) {
        let i = d.normalUv.x + vertex * d.normalUv.y;
        out.normalUv = vec2f(modelNormalUvs[i], modelNormalUvs[i + 1u]);
    }
    return out;
}
