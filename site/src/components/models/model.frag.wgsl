// The hero's test models, shaded in the scene's light, exposed: the Sun's and the Moon's illuminance, the one casting
// the shadow map softened by its size, the sky's by its spherical harmonics along the normal, the ground's from below
// among them, and in the glossy material the sky's cube map by rundbild's split sum. Normal maps bend the normal in every
// material. dunstkreis' aerial perspective volume lays the air in front over them. Beside the light, for gewoelk: how
// far away the surface is in km, and the sun's share of its light per color, which the clouds' shadow dims. One rule for
// every shadow: the light's visibility, the model's shadow map here times the clouds' there, dims the direct light alone,
// the sky's and the ground's stay, so a shadow takes their color whatever casts it. A second pipeline takes the model's
// shadow off the ground around it by the same rule, and hands that ground to the clouds as part of the scene.
// Requires model.vert.wgsl, model.light.wgsl, dunstkreis' `aerial` and rundbild's `lighting`.

@group(0) @binding(2) var modelSampler: sampler;
@group(0) @binding(3) var modelAirLuminance: texture_3d<f32>;
@group(0) @binding(4) var modelAirTransmittance: texture_3d<f32>;
@group(0) @binding(5) var modelClamp: sampler;
@group(0) @binding(6) var modelPrefiltered: texture_cube<f32>;
@group(0) @binding(7) var modelSplitSum: texture_2d<f32>;
@group(0) @binding(9) var modelShadowMap: texture_depth_2d;
@group(0) @binding(10) var modelShadowCompare: sampler_comparison;
// The frame before the models were drawn into it, for the light the ground's shadow leaves of it.
@group(0) @binding(11) var modelBefore: texture_2d<f32>;

// The light into the frame, the scene for gewoelk, and the light again where it is the scene's: summed over a pixel's
// samples, the scene's light times its coverage, and that coverage.
struct ModelOutput {
    @location(0) light: vec4f,
    @location(1) scene: vec4f,
    @location(2) covered: vec4f,
}

// Albedos of the plain materials, and the glossy one's reflectance at normal incidence and roughness.
const MODEL_GREY: f32 = 0.35;
const MODEL_WHITE: f32 = 0.8;
const MODEL_GLOSS_F0: f32 = 0.6;
const MODEL_GLOSS_ROUGHNESS: f32 = 0.2;
const MODEL_LUMINANCE: vec3f = vec3f(0.2126, 0.7152, 0.0722);
// Taps of the blocker search and of the filter, the widest search and the narrowest filter in texels.
const MODEL_SEARCH_TAPS: u32 = 8u;
const MODEL_FILTER_TAPS: u32 = 12u;
const MODEL_SEARCH_MOST: f32 = 12.0;
const MODEL_FILTER_LEAST: f32 = 1.0;

// GGX's specular reflection of a light of illuminance `e` from `l`, already times the cosine, for a metal of `f0`.
fn modelGgx(n: vec3f, v: vec3f, l: vec3f, e: vec3f, roughness: f32, f0: vec3f) -> vec3f {
    let h = normalize(l + v);
    let nl = max(dot(n, l), 0.0);
    let nv = max(dot(n, v), 1e-4);
    let a2 = pow(roughness, 4.0);
    let nh = max(dot(n, h), 0.0);
    let q = nh * nh * (a2 - 1.0) + 1.0;
    let distribution = a2 / (3.141593 * q * q);
    let visibility = 0.5 / max(nl * sqrt(nv * nv * (1.0 - a2) + a2) + nv * sqrt(nl * nl * (1.0 - a2) + a2), 1e-6);
    let fresnel = f0 + (1.0 - f0) * pow(1.0 - max(dot(v, h), 0.0), 5.0);
    return select(vec3f(0.0), distribution * visibility * fresnel * e, nl > 0.0);
}

// A point of a disc of `n` spread evenly by the golden angle, turned by `turn`.
fn modelVogel(i: u32, n: u32, turn: f32) -> vec2f {
    let r = sqrt((f32(i) + 0.5) / f32(n));
    let a = f32(i) * 2.399963 + turn;
    return r * vec2f(cos(a), sin(a));
}

