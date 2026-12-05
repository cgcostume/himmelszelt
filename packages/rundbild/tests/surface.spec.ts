// The frozen 1.0 surface, and what was added after it without a break: the names of both entries, every `rb` function and constant of the public snippets with its
// signature, and the declarations in dist without their comments. A change here is a change of the API.
import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import * as main from "../dist/index.js";
import * as wgsl from "../dist/wgsl.js";

// biome-ignore format: one name to a line
const SURFACE = {
    ".": [
        "SPECULAR_SAMPLES",
        "createBc6hPass",
        "createCubeFromPanoramaPass",
        "createCubeMipPass",
        "createCubeTexture",
        "createEnvironmentBlendPass",
        "createIrradiancePass",
        "createPanoramaPass",
        "createSpecularPass",
        "cubeFaceSizeFor",
        "decodeRgbe",
        "encodeRgbe",
        "groundedMeets",
        "groundedReach",
        "mixCoefficients",
        "rundbildRequirements",
        "shIrradiance",
    ],
    "./wgsl": ["cube", "ground", "lighting", "panorama"],
};

// Every identifier of the snippets, internal ones too: dunstkreis inlines `cube`, and a renamed helper would collide.
// biome-ignore format: one signature to a line
const SIGNATURES = {
    cube: [
        "rbCubePointAt(face: u32, position: vec2f, size: u32) -> vec3f",
        "rbCubeDirection(face: u32, pixel: vec2u, size: u32) -> vec3f",
        "rbCubeDirectionAt(face: u32, position: vec2f, size: u32) -> vec3f",
        "rbSphereFromCube(p: vec3f) -> vec3f",
        "rbCubifyFace(d: vec3f) -> vec3f",
        "rbCubeFromSphere(d: vec3f) -> vec3f",
    ],
    panorama: [
        "RB_EQUIRECTANGULAR: u32 = 1u",
        "RB_OCTAHEDRAL: u32 = 2u",
        "RB_FISHEYE: u32 = 3u",
        "RB_SPHERE_MAP: u32 = 4u",
        "RB_PANORAMA_PI: f32 = 3.141592653589793",
        "rbPanoramaLocal(d: vec3f, azimuthOffset: f32) -> vec3f",
        "rbPanoramaWorld(l: vec3f, azimuthOffset: f32) -> vec3f",
        "rbSignNotZero(v: vec2f) -> vec2f",
        "rbEquirectangularUv(d: vec3f, azimuthOffset: f32) -> vec2f",
        "rbEquirectangularDirection(uv: vec2f, azimuthOffset: f32) -> vec3f",
        "rbOctahedralUv(d: vec3f, azimuthOffset: f32) -> vec2f",
        "rbOctahedralDirection(uv: vec2f, azimuthOffset: f32) -> vec3f",
        "rbFisheyeUv(d: vec3f, azimuthOffset: f32) -> vec2f",
        "rbFisheyeDirection(uv: vec2f, azimuthOffset: f32) -> vec3f",
        "rbSphereMapUv(d: vec3f, azimuthOffset: f32) -> vec2f",
        "rbSphereMapDirection(uv: vec2f, azimuthOffset: f32) -> vec3f",
        "rbPanoramaUv(projection: u32, d: vec3f, azimuthOffset: f32) -> vec2f",
        "rbPanoramaDirection(projection: u32, uv: vec2f, azimuthOffset: f32) -> vec3f",
    ],
    ground: [
        "rbGroundedGap(u: f32, offset: vec3f, direction: vec3f, foot: f32, dome: f32, edge: f32, bend: vec4f) -> f32",
        "rbGroundedMeets(captureHeight: f32, radius: f32, soft: f32, horizon: f32) -> f32",
        "rbGroundedReach(captureHeight: f32, radius: f32, meets: f32) -> f32",
        "rbGroundedDirection(eye: vec3f, direction: vec3f, captureHeight: f32, reach: f32, radius: f32, meets: f32) -> vec3f",
        "rbGroundedHit(eye: vec3f, direction: vec3f, captureHeight: f32, reach: f32, radius: f32, meets: f32) -> vec4f",
        "rbLiftedHorizonDirection(direction: vec3f, lift: f32, blend: f32) -> vec3f",
        "rbStretchedLods(center: vec3f, alongX: vec3f, alongY: vec3f, size: vec2f) -> vec2f",
    ],
    lighting: [
        "rbSHBasis(d: vec3f) -> array<f32, 9>",
        "rbSHIrradiance(sh: array<vec4f, 9>, normal: vec3f) -> vec3f",
        "rbDiffuseLight(sh: array<vec4f, 9>, normal: vec3f, albedo: vec3f) -> vec3f",
        "rbCubeIrradiance(irradiance: texture_cube<f32>, filtered: sampler, normal: vec3f) -> vec3f",
        "rbCubeDiffuseLight(irradiance: texture_cube<f32>, filtered: sampler, normal: vec3f, albedo: vec3f) -> vec3f",
        "rbSpecularLevel(prefiltered: texture_cube<f32>, roughness: f32) -> f32",
        "rbPrefilteredLight(prefiltered: texture_cube<f32>, filtered: sampler, direction: vec3f, roughness: f32) -> vec3f",
        "rbSplitSum(table: texture_2d<f32>, filtered: sampler, nDotV: f32, roughness: f32) -> vec2f",
        "rbSpecularLight(prefiltered: texture_cube<f32>, table: texture_2d<f32>, filtered: sampler, normal: vec3f, toEye: vec3f, roughness: f32, f0: vec3f) -> vec3f",
        "rbSpecularLightMultiscattered(prefiltered: texture_cube<f32>, table: texture_2d<f32>, filtered: sampler, normal: vec3f, toEye: vec3f, roughness: f32, f0: vec3f, irradiance: vec3f) -> vec3f",
    ],
};

/** The constants and functions a snippet declares, in order, whitespace collapsed. */
function signatures(source: string): string[] {
    const declared = /^const (RB_\w+: \w+ = [^;]+);|^fn (rb\w+)\(([^)]*)\)\s*->\s*([^{]+?)\s*\{/gm;
    return [...source.matchAll(declared)].map(([, constant, name, parameters, result]) =>
        constant
            ? constant
            : `${name}(${(parameters ?? "").replace(/\s+/g, " ").trim().replace(/,$/, "")}) -> ${result}`,
    );
}

/** A declaration file without its comments and blank lines. */
const declarations = (text: string) =>
    `${text
        .replace(/\/\*\*[\s\S]*?\*\//g, "")
        .replace(/^\s*\/\/.*$/gm, "")
        .split("\n")
        .map((line) => line.trimEnd())
        .filter((line) => line.trim() !== "")
        .join("\n")}\n`;

const read = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");

test("both entries export exactly the 1.0 surface", () => {
    expect(Object.keys(main).sort()).toEqual(SURFACE["."]);
    expect(Object.keys(wgsl).sort()).toEqual(SURFACE["./wgsl"]);
});

test("the snippets declare exactly the 1.0 functions and constants", () => {
    const snippets = { cube: wgsl.cube, panorama: wgsl.panorama, ground: wgsl.ground, lighting: wgsl.lighting };
    for (const [name, expected] of Object.entries(SIGNATURES)) {
        expect(signatures(snippets[name as keyof typeof snippets]), name).toEqual(expected);
    }
});

test("the declarations in dist are the 1.0 declarations", () => {
    for (const entry of ["index", "wgsl"]) {
        expect(declarations(read(`../dist/${entry}.d.ts`)), entry).toBe(read(`./surface/${entry}.d.ts.snap`));
    }
});
