// Exposure helpers, binding-free, for a consumer's own shaders and the meter.

// The stops a dim scene's exposure is lowered by, Krawczyk et al.'s key (2005, Perceptual effects in real-time tone
// mapping) of its average luminance in cd/m² over middle gray: 0 from about 1.25 cd/m² up, -2.6 at night. Subtract it
// from a metered EV100. As `lowLightCompensation`.
fn hdLowLightCompensation(averageLuminance: f32) -> f32 {
    let key = 1.03 - 2.0 / (2.0 + log2(max(averageLuminance, 0.0) + 1.0) * 0.30102999566398120);
    return min(log2(key / 0.18), 0.0);
}

// The multiplier an EV100 exposes luminance in cd/m² with, 1 / (1.2 · 2^EV100). As `exposureFromEV100`.
fn hdExposureFromEV100(ev100: f32) -> f32 {
    return 1.0 / (1.2 * exp2(ev100));
}

// The EV100 a light meter reads for an average luminance in cd/m², log2(L · 100 / 12.5), held at -29 from 2^-32 cd/m²
// down. As `ev100FromLuminance`.
fn hdEV100FromLuminance(averageLuminance: f32) -> f32 {
    return log2(max(averageLuminance, 2.3283064365386963e-10) * 8.0);
}
