import { resolve } from "node:path";
import { expect, test } from "@playwright/test";
import { rolldown } from "rolldown";

// What one import costs a consumer's bundle, minified by rolldown: through the `exports` map to `dist`, which
// `pnpm build` makes first, and from the source. A namespace must shake from `dist` as it does from the source.
const SOURCE = resolve("src/index.ts");

async function bytes(from: string, names: string, use: string): Promise<number> {
    const code = `import { ${names} } from "${from}";\nconsole.log(${use});\n`;
    const bundle = await rolldown({
        input: "entry",
        logLevel: "silent",
        plugins: [
            {
                name: "entry",
                resolveId: (id) => (id === "entry" ? id : null),
                load: (id) => (id === "entry" ? code : null),
            },
        ],
    });
    const { output } = await bundle.generate({ format: "es", minify: true });
    return output.reduce((sum, chunk) => sum + (chunk.type === "chunk" ? chunk.code.length : 0), 0);
}

for (const [names, use, most] of [
    ["julianDay", "julianDay(new Date())", 3_000],
    ["moon", "moon.eclipticalPosition(2461000)", 4_500],
    ["earth", "earth.horizonDip(100)", 200],
    ["planets", "planets.mars.apparentMagnitude(2461000)", 45_000],
    ["stars", "stars.horizontalMatrix(new Date(), { latitude: 52, longitude: 13 })", 7_500],
] as const) {
    test(`one import from dist, ${use}, is no larger than from the source, under ${most} bytes`, async () => {
        const [dist, source] = [await bytes("@himmelszelt/sternzeit", names, use), await bytes(SOURCE, names, use)];
        expect(dist).toBeLessThanOrEqual(source + 64);
        expect(dist).toBeLessThan(most);
    });
}