// How much of the light's disc a point of the world sees past the models, 0 to 1: a search for the blockers in front
// of it, and a filter as wide as the light's disc is from them (PCSS), turned per pixel by interleaved gradient noise.
fn modelShadow(world: vec3f, flat: vec3f, pixel: vec2f) -> f32 {
    if (modelLight.which.x < 0.5) {
        return 1.0;
    }
    let size = vec2f(textureDimensions(modelShadowMap));
    let texel = modelLight.extent.xy / size;
    // Off the surface by a texel or two along its normal, more where the light grazes it.
    let l = select(modelFrame.sunDirection.xyz, modelFrame.moonDirection.xyz, modelLight.which.x > 1.5);
    let grazing = sqrt(max(1.0 - dot(flat, l) * dot(flat, l), 0.0));
    let p = modelLightSpace(world + flat * max(texel.x, texel.y) * (1.0 + 2.0 * grazing));
    if (any(abs(p.xy) > vec2f(1.0)) || p.z > 1.0) {
        return 1.0;
    }
    let uv = p.xy * vec2f(0.5, -0.5) + 0.5;
    let range = modelLight.extent.z;
    let spread = modelLight.extent.w;
    let turn = 6.283185 * fract(52.982919 * fract(dot(pixel, vec2f(0.06711056, 0.00583715))));
    // The blockers within the light's disc as seen from here, from as far as the map's near side.
    let search = clamp(p.z * range * spread / texel.x, MODEL_FILTER_LEAST, MODEL_SEARCH_MOST);
    var blockers = 0.0;
    var found = 0.0;
    for (var i = 0u; i < MODEL_SEARCH_TAPS; i++) {
        let at = vec2i((uv + modelVogel(i, MODEL_SEARCH_TAPS, turn) * search / size) * size);
        let d = textureLoad(modelShadowMap, clamp(at, vec2i(0), vec2i(size) - 1), 0);
        if (d < p.z) {
            blockers += d;
            found += 1.0;
        }
    }
    if (found == 0.0) {
        return 1.0;
    }
    let apart = (p.z - blockers / found) * range;
    let radius = max(apart * spread / texel.x, MODEL_FILTER_LEAST);
    var lit = 0.0;
    for (var i = 0u; i < MODEL_FILTER_TAPS; i++) {
        let at = uv + modelVogel(i, MODEL_FILTER_TAPS, turn) * radius / size;
        lit += textureSampleCompareLevel(modelShadowMap, modelShadowCompare, at, p.z);
    }
    return lit / f32(MODEL_FILTER_TAPS);
}

// The normal map's normal in the frame of the normal `n`: the tangents' if the file has them, else one from the
// derivatives of the position and the coordinates (Schüler's cotangent frame).
fn modelMapped(n: vec3f, in: ModelVaryings, dp1: vec3f, dp2: vec3f, duv1: vec2f, duv2: vec2f) -> vec3f {
    let texel = textureSample(modelNormalMap, modelSampler, in.normalUv).xyz * 2.0 - 1.0;
    let bent = normalize(vec3f(texel.xy * modelMaterial.alpha.w, texel.z));
    var t: vec3f;
    var b: vec3f;
    if (dot(in.tangent.xyz, in.tangent.xyz) > 1e-12) {
        t = normalize(in.tangent.xyz - n * dot(n, in.tangent.xyz));
        b = cross(n, t) * select(1.0, -1.0, in.tangent.w < 0.0);
    } else {
        let dp2perp = cross(dp2, n);
        let dp1perp = cross(n, dp1);
        t = dp2perp * duv1.x + dp1perp * duv2.x;
        b = dp2perp * duv1.y + dp1perp * duv2.y;
        let scale = inverseSqrt(max(max(dot(t, t), dot(b, b)), 1e-30));
        t *= scale;
        b *= scale;
    }
    let mapped = t * bent.x + b * bent.y + n * bent.z;
    return select(n, normalize(mapped), dot(mapped, mapped) > 1e-12);
}

