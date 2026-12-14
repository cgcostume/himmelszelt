// The air in the clouds' shade along every pixel's ray, at a size of its own, as airshade.wgsl lays it out: how much of
// the air's light lies in the shade of the cloudscape, the deep layer and the high sheet, asked at points along the ray
// where the air's light comes from, jittered from ray to ray and averaged over their neighbors (gwAirShadeSmooth). Each
// source says itself what it lets through of the sun's light to a point, or a volume over the ground around the
// observer holds that for all of them, built when the sun or the clouds changed (gwShadeVolume), and a point reads it.
// Requires `params.wgsl`, `camera.wgsl`, `aerial.wgsl`, `airshade.wgsl`, `ray.wgsl`, `layerread.wgsl` and `sunmap.wgsl`.

// What the shade is asked by. Lengths in km.
struct GwShade {
    // How far the volume and the high sheet's map reach over the ground each way from the observer, and the altitude
    // of the volume's top slice: above it nothing shades.
    reach: f32,
    top: f32,
    // The high sheet's altitude, 0 for none, and its forward lobe, for what it lets through.
    highAltitude: f32,
    highForwardG: f32,
}

@group(0) @binding(0) var<uniform> gwParams: GwParams;
@group(0) @binding(1) var gwLight: texture_3d<f32>;
@group(0) @binding(2) var gwVolumeSampler: sampler;
@group(0) @binding(3) var<storage, read> gwDeck: array<f32>;
@group(0) @binding(4) var gwAerialLuminance: texture_3d<f32>;
@group(0) @binding(5) var gwAerialTransmittance: texture_3d<f32>;
@group(0) @binding(6) var gwClampSampler: sampler;
@group(0) @binding(7) var<uniform> gwLayered: GwLayered;
@group(0) @binding(8) var gwLayerMaps: texture_2d_array<f32>;
@group(0) @binding(9) var gwLayerSampler: sampler;
// The high sheet's optical depth straight through over the ground, `gwHighShade` of highsheet.comp.wgsl.
@group(0) @binding(10) var gwHighShade: texture_2d<f32>;
@group(0) @binding(11) var<uniform> gwShade: GwShade;
// The volume, four slices of altitude to a layer: what passes of the sun's light, from the ground up to `top`.
@group(0) @binding(12) var gwShadeVolume: texture_2d_array<f32>;
@group(0) @binding(13) var gwBlueNoise: texture_2d<f32>;
// The march's own output, which gwAirShadeSmooth averages.
@group(0) @binding(14) var gwAirShadeRaw: texture_2d<f32>;
// The deep layer's sun map, which `sunmap.wgsl` reads.
@group(0) @binding(15) var gwSunBounds: texture_2d<f32>;
@group(0) @binding(16) var gwSunSlices: texture_2d_array<f32>;
@group(0) @binding(17) var gwSunSampler: sampler;
@group(1) @binding(0) var gwAirShadeOutput: texture_storage_2d<rgba16float, write>;
@group(1) @binding(1) var gwShadeVolumeOutput: texture_storage_2d_array<rgba16float, write>;

// Points along a ray, a multiple of 4, and whether they read the volume, not the sources.
override GW_SHADE_STEPS: u32 = 12u;
override GW_SHADE_VOLUME: bool = false;
// The scale height of the air whose light is shaded, in km: more of it near the ground.
const GW_SHADE_AIR_HEIGHT: f32 = 8.0;
// How much of the sky's light a deep layer overhead takes with the sun's, as on the cloudscape's clouds.
const GW_SHADE_DEEP_SKY: f32 = 0.9;

