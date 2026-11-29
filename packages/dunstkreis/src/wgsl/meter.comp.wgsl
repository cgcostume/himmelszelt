// A light meter for the sky, and the lights at the observer, `HzLights`. Requires `hz.wgsl`, `atmosphere.wgsl`,
// `common.wgsl`, `lut.wgsl`, `sampling.wgsl`, `raymarch.wgsl`, `spiral.wgsl`, `frame.wgsl`, `features.wgsl` and
// `workgroupSum(128, ...)` from `reduce.ts`, first. A pass, so it declares its bindings.
//
// Reads the sky-view table rather than the rendered image: it is small, rebuilt only when the sun or the observer
// moves, and holds every direction, so the reading does not change as the camera turns, and the sun disc, which is not
// in it, does not pull the exposure down. Directions are spread evenly over the sky above the horizon and, apart, over
// the directions below it, and the brighter of the two geometric means is written for the sky pass, which reads it
// without a round trip to the CPU. On the ground that is mostly the sky, as a camera pointed at it meters it: below lies
// the ground, dark but where the sun lights it, which would expose the sky too bright. Over snow it may be the ground,
// as for a camera. High up it is the lit air below,
// while the sky above turns black. Above the atmosphere, where the table does not reach, it raymarches what the
// observer sees instead: the lit planet and its rim of air.
//
// Two entry points, run one after the other: `dkMeterSample` reads one direction per cap per invocation, over 32
// workgroups, so that the raymarches from space spread over the GPU rather than queue up in one; `dkMeterSky`, one
// workgroup, sums them. It also writes the observer's horizon for the sky pass, see `DkMetering`.
//
// Beside that mean of the whole sky the Sun lights, `meteredLuminance`, the view's reading, `meteredEV100`: the same
// samples under a weight around where the camera looks, as a center-weighted meter's, the sky above the horizon by its
// own light, the Moon's from its table beside the Sun's, from space the planet below too, and the Sun and the Moon by
// the veil they lay in the eye, CIE's glare averaged under the same weight on the CPU. Raw: compensation, limits and
// adaptation are an exposure policy's, helldunkel's.
//
// Each sample counts at most DK_METER_RANGE stops below the brightest of its cap: a black direction would otherwise
// enter the geometric mean at the floor, some 33 stops down, and from space the planet's night side and the black sky
// would pull the reading towards night while the day side shines.

@group(0) @binding(0) var<uniform> dkAtmosphere: DkAtmosphere;
@group(0) @binding(1) var<uniform> dkParams: DkSkyParams;
@group(0) @binding(2) var dkSkyViewLut: texture_2d<f32>;
@group(0) @binding(3) var dkLutSampler: sampler;
@group(0) @binding(4) var<storage, read_write> dkMeteringOut: DkMetering;
@group(0) @binding(5) var dkTransmittanceLut: texture_2d<f32>;
@group(0) @binding(6) var dkMultiScatteringLut: texture_2d<f32>;
// The Moon's sky-view table, read with DK_MOONLIGHT; the Sun's is bound in its place without.
@group(0) @binding(7) var dkMoonViewLut: texture_2d<f32>;
@group(0) @binding(8) var<storage, read_write> dkLightsOut: HzLights;
@group(0) @binding(9) var<uniform> dkCamera: HzCamera;

// What a sky pass that exposes itself reads: the whole sky's mean, which holds still as the camera turns, or, true,
// the view's reading it writes to the lights for a composed frame's exposure. One choice, here.
const DK_AUTO_EXPOSURE_BY_VIEW: bool = false;

