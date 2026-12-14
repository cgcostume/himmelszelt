// What the passes share along a pixel's ray: its direction, layers of cloud to composite front to back, the air in
// front of a point, the ground beneath it and its shade. Requires `params.wgsl`, `airshade.wgsl`, and dunstkreis'
// `camera.wgsl` and `aerial.wgsl`, and of the pass `gwParams`, `gwAerialLuminance`, `gwAerialTransmittance`,
// `gwClampSampler`, `gwVolumeSampler`, `gwLight` and `gwDeck`.

// The ray through a point of the target, in pixels from its top left corner, on dunstkreis' camera.
fn gwPixelRay(position: vec2f, size: vec2u) -> vec3f {
    let uv = position / vec2f(size);
    let ndc = vec2f(uv.x * 2.0 - 1.0, 1.0 - uv.y * 2.0);
    return hzProjectRay(gwParams.inverseViewProjection, ndc, clamp(gwParams.projectionDistance, 0.0, 1.0));
}

// The sun's elevation above the local horizon where `up` points up, in radians.
fn gwElevation(sun: vec3f, up: vec3f) -> f32 {
    return asin(clamp(dot(sun, up), -1.0, 1.0));
}

// Light scattered along a ray and what passes through: premultiplied, to composite front to back.
struct GwLayer {
    luminance: vec3f,
    transmittance: f32,
}

fn gwOver(front: GwLayer, behind: GwLayer) -> GwLayer {
    return GwLayer(front.luminance + front.transmittance * behind.luminance, front.transmittance * behind.transmittance);
}

// The air between the observer and a point: what passes of the point's light, per channel, and what light the air
// adds in front of it, in cd/m².
struct GwAir {
    transmittance: vec3f,
    luminance: vec3f,
}

// The air in front of a point `distance` km along the ray through `uv`, in [0, 1] from the target's top left. From
// dunstkreis' aerial perspective volume where one is bound, by its own lookup; else the point fades into `sky` by
// `fade`, 1/e of its light left there.
fn gwAirAt(uv: vec2f, distance: f32, sky: vec3f) -> GwAir {
    if (gwParams.cloudscape.aerial > 0.0) {
        let air = dkAerialPerspective(gwAerialLuminance, gwAerialTransmittance, gwClampSampler, uv, distance);
        return GwAir(air.transmittance, air.luminance);
    }
    let f = exp(-distance / max(gwParams.fade, 1e-3));
    return GwAir(vec3f(f), sky * (1.0 - f));
}

// The air in front of a point `distance` km along the ray through `uv`, with the clouds' shade on it: the share of its
// light the shade takes, as the air shade pass wrote the ray's `shade` (see airshade.wgsl), goes.
fn gwAirShaded(uv: vec2f, distance: f32, sky: vec3f, shade: vec4f) -> GwAir {
    let air = gwAirAt(uv, distance, sky);
    return GwAir(air.transmittance, air.luminance * (1.0 - gwAirShadeAt(shade, distance, gwParams.fade)));
}

// Seen through `air`: the layer's own light dimmed by it, and the air's added where the layer covers what lies behind,
// which brings the air's own light along with it.
fn gwFaded(layer: GwLayer, air: GwAir) -> GwLayer {
    return GwLayer(layer.luminance * air.transmittance + air.luminance * (1.0 - layer.transmittance), layer.transmittance);
}

// The air's light along the ray `v` from `o`, what far clouds fade into without an aerial perspective volume: the sky
// behind the pixel where there is one, held below a few times the horizon's so the sun's disc and its glare do not
// shine through a distant cloud; the horizon's else. Towards the horizon it turns into the horizon's, and stays that
// for a ray into the ground, whose pixel holds the ground and not the air in front of it: else the horizon's line
// shows through every far cloud that crosses it.
fn gwAirLight(o: vec3f, v: vec3f, behind: vec3f, hasBehind: bool) -> vec3f {
    let horizon = gwParams.horizonLuminance;
    if (!hasBehind) {
        return horizon;
    }
    let weights = vec3f(0.2126, 0.7152, 0.0722);
    let cap = max(4.0 * dot(horizon, weights), 1e-3);
    let capped = behind * min(1.0, cap / max(dot(behind, weights), 1e-6));
    // The sine of the ray's height over the horizon as the observer sees it, dipped by their own height: 3° to the sky's.
    let up = o / length(o);
    let dip = sqrt(max(1.0 - pow(gwParams.planetRadius / length(o), 2.0), 0.0));
    return mix(horizon, capped, smoothstep(0.0, 0.05, dot(v, up) + dip));
}

