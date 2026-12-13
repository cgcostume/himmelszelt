// The sunlight table from dunstkreis' transmittance table: the sun's illuminance at each row's altitude for each of its
// elevations above the local horizon, per channel in lux, written where GwSunlight's table lies. Far clouds towards the
// sun stay lit after the ground has fallen into shadow, by a redder sun. The transmittance table takes the sun's true
// direction and bends the light itself; where the bent light comes from is carried along. Needs dunstkreis'
// `atmosphere`, `common`, `lut` and `sampling` before it.

@group(0) @binding(0) var<uniform> gwAtmosphere: DkAtmosphere;
@group(0) @binding(1) var gwTransmittanceLut: texture_2d<f32>;
@group(0) @binding(2) var gwLutSampler: sampler;
// Per entry the altitude in km and the sines of the sun's true elevation there and of its apparent one.
@group(0) @binding(3) var<storage, read> gwSunlightQuery: array<vec4f>;
@group(0) @binding(4) var<storage, read_write> gwSunlightOut: array<vec4f>;

@compute @workgroup_size(64)
fn gwSunlightTable(@builtin(global_invocation_id) id: vec3u) {
    if (id.x >= arrayLength(&gwSunlightQuery)) {
        return;
    }
    let a = gwAtmosphere;
    let query = gwSunlightQuery[id.x];
    let altitude = clamp(query.x, 0.0, a.Rt - a.Rg);
    let transmittance = dkSampleTransmittanceToTop(a, gwTransmittanceLut, gwLutSampler, altitude, query.y);
    gwSunlightOut[id.x] = vec4f(dkToRgb(a, a.solarIlluminance * transmittance), query.z);
}
