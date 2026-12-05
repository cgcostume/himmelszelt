import { readFileSync } from "node:fs";
import { defineConfig, type Plugin } from "rolldown";
import { dts } from "rolldown-plugin-dts";

// Every module an entry re-exports as a namespace (`export * as moon from "./precise/moon.js"`) is an entry of its own
// and external to its importer, so `dist` keeps the re-export. A bundled namespace becomes an object built at load,
// which keeps every member in a consumer's bundle.
const NAMESPACES = ["earth", "sun", "moon", "eclipse", "stars", "planets"];
const PLANETS = ["mercury", "venus", "mars", "jupiter", "saturn", "uranus", "neptune"];
const namespaceModules = ["precise", "approximate"].flatMap((dir) => [
    ...NAMESPACES.map((name) => `${dir}/${name}`),
    ...PLANETS.map((name) => `${dir}/planets/${name}`),
]);
const NAMESPACE_IMPORT = /^\.\/((precise|approximate)\/[a-z]+|planets\/[a-z]+)\.js$/;

/** The declarations turn `export * as` into an import and an export, which drops the namespace's docs: put them back. */
function namespaceDocs(): Plugin {
    return {
        name: "namespace-docs",
        renderChunk(code, chunk) {
            if (!chunk.fileName.endsWith(".d.ts") || !chunk.facadeModuleId) return null;
            const source = readFileSync(chunk.facadeModuleId.replace(/\.d\.ts$/, ".ts"), "utf8");
            const docs = new Map(
                [...source.matchAll(/(\/\*\*(?:[^*]|\*(?!\/))*\*\/)\s*export \* as (\w+) from "([^"]+)";/g)].map(
                    ([, doc, name, path]) => [name, `${doc}\nexport * as ${name} from "${path}";`],
                ),
            );
            const moved = [...docs.keys()].filter((name) => code.includes(`import * as ${name} from `));
            return code
                .replace(/import \* as (\w+) from "[^"]+";/g, (line, name) => docs.get(name) ?? line)
                .replace(/export \{([^}]*)\};/, (_, list: string) => {
                    const kept = list
                        .split(",")
                        .map((s) => s.trim())
                        .filter((s) => s && !moved.includes(s));
                    return kept.length ? `export { ${kept.join(", ")} };` : "";
                });
        },
    };
}

export default defineConfig({
    input: {
        index: "src/index.ts",
        approx: "src/approx.ts",
        ...Object.fromEntries(namespaceModules.map((name) => [name, `src/${name}.ts`])),
    },
    external: (id, importer) => importer !== undefined && NAMESPACE_IMPORT.test(id),
    plugins: [dts(), namespaceDocs()],
    output: { dir: "dist", format: "es", cleanDir: true },
});