// What reaches `p` of the sky's light, which the air scatters our way with the sun's: a deck overhead dims it, the
// cloudscape's below its top as on the ground, the deep layer by its column. A tower or a sheet leaves most of the sky.
fn gwSkyThrough(p: vec3f) -> f32 {
    let altitude = length(p) - gwParams.planetRadius;
    var kept = 1.0;
    let volume = gwParams.cloudscape;
    if (volume.enabled != 0u) {
        let under = 1.0 - smoothstep(volume.base, volume.base + volume.height, altitude);
        kept = mix(1.0, gwDeck[1], gwClearingOver(gwGround(p)) * under);
    }
    if (gwLayered.layer[GW_LAYER_DEEP].enabled != 0u) {
        let tau = gwLayerOver(GW_LAYER_DEEP, p, normalize(p));
        kept = kept * mix(1.0, gwDiffused(tau, GW_LAYER_FORWARD), GW_SHADE_DEEP_SKY);
    }
    return kept;
}

// What the high sheet lets through of the sun's light to `p`: read where the sun's way crosses it, as its own shadow
// on the ground is, through as much more of it as the sun is low.
fn gwHighThrough(p: vec3f, sun: vec3f) -> f32 {
    let r = gwParams.planetRadius + gwShade.highAltitude;
    let radius = length(p);
    let rise = dot(sun, p) / radius;
    if (gwShade.highAltitude <= 0.0 || radius >= r || rise <= 0.0) {
        return 1.0;
    }
    let up = normalize(p + sun * gwSphere(p, sun, r).far);
    let across = length(up.xy);
    let over = up.xy * select(1.0, atan2(across, up.z) / max(across, 1e-12), across > 1e-6) * r;
    let tau = textureSampleLevel(gwHighShade, gwClampSampler, gwShadeUv(over, gwShade.reach), 0.0).r;
    return mix(1.0, gwDiffused(tau / max(rise, 0.05), gwShade.highForwardG), smoothstep(0.0, 0.12, rise));
}

// What the clouds of every source let through of the sun's light to `p`, as each has it: the deep layer by its sun map.
fn gwSourcesThrough(f: GwSunFrame, p: vec3f) -> f32 {
    return gwCloudscapeThrough(p, f.sun) * gwLayersThrough(f, p) * gwHighThrough(p, f.sun);
}

// The volume's slices: how many, and the altitude of slice `k`.
fn gwShadeSlices() -> u32 {
    return 4u * textureNumLayers(gwShadeVolume);
}

// The point at the altitude `altitude` over the ground point `g`, km east and north of the observer along the surface.
fn gwShadeOver(g: vec2f, altitude: f32) -> vec3f {
    let across = length(g);
    let angle = across / gwParams.planetRadius;
    let towards = vec3f(g / max(across, 1e-6) * sin(angle), cos(angle));
    return towards * (gwParams.planetRadius + altitude);
}

// What the volume holds of the sun's light at `p`: all of it above its top and beyond its reach.
fn gwShadeVolumeAt(p: vec3f) -> f32 {
    let altitude = length(p) - gwParams.planetRadius;
    let g = gwGround(p);
    if (altitude >= gwShade.top || max(abs(g.x), abs(g.y)) >= gwShade.reach) {
        return 1.0;
    }
    let uv = gwShadeUv(g, gwShade.reach);
    let s = clamp(altitude / gwShade.top, 0.0, 1.0) * f32(gwShadeSlices() - 1u);
    let k = min(u32(s), gwShadeSlices() - 2u);
    let a = textureSampleLevel(gwShadeVolume, gwClampSampler, uv, i32(k / 4u), 0.0)[k % 4u];
    let b = textureSampleLevel(gwShadeVolume, gwClampSampler, uv, i32((k + 1u) / 4u), 0.0)[(k + 1u) % 4u];
    return mix(a, b, s - f32(k));
}

