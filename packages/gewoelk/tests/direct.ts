// A cloud pass whose march sums the density towards the sun along the ray itself at every step, in place of reading
// the light grid: what the grid is held against. Nothing of it lives in the package: `summedAlongTheRay` wraps the
// device and rewrites the march's shader as the pass makes it, binding the layers' statistics the grid was summed with.

// Step for step as light.comp.wgsl's gwSummedToSun, through the clouds as the march has them, of both readings.
const SUMMED = /* wgsl */ `
@group(0) @binding(18) var<storage, read> gwCheckCoverage: array<f32>;

fn gwCheckSmooth(x: GwPoint) -> f32 {
    let q = gwVolumeCoordinate(x);
    let m = gwModelingAt(q);
    var smoothed = select(0.0, m.r * m.b, q.z <= 1.0);
    if (GW_READINGS > 1u) {
        let q2 = gwSecondCoordinate(x);
        let m2 = gwModelingAt(q2);
        smoothed = smoothed + select(0.0, m2.r * m2.b, q2.z <= 1.0);
    }
    return smoothed;
}

fn gwCheckSummed(p: vec3f, sun: vec3f) -> f32 {
    let volume = gwParams.cloudscape;
    let size = textureDimensions(gwModeling);
    let cell = volume.extent / f32(size.x);
    let top = select(1.0, GW_SECOND_SCALE, GW_READINGS > 1u);
    var s = 0.0;
    var step = volume.height / f32(size.z);
    var sum = 0.0;
    for (var i = 0u; i < 64u; i = i + 1u) {
        let at = p + sun * (s + 0.5 * step);
        if (length(at) < gwParams.planetRadius) {
            break;
        }
        let x = gwPointAt(at);
        let z = x.height / volume.height;
        if ((z > top && dot(at, sun) > 0.0) || z < 0.0) {
            break;
        }
        if (z <= top) {
            var far = 0.0;
            for (var k = 0u; k < GW_READINGS; k = k + 1u) {
                let scale = select(1.0, GW_SECOND_SCALE, k == 1u);
                if (z <= scale) {
                    let layer = min(u32(z / scale * f32(size.z)), size.z - 1u);
                    let gap = gwCheckCoverage[size.z + layer] * cell * scale;
                    far = far + min(gwCheckCoverage[layer], 1.0 / max(gap * volume.extinction, 1e-6));
                }
            }
            sum = sum + mix(far, gwCheckSmooth(x), clamp(8.0 * cell / step, 0.0, 1.0)) * step;
        }
        s = s + step;
        step = step * 1.105;
    }
    return sum;
}
`;
const GRID_SUM = "let tauSun = extinction * (near + toSun);";
const RAY_SUM = "let tauSun = extinction * (near + sample.kept * cleared * gwCheckSummed(p + sun * cell, sun));";

/** `device` as a cloud pass sees it, its march lit by the density summed along the ray instead of the light grid. */
export function summedAlongTheRay(device: GPUDevice): GPUDevice {
    let coverage: GPUBuffer | null = null;
    return new Proxy(device, {
        get(target, property) {
            if (property === "createShaderModule")
                return (d: GPUShaderModuleDescriptor) => {
                    if (d.label !== "gewoelk:clouds") return target.createShaderModule(d);
                    if (!d.code.includes(GRID_SUM))
                        throw new Error("the march no longer sums its light as direct.ts expects");
                    return target.createShaderModule({ ...d, code: d.code.replace(GRID_SUM, RAY_SUM) + SUMMED });
                };
            if (property === "createBuffer")
                return (d: GPUBufferDescriptor) => {
                    const buffer = target.createBuffer(d);
                    if (d.label === "gewoelk:coverage") coverage = buffer;
                    return buffer;
                };
            if (property === "createBindGroup")
                return (d: GPUBindGroupDescriptor) => {
                    const entries = [...d.entries];
                    // The march's group alone has the light grid, the sunlight's table, the deck's means and the noise's sampler.
                    const march = [4, 6, 12, 13].every((binding) => entries.some((e) => e.binding === binding));
                    if (march && coverage) entries.push({ binding: 18, resource: { buffer: coverage } });
                    return target.createBindGroup({ ...d, entries });
                };
            const value = Reflect.get(target, property, target);
            return typeof value === "function" ? value.bind(target) : value;
        },
    });
}
