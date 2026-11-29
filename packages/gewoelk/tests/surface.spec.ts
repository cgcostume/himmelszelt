import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import * as main from "../dist/index.js";
import * as wgsl from "../dist/wgsl.js";
import { SURFACE, typesOf } from "./surface.js";

// The declarations as `dist` has them, kept beside this file as text, out of the formatter's way:
// `GEWOELK_SURFACE=update pnpm test` writes them anew.
const KEPT = new URL("./surface/", import.meta.url);
const UPDATE = process.env.GEWOELK_SURFACE === "update";

const entries = [
    [".", main, "index.d.ts"],
    ["./wgsl", wgsl, "wgsl.d.ts"],
] as const;

for (const [name, entry, file] of entries) {
    test(`the ${name} entry exports exactly the listed values and types`, () => {
        const declarations = readFileSync(new URL(`../dist/${file}`, import.meta.url), "utf8");
        expect({ values: Object.keys(entry).sort(), types: typesOf(declarations) }).toEqual(SURFACE[name]);
    });

    test(`the ${name} entry's declarations are the kept ones`, () => {
        const declarations = readFileSync(new URL(`../dist/${file}`, import.meta.url), "utf8");
        const kept = new URL(`${file}.txt`, KEPT);
        if (UPDATE) {
            mkdirSync(KEPT, { recursive: true });
            writeFileSync(kept, declarations);
        }
        expect(existsSync(kept), `no ${file} kept: GEWOELK_SURFACE=update pnpm test`).toBe(true);
        expect(declarations).toBe(readFileSync(kept, "utf8"));
    });
}
