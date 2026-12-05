// The eye at night, binding-free: below some 10 cd/m² the rods join the cones, colors fade, and depending on the model
// shift towards blue. Three models, by `HdNightVision.model`: Wanat and Mantiuk's (2014, Simulating and compensating
// changes in appearance between day and night vision, sec. 6), the rods' measured input to the cones and the measured
// loss of saturation; Kirk and O'Brien's (2011, Perceptually based tone mapping for low-light conditions) after Cao et
// al. (2008, Rod contributions to color perception: linear with rod contrast) as Filament ships it, the rods' input
// through the opponent channels, here gated by the luminance; Jensen et al.'s blend towards one blue (2000, Night
// rendering, sec. 3.1). Per pixel, on its luminance in cd/m², before the exposure.

const HD_NIGHT_VISION_OFF: u32 = 0u;
const HD_NIGHT_VISION_WANAT_MANTIUK: u32 = 1u;
const HD_NIGHT_VISION_KIRK_OBRIEN: u32 = 2u;
const HD_NIGHT_VISION_JENSEN: u32 = 3u;

// A model and its dials, as `nightVisionParams` fills it: the model's id, how much of its change is applied, 0 to 1,
// and its range, the luminance where the rods alone see as log10 of cd/m², and how many decades up the cones alone do.
struct HdNightVision {
    model: u32,
    strength: f32,
    lowLog10: f32,
    decades: f32,
}

const HD_SRGB_TO_XYZ: mat3x3f = mat3x3f(
    vec3f(0.4124, 0.2126, 0.0193),
    vec3f(0.3576, 0.7152, 0.1192),
    vec3f(0.1805, 0.0722, 0.9505),
);
const HD_XYZ_TO_SRGB: mat3x3f = mat3x3f(
    vec3f(3.2406, -0.9689, 0.0557),
    vec3f(-1.5372, 1.8758, -0.2040),
    vec3f(-0.4986, 0.0415, 1.0570),
);
const HD_NIGHT_IDENTITY: mat3x3f = mat3x3f(vec3f(1.0, 0.0, 0.0), vec3f(0.0, 1.0, 0.0), vec3f(0.0, 0.0, 1.0));

// Linear Rec. 709 to the L, M, S cones' and the rods' responses, a row each, integrated over D65 and the Rec. 709
// primaries by Filament's rgb-to-lmsr tool (filament/src/details/ColorGrading.cpp), and the cones' inverse.
const HD_NIGHT_L: vec3f = vec3f(7.696847, 18.424824, 2.068096);
const HD_NIGHT_M: vec3f = vec3f(2.431137, 18.697937, 3.012463);
const HD_NIGHT_S: vec3f = vec3f(0.289117, 1.401833, 13.792292);
const HD_NIGHT_R: vec3f = vec3f(0.466386, 15.564362, 10.059963);
const HD_NIGHT_LMS_TO_RGB: mat3x3f = mat3x3f(
    vec3f(0.1883838, -0.02425494, -0.001483698),
    vec3f(-0.1865695, 0.07839353, -0.00405692),
    vec3f(0.01250249, -0.01348551, 0.07361284),
);

fn hdNightLuminance(rgb: vec3f) -> f32 {
    return dot(rgb, vec3f(0.2126, 0.7152, 0.0722));
}

// Where a luminance lies in the range, 0 at its low end and below, 1 at its high end and above, linear in log10.
fn hdNightRangeShare(luminance: f32, vision: HdNightVision) -> f32 {
    return clamp((log2(max(luminance, 1e-30)) * 0.30103 - vision.lowLog10) / vision.decades, 0.0, 1.0);
}

// Wanat and Mantiuk 2014, sec. 6. The rods add to the cones' signals (eq. 22) by gains Cao et al. 2008 measured, k1 to
// L and M and k2 to S, interpolated linearly in luminance between 10, 0.62 and 0.1 cd/m² as the paper does, held at
// 0.1's below. The cones alone read the result back, as a display bright enough for them shows it (eq. 24), and the
// saturation falls by (c / Y)^(s(Y) / s(100)) Y per channel (eq. 25), s(Y) = Y / (Y + 0.108) (eq. 26), against a
// display at 100 cd/m²; at and above it nothing changes. The range moves the paper's 0.1 to 10 cd/m² in log10.
fn hdNightWanatMantiuk(rgb: vec3f, balance: mat3x3f, vision: HdNightVision) -> vec3f {
    let light = max(rgb, vec3f(0.0));
    let cones = max(balance * light, vec3f(0.0));
    let y = hdNightLuminance(light);
    if (y <= 0.0) {
        return cones;
    }
    // The luminance on the paper's scale: 0.1 cd/m² at the range's low end, 10 at its high end.
    let t = exp2(((log2(y) * 0.30103 - vision.lowLog10) / vision.decades * 2.0 - 1.0) * 3.321928);
    if (t >= 100.0) {
        return cones;
    }
    var k = vec2f(0.173, 0.357);
    if (t >= 10.0) {
        k = vec2f(0.0);
    } else if (t >= 0.62) {
        k = mix(vec2f(0.0173, 0.0101), vec2f(0.0), (t - 0.62) / 9.38);
    } else if (t >= 0.1) {
        k = mix(vec2f(0.173, 0.357), vec2f(0.0173, 0.0101), (t - 0.1) / 0.52);
    }
    k = k * vision.strength;
    let r = dot(light, HD_NIGHT_R);
    let q = vec3f(dot(cones, HD_NIGHT_L) + k.x * r, dot(cones, HD_NIGHT_M) + k.x * r, dot(cones, HD_NIGHT_S) + k.y * r);
    let shifted = max(HD_NIGHT_LMS_TO_RGB * q, vec3f(0.0));
    let ys = hdNightLuminance(shifted);
    if (ys <= 0.0) {
        return shifted;
    }
    let e = mix(1.0, (t / (t + 0.108)) / (100.0 / 100.108), vision.strength);
    return ys * pow(max(shifted / ys, vec3f(1e-8)), vec3f(e));
}

