// A cloudscape's clouds counted, on the CPU: the columns of the volume that hold cloud, joined into clouds across the
// volume's edges.
import { readBytes } from "./lib.mjs";

/** Numbers the clouds of the pass' volume as built; returns what it found. */
export async function labelClouds(device, pass) {
    const { width: n, depthOrArrayLayers: layers } = pass.modelingTexture;
    const modeling = await readBytes(device, pass.modelingTexture);
    const cloud = new Uint8Array(n * n);
    for (let z = 0; z < layers; z++)
        for (let i = 0; i < n * n; i++) if (modeling[(z * n * n + i) * 4] > 0) cloud[i] = 1;

    // Each cloud flooded from its first column, over the eight neighbors, the columns' places kept unwrapped: a cloud
    // met again a volume away reaches around and joins itself.
    const number = new Int32Array(n * n).fill(-1);
    const [ux, uy] = [new Int32Array(n * n), new Int32Array(n * n)];
    const clouds = [];
    const wrap = (v) => ((v % n) + n) % n;
    for (let start = 0; start < n * n; start++) {
        if (!cloud[start] || number[start] >= 0) continue;
        const id = clouds.length;
        const found = { columns: 0, around: false };
        clouds.push(found);
        number[start] = id;
        [ux[start], uy[start]] = [start % n, Math.floor(start / n)];
        const queue = [start];
        while (queue.length) {
            const at = queue.pop();
            found.columns++;
            for (let k = 0; k < 9; k++) {
                const [x, y] = [ux[at] + (k % 3) - 1, uy[at] + Math.floor(k / 3) - 1];
                const to = wrap(y) * n + wrap(x);
                if (!cloud[to]) continue;
                if (number[to] < 0) {
                    number[to] = id;
                    [ux[to], uy[to]] = [x, y];
                    queue.push(to);
                } else if (ux[to] !== x || uy[to] !== y) found.around = true;
            }
        }
    }

    const columns = clouds.reduce((sum, c) => sum + c.columns, 0);
    const sizes = clouds.map((c) => c.columns).sort((a, b) => b - a);
    return {
        clouds: clouds.length,
        covered: columns / (n * n),
        // The share of the cloud columns in the largest cloud, and in clouds that reach around and so always stay.
        largest: (sizes[0] ?? 0) / Math.max(columns, 1),
        around: clouds.filter((c) => c.around).reduce((sum, c) => sum + c.columns, 0) / Math.max(columns, 1),
        number,
    };
}
