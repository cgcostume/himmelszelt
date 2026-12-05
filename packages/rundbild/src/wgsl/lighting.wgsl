// Lighting from an environment, diffuse and specular, for a surface shaded in a renderer's own shader. Binding-free:
// the textures, the sampler and the coefficients come in as arguments. Directions are ENU, like the cube maps'; light
// is in the units the environment holds, cd/m² for the sky.
//
// Diffuse: the nine spherical harmonics coefficients of `IrradiancePass.sh`, as `array<vec4f, 9>`, or its irradiance
// cube map, `IrradiancePass.irradiance`. Specular: the prefiltered cube map and the split-sum table of `SpecularPass`,
// after Karis 2013, "Real Shading in Unreal Engine 4": the GGX lobe's light taken apart from its reflectance, each
// precomputed. GGX is Walter et al. 2007, "Microfacet Models for Refraction through Rough Surfaces". Roughness is
// perceptual, alpha its square (Burley 2012), from 0, a mirror, to 1. The sampler filters linearly, mip levels too.

// The real spherical harmonics up to order 2 at the unit direction d, in the order (l, m) = (0, 0), (1, -1), (1, 0),
// (1, 1), (2, -2), (2, -1), (2, 0), (2, 1), (2, 2), their constants Ramamoorthi & Hanrahan 2001's eq. 3.
fn rbSHBasis(d: vec3f) -> array<f32, 9> {
    return array<f32, 9>(
        0.282095,
        0.488603 * d.y,
        0.488603 * d.z,
        0.488603 * d.x,
        1.092548 * d.x * d.y,
        1.092548 * d.y * d.z,
        0.315392 * (3.0 * d.z * d.z - 1.0),
        1.092548 * d.x * d.z,
        0.546274 * (d.x * d.x - d.y * d.y),
    );
}

// The irradiance on a surface facing the unit `normal`, in lux from cd/m²: the coefficients weighted by the cosine
// lobe's own, pi for order 0, 2 pi / 3 for order 1 and pi / 4 for order 2 (Ramamoorthi & Hanrahan 2001, eq. 9), never
// below 0. Indexed by constants only, so the coefficients stay in registers.
fn rbSHIrradiance(sh: array<vec4f, 9>, normal: vec3f) -> vec3f {
    let b = rbSHBasis(normal);
    let band0 = 3.141593 * sh[0].rgb * b[0];
    let band1 = 2.094395 * (sh[1].rgb * b[1] + sh[2].rgb * b[2] + sh[3].rgb * b[3]);
    let band2 = sh[4].rgb * b[4] + sh[5].rgb * b[5] + sh[6].rgb * b[6] + sh[7].rgb * b[7] + sh[8].rgb * b[8];
    return max(band0 + band1 + 0.785398 * band2, vec3f(0.0));
}

// The light a Lambertian surface of `albedo` facing `normal` sends back, in the environment's units: its irradiance
// times albedo over pi.
fn rbDiffuseLight(sh: array<vec4f, 9>, normal: vec3f, albedo: vec3f) -> vec3f {
    return rbSHIrradiance(sh, normal) * albedo * 0.3183099;
}

// The irradiance on a surface facing the unit `normal`, in lux from cd/m², from the irradiance cube map of
// `IrradiancePass.irradiance`, read at its first level: the twin of `rbSHIrradiance`.
fn rbCubeIrradiance(irradiance: texture_cube<f32>, filtered: sampler, normal: vec3f) -> vec3f {
    return textureSampleLevel(irradiance, filtered, normal, 0.0).rgb;
}

// The light a Lambertian surface of `albedo` facing `normal` sends back, in the environment's units, from the
// irradiance cube map: the twin of `rbDiffuseLight`.
fn rbCubeDiffuseLight(irradiance: texture_cube<f32>, filtered: sampler, normal: vec3f, albedo: vec3f) -> vec3f {
    return rbCubeIrradiance(irradiance, filtered, normal) * albedo * 0.3183099;
}