// Kirk and O'Brien 2011 after Cao et al. 2008, as Filament ships it (nightAdaptation): the rods' signal, regulated by
// Cao's gain (m from Cao's Table 1, k1 0.33, k2 0.5), into the opponent channels by Cao's KC pathway (K 45, S 10, k3
// 0.6, rw 0.139, p 0.6189, Table 1), rod input 0.2, 0.2, 0.3 (Filament's tuning). Filament works on the exposed light
// times 380, Patry's +11.4 EV, so it follows the exposure: here its strength fades by a smoothstep over log10 of the
// pixel's luminance across the range, CIE 191:2010's mesopic range (Recommended system for mesopic photometry based on
// visual performance), 0.005 to 5 cd/m², by default, nothing above it.
fn hdNightKirkOBrien(rgb: vec3f, balance: mat3x3f, exposure: f32, vision: HdNightVision) -> vec3f {
    let light = max(rgb, vec3f(0.0));
    let cones = max(balance * light, vec3f(0.0));
    let gate = 1.0 - smoothstep(0.0, 1.0, hdNightRangeShare(hdNightLuminance(light), vision));
    let strength = vision.strength * gate;
    if (strength <= 0.0) {
        return cones;
    }
    let scale = exposure * 380.0;
    let m = vec3f(0.63721, 0.39242, 1.6064);
    let k = vec3f(0.2, 0.2, 0.3);
    let q = vec3f(dot(cones, HD_NIGHT_L), dot(cones, HD_NIGHT_M), dot(cones, HD_NIGHT_S)) * scale;
    let r = dot(light, HD_NIGHT_R) * scale;
    let g = inverseSqrt(1.0 + max(vec3f(0.0), (0.33 / m) * (q + k * r)));
    let u = g * k * r / m;
    let d = 4.5 * strength * (u.x * vec3f(-(0.6 + 0.139), 0.6189 * 0.6, 0.6189 * 10.0)
        + u.y * vec3f(1.0 + 0.6 * 0.139, 0.3811 * 0.6, 0.3811 * 10.0) + u.z * vec3f(0.0, 1.0, 0.0));
    let shifted = q + vec3f(0.5 * (d.z - d.x), 0.5 * (d.z + d.x), d.y + d.z);
    return max(HD_NIGHT_LMS_TO_RGB * shifted / scale, vec3f(0.0));
}

// Jensen et al. 2000, sec. 3.1, with Larson et al.'s scotopic luminance from XYZ (1997, A visibility matching tone
// reproduction operator for high dynamic range scenes): the cones' share by a smoothstep over log10 of the luminance
// across the range, -2 to 0.6 by default; the rods' share takes chromaticity 0.25, 0.25, where the bluest of Jensen's
// night paintings lie, and 0.4468 of the scotopic luminance, Y over V for a white field. Which share is whose follows
// the light as it is, the cones' share is balanced.
fn hdNightJensen(rgb: vec3f, balance: mat3x3f, vision: HdNightVision) -> vec3f {
    let blue = vec2f(0.25, 0.25);
    let light = max(rgb, vec3f(0.0));
    let xyz = HD_SRGB_TO_XYZ * light;
    let sum = xyz.x + xyz.y + xyz.z;
    if (sum <= 0.0 || xyz.x <= 0.0) {
        return vec3f(0.0);
    }
    let scotopic = xyz.y * (1.33 * (1.0 + (xyz.y + xyz.z) / xyz.x) - 1.68);
    let t = hdNightRangeShare(xyz.y, vision);
    var s = t * t * (3.0 - 2.0 * t);
    if (vision.strength < 1.0) {
        s = mix(1.0, s, vision.strength);
    }
    let cones = HD_SRGB_TO_XYZ * max(balance * light, vec3f(0.0));
    let coneSum = cones.x + cones.y + cones.z;
    let chromaticity = select(blue, cones.xy / coneSum, coneSum > 0.0);
    let xy = mix(blue, chromaticity, s);
    let y = mix(0.4468 * max(scotopic, 0.0), cones.y, s);
    let shifted = vec3f(xy.x * y / xy.y, y, (1.0 - xy.x - xy.y) * y / xy.y);
    return max(HD_XYZ_TO_SRGB * shifted, vec3f(0.0));
}

// Linear sRGB in cd/m² as the eye adapted to the light's color by `balance` sees it, a white balance matrix: the cones
// adapt, so their share is balanced, the rods do not, so theirs is not. `exposure` is the camera's, which Kirk and
// O'Brien's model follows. Off, the balance alone.
fn hdNightVisionBalanced(rgb: vec3f, balance: mat3x3f, exposure: f32, vision: HdNightVision) -> vec3f {
    switch vision.model {
        case 1u: { return hdNightWanatMantiuk(rgb, balance, vision); }
        case 2u: { return hdNightKirkOBrien(rgb, balance, exposure, vision); }
        case 3u: { return hdNightJensen(rgb, balance, vision); }
        default: { return balance * rgb; }
    }
}

// The same without a white balance.
fn hdNightVision(rgb: vec3f, exposure: f32, vision: HdNightVision) -> vec3f {
    return hdNightVisionBalanced(rgb, HD_NIGHT_IDENTITY, exposure, vision);
}
