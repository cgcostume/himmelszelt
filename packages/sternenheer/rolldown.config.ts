import { defineConfig, type Plugin } from "rolldown";
import { dts } from "rolldown-plugin-dts";

/**
 * Inlines `.wgsl` files as strings at build time, so `dist` reads nothing from disk. See `src/wgsl.d.ts`. A `.wgsl`
 * imported from a declaration resolves to a declared string, so no `dist/*.d.ts` imports a chunk without types.
 */
const wgsl = (): Plugin => ({
    name: "wgsl",
    resolveId: {
        order: "pre",
        filter: { id: /\.wgsl$/ },
        async handler(id, importer, options) {
            if (!importer || !/\.d\.[cm]?ts$/.test(importer)) return;
            const resolved = await this.resolve(id, importer, { ...options, skipSelf: true });
            return resolved && !resolved.external ? { id: `${resolved.id}.d.ts` } : resolved;
        },
    },
    load: {
        filter: { id: /\.wgsl\.d\.ts$/ },
        handler: () => "declare const source: string;\nexport default source;\n",
    },
    transform: {
        filter: { id: /\.wgsl$/ },
        handler(code) {
            return { code: `export default ${JSON.stringify(code)};`, moduleType: "js" };
        },
    },
});

const output = (dir: string) => ({
    dir,
    format: "es" as const,
    cleanDir: true,
    // The shared shader strings apart from the snippets composed of them, so a bundler can drop the compositions
    codeSplitting: { groups: [{ name: "shaders", test: /\.wgsl$/, minShareCount: 2 }] },
});

export default defineConfig([
    {
        input: { index: "src/index.ts", wgsl: "src/wgsl/index.ts" },
        plugins: [wgsl(), dts({ tsconfig: "../../tsconfig.dts.web.json" })],
        output: output("dist"),
    },
    // Everything behind the entry, for the tests alone: never published.
    {
        input: { internal: "src/internal.ts" },
        plugins: [wgsl(), dts({ tsconfig: "../../tsconfig.dts.web.json" })],
        output: output("dist-internal"),
    },
]);
