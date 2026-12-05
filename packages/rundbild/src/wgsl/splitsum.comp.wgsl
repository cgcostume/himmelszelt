// The split sum's second factor for every cosine to the eye and roughness: GGX's reflectance in a white environment
// as a scale and a bias to F0 (Karis 2013). Needs nothing else. A pass, so it declares its output.
//
// Over 4096 half vectors, 65536 at the horizon, drawn from GGX (Walter et al. 2007) by the Hammersley set (Hammersley
// 1960), with Smith's height-correlated masking and shadowing (Heitz 2014, "Understanding the Masking-Shadowing
// Function in Microfacet-Based BRDFs") and Schlick's Fresnel (Schlick 1994, "An Inexpensive BRDF Model for
// Physically-based Rendering"). Texel i of n holds the cosine i / (n - 1), so the table's ends are its first and last
// texels' centers.

@group(0) @binding(0) var rbTable: texture_storage_2d<rgba16float, write>;

const RB_SPLIT_SUM_SAMPLES: u32 = 4096u;
// The first column, the eye at the horizon, where half the half vectors send the light under it: 16 times the
// samples take its error at roughness 1 from 1e-2 to 2.5e-3, against the closed form.
const RB_SPLIT_SUM_GRAZING_SAMPLES: u32 = 65536u;

fn rbRadicalInverse(i: u32) -> f32 {
    return f32(reverseBits(i)) * 2.3283064365386963e-10;
}

// The scale and bias for the cosine `nDotV` and the roughness `roughness`, alpha its square, over `n` samples.
fn rbSplitSumAt(nDotV: f32, roughness: f32, n: u32) -> vec2f {
    let alpha = roughness * roughness;
    let a2 = alpha * alpha;
    let v = vec3f(sqrt(1.0 - nDotV * nDotV), 0.0, nDotV);
    var sum = vec2f(0.0);
    for (var i = 0u; i < n; i = i + 1u) {
        let u = vec2f((f32(i) + 0.5) / f32(n), rbRadicalInverse(i));
        let phi = 6.283185307179586 * u.y - 3.141592653589793;
        // Both from GGX's inverse distribution: sinH as sqrt(1 - cosH²) would turn a mirror's rounding into a tilt.
        let q = 1.0 + (a2 - 1.0) * u.x;
        let cosH = sqrt((1.0 - u.x) / q);
        let sinH = sqrt(a2 * u.x / q);
        let h = vec3f(sinH * cos(phi), sinH * sin(phi), cosH);
        let vDotH = dot(v, h);
        let l = 2.0 * vDotH * h - v;
        let nDotL = l.z;
        if (nDotL > 0.0 && vDotH > 0.0) {
            // f cos / pdf: D G2 / (4 nDotL nDotV) nDotL over D cosH / (4 vDotH), G2 / (4 nDotL nDotV) the visibility.
            let lambdaV = nDotL * sqrt(nDotV * nDotV * (1.0 - a2) + a2);
            let lambdaL = nDotV * sqrt(nDotL * nDotL * (1.0 - a2) + a2);
            let visibility = 0.5 / max(lambdaV + lambdaL, 1e-12);
            let weight = 4.0 * visibility * nDotL * vDotH / cosH;
            let fresnel = pow(1.0 - vDotH, 5.0);
            sum = sum + weight * vec2f(1.0 - fresnel, fresnel);
        }
    }
    return sum / f32(n);
}

@compute @workgroup_size(8, 8, 1)
fn rbSplitSumTable(@builtin(global_invocation_id) id: vec3u) {
    let size = textureDimensions(rbTable);
    if (id.x >= size.x || id.y >= size.y) {
        return;
    }
    let at = vec2f(id.xy) / vec2f(size - 1u);
    // The eye at the horizon sees no light; a cosine just above it keeps the visibility finite.
    let ab = rbSplitSumAt(max(at.x, 1.0 / 4096.0), at.y, select(RB_SPLIT_SUM_SAMPLES, RB_SPLIT_SUM_GRAZING_SAMPLES, id.x == 0u));
    textureStore(rbTable, vec2i(id.xy), vec4f(ab, 0.0, 1.0));
}
