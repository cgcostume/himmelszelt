/**
 * One f32 in a buffer on the GPU: the camera's exposure, a meter's reading, the sky's metered EV100. `offset` is in
 * bytes, a multiple of 4, 0 by default. A pass copies the four bytes rather than binding the buffer, so it needs
 * `COPY_SRC` usage to be read from and `COPY_DST` to be written to. `FRAME.md`'s camera holds its exposure at byte 96.
 */
export interface GpuFloat {
    buffer: GPUBuffer;
    offset?: number;
}

/** Throws unless `value` is a usable `GpuFloat`. */
export function checkGpuFloat(value: GpuFloat, name: string, usage: number): void {
    const offset = value.offset ?? 0;
    if (offset % 4 !== 0 || offset + 4 > value.buffer.size)
        throw new Error(
            `helldunkel: ${name} at byte ${offset} of a ${value.buffer.size} byte buffer; a multiple of 4 within it`,
        );
    if ((value.buffer.usage & usage) === 0)
        throw new Error(
            `helldunkel: ${name} in a buffer without ${usage === GPUBufferUsage.COPY_SRC ? "COPY_SRC" : "COPY_DST"}`,
        );
}
