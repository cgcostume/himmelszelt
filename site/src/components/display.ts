import { createDisplayPass, type DisplayFormat, type DisplayPass } from "@himmelszelt/helldunkel";

const made = new WeakMap<GPUDevice, Map<DisplayFormat, DisplayPass | Promise<DisplayPass>>>();

/** helldunkel's display pass for a target of `format`, one per device and format for every figure: null until it is
 *  made, and `ready` called then. */
export function displayPass(device: GPUDevice, format: GPUTextureFormat, ready: () => void): DisplayPass | null {
    const passes = made.get(device) ?? new Map<DisplayFormat, DisplayPass | Promise<DisplayPass>>();
    made.set(device, passes);
    const pass = passes.get(format as DisplayFormat);
    if (pass && !(pass instanceof Promise)) return pass;
    const making = pass ?? createDisplayPass(device, { format: format as DisplayFormat });
    passes.set(format as DisplayFormat, making);
    making.then((done) => {
        passes.set(format as DisplayFormat, done);
        ready();
    });
    return null;
}