// Where a point stands over the ground, east and north in km along the planet's surface from below the observer,
// not across the tangent plane: the maps bend around the planet with the shells, and never fold back from orbit.
fn gwGround(p: vec3f) -> vec2f {
    let across = length(p.xy);
    return p.xy / max(across, 1e-6) * (gwParams.planetRadius * atan2(across, p.z));
}

// What is left of the cloudscape over the point `ground`, km from the observer, towards the clearing's edge.
fn gwClearingOver(ground: vec2f) -> f32 {
    let clearing = gwParams.cloudscape.clearing;
    if (clearing <= 0.0) {
        return 1.0;
    }
    let start = min(gwParams.cloudscape.clearingFrom, 0.99 * clearing);
    return 1.0 - smoothstep(start, clearing, length(ground - gwParams.clearingCenter));
}

// A point in the cloudscape: over which point of the ground, east and north of the observer along the surface, and
// how high above the base, each in km. Taken once per point, as the arc tangent it costs is read many times.
struct GwPoint {
    ground: vec2f,
    height: f32,
}

fn gwPointAt(p: vec3f) -> GwPoint {
    return GwPoint(gwGround(p), length(p) - gwParams.planetRadius - gwParams.cloudscape.base);
}

// A point in the cloudscape's unit cube: east and north wrapped by the extent, the height over the slab's.
fn gwVolumeCoordinate(x: GwPoint) -> vec3f {
    let volume = gwParams.cloudscape;
    return vec3f(fract((x.ground - volume.drift) / volume.extent), x.height / volume.height);
}

// The same point in the volume's second reading, of a pass that reads it twice: `GW_SECOND_SCALE` times larger in
// every length, so its slab reaches as much higher, and shifted.
fn gwSecondCoordinate(x: GwPoint) -> vec3f {
    let volume = gwParams.cloudscape;
    let tile = volume.extent * GW_SECOND_SCALE;
    return vec3f(fract((x.ground - volume.drift) / tile + GW_SECOND_SHIFT), x.height / (volume.height * GW_SECOND_SCALE));
}

// The sun's share of the light on the ground where `up` points up, by illuminance; the rest is the sky's.
fn gwSunShare(up: vec3f, sun: vec3f) -> f32 {
    return gwSunShareOf(dot(sun, up), gwParams.sunIlluminance, gwParams.skyIrradiance);
}

// The same per color.
fn gwSunShareColor(up: vec3f, sun: vec3f) -> vec3f {
    return gwSunShareRgb(dot(sun, up), gwParams.sunIlluminance, gwParams.skyIrradiance);
}

// How much of its light the ground keeps under the cloudscape on average, the sun's and the sky's, 1 without one.
fn gwGroundShade(sun: vec3f) -> f32 {
    if (gwParams.cloudscape.enabled == 0u) {
        return 1.0;
    }
    let share = gwSunShare(vec3f(0.0, 0.0, 1.0), sun);
    return share * gwDeck[0] + (1.0 - share) * gwDeck[1];
}

