// The README's quick start, run as a user would run it against the built package, on an HDRI of a constant sky.
import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import * as main from "../dist/index.js";
import { gpuDevice, readLevel } from "./gpu.js";

const readme = readFileSync(new URL("../README.md", import.meta.url), "utf8");
const examples = [...readme.matchAll(/```ts\n([\s\S]*?)```/g)].map((match) => match[1] ?? "");
const AsyncFunction = Object.getPrototypeOf(async () => {}).constructor as new (
    ...args: string[]
) => (...values: unknown[]) => Promise<Record<string, unknown>>;

/** An example as a function of the device, fetch and the package, returning every constant it declares. */
function run(example: string, device: GPUDevice, fetch: (url: string) => Promise<Response>) {
    const body = example.replace(/import \{([^}]*)\} from "([^"]+)";/g, (_, names: string, from: string) => {
        if (from !== "@himmelszelt/rundbild") throw new Error(`the README imports ${from}`);
        return `const {${names}} = entries;`;
    });
    const declared = [...body.matchAll(/^const (\w+) =/gm)].map((match) => match[1]);
    return new AsyncFunction("entries", "device", "fetch", `${body}\nreturn { ${declared.join(", ")} };`)(
        main,
        device,
        fetch,
    );
}

test("the README's quick start runs and lights from the HDRI it reads", async () => {
    const device = await gpuDevice();
    test.skip(device === null, "GPU tests disabled; run pnpm test:gpu");
    if (!device) return;
    expect(examples.length).toBe(1);
    const L = [0.5, 1, 2];
    const sky = new Float32Array(64 * 32 * 4).map((_, i) => (i % 4 === 3 ? 1 : (L[i % 4] as number)));
    const file = main.encodeRgbe(sky, 64, 32);
    // What the file holds, RGBE's steps included.
    const held = Array.from(main.decodeRgbe(file).pixels.subarray(0, 3));
    const fetch = async (url: string) => {
        expect(url).toBe("sky.hdr");
        return new Response(file);
    };
    const { cube, diffuse, specular } = (await run(examples[0] ?? "", device, fetch)) as {
        cube: GPUTexture;
        diffuse: main.IrradiancePass;
        specular: main.SpecularPass;
    };
    expect([cube.width, cube.mipLevelCount]).toEqual([21, 5]);
    // A constant sky L: the coefficient 2 sqrt(pi) L alone, and the same light at every roughness.
    const sh = await diffuse.readSH();
    held.forEach((l, c) => {
        expect(sh[c] as number).toBeCloseTo(2 * Math.sqrt(Math.PI) * l, 1);
    });
    for (let level = 0; level < specular.prefiltered.mipLevelCount; ++level) {
        const texels = await readLevel(device, specular.prefiltered, level);
        let worst = 0;
        texels.forEach((v, i) => {
            if (i % 4 < 3) worst = Math.max(worst, Math.abs(v / (held[i % 4] as number) - 1));
        });
        expect(worst, `level ${level}`).toBeLessThan(2e-3);
    }
    for (const done of [diffuse, specular]) done.destroy();
    cube.destroy();
});
