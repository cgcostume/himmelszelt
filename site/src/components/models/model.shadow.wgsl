// The models' shadow map: their depth seen from the light, cut where a masked texture's alpha cuts them.
// Requires model.vert.wgsl and model.light.wgsl.

@group(0) @binding(2) var modelShadowSampler: sampler;

struct ModelShadowVaryings {
    @builtin(position) clip: vec4f,
    @location(0) uv: vec2f,
}

@vertex
fn modelShadowVertex(@builtin(vertex_index) vertex: u32, @builtin(instance_index) draw: u32) -> ModelShadowVaryings {
    let d = modelDraws[draw];
    var out: ModelShadowVaryings;
    out.clip = vec4f(modelLightSpace(modelWorld(d, vertex)), 1.0);
    out.uv = modelUv(d.uv, d.flags & 2u, vertex);
    return out;
}

@fragment
fn modelShadowMasked(in: ModelShadowVaryings) {
    var alpha = modelMaterial.color.a;
    if (modelMaterial.alpha.y > 0.5) {
        alpha *= textureSampleLevel(modelBaseColor, modelShadowSampler, in.uv, 0.0).a;
    }
    if (alpha < modelMaterial.alpha.x) {
        discard;
    }
}
