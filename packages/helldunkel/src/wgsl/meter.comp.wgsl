// A light meter: the texels of the source counted into a histogram of luminance, or with `HD_METER_CHANNELS` 5 of red,
// green, blue, luminance and the brightest channel, by the share of the source each covers, for `meter.ts` to read.
// Counts are integers, the only atomics there are. Luminance alone is counted per workgroup first, in its own memory,
// and merged once. A pass, so it declares its bindings. Requires `exposure.wgsl` and `meterresult.wgsl`, and goes with
// `meterSource(kind)`: the source's declaration and the entry point, by what the source is.

const HD_METER_BINS: u32 = 2048u;
const HD_METER_BINS_PER_STOP: f32 = 32.0;
const HD_METER_LOWEST_STOP: f32 = -32.0;
// The histograms counted: 1, luminance alone, or 5, red, green, blue, luminance and the brightest channel in that order.
override HD_METER_CHANNELS: u32 = 1u;

struct HdMeterParams {
    // Where the meter looks, full weight within `inner` and none past `outer`, as cosines.
    focus: vec3f,
    inner: f32,
    outer: f32,
    // What a share of 1 counts for, so that even all of the source in one bin stays within 32 bits.
    weight: f32,
    // The shares of the darkest and of the brightest to leave out, or `low` below 0 for a floor of `rangeStops` instead.
    low: f32,
    high: f32,
    rangeStops: f32,
    // Seconds since the last reading, 0 to take this one at once, and the time constants towards brighter and darker.
    seconds: f32,
    toBrighter: f32,
    toDarker: f32,
    // What the source holds cd/m² multiplied by, written here by the CPU or copied from a buffer on the GPU.
    exposure: f32,
    // One texel counted in so many along either axis, and 1 to lower a dim scene's EV100 by `hdLowLightCompensation`.
    stride: f32,
    lowLight: f32,
    // Moves the texel each cell counts, frame by frame.
    frame: u32,
    // How many cells each invocation counts along either axis.
    reach: u32,
}

@group(0) @binding(1) var<uniform> hdMeterParams: HdMeterParams;
@group(0) @binding(2) var<storage, read_write> hdMeterCounts: array<atomic<u32>>;
@group(0) @binding(4) var<storage, read_write> hdMeterResult: HdMeterResult;

var<workgroup> hdMeterLocal: array<atomic<u32>, HD_METER_BINS>;

fn hdMeterFinite(value: f32) -> bool {
    return (bitcast<u32>(value) & 0x7f800000u) != 0x7f800000u;
}

// The bin of a value, each centered on its stop: 0 holds whatever is too dark to tell from nothing.
fn hdMeterBin(value: f32) -> u32 {
    if (!(value > 0.0)) {
        return 0u;
    }
    let bin = round((log2(value) - HD_METER_LOWEST_STOP) * HD_METER_BINS_PER_STOP);
    return u32(clamp(bin, 0.0, f32(HD_METER_BINS - 1u)));
}

// The texel a cell of a thinned reading counts, anywhere in the cell and elsewhere each frame: a fixed grid would miss
// the same lamp every time, or fall in step with a regular image, and this way a small bright place still counts by
// the area it covers, on average over the cells and over the frames.
fn hdMeterTexel(cell: vec2u, layer: u32) -> vec2u {
    let stride = u32(hdMeterParams.stride);
    if (stride <= 1u) {
        return cell;
    }
    var hash = (cell.x * 1597334677u) ^ (cell.y * 3812015801u) ^ ((layer + hdMeterParams.frame * 6u) * 2246822519u);
    hash = (hash ^ (hash >> 16u)) * 2654435769u;
    hash = hash ^ (hash >> 15u);
    return cell * stride + vec2u(hash % stride, (hash >> 16u) % stride);
}

fn hdMeterFocus(direction: vec3f) -> f32 {
    // No focus: its cosines are out of reach.
    if (hdMeterParams.inner > 1.0) {
        return 1.0;
    }
    return smoothstep(hdMeterParams.outer, hdMeterParams.inner, dot(direction, hdMeterParams.focus));
}

fn hdMeterCount(color: vec3f, weight: f32) {
    let luminance = dot(color, vec3f(0.2126, 0.7152, 0.0722));
    // A half float overflows to infinity, a Sun's disc in cd/m² for one: such a place tells nothing, and is left out.
    if (!hdMeterFinite(luminance)) {
        return;
    }
    let count = u32(weight * hdMeterParams.weight + 0.5);
    if (count == 0u) {
        return;
    }
    if (HD_METER_CHANNELS == 1u) {
        atomicAdd(&hdMeterLocal[hdMeterBin(luminance)], count);
        return;
    }
    let channels = array<f32, 5>(color.r, color.g, color.b, luminance, max(color.r, max(color.g, color.b)));
    for (var channel = 0u; channel < 5u; channel = channel + 1u) {
        atomicAdd(&hdMeterCounts[channel * HD_METER_BINS + hdMeterBin(channels[channel])], count);
    }
}