@fragment
fn modelFragment(in: ModelVaryings) -> ModelOutput {
    let mode = u32(modelFrame.view.w);
    // Sampled where every mode may need its alpha: leaves are cut out whatever the material.
    var texel = vec4f(1.0);
    if (modelMaterial.alpha.y > 0.5) {
        texel = textureSample(modelBaseColor, modelSampler, in.uv);
    }
    let color = modelMaterial.color * texel;
    if (color.a < modelMaterial.alpha.x) {
        discard;
    }
    // Every face is seen from its side towards the eye, whatever its winding: the files' materials are double-sided.
    let toEye = -normalize(in.relative);
    let dp1 = dpdx(in.relative);
    let dp2 = dpdy(in.relative);
    var flat = normalize(cross(dp1, dp2));
    flat = select(flat, -flat, dot(flat, toEye) < 0.0);
    var n = select(normalize(in.normal), flat, dot(in.normal, in.normal) < 1e-12);
    n = select(n, -n, dot(n, flat) < 0.0);
    // A vertex normal far off its face's is broken in the file: the face's own then.
    n = select(n, flat, dot(n, flat) < 0.25);
    if (modelMaterial.alpha.z > 0.5) {
        n = modelMapped(n, in, dp1, dp2, dpdx(in.normalUv), dpdy(in.normalUv));
    }
    n = select(n, -n, dot(n, flat) < 0.0);
    // Only where the light falls at all: the faces turned away are in their own shade.
    let towards = select(modelFrame.sunDirection.xyz, modelFrame.moonDirection.xyz, modelLight.which.x > 1.5);
    var shadow = 0.0;
    if (dot(flat, towards) > -0.05 && dot(n, towards) > 0.0) {
        shadow = modelShadow(in.relative + modelFrame.eye.xyz, flat, in.clip.xy);
    }
    let sunSeen = select(1.0, shadow, modelLight.which.x > 0.5 && modelLight.which.x < 1.5);
    let moonSeen = select(1.0, shadow, modelLight.which.x > 1.5);
    // Where the geometry turns away from the light, the bent normal does not bring it back.
    let sunFacing = select(0.0, 1.0, dot(flat, modelFrame.sunDirection.xyz) > -0.05);
    let moonFacing = select(0.0, 1.0, dot(flat, modelFrame.moonDirection.xyz) > -0.05);
    let sun = modelFrame.sunLight.rgb * max(dot(n, modelFrame.sunDirection.xyz), 0.0) * sunSeen * sunFacing;
    let moon = modelFrame.moonLight.rgb * max(dot(n, modelFrame.moonDirection.xyz), 0.0) * moonSeen * moonFacing;
    let sky = rbSHIrradiance(modelFrame.sky, n);
    var surface = vec3f(0.0);
    var direct = vec3f(0.0);
    if (mode == 3u) {
        let f0 = vec3f(MODEL_GLOSS_F0);
        let r = MODEL_GLOSS_ROUGHNESS;
        let sunLit = modelFrame.sunLight.rgb * sunSeen * sunFacing;
        let moonLit = modelFrame.moonLight.rgb * moonSeen * moonFacing;
        direct = modelGgx(n, toEye, modelFrame.sunDirection.xyz, sunLit, r, f0) + modelGgx(n, toEye, modelFrame.moonDirection.xyz, moonLit, r, f0);
        var around = sky * f0 * 0.3183099;
        if (modelFrame.air.z > 0.0) {
            around = rbSpecularLightMultiscattered(modelPrefiltered, modelSplitSum, modelClamp, n, toEye, r, f0, sky / modelFrame.air.z) * modelFrame.air.z;
        }
        surface = direct + around;
    } else {
        var albedo = vec3f(MODEL_GREY);
        if (mode == 0u) {
            albedo = color.rgb;
        } else if (mode == 2u) {
            albedo = vec3f(MODEL_WHITE);
        }
        direct = albedo * 0.3183099 * (sun + moon);
        surface = direct + albedo * 0.3183099 * sky;
    }
    let share = direct / max(surface, vec3f(1e-12));
    let km = length(in.relative) / 1000.0;
    var light = surface;
    if (modelFrame.air.x > 0.5) {
        let uv = in.clip.xy / modelFrame.view.xy;
        let air = dkAerialPerspective(modelAirLuminance, modelAirTransmittance, modelClamp, uv, km);
        light = surface * air.transmittance + air.luminance * modelFrame.air.y;
    }
    var out: ModelOutput;
    out.light = vec4f(light, 1.0);
    out.scene = vec4f(km, share);
    out.covered = out.light;
    return out;
}

struct ModelGroundVaryings {
    @builtin(position) clip: vec4f,
    @location(0) relative: vec3f,
}

// The ground the shadow may fall on, a rectangle at the ground's height, as two triangles.
@vertex
fn modelGroundVertex(@builtin(vertex_index) vertex: u32) -> ModelGroundVaryings {
    var corners = array(vec2u(0u, 0u), vec2u(1u, 0u), vec2u(0u, 1u), vec2u(0u, 1u), vec2u(1u, 0u), vec2u(1u, 1u));
    let corner = corners[vertex];
    let g = modelLight.ground;
    let world = vec3f(select(g.x, g.z, corner.x == 1u), select(g.y, g.w, corner.y == 1u), 0.0);
    var out: ModelGroundVaryings;
    out.relative = world - modelFrame.eye.xyz;
    out.clip = modelClip(out.relative);
    // A little farther than it is, behind the model's own ground where the two meet.
    out.clip.z *= 0.999;
    return out;
}

// What the ground's light is multiplied by, per color: its sun's share dimmed by the model's shadow, the sky's kept, as
// far as the air in front lets the ground through. Beside it the scene for the clouds: the ground's distance and the
// sun's share of what it sends now, for their shadow to dim by the same rule.
@fragment
fn modelGroundFragment(in: ModelGroundVaryings) -> ModelOutput {
    let up = vec3f(0.0, 0.0, 1.0);
    let shadow = modelShadow(in.relative + modelFrame.eye.xyz, up, in.clip.xy);
    let l = select(modelFrame.sunDirection.xyz, modelFrame.moonDirection.xyz, modelLight.which.x > 1.5);
    let e = select(modelFrame.sunLight.rgb, modelFrame.moonLight.rgb, modelLight.which.x > 1.5) * max(l.z, 0.0);
    let all = e + rbSHIrradiance(modelFrame.sky, up);
    let share = e / max(all, vec3f(1e-12));
    let kept = 1.0 - share * (1.0 - shadow);
    var through = vec3f(1.0);
    if (modelFrame.air.x > 0.5) {
        let uv = in.clip.xy / modelFrame.view.xy;
        through = dkAerialPerspective(modelAirLuminance, modelAirTransmittance, modelClamp, uv, length(in.relative) / 1000.0).transmittance;
    }
    var out: ModelOutput;
    out.light = vec4f(mix(vec3f(1.0), kept, through), 1.0);
    out.scene = vec4f(length(in.relative) / 1000.0, share * shadow / max(kept, vec3f(1e-6)));
    out.covered = vec4f(textureLoad(modelBefore, vec2i(in.clip.xy), 0).rgb * out.light.rgb, 1.0);
    return out;
}