// 128 threads, the most WebGPU's compatibility mode allows per workgroup.
const DK_METER_THREADS: u32 = 128u;
var<workgroup> dkMeterBrightest: array<vec2f, DK_METER_THREADS>;
// Samples each invocation of the summing workgroup takes from the sampling pass' buffer.
const DK_METER_SAMPLES_PER_THREAD: u32 = DK_METER_SAMPLES / DK_METER_THREADS;
// Below the darkest night sky, so a black direction counts as very dark rather than as minus infinity.
const DK_METER_FLOOR: f32 = 1e-10;
// How far below the brightest sample of a cap a sample counts at most, in stops: a camera's dynamic range.
const DK_METER_RANGE: f32 = 10.0;
// Samples per ray from space: the meter averages thousands of rays, so each can be coarse.
const DK_METER_RAY_SAMPLES: u32 = 16u;

// The luminance of the sky the Moon lights towards `direction`, above the horizon, from its own table: 0 without
// moonlight, and from above the atmosphere, where no table is built.
fn dkMeterMoonSky(a: DkAtmosphere, horizon: vec3f, direction: vec3f, inSpace: bool) -> f32 {
    if (!DK_MOONLIGHT || dkParams.moonlight <= 0.0 || inSpace) {
        return 0.0;
    }
    let moon = dkParams.moonDirection;
    var cosAzimuth = 1.0;
    if (length(direction.xy) > 1e-6 && length(moon.xy) > 1e-6) {
        cosAzimuth = clamp(dot(normalize(direction.xy), normalize(moon.xy)), -1.0, 1.0);
    }
    let size = vec2f(textureDimensions(dkMoonViewLut));
    var uv = dkSkyViewUvAt(horizon, direction.z, cosAzimuth, size);
    uv.y = min(uv.y, 0.5 - 0.5 / size.y);
    let rgb = dkToRgb(a, textureSampleLevel(dkMoonViewLut, dkLutSampler, uv, 0.0)) / dkParams.moonViewScale;
    return max(dot(rgb, vec3f(0.2126, 0.7152, 0.0722)), 0.0);
}

// The direction of the sample `j` of a cap at the cosine `mu`, in the observer's frame: on the golden spiral about the
// Sun's azimuth, as dkMeterLog2 places it.
fn dkMeterDirection(j: u32, mu: f32) -> vec3f {
    let sun = dkParams.sunDirection;
    let s = normalize(select(vec2f(1.0, 0.0), sun.xy, length(sun.xy) > 1e-6));
    let azimuth = dkGoldenAzimuth(j);
    let horizontal = sqrt(max(1.0 - mu * mu, 0.0));
    let c = cos(azimuth);
    let d = sin(azimuth);
    return vec3f(horizontal * (c * s.x - d * s.y), horizontal * (c * s.y + d * s.x), mu);
}

// log2 of the luminance seen from altitude h along mu and an azimuth from the sun, for the geometric mean. `below`
// keeps the lookup to the table's ground half, as the sky pass does, so the horizon's rows do not blend into each other.
fn dkMeterLog2(a: DkAtmosphere, h: f32, horizon: vec3f, mu: f32, azimuth: f32, size: vec2f, below: bool) -> f32 {
    var rgb: vec3f;
    if (h > a.Rt - a.Rg) {
        let sun = dkParams.sunDirection;
        let s = normalize(select(vec2f(1.0, 0.0), sun.xy, length(sun.xy) > 1e-6));
        let horizontal = sqrt(max(1.0 - mu * mu, 0.0));
        let c = cos(azimuth);
        let d = sin(azimuth);
        let direction = vec3f(horizontal * (c * s.x - d * s.y), horizontal * (c * s.y + d * s.x), mu);
        let ray = dkRaymarchFromSpace(
            a, dkTransmittanceLut, dkMultiScatteringLut, dkLutSampler, h, direction, sun, DK_METER_RAY_SAMPLES,
        );
        rgb = dkToRgb(a, ray.luminance);
    } else {
        var uv = dkSkyViewUvAt(horizon, mu, cos(azimuth), size);
        let half = 0.5 / size.y;
        uv.y = select(min(uv.y, 0.5 - half), max(uv.y, 0.5 + half), below);
        rgb = dkToRgb(a, textureSampleLevel(dkSkyViewLut, dkLutSampler, uv, 0.0)) / dkParams.skyViewScale;
    }
    return log2(max(dot(rgb, vec3f(0.2126, 0.7152, 0.0722)), DK_METER_FLOOR));
}

