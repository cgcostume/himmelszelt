import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import * as main from "../dist/index.js";
import * as wgsl from "../dist/wgsl.js";
import { gpuDevice } from "./gpu.js";

const readme = readFileSync(new URL("../README.md", import.meta.url), "utf8");
const index = readFileSync(new URL("../src/index.ts", import.meta.url), "utf8");
const examples = [...readme.matchAll(/```js\n([\s\S]*?)```/g)].map((m) => m[1] ?? "");

test("every name the README's examples import is an export of the built package", () => {
    expect(examples.length).toBeGreaterThan(0);
    for (const code of examples) {
        for (const [, names] of code.matchAll(/import \{([^}]*)\} from "@himmelszelt\/helldunkel"/g))
            for (const name of (names ?? "").split(",").map((n) => n.trim()))
                expect(Object.keys(main), `${name} in the README`).toContain(name);
    }
});

test("every export, of values, types and WGSL strings, is named in the README", () => {
    const types = [...index.matchAll(/export type \{([^}]*)\}/g)].flatMap((m) => (m[1] ?? "").split(","));
    const names = [...Object.keys(main), ...Object.keys(wgsl), ...types.map((n) => n.trim()).filter(Boolean)];
    expect(names.filter((name) => !new RegExp(`\\b${name}\\b`).test(readme))).toEqual([]);
});

test("the README's tone curve example compiles as WGSL", async () => {
    const device = await gpuDevice();
    test.skip(device === null, "GPU tests disabled; run pnpm test:gpu");
    if (!device) return;
    const example = examples.find((code) => code.includes("hdToneMapNeutral")) ?? "";
    const body = example.replace(/^import .*$/gm, "").replace(/^const /gm, "var ");
    const code = new Function("exposureFromEV100", "wgsl", `${body}; return code;`)(main.exposureFromEV100, wgsl);
    const module = device.createShaderModule({
        code: `${code}\n@compute @workgroup_size(1) fn main() { _ = show(vec3f(1.0), 1.0); }`,
    });
    const errors = (await module.getCompilationInfo()).messages.filter((m) => m.type === "error");
    expect(errors.map((m) => m.message)).toEqual([]);
});
