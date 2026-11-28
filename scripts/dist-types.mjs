// Typechecks a consumer of a built package as npm would install it: every subpath in `exports` imported, `skipLibCheck`
// off, under both `Bundler` and `NodeNext` resolution. Every export of `./wgsl` must be a string, not `any`.
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

// An export from an unresolved module is an error type, which conditional types cannot tell from `string`: only a
// number that it accepts gives it away.
const wgslAssertions = (i) => [
    `type Wgsl${i} = (typeof e${i})[keyof typeof e${i}];`,
    `export const some${i}: [keyof typeof e${i}] extends [never] ? false : true = true;`,
    `export const strings${i}: string = "" as Wgsl${i};`,
    "// @ts-expect-error a WGSL export that takes a number is `any`",
    `export const notAny${i}: Wgsl${i} = 0;`,
];

const consumer = (name, subpaths) =>
    subpaths
        .flatMap((subpath, i) => [
            `import * as e${i} from "${name}${subpath.slice(1)}";`,
            `export const entry${i} = e${i};`,
            ...(subpath === "./wgsl" ? wgslAssertions(i) : []),
        ])
        .join("\n");

/** The compiler's errors for a consumer of the package `file` lies in, empty if its `dist` serves a strict one. */
export function distTypeErrors(file) {
    let dir = dirname(file);
    while (!existsSync(join(dir, "package.json"))) dir = dirname(dir);
    const pkg = JSON.parse(readFileSync(join(dir, "package.json"), "utf8"));
    const subpaths = Object.keys(pkg.exports);
    const missing = subpaths
        .flatMap((s) => [pkg.exports[s].types, pkg.exports[s].import])
        .filter((f) => !existsSync(join(dir, f)));
    if (missing.length) return missing.map((f) => `${f} does not exist, build first`);
    const tsc = join(dir, "node_modules/.bin/tsc");
    const root = mkdtempSync(join(tmpdir(), "dist-types-"));
    try {
        mkdirSync(join(root, "node_modules/@himmelszelt"), { recursive: true });
        symlinkSync(dir, join(root, "node_modules", pkg.name), "dir");
        writeFileSync(join(root, "package.json"), JSON.stringify({ type: "module" }));
        writeFileSync(join(root, "consumer.ts"), consumer(pkg.name, subpaths));
        return ["Bundler", "NodeNext"].flatMap((resolution) => {
            const module = resolution === "Bundler" ? "ESNext" : "NodeNext";
            const compilerOptions = { target: "ES2022", module, moduleResolution: resolution, lib: ["ES2022", "DOM"] };
            Object.assign(compilerOptions, { types: [], strict: true, skipLibCheck: false, noEmit: true });
            writeFileSync(join(root, "tsconfig.json"), JSON.stringify({ compilerOptions, files: ["consumer.ts"] }));
            try {
                execFileSync(tsc, ["-p", join(root, "tsconfig.json"), "--pretty", "false"], { encoding: "utf8" });
                return [];
            } catch (error) {
                return `${error.stdout}${error.stderr}`
                    .split("\n")
                    .filter((line) => line.trim())
                    .map((line) => `${resolution}: ${line}`);
            }
        });
    } finally {
        rmSync(root, { recursive: true, force: true });
    }
}