// The light grid's sum towards the sun from the point `x` of the slab, of both readings: none outside the slab.
fn gwLightSummed(x: GwPoint, slices: vec4f) -> f32 {
    let q = gwVolumeCoordinate(x);
    var summed = 0.0;
    if (q.z >= 0.0 && q.z <= 1.0) {
        summed = dot(textureSampleLevel(gwLight, gwVolumeSampler, q, 0.0), slices);
    }
    if (GW_READINGS > 1u) {
        let q2 = gwSecondCoordinate(x);
        if (q2.z >= 0.0 && q2.z <= 1.0) {
            summed = summed + GW_SECOND_SCALE * dot(textureSampleLevel(gwLight, gwVolumeSampler, q2, 0.0), slices);
        }
    }
    return summed;
}

// What the cloudscape lets through of the sun's light to `p`, 1 without one: the sum towards the sun from the light grid
// where the sun's way enters the slab, or at `p` within it, less what the clearing has thinned away there. None above
// the slab, and none where the planet stands in the way, whose shadow is the sunlight's own. The grid holds the tile's
// clouds all around, the clearing only those within it: the sum from where the sun's way leaves the clearing, read
// there, is of clouds that are not there, and goes. Else a low sun lays the shadows of the clouds the clearing took
// through the air and over the ground of a small clearing.
fn gwCloudscapeThrough(p: vec3f, sun: vec3f) -> f32 {
    let volume = gwParams.cloudscape;
    let altitude = length(p) - gwParams.planetRadius;
    if (volume.enabled == 0u || altitude > volume.base + volume.height) {
        return 1.0;
    }
    var b = p;
    if (altitude < volume.base) {
        let earth = gwSphere(p, sun, gwParams.planetRadius);
        if (dot(sun, p) < 0.0 && earth.hits && earth.near > 0.0) {
            return 1.0;
        }
        b = p + sun * gwSphere(p, sun, gwParams.planetRadius + volume.base).far;
    }
    let x = gwPointAt(b);
    let q = gwVolumeCoordinate(x);
    let slices = gwLightSlices(volume.lightElevations, gwElevation(sun, b / length(b)));
    var summed = dot(textureSampleLevel(gwLight, gwVolumeSampler, vec3f(q.xy, max(q.z, 0.0)), 0.0), slices);
    if (GW_READINGS > 1u) {
        let q2 = gwSecondCoordinate(x);
        summed = summed + GW_SECOND_SCALE * dot(textureSampleLevel(gwLight, gwVolumeSampler, vec3f(q2.xy, max(q2.z, 0.0)), 0.0), slices);
    }
    if (volume.clearing > 0.0) {
        let up = b / length(b);
        let rise = dot(sun, up);
        let heading = normalize(sun.xy + vec2f(0.0, 1e-6));
        // The rim where the clearing has left half of the clouds.
        let rimAt = 0.5 * (min(volume.clearingFrom, 0.99 * volume.clearing) + volume.clearing);
        let off = x.ground - gwParams.clearingCenter;
        let along = dot(off, heading);
        let reach = along * along + rimAt * rimAt - dot(off, off);
        if (reach > 0.0 && sqrt(reach) > along) {
            let rim = b + sun * ((sqrt(reach) - along) / sqrt(max(1.0 - rise * rise, 1e-6)));
            summed = max(summed - gwLightSummed(gwPointAt(rim), slices), 0.0);
        }
    }
    return gwDiffused(volume.extinction * summed * gwClearingOver(x.ground), volume.forwardG);
}

// What the cloudscape lets through to the ground at `g`, x of the sun's light, y of the sky's: the sun's through the
// clouds towards it, gwCloudscapeThrough, the sky's as on average, and all of it where the clearing has left no clouds
// above: else the deck's average shade reaches on to the horizon, and from high up its edge at the terminator, where the
// sun's share drops, shows as a sharp line across the ground.
fn gwGroundShadow(g: vec3f, sun: vec3f) -> vec2f {
    let volume = gwParams.cloudscape;
    if (volume.enabled == 0u) {
        return vec2f(1.0);
    }
    var through = 1.0;
    if (dot(sun, normalize(g)) > 0.0) {
        through = gwCloudscapeThrough(g, sun);
    }
    return mix(vec2f(1.0), vec2f(through, gwDeck[1]), gwClearingOver(gwGround(g)));
}