// Before and after a workgroup counts: its own histogram cleared, then added to the whole one, its empty bins skipped.
fn hdMeterBegin(index: u32) {
    if (HD_METER_CHANNELS == 1u) {
        for (var bin = index; bin < HD_METER_BINS; bin = bin + 256u) {
            atomicStore(&hdMeterLocal[bin], 0u);
        }
    }
    workgroupBarrier();
}

fn hdMeterEnd(index: u32) {
    workgroupBarrier();
    if (HD_METER_CHANNELS == 1u) {
        for (var bin = index; bin < HD_METER_BINS; bin = bin + 256u) {
            let count = atomicLoad(&hdMeterLocal[bin]);
            if (count > 0u) {
                atomicAdd(&hdMeterCounts[bin], count);
            }
        }
    }
}

fn hdMeterStop(bin: u32) -> f32 {
    return HD_METER_LOWEST_STOP + f32(bin) / HD_METER_BINS_PER_STOP;
}

var<workgroup> hdMeterSums: array<f32, 256>;
var<workgroup> hdMeterPairs: array<vec2f, 256>;
var<workgroup> hdMeterBright: atomic<u32>;

// The sum over the workgroup of what each invocation holds, in `hdMeterPairs`, by halving.
fn hdMeterReduce(index: u32, value: vec2f) -> vec2f {
    hdMeterPairs[index] = value;
    workgroupBarrier();
    for (var half = 128u; half > 0u; half = half >> 1u) {
        if (index < half) {
            hdMeterPairs[index] = hdMeterPairs[index] + hdMeterPairs[index + half];
        }
        workgroupBarrier();
    }
    let sum = hdMeterPairs[0];
    workgroupBarrier();
    return sum;
}

// Dispatched once, after the counting, 256 invocations of 8 bins each: the same mean as `meteredLuminance` in meter.ts.
@compute @workgroup_size(256)
fn hdMeterResolve(@builtin(local_invocation_index) index: u32) {
    let luminance = select(0u, 3u * HD_METER_BINS, HD_METER_CHANNELS == 5u);
    let first = index * 8u;
    var counts: array<f32, 8>;
    var own = 0.0;
    for (var k = 0u; k < 8u; k = k + 1u) {
        counts[k] = f32(atomicLoad(&hdMeterCounts[luminance + first + k]));
        own = own + counts[k];
    }
    // The counts of all bins before this invocation's, by an inclusive scan over the workgroup.
    hdMeterSums[index] = own;
    if (index == 0u) {
        atomicStore(&hdMeterBright, HD_METER_BINS - 1u);
    }
    workgroupBarrier();
    for (var offset = 1u; offset < 256u; offset = offset << 1u) {
        let earlier = select(0.0, hdMeterSums[max(index, offset) - offset], index >= offset);
        workgroupBarrier();
        hdMeterSums[index] = hdMeterSums[index] + earlier;
        workgroupBarrier();
    }
    let total = hdMeterSums[255];
    let before = hdMeterSums[index] - own;
    var sums = vec2f(0.0);
    if (hdMeterParams.low >= 0.0) {
        let from_ = hdMeterParams.low * total;
        let to_ = hdMeterParams.high * total;
        var sum = before;
        for (var k = 0u; k < 8u; k = k + 1u) {
            let kept = max(min(sum + counts[k], to_) - max(sum, from_), 0.0);
            if (first + k > 0u) {
                sums = sums + vec2f(kept * hdMeterStop(first + k), kept);
            }
            sum = sum + counts[k];
        }
    } else {
        // The brightest percent begins in the first bin by which 99 % of the counts are in.
        var sum = before;
        for (var k = 0u; k < 8u; k = k + 1u) {
            sum = sum + counts[k];
            if (sum >= 0.99 * total) {
                atomicMin(&hdMeterBright, first + k);
                break;
            }
        }
        let bright = workgroupUniformLoad(&hdMeterBright);
        if (bright > 0u) {
            let floor_ = hdMeterStop(bright) - hdMeterParams.rangeStops;
            for (var k = 0u; k < 8u; k = k + 1u) {
                sums = sums + vec2f(counts[k] * max(hdMeterStop(first + k), floor_), counts[k]);
            }
        }
    }
    let mean = hdMeterReduce(index, sums);
    if (index != 0u) {
        return;
    }
    // Nothing lit tells nothing: the exposure stays where it was.
    if (mean.y > 0.0) {
        let stops = mean.x / mean.y - log2(hdMeterParams.exposure);
        hdMeterResult.luminance = exp2(stops);
        hdMeterResult.ev100 = stops + 3.0 - hdMeterParams.lowLight * hdLowLightCompensation(hdMeterResult.luminance);
    } else {
        hdMeterResult.luminance = 0.0;
    }
    let target_ = hdMeterResult.ev100;
    let constant = select(hdMeterParams.toDarker, hdMeterParams.toBrighter, target_ > hdMeterResult.adapted);
    hdMeterResult.adapted = select(
        target_,
        target_ + (hdMeterResult.adapted - target_) * exp(-hdMeterParams.seconds / max(constant, 1e-3)),
        hdMeterParams.seconds > 0.0,
    );
}