// The mip level of a prefiltered cube map for `roughness`. The first level is the mirror, the last holds roughness 1
// and each in between half the roughness of the next, so the sharp lobes, which change fastest, lie closest together;
// below the second level the mirror blends into it linearly. That mapping is an implementation detail of the pass and
// this function together, and may improve in a minor release: read the levels through this function only.
fn rbSpecularLevel(prefiltered: texture_cube<f32>, roughness: f32) -> f32 {
    let last = f32(textureNumLevels(prefiltered) - 1u);
    let r = clamp(roughness, 0.0, 1.0);
    return select(r * exp2(last - 1.0), last + log2(max(r, 1e-6)), r >= exp2(1.0 - last));
}

// The environment's light along the unit `direction`, filtered by the GGX lobe of `roughness` as seen head-on: the
// first of the split sum's two factors.
fn rbPrefilteredLight(prefiltered: texture_cube<f32>, filtered: sampler, direction: vec3f, roughness: f32) -> vec3f {
    return textureSampleLevel(prefiltered, filtered, direction, rbSpecularLevel(prefiltered, roughness)).rgb;
}

// The scale and the bias to the reflectance at normal incidence, F0, of the GGX lobe of `roughness` lit by a white
// environment at the cosine `nDotV` to the eye: the second of the split sum's factors. The table holds texel centers at
// the ends, cosines and roughnesses 0 and 1 exactly; its layout may improve in a minor release, read it through this.
fn rbSplitSum(table: texture_2d<f32>, filtered: sampler, nDotV: f32, roughness: f32) -> vec2f {
    let size = vec2f(textureDimensions(table));
    let uv = (clamp(vec2f(nDotV, roughness), vec2f(0.0), vec2f(1.0)) * (size - 1.0) + 0.5) / size;
    return textureSampleLevel(table, filtered, uv, 0.0).rg;
}

// The light a GGX surface of `roughness` and reflectance `f0` at normal incidence sends towards the eye, the unit
// `toEye` from it, in the environment's units: the prefiltered light along the mirrored direction times the split-sum
// scale and bias. Single scattering only, so a rough surface loses some of its light, as in Karis 2013;
// `rbSpecularLightMultiscattered` gives it back.
fn rbSpecularLight(
    prefiltered: texture_cube<f32>,
    table: texture_2d<f32>,
    filtered: sampler,
    normal: vec3f,
    toEye: vec3f,
    roughness: f32,
    f0: vec3f,
) -> vec3f {
    let nDotV = max(dot(normal, toEye), 0.0);
    let ab = rbSplitSum(table, filtered, nDotV, roughness);
    return rbPrefilteredLight(prefiltered, filtered, reflect(-toEye, normal), roughness) * (f0 * ab.x + ab.y);
}

// `rbSpecularLight` with the light scattered more than once between the microfacets, which single scattering loses, as
// Fdez-Aguera 2019, "A Multiple-Scattering Microfacet Model for Real-Time Image-based Lighting", JCGT 8(1), eq. 18:
// from the same split-sum table, its scale and bias summing to the energy a perfect reflector sends back after one
// bounce, Ess, and the rest, 1 - Ess, lit by the cosine-weighted light, `irradiance` in lux over pi, with Fresnel's
// mean over the hemisphere, F0 + (1 - F0) / 21. The paper's listing also makes F0 depend on roughness, left out here so
// the single-scattering part stays `rbSpecularLight`. A white furnace comes back whole. Give it the irradiance at
// `normal`, `rbSHIrradiance` or `rbCubeIrradiance`. Metals only, as eq. 18: for a dielectric the paper's section 4 also
// weights its diffuse light by 1 - (Fss Ess + Fms Ems), what the specular leaves, which is the caller's.
fn rbSpecularLightMultiscattered(
    prefiltered: texture_cube<f32>,
    table: texture_2d<f32>,
    filtered: sampler,
    normal: vec3f,
    toEye: vec3f,
    roughness: f32,
    f0: vec3f,
    irradiance: vec3f,
) -> vec3f {
    let nDotV = max(dot(normal, toEye), 0.0);
    let ab = rbSplitSum(table, filtered, nDotV, roughness);
    let single = f0 * ab.x + ab.y;
    let ems = 1.0 - (ab.x + ab.y);
    let fAvg = f0 + (1.0 - f0) / 21.0;
    let multiple = single * fAvg * ems / (1.0 - fAvg * ems);
    let radiance = rbPrefilteredLight(prefiltered, filtered, reflect(-toEye, normal), roughness);
    return single * radiance + multiple * irradiance * 0.3183099;
}
