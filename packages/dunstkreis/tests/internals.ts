// The sky pass with the options no public entry takes, `createSkyPassWith` of `src/sky.ts`, bundled from the source as
// `dist` is, by the package's own `.wgsl` plugin: the tests' way to the aureole's march, the table's reference.
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "rolldown";
import { wgsl } from "../rolldown.config.js";
import type { createSkyPassWith as CreateSkyPassWith } from "../src/sky.js";

let built: Promise<typeof CreateSkyPassWith> | undefined;

/** `createSkyPassWith`, bundled once per process. */
export function skyPassWith(): Promise<typeof CreateSkyPassWith> {
    built ??= (async () => {
        const dir = mkdtempSync(join(tmpdir(), "dunstkreis-internals-"));
        await build({
            input: fileURLToPath(new URL("../src/sky.ts", import.meta.url)),
            plugins: [wgsl()],
            output: { dir, format: "es", entryFileNames: "sky.js" },
            logLevel: "silent",
        });
        const module = await import(join(dir, "sky.js"));
        return module.createSkyPassWith;
    })();
    return built;
}
