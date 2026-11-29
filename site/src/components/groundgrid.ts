import { createGroundGridPass, type GroundGridPass } from "@himmelszelt/dunstkreis";

const made = new WeakMap<GPUDevice, Map<GPUTextureFormat, GroundGridPass | Promise<GroundGridPass>>>();

/** dunstkreis' ground grid pass for a target of `format`, one per device and format for every figure: null until it is
 *  made, and `ready` called then. */
export function groundGridPass(device: GPUDevice, format: GPUTextureFormat, ready: () => void): GroundGridPass | null {
    const passes = made.get(device) ?? new Map<GPUTextureFormat, GroundGridPass | Promise<GroundGridPass>>();
    made.set(device, passes);
    const pass = passes.get(format);
    if (pass && !(pass instanceof Promise)) return pass;
    const making = pass ?? createGroundGridPass(device, { format });
    passes.set(format, making);
    making.then((done) => {
        passes.set(format, done);
        ready();
    });
    return null;
}