// The volume: one texel of four slices, what passes of the sun's light at each, from every source.
@compute @workgroup_size(8, 8, 1)
fn gwShadeVolumeBuild(@builtin(global_invocation_id) id: vec3u) {
    let size = textureDimensions(gwShadeVolumeOutput);
    let layers = textureNumLayers(gwShadeVolumeOutput);
    if (id.x >= size.x || id.y >= size.y || id.z >= layers) {
        return;
    }
    let g = gwShadeGround((vec2f(id.xy) + 0.5) / vec2f(size), gwShade.reach);
    let frame = gwSunFrame();
    let last = f32(4u * layers - 1u);
    var through = vec4f(1.0);
    for (var c = 0u; c < 4u; c = c + 1u) {
        through[c] = gwSourcesThrough(frame, gwShadeOver(g, gwShade.top * f32(4u * id.z + c) / last));
    }
    textureStore(gwShadeVolumeOutput, vec2i(id.xy), i32(id.z), through);
}

// The air along a pixel's ray: the mean share of its light the shade takes in front of airshade.wgsl's four points.
@compute @workgroup_size(8, 8, 1)
fn gwAirShadeMarch(@builtin(global_invocation_id) id: vec3u) {
    let size = textureDimensions(gwAirShadeOutput);
    if (id.x >= size.x || id.y >= size.y) {
        return;
    }
    let v = gwPixelRay(vec2f(id.xy) + 0.5, size);
    let o = vec3f(0.0, 0.0, gwParams.planetRadius + gwParams.observerAltitude);
    let frame = gwSunFrame();
    let fade = max(gwParams.fade, 1e-3);
    // Jittered by blue noise from ray to ray, which gwAirShadeSmooth averages away: a fixed pattern draws a shaft
    // as steps.
    let within = (textureLoad(gwBlueNoise, vec2i(id.xy % textureDimensions(gwBlueNoise)), 0).r * 255.0 + 0.5) / 256.0;
    let quarter = GW_SHADE_STEPS / 4u;
    // A ray into the ground asks the points beyond it at its end: else one that ends before its first has none.
    let ground = gwGroundAlong(o, v, gwParams.planetRadius, gwParams.horizon);
    let end = select(1e9, ground, ground > 0.0);
    var shaded = vec2f(0.0);
    var out = vec4f(0.0);
    for (var i = 0u; i < GW_SHADE_STEPS; i = i + 1u) {
        // Even in the square root of the air's light, as the four points are, each weighed by the light it stands for.
        let r = (f32(i) + within) / f32(GW_SHADE_STEPS);
        let p = o + v * min(gwAirAtQuantile(r * r, fade), end);
        let altitude = max(length(p) - gwParams.planetRadius, 0.0);
        var through = 1.0;
        if (GW_SHADE_VOLUME) {
            through = gwShadeVolumeAt(p);
        } else {
            through = gwSourcesThrough(frame, p);
        }
        let lost = GW_AIR_SUN_SHARE * (1.0 - through) + (1.0 - GW_AIR_SUN_SHARE) * (1.0 - gwSkyThrough(p));
        shaded = shaded + r * exp(-altitude / GW_SHADE_AIR_HEIGHT) * vec2f(lost, 1.0);
        if ((i + 1u) % quarter == 0u) {
            out[(i + 1u) / quarter - 1u] = shaded.x / max(shaded.y, 1e-6);
        }
    }
    textureStore(gwAirShadeOutput, vec2i(id.xy), out);
}

// The march's shade averaged over 5 by 5 rays, the blue noise's jitter with it.
@compute @workgroup_size(8, 8, 1)
fn gwAirShadeSmooth(@builtin(global_invocation_id) id: vec3u) {
    let size = textureDimensions(gwAirShadeOutput);
    if (id.x >= size.x || id.y >= size.y) {
        return;
    }
    var sum = vec4f(0.0);
    for (var y = -2; y <= 2; y = y + 1) {
        for (var x = -2; x <= 2; x = x + 1) {
            sum = sum + textureLoad(gwAirShadeRaw, clamp(vec2i(id.xy) + vec2i(x, y), vec2i(0), vec2i(size) - 1), 0);
        }
    }
    textureStore(gwAirShadeOutput, vec2i(id.xy), sum / 25.0);
}
