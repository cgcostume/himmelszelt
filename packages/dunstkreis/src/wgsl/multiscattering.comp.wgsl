// Hillaire's multiple-scattering LUT precompute. Requires `atmosphere.wgsl`, `common.wgsl`, `lut.wgsl`,
// `sampling.wgsl`, `quality.wgsl` and `workgroupSum(64, ...)` from `reduce.ts`, first. A pass, so it declares its
// bindings.
//
// This is what replaces Bruneton's 4D inscatter table and its ping-pong over scattering orders. The trick is
// to assume multiply scattered light is isotropic, which makes each order a fixed fraction of the one before
// it, so the whole infinite series collapses into a geometric sum: L2 / (1 - f). A 64x64 texture then holds
// every order at once, and there is nothing to iterate.

@group(0) @binding(0) var<uniform> dkAtmosphere: DkAtmosphere;
@group(0) @binding(1) var dkTransmittanceLut: texture_2d<f32>;
@group(0) @binding(2) var dkLutSampler: sampler;
@group(0) @binding(3) var dkMultiScatteringOut: texture_storage_2d<rgba16float, write>;

// The sphere's directions: DK_MS_AZIMUTHS around each of DK_MS_RINGS rings. Hillaire spreads 8 by 8 evenly, which
// leaves no direction within 7° of the horizon, where all of deep twilight's second order comes from: the zenith 1.4
// stops dark with the Sun 9° down. Rings crowded towards the horizon put the nearest at 0.2°, within 0.03 stops of
// sixteen thousand directions down to a Sun 14° below, for twice Hillaire's cost; 24 by 24 even ones cost six times.
const DK_MS_AZIMUTHS: u32 = 8u;
const DK_MS_RINGS: u32 = 16u;

struct DkMultiScatterSample {
    // Second-order scattered light: what arrives after exactly one further bounce.
    luminance: vec4f,
    // The fraction of light a bounce hands on to the next order, the ratio of the geometric series.
    transfer: vec4f,
}

// Raymarches one direction, accumulating both terms. Isotropic throughout: no phase function appears, which
// is precisely the assumption that makes the series summable.
fn dkIntegrateMultiScattering(a: DkAtmosphere, h: f32, direction: vec3f, sunDirection: vec3f)
    -> DkMultiScatterSample {
    let isotropicPhase = 1.0 / (4.0 * DK_PI);
    let up = vec3f(0.0, 0.0, 1.0);
    let horizontal = dkPathHorizontal(up, direction);
    let hitsGround = dkIntersectsGround(a, h, direction.z);

    var result: DkMultiScatterSample;
    result.luminance = vec4f(0.0);
    result.transfer = vec4f(0.0);

    var path = dkPathStart(direction.z);
    let total = dkPathRemainingStart(a, h, path, hitsGround);
    var throughput = vec4f(1.0);
    for (var i = 0u; i < DK_SAMPLES_MULTI_SCATTERING; i = i + 1u) {
        var remaining = total * f32(DK_SAMPLES_MULTI_SCATTERING - i) / f32(DK_SAMPLES_MULTI_SCATTERING);
        if (DK_REFRACTION) {
            remaining = dkPathRemaining(a, h, path, hitsGround);
        }
        let ds = remaining / f32(DK_SAMPLES_MULTI_SCATTERING - i);
        let step = dkPathAdvance(a, h, path, ds);
        path = step.next;

        let altitude = step.altitude;
        let pointUp = dkPathToWorld(dkPathUp(a, h, step.middle.position), up, horizontal);
        let muS = clamp(dot(pointUp, sunDirection), -1.0, 1.0);

        let scattering = a.betaR * dkDensityRayleigh(a, altitude) + a.betaMSca * dkDensityMie(a, altitude);
        let extinction = max(dkExtinction(a, altitude), vec4f(1e-9));
        let stepTransmittance = exp(-extinction * ds);

        // Zero where the planet shadows the sample, which the table knows.
        let sunTransmittance = dkSampleTransmittanceToTop(a, dkTransmittanceLut, dkLutSampler, altitude, muS);

        // Integrated across the step analytically rather than as a point sample, so few samples suffice. The
        // sunlight scatters towards the ray with the isotropic phase; the transfer term is light scattered
        // from unit incoming radiance over the whole sphere, whose phase integrates to 1 (Hillaire eq. 7).
        let inScatter = sunTransmittance * scattering * isotropicPhase;
        result.luminance = result.luminance + throughput * (inScatter - inScatter * stepTransmittance) / extinction;
        result.transfer = result.transfer + throughput * (scattering - scattering * stepTransmittance) / extinction;

        throughput = throughput * stepTransmittance;
    }

    // Light that reached the ground bounces back up, diffusely and with the ground's albedo.
    if (hitsGround) {
        let groundUp = dkPathToWorld(dkPathUp(a, h, path.position), up, horizontal);
        let muSGround = clamp(dot(groundUp, sunDirection), -1.0, 1.0);
        if (muSGround > 0.0) {
            let toSun = dkSampleTransmittanceToTop(a, dkTransmittanceLut, dkLutSampler, 0.0, muSGround);
            result.luminance = result.luminance
                + throughput * toSun * muSGround * a.groundAlbedo / DK_PI;
        }
    }

    return result;
}

