// The README's examples, run as a user would run them against the package's entries, and typechecked against `dist`.
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { expect, test } from "@playwright/test";
import * as approx from "../src/approx.js";
import * as precise from "../src/index.js";
import { NAMESPACES, PLANETS, SURFACE } from "./surface.js";

// Playwright runs from the package's directory.
const readme = readFileSync("README.md", "utf8");
const examples = [...readme.matchAll(/```ts\n([\s\S]*?)```/g)].map((match) => match[1] ?? "");
const PACKAGE = "@himmelszelt/sternzeit";
const ENTRIES: Record<string, unknown> = { [PACKAGE]: precise, [`${PACKAGE}/approx`]: approx };
for (const [entry, ns] of [
    ["", precise],
    ["/approx", approx],
] as const) {
    for (const name of NAMESPACES) ENTRIES[`${PACKAGE}${entry}/${name}`] = ns[name];
    for (const planet of PLANETS) ENTRIES[`${PACKAGE}${entry}/planets/${planet}`] = ns.planets[planet];
}
const AsyncFunction = Object.getPrototypeOf(async () => {}).constructor as new (
    ...args: string[]
) => (...values: unknown[]) => Promise<Record<string, unknown>>;

/** An example as a function of the entries it imports, returning every constant it declares. */
function run(example: string) {
    const entry = (from: string) => {
        if (!(from in ENTRIES)) throw new Error(`the README imports ${from}`);
        return `entries[${JSON.stringify(from)}]`;
    };
    const body = example
        .replace(
            /import \{([^}]*)\} from "([^"]+)";/g,
            (_, names: string, from: string) => `const {${names}} = ${entry(from)};`,
        )
        .replace(
            /import \* as (\w+) from "([^"]+)";/g,
            (_, name: string, from: string) => `const ${name} = ${entry(from)};`,
        );
    const declared = [...body.matchAll(/^const (\w+) =/gm)].map((match) => match[1]);
    return new AsyncFunction("entries", `${body}\nreturn { ${declared.join(", ")} };`)(ENTRIES);
}

test("every example of the README runs", async () => {
    expect(examples.length).toBeGreaterThanOrEqual(3);
    for (const example of examples) await expect(run(example)).resolves.toBeDefined();
    // The quick start's vector is the unit vector towards the Sun.
    const { toSun } = await run(examples.find((example) => example.includes("toSun")) ?? "");
    expect(Math.hypot(...(toSun as number[]))).toBeCloseTo(1, 12);
});

test("every example of the README typechecks strictly against the built package", () => {
    const root = mkdtempSync(join(tmpdir(), "sternzeit-readme-"));
    try {
        mkdirSync(join(root, "node_modules/@himmelszelt"), { recursive: true });
        symlinkSync(resolve("."), join(root, "node_modules", PACKAGE), "dir");
        writeFileSync(join(root, "package.json"), JSON.stringify({ type: "module" }));
        const files = examples.map((example, i) => {
            writeFileSync(join(root, `example${i}.ts`), `${example}\nexport {};\n`);
            return `example${i}.ts`;
        });
        const compilerOptions = { target: "ES2022", module: "NodeNext", moduleResolution: "NodeNext", strict: true };
        Object.assign(compilerOptions, { lib: ["ES2022", "DOM"], types: [], skipLibCheck: false, noEmit: true });
        writeFileSync(join(root, "tsconfig.json"), JSON.stringify({ compilerOptions, files }));
        const tsc = resolve("node_modules/.bin/tsc");
        let errors = "";
        try {
            execFileSync(tsc, ["-p", join(root, "tsconfig.json"), "--pretty", "false"], { encoding: "utf8" });
        } catch (error) {
            const { stdout, stderr } = error as { stdout: string; stderr: string };
            errors = `${stdout}${stderr}`;
        }
        expect(errors).toBe("");
    } finally {
        rmSync(root, { recursive: true, force: true });
    }
});

test("the README names every export", () => {
    const named = new Set([...readme.matchAll(/`([\w.]+)`/g)].map((match) => (match[1] ?? "").split(".").at(-1)));
    const values = Object.entries(SURFACE).flatMap(([, names]) => names);
    const index = readFileSync("src/index.ts", "utf8");
    const types = [...index.matchAll(/export type \{([^}]*)\}/g)].flatMap((match) =>
        (match[1] ?? "").split(",").map((name) => name.trim()),
    );
    expect([...values, ...types].filter((name) => name && !named.has(name))).toEqual([]);
});
