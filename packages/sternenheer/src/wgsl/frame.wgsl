// What the star passes derive from the frame's camera, on the GPU, so an exposure metered there reaches them without the
// CPU. Requires `params.wgsl` and `hz.wgsl`, and the bindings `shParams` and `shCamera` from the pass.

// The target's size in pixels, the camera's.
fn shSize() -> vec2u {
    return vec2u(shCamera.size);
}

// What luminance is multiplied by where the image is finally shown: the camera's exposure, or the one a frame in
// cd/m² names, which a later pass exposes.
fn shDisplayExposure() -> f32 {
    return select(shCamera.exposure, shParams.displayExposure, shParams.displayExposure > 0.0);
}

// The magnitude the frame draws to: the camera's limit, which moves by 2.5 magnitudes with every factor of ten of the
// exposure, never past the magnitude the stars are complete to or the one asked for.
fn shMagnitudeLimit() -> f32 {
    return min(shParams.magnitudeLimit, shParams.limitAtUnit + 2.5 * log2(shDisplayExposure()) / log2(10.0));
}