// Transmittance from a light towards `light`, the Sun or the Moon, to the observer: by the table inside the atmosphere,
// raymarched from above it, where the light may still graze the air or be hidden by the planet.
fn dkLightTransmittance(a: DkAtmosphere, h: f32, light: vec3f) -> vec4f {
    if (h > a.Rt - a.Rg) {
        let ray = dkRaymarchFromSpace(
            a, dkTransmittanceLut, dkMultiScatteringLut, dkLutSampler, h, light, light, DK_METER_RAY_SAMPLES,
        );
        return select(ray.transmittance, vec4f(0.0), ray.hitsGround);
    }
    return dkSampleTransmittanceToTop(a, dkTransmittanceLut, dkLutSampler, h, light.z);
}

// One direction per cap per invocation, on Fibonacci spirals over the caps above and below the horizon: even in solid
// angle, where the table's own spacing is not. DK_METER_SAMPLES / 128 workgroups.
@compute @workgroup_size(128)
fn dkMeterSample(@builtin(global_invocation_id) id: vec3u) {
    let j = id.x;
    if (j >= DK_METER_SAMPLES) {
        return;
    }
    let a = dkAtmosphere;
    let h = max(dkParams.observerAltitude, 0.0);
    let size = vec2f(textureDimensions(dkSkyViewLut));
    // A solar eclipse, for the rays marched from space.
    dkEclipse = DkEclipse(
        dkParams.eclipseOffset, dkParams.eclipseAlong, dkParams.sunDirection, dkParams.eclipseMoonRadius,
        dkParams.sunAngularRadius, 0.0,
    );
    // The visible horizon from h, from space as well: it splits the caps.
    let horizon = dkHorizonOf(a, h);
    let total = f32(DK_METER_SAMPLES);
    let k = f32(j) + 0.5;
    let azimuth = dkGoldenAzimuth(j);
    let above = dkMeterLog2(a, h, horizon, 1.0 - (1.0 - horizon.x) * k / total, azimuth, size, false);
    let below = dkMeterLog2(a, h, horizon, -1.0 + (1.0 + horizon.x) * k / total, azimuth, size, true);
    dkMeteringOut.samples[j] = vec2f(above, below);
}

