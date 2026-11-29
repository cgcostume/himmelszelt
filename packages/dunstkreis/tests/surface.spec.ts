import { readFileSync, writeFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import * as main from "../dist/index.js";
import * as wgsl from "../dist/wgsl.js";
import { SURFACE } from "./surface.js";

/** Every name an entry's declarations export, types too. */
function declared(entry: string): string[] {
    const text = readFileSync(new URL(`../dist/${entry}.d.ts`, import.meta.url), "utf8");
    const listed = [...text.matchAll(/^export (?:type )?\{([^}]*)\};?$/gm)].flatMap((m) => (m[1] as string).split(","));
    const names = listed.map((name) =>
        name
            .trim()
            .replace(/^type /, "")
            .replace(/^.* as /, ""),
    );
    const own = [...text.matchAll(/^export declare (?:const|function) (\w+)/gm)].map((m) => m[1] as string);
    return [...new Set([...names, ...own])].filter(Boolean).sort();
}

/** The declarations as a reader of the API sees them: comments and blank lines out, so only a signature's change shows. */
function signatures(entry: string): string {
    const text = readFileSync(new URL(`../dist/${entry}.d.ts`, import.meta.url), "utf8");
    return `${text
        .replace(/\/\*[\s\S]*?\*\//g, "")
        .split("\n")
        .map((line) => line.replace(/\s*\/\/.*$/, "").trimEnd())
        .filter((line) => line.trim() !== "")
        .join("\n")}\n`;
}

test("the entries export exactly the 1.0 surface, values and types", () => {
    expect(Object.keys(main).sort()).toEqual(SURFACE["."].values);
    expect(declared("index").filter((name) => !SURFACE["."].values.includes(name))).toEqual(SURFACE["."].types);
    expect(Object.keys(wgsl).sort()).toEqual(SURFACE["./wgsl"].values);
    for (const snippet of Object.values(wgsl)) expect(typeof snippet).toBe("string");
});

test("the declarations hold their signatures: UPDATE_SURFACE=1 takes a change over, to be read in the diff", () => {
    const file = new URL("./surface.d.ts.txt", import.meta.url);
    const now = signatures("index");
    if (process.env.UPDATE_SURFACE === "1") writeFileSync(file, now);
    expect(now).toBe(readFileSync(file, "utf8"));
});

test("no snippet on ./wgsl declares a binding or an entry point", () => {
    for (const [name, snippet] of Object.entries(wgsl)) {
        expect(/@(group|binding|compute|vertex|fragment)\b/.test(snippet), name).toBe(false);
    }
});
