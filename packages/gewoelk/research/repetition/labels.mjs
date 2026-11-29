// A cloudscape's clouds numbered, on the CPU, for the pass' `studyLabels`: the columns of the volume that hold cloud,
// joined into clouds across the volume's edges, each column with its cloud's number, the distance to the nearest
// other cloud, and where the cloud's copy counts from. A build for real would do this on the GPU with the flood.
import { readBytes } from "./lib.mjs";

/** Numbers the clouds of the pass' volume as built and writes its labels; returns what it found. */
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

    const copy = (i) => [Math.floor(ux[i] / n), Math.floor(uy[i] / n)];
    const code = (east, north, around) =>
        around || Math.abs(east) > 2 || Math.abs(north) > 2 ? 255 : east + 2 + 5 * (north + 2);
    // The two nearest clouds of every column by jump flooding, as offsets to their nearest columns: a cloud's column
    // holds itself and the nearest other cloud, a clear one the nearest cloud.
    const slots = 2;
    let held = new Int32Array(n * n * slots * 3).fill(-1);
    for (let i = 0; i < n * n; i++) if (number[i] >= 0) held.set([number[i], 0, 0], i * slots * 3);
    const jumps = [];
    for (let jump = n / 2; jump >= 1; jump /= 2) jumps.push(jump);
    for (const jump of [...jumps, 2, 1]) {
        const next = held.slice();
        for (let y = 0; y < n; y++)
            for (let x = 0; x < n; x++) {
                const at = (y * n + x) * slots * 3;
                for (let k = 0; k < 9; k++) {
                    if (k === 4) continue;
                    const [ox, oy] = [((k % 3) - 1) * jump, (Math.floor(k / 3) - 1) * jump];
                    const from = (wrap(y + oy) * n + wrap(x + ox)) * slots * 3;
                    for (let slot = 0; slot < slots; slot++) {
                        const label = held[from + slot * 3];
                        if (label < 0) continue;
                        const [dx, dy] = [ox + held[from + slot * 3 + 1], oy + held[from + slot * 3 + 2]];
                        const d = dx * dx + dy * dy;
                        // Into the slot of its own cloud where that is held, else over the farther of the two.
                        const of = (j) => next[at + j * 3];
                        const far = (j) =>
                            of(j) < 0 ? Infinity : next[at + j * 3 + 1] ** 2 + next[at + j * 3 + 2] ** 2;
                        const into = of(0) === label ? 0 : of(1) === label ? 1 : far(0) > far(1) ? 0 : 1;
                        if (d < far(into)) next.set([label, dx, dy], at + into * 3);
                    }
                }
            }
        held = next;
    }

    const labels = new Uint8Array(n * n * 4);
    for (let i = 0; i < n * n; i++) {
        const [x, y] = [i % n, Math.floor(i / n)];
        const own = number[i];
        // The nearest column of another cloud, or for a clear column of any.
        let [far, nearest, over] = [Infinity, -1, [0, 0]];
        for (let slot = 0; slot < slots; slot++) {
            const [label, dx, dy] = held.subarray((i * slots + slot) * 3, (i * slots + slot) * 3 + 3);
            if (label < 0 || label === own || Math.hypot(dx, dy) >= far) continue;
            [far, nearest] = [Math.hypot(dx, dy), wrap(y + dy) * n + wrap(x + dx)];
            over = [Math.floor((x + dx) / n), Math.floor((y + dy) / n)];
        }
        far = Math.min(255, Math.floor(far));
        if (own >= 0) {
            const [east, north] = copy(i);
            labels.set([1 + (own % 255), far, code(east, north, clouds[own].around), 1 + (own % 255)], i * 4);
        } else if (nearest >= 0) {
            const [east, north] = copy(nearest);
            const c = code(east - over[0], north - over[1], clouds[number[nearest]].around);
            labels.set([0, 255, c, 1 + (number[nearest] % 255)], i * 4);
        } else labels.set([0, 255, 255, 0], i * 4);
    }
    device.queue.writeTexture({ texture: pass.studyLabels }, labels, { bytesPerRow: n * 4 }, [n, n]);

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