// The reading from the samples, one workgroup: the brightest of each cap, then the geometric mean of the samples held
// within DK_METER_RANGE of it, and the brighter cap's; the view's reading under its weight; and the lights.
@compute @workgroup_size(128)
fn dkMeterSky(@builtin(local_invocation_index) index: u32) {
    let a = dkAtmosphere;
    let h = max(dkParams.observerAltitude, 0.0);
    let first = index * DK_METER_SAMPLES_PER_THREAD;
    let inSpace = h > a.Rt - a.Rg;
    let horizon = dkHorizonOf(a, h);
    let total = f32(DK_METER_SAMPLES);

    var brightest = vec2f(log2(DK_METER_FLOOR));
    // The view's weighted sum of log2 luminance, and of the weights.
    var weighted = vec2f(0.0);
    for (var i = 0u; i < DK_METER_SAMPLES_PER_THREAD; i = i + 1u) {
        let j = first + i;
        let sample = dkMeteringOut.samples[j];
        brightest = max(brightest, sample);
        let k = f32(j) + 0.5;
        let above = dkMeterDirection(j, 1.0 - (1.0 - horizon.x) * k / total);
        let w = exp(dkParams.meterKappa * (dot(dkParams.meterForward, above) - 1.0));
        // The view reads the sky as it shows: the Sun's, sampled, and the Moon's beside it.
        let moonlit = dkMeterMoonSky(a, horizon, above, inSpace);
        weighted += vec2f(w * select(sample.x, log2(exp2(sample.x) + moonlit), moonlit > 0.0), w);
        if (inSpace) {
            let below = dkMeterDirection(j, -1.0 + (1.0 + horizon.x) * k / total);
            let v = exp(dkParams.meterKappa * (dot(dkParams.meterForward, below) - 1.0));
            weighted += vec2f(v * sample.y, v);
        }
    }

    // The brightest of each cap over the workgroup, by halving.
    dkMeterBrightest[index] = brightest;
    workgroupBarrier();
    for (var stride = DK_METER_THREADS / 2u; stride > 0u; stride = stride / 2u) {
        if (index < stride) {
            dkMeterBrightest[index] = max(dkMeterBrightest[index], dkMeterBrightest[index + stride]);
        }
        workgroupBarrier();
    }
    let lowest = dkMeterBrightest[0] - DK_METER_RANGE;

    var sum = vec2f(0.0);
    for (var i = 0u; i < DK_METER_SAMPLES_PER_THREAD; i = i + 1u) {
        sum = sum + max(dkMeteringOut.samples[first + i], lowest);
    }
    let sums = dkWorkgroupSum(vec4f(sum, weighted), index);
    if (index == 0u) {
        let log2Luminance = max(sums.x, sums.y) / f32(DK_METER_SAMPLES);
        dkMeteringOut.log2Luminance = log2Luminance;
        // The Sun's light at the observer, by the share of its disc the Moon leaves uncovered there.
        dkEclipse = DkEclipse(
            dkParams.eclipseOffset, dkParams.eclipseAlong, dkParams.sunDirection, dkParams.eclipseMoonRadius,
            dkParams.sunAngularRadius, 0.0,
        );
        let uncovered = dkEclipseShares(vec3f(0.0)).x;
        let sun = dkToRgb(a, a.solarIlluminance * dkLightTransmittance(a, h, dkParams.sunDirection) * uncovered);
        let moonlit = a.solarIlluminance * dkParams.moonlight * dkLightTransmittance(a, h, dkParams.moonDirection);
        let moon = select(vec3f(0.0), dkToRgb(a, moonlit), dkParams.moonlight > 0.0);
        dkMeteringOut.horizon = vec4f(horizon, 0.0);

        // The view's reading: the sky under the weight, and the veils of the Sun and the Moon in the eye.
        let luma = vec3f(0.2126, 0.7152, 0.0722);
        let seen = select(exp2(log2Luminance), exp2(sums.z / sums.w), sums.w > 0.0);
        let veiled = dkParams.sunVeilMean * max(dot(sun, luma), 0.0) + dkParams.moonVeilMean * max(dot(moon, luma), 0.0);
        let meteredEV100 = log2(max(seen + veiled, DK_METER_FLOOR)) + 3.0;
        var exposure = dkCamera.exposure;
        if (DK_AUTO_EXPOSURE) {
            let range = dkParams.autoExposureRange;
            let read = select(log2Luminance + 3.0, meteredEV100, DK_AUTO_EXPOSURE_BY_VIEW);
            exposure = 1.0 / (1.2 * exp2(clamp(read - dkParams.exposureCompensation, range.x, range.y)));
        }
        dkLightsOut.sunIlluminance = sun;
        dkLightsOut.meteredLuminance = exp2(log2Luminance);
        dkLightsOut.sunDirection = dkParams.apparentSunDirection;
        dkLightsOut.meteredEV100 = meteredEV100;
        dkLightsOut.moonIlluminance = moon;
        dkLightsOut.exposure = exposure;
        dkLightsOut.moonDirection = dkParams.apparentMoonDirection;
        dkLightsOut.environmentScale = dkParams.skyViewScale;
        // Above the air nothing gathers the sky's light on the ground, and no sky lies above the observer.
        dkLightsOut.skyIrradiance = select(dkToRgb(a, dkMeteringOut.groundLight), vec3f(0.0), inSpace);
        dkLightsOut.reserved = 0.0;
    }
}
