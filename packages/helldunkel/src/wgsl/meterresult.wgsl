// The light meter's reading as `MeterPass.result` holds it, binding-free, for a renderer that binds that buffer as
// `var<storage, read> reading: HdMeterResult` and exposes by it with no round trip: 16 bytes.
struct HdMeterResult {
    // The metered luminance in cd/m², 0 where nothing was lit, divided by the reading's `exposure`.
    luminance: f32,
    // Its EV100, lowered at low light if the reading asked; where nothing was lit, the last reading's.
    ev100: f32,
    // The EV100 adapted towards it over the reading's `adapt`, or `ev100` without.
    adapted: f32,
    reserved: f32,
}