// One workgroup per texel, as in Hillaire's own: its 64 invocations trace two directions each, and the sums over them
// are shared. Rather than one invocation tracing all 128, which leaves the GPU nearly idle on a table this small.
@compute @workgroup_size(64)
fn dkPrecomputeMultiScattering(
    @builtin(workgroup_id) texel: vec3u,
    @builtin(local_invocation_index) index: u32,
) {
    let a = dkAtmosphere;
    let size = vec2f(textureDimensions(dkMultiScatteringOut));
    let uv = (vec2f(texel.xy) + 0.5) / size;
    let altitudeMuS = dkMultiScatteringAltitudeMuS(a, uv, size);
    let h = altitudeMuS.x;
    let muS = altitudeMuS.y;
    let sunDirection = vec3f(sqrt(max(1.0 - muS * muS, 0.0)), 0.0, muS);

    // Azimuth linear; the rings evenly spaced in u, whose square, kept signed, is the cosine of the polar angle: dense
    // at the horizon, each weighted by the band of the sphere it stands for, 2 |u| du, so the sum stays a fair average.
    var luminance = vec4f(0.0);
    var transfer = vec4f(0.0);
    for (var n = index; n < DK_MS_AZIMUTHS * DK_MS_RINGS; n = n + 64u) {
        let azimuth = 2.0 * DK_PI * (f32(n % DK_MS_AZIMUTHS) + 0.5) / f32(DK_MS_AZIMUTHS);
        let u = 1.0 - 2.0 * (f32(n / DK_MS_AZIMUTHS) + 0.5) / f32(DK_MS_RINGS);
        let cosPolar = u * abs(u);
        let sinPolar = sqrt(max(1.0 - cosPolar * cosPolar, 0.0));
        let direction = vec3f(sinPolar * cos(azimuth), sinPolar * sin(azimuth), cosPolar);
        let sample = dkIntegrateMultiScattering(a, h, direction, sunDirection);
        luminance = luminance + 2.0 * abs(u) * sample.luminance;
        transfer = transfer + 2.0 * abs(u) * sample.transfer;
    }

    // Both are integrals over the sphere with the isotropic phase, 4 pi / N per direction times 1 / (4 pi): averages
    // over the directions, weighted as above (Hillaire eqs. 5 and 7).
    luminance = dkWorkgroupSum(luminance, index) / f32(DK_MS_AZIMUTHS * DK_MS_RINGS);
    transfer = dkWorkgroupSum(transfer, index) / f32(DK_MS_AZIMUTHS * DK_MS_RINGS);

    // The geometric series over all remaining orders. Clamped below 1 because a transfer of 1 would mean a
    // perfectly conserving atmosphere and an infinite sum.
    let series = 1.0 / (1.0 - min(transfer, vec4f(0.999)));
    if (index == 0u) {
        textureStore(dkMultiScatteringOut, vec2i(texel.xy), dkMultiScatteringEncode(luminance * series));
    }
}
