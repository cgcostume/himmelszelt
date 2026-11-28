// The exposure step: from a metered EV100 to the exposure the next frame is drawn with, compensated, held within limits
// and adapted over time, all on the GPU. One invocation. A pass, so it declares its bindings. Requires `exposure.wgsl`.

struct HdExposureParams {
    // The EV100 followed, written by the CPU or copied from a buffer on the GPU.
    reading: f32,
    seconds: f32,
    compensation: f32,
    lowest: f32,
    highest: f32,
    toBrighter: f32,
    toDarker: f32,
    reserved: f32,
}

// The EV100 shown, the one it follows, and the exposure of the first, `1 / (1.2 · 2^EV100)`.
struct HdExposureState {
    ev100: f32,
    followed: f32,
    exposure: f32,
    reserved: f32,
}

@group(0) @binding(0) var<uniform> hdExposureParams: HdExposureParams;
@group(0) @binding(1) var<storage, read_write> hdExposureState: HdExposureState;

@compute @workgroup_size(1)
fn hdExposure() {
    let reading = hdExposureParams.reading;
    // A reading that is no number keeps the last target: a meter with nothing lit, or a buffer not written yet.
    var target_ = hdExposureState.followed;
    if ((bitcast<u32>(reading) & 0x7f800000u) != 0x7f800000u) {
        target_ = clamp(reading - hdExposureParams.compensation, hdExposureParams.lowest, hdExposureParams.highest);
    }
    let current = hdExposureState.ev100;
    let constant = select(hdExposureParams.toDarker, hdExposureParams.toBrighter, target_ > current);
    let seconds = hdExposureParams.seconds;
    let ev100 = select(target_, target_ + (current - target_) * exp(-seconds / max(constant, 1e-3)), seconds > 0.0);
    hdExposureState.ev100 = ev100;
    hdExposureState.followed = target_;
    hdExposureState.exposure = hdExposureFromEV100(ev100);
}
