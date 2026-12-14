import type { AtmosphereLUTs, AtmosphereModel, SkyCubePass, SkyPass } from "@himmelszelt/dunstkreis";
import { apparentHorizon, refractionAngle } from "@himmelszelt/dunstkreis";
import type { CloudParams, SunlightAtmosphere } from "@himmelszelt/gewoelk";
import { DEFAULT_CORONA } from "@himmelszelt/gewoelk";
import { createCubeTexture, createIrradiancePass, shIrradiance } from "@himmelszelt/rundbild";
import { SUNLIGHT_ENTRIES, sunlightRows } from "../../../../packages/gewoelk/src/params.js";
import { skyViewChanged } from "../dunstkreis/atmosphere";
import { compensation } from "../exposure";
import type { TestModels } from "../models/testmodels";
import { onSetting } from "../settings";
import type { FrameLight, SkyAt } from "../sternenheer/renderer";
import { isAbort } from "../webgpu";

/**
 * One sky setup for every figure that draws clouds over the stars' renderer: what the clouds are lit by and composed
 * over, taken from the frame's own sky pass, so a fix to it lands in every figure at once.
 */

type Rgb = [number, number, number];
const DEG = Math.PI / 180;

// The sines of the heights under which the sun no longer lights the highest cloud, and the Moon none.
export const SUN_GONE = -0.11;
export const MOON_GONE = -0.05;

// The Moon's light aloft, still a stand-in for dunstkreis' air: the sun's above the air in lux, reddened by the air mass
// in its way, scaled to the Moon's.
export const SUNLIGHT = 128000;
const smoothstep = (a: number, b: number, x: number) => {
    const t = Math.min(Math.max((x - a) / (b - a), 0), 1);
    return t * t * (3 - 2 * t);
};
export function sunlightAt(altitudeKm: number, elevation: number, scale: number): Rgb {
    const sine = Math.sin(elevation);
    const mass = Math.exp(-altitudeKm / 8) / (Math.max(sine, 0) + 0.035);
    const up = smoothstep(-0.07, 0.02, sine + 0.012 * Math.sqrt(Math.max(altitudeKm, 0)));
    return [0.085, 0.15, 0.33].map((k) => SUNLIGHT * Math.exp(-k * mass) * up * scale) as Rgb;
}

// How far the aerial perspective volume reaches, in km: past the horizon to the top of the clouds, `CLOUD_TOP_KM`, as
// seen from `heightM` up, in steps of doubling from 400 km, so the sky pass is not made again for every meter climbed.
const CLOUD_TOP_KM = 10;
const AERIAL_LEAST_KM = 400;
function aerialReach(heightM: number, radiusKm: number) {
    const beyond = (heightKm: number) => Math.sqrt(Math.max((radiusKm + heightKm) ** 2 - radiusKm ** 2, 0));
    const farthest = beyond(Math.max(heightM, 0) / 1000) + beyond(CLOUD_TOP_KM);
    return AERIAL_LEAST_KM * 2 ** Math.max(0, Math.ceil(Math.log2(farthest / AERIAL_LEAST_KM)));
}

// Where the sun shows from an altitude, lifted by the air, for true elevations from -4° to 10° in steps of 0.1°: traced
// once per model and altitude, as dunstkreis' refractionAngle does it, then looked up. Above, the lift is a few
// arcminutes at most, and taken as none.
const LIFT_FROM = -4 * DEG;
const LIFT_STEP = 0.1 * DEG;
const LIFT_COUNT = 141;
const lifts = new WeakMap<AtmosphereModel, Map<number, Float64Array>>();
function lifted(model: AtmosphereModel, altitudeKm: number, elevation: number): number {
    const byAltitude = lifts.get(model) ?? new Map<number, Float64Array>();
    lifts.set(model, byAltitude);
    let table = byAltitude.get(altitudeKm);
    if (!table) {
        table = new Float64Array(LIFT_COUNT);
        for (let i = 0; i < LIFT_COUNT; i++) {
            const e = LIFT_FROM + i * LIFT_STEP;
            // The apparent altitude a whose ray, bent by refractionAngle(a), leaves towards e: a = e + bend(a).
            let a = e + 0.6 * DEG;
            for (let k = 0; k < 5; k++) {
                const bend = refractionAngle(model, altitudeKm * 1000, a / DEG);
                if (bend === null) break;
                a = e + bend * DEG;
            }
            table[i] = a;
        }
        byAltitude.set(altitudeKm, table);
    }
    const f = (elevation - LIFT_FROM) / LIFT_STEP;
    if (f < 0 || f >= LIFT_COUNT - 1) return elevation;
    const i = Math.floor(f);
    return (table[i] as number) + ((table[i + 1] as number) - (table[i] as number)) * (f - i);
}

/** The air the clouds' sunlight table comes through, for `createCloudPass` and `createLayeredCloudPass`. */
export function cloudAtmosphere({
    atmosphereBuffer,
    transmittance,
    sampler,
    model,
}: AtmosphereLUTs): SunlightAtmosphere {
    const apparentElevation = (altitudeKm: number, elevation: number) => lifted(model, altitudeKm, elevation);
    return { atmosphereBuffer, transmittance, sampler, apparentElevation };
}

// The tables a pass was made with, numbered: a new set makes a new pass, its sunlight table read from them.
let lutCount = 0;
const lutIds = new WeakMap<AtmosphereLUTs, number>();
/** A number for `luts`, the same as long as they are the page's tables, for keying the cloud passes made from them. */
export function lutsId(luts: AtmosphereLUTs): number {
    if (!lutIds.has(luts)) lutIds.set(luts, ++lutCount);
    return lutIds.get(luts) ?? 0;
}

/** A sunlight table for the voxel pass from `at`, over the rows `params` wants. */
export const sunlightTable = (params: CloudParams, at: (altitudeKm: number, elevation: number) => Rgb) =>
    sunlightRows(params).flatMap((row) =>
        Array.from({ length: SUNLIGHT_ENTRIES }, (_, k) =>
            at(row.altitudeKm, row.fromRad + ((row.toRad - row.fromRad) * k) / (SUNLIGHT_ENTRIES - 1)),
        ),
    );

// The frame as the stars' renderer exposed it, back in cd/m² for the clouds to compose over, as the air's volume is.
const UNEXPOSE = `@group(0) @binding(0) var exposed: texture_2d<f32>;
@group(0) @binding(1) var<uniform> gain: vec4f;
@group(0) @binding(2) var out: texture_storage_2d<rgba32float, write>;
@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) id: vec3u) {
    if (all(id.xy < textureDimensions(out))) { textureStore(out, id.xy, textureLoad(exposed, id.xy, 0) * gain); }
}`;
// The environment's cube map, which only its harmonics are read from.
const CUBE_SIZE = 64;

/** What the clouds are lit by in a frame, as `cloudSky`'s `light` gives it. */
export interface CloudLight {
    /** The Moon lights the clouds, in the sun's place: the Sun no longer reaches them, and it is up. */
    byMoon: boolean;
    params: Pick<
        CloudParams,
        | "sunDirection"
        | "sunIlluminance"
        | "skyIrradiance"
        | "groundIrradiance"
        | "horizonLuminance"
        | "corona"
        | "observerHeightM"
        | "horizonAltitude"
        | "planetRadiusKm"
        | "ev100"
    >;
    /** The light aloft by the Moon, a stand-in; null by the Sun, whose table the pass computes from `cloudAtmosphere`. */
    sunlightAt: ((altitudeKm: number, elevation: number) => Rgb) | null;
}

/**
 * The sky setup of one figure: `frame` for the stars' renderer, `light` in its `over` for the clouds' light, and
 * `background` and `aerialPerspective` for the voxel pass to compose over. The sky's and the ground's light and the
 * horizon come from the frame's sky pass, its environment's harmonics built here whenever the sky view changed.
 */
export function cloudSky(device: GPUDevice, requestRender: () => void) {
    onSetting(["exposure", "exposureRamp", "groundGrid"], requestRender);
    const unexpose = device.createComputePipeline({
        label: "sternwarte:cloudsUnexpose",
        layout: "auto",
        compute: { module: device.createShaderModule({ code: UNEXPOSE }), entryPoint: "main" },
    });
    const gain = device.createBuffer({ size: 16, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
    const unexposedInto = new Map<string, GPUTexture>();
    let announced: { key: string; pass: SkyPass | null } = { key: "", pass: null };
    // `exposed` back in cd/m², into a texture of its own by `name`.
    function unexposed(encoder: GPUCommandEncoder, exposed: GPUTexture, light: FrameLight, name: string) {
        const { width, height } = exposed;
        let into = unexposedInto.get(name);
        if (into?.width !== width || into.height !== height) {
            into?.destroy();
            into = device.createTexture({
                label: `sternwarte:${name}`,
                size: [width, height],
                format: "rgba32float",
                usage: GPUTextureUsage.STORAGE_BINDING | GPUTextureUsage.TEXTURE_BINDING,
            });
            unexposedInto.set(name, into);
        }
        device.queue.writeBuffer(gain, 0, new Float32Array([...Array(3).fill(1.2 * 2 ** light.ev100), 1]));
        const pass = encoder.beginComputePass({ label: "sternwarte:cloudsUnexpose" });
        pass.setPipeline(unexpose);
        const entries = [exposed.createView(), { buffer: gain }, into.createView()];
        pass.setBindGroup(
            0,
            device.createBindGroup({
                layout: unexpose.getBindGroupLayout(0),
                entries: entries.map((resource, binding) => ({ binding, resource })),
            }),
        );
        pass.dispatchWorkgroups(Math.ceil(width / 8), Math.ceil(height / 8));
        pass.end();
        return into;
    }

    // The environment: the sky pass' cube map, its harmonics, and the light they give, rebuilt one at a time.
    const cube = createCubeTexture(device, CUBE_SIZE, { label: "sternwarte:cloudsCube" });
    const irradiance = createIrradiancePass(device, { size: 1 });
    let cubePass: { pass: SkyPass; cube: SkyCubePass } | null = null;
    let ambient = { sky: [0, 0, 0] as Rgb, ground: [0, 0, 0] as Rgb, horizon: [0, 0, 0] as Rgb };
    let built: { key: string; pass: SkyPass | null } = { key: "", pass: null };
    let wanted: { key: string; pass: SkyPass } | null = null;
    let building = false;
    async function build() {
        if (building || !wanted) return;
        building = true;
        const { key, pass } = wanted;
        wanted = null;
        try {
            if (cubePass?.pass !== pass)
                cubePass = { pass, cube: await pass.createCubePass({ samples: 8, scaled: true }) };
            const ibl = await irradiance;
            const encoder = device.createCommandEncoder({ label: "sternwarte:cloudsEnvironment" });
            cubePass.cube.encode(encoder, cube);
            // The scale it is written with, read as it is encoded: the next update may change it.
            const scale = pass.environmentScale;
            ibl.encode(encoder, cube);
            device.queue.submit([encoder.finish()]);
            const sh = await ibl.readSH();
            const at = (up: 1 | -1) => shIrradiance(sh, [0, 0, up]).map((v) => v / scale) as Rgb;
            // The sky's luminance along the horizon, averaged over the azimuths: the zonal terms at z = 0.
            const horizon = [0, 1, 2].map((k) =>
                Math.max((0.282095 * (sh[k] ?? 0) - 0.315392 * (sh[18 + k] ?? 0)) / scale, 0),
            );
            ambient = { sky: at(1), ground: at(-1), horizon: horizon as Rgb };
            built = { key, pass };
            requestRender();
        } catch (error) {
            // A pass destroyed since it was asked for is dropped quietly: the next one asked for is built.
            cubePass = null;
            if (!isAbort(error)) console.warn(error);
        } finally {
            building = false;
        }
        build();
    }

    // The volume's reach as last handed to the renderer, kept while the clouds in sight need more than a quarter of it:
    // flying up and down around a step does not make the sky pass again and again.
    let reach = 0;
    const reachFor = (needed: number) => {
        if (needed > reach || needed * 4 <= reach) reach = needed;
        return reach;
    };

    return {
        /** What the stars' renderer draws a frame of clouds with: the site's exposure and white balance, and the air's
         *  volume as far as clouds are seen. A designer's `patch` keeps its own fade. */
        frame(seen: SkyAt, patch = false) {
            const { stops, whiteBalance } = compensation(seen.sunDirection, seen.heightM);
            const exposed = { whiteBalance, exposureCompensation: stops };
            return patch
                ? exposed
                : { ...exposed, aerialReachKm: reachFor(aerialReach(seen.heightM, seen.model.planet.groundRadiusKm)) };
        },

        /** The clouds' light in the renderer's `over`: by the Sun while it reaches the highest cloud, by the Moon after. */
        light(seen: SkyAt, light: FrameLight): CloudLight {
            const key = `${seen.sunDirection} ${seen.moonDirection} ${seen.heightM}`;
            const stale = key !== built.key || light.sky !== built.pass;
            if (stale && (wanted?.key !== key || wanted.pass !== light.sky)) {
                wanted = { key, pass: light.sky };
                build();
            }
            const byMoon = seen.sunDirection[2] <= SUN_GONE && seen.moonDirection[2] > MOON_GONE;
            const lights = light.lights;
            const scale = seen.moonIlluminance / SUNLIGHT;
            return {
                byMoon,
                params: {
                    sunDirection: byMoon ? seen.moonDirection : seen.sunDirection,
                    sunIlluminance: (byMoon ? lights?.moonIlluminance : lights?.sunIlluminance) ?? [0, 0, 0],
                    skyIrradiance: ambient.sky,
                    groundIrradiance: ambient.ground,
                    horizonLuminance: ambient.horizon,
                    // The Moon's disc is drawn as the eye sees it, many stops darker than the night is exposed: a
                    // corona exposed as the night would outshine it. None by the Moon.
                    corona: byMoon ? false : DEFAULT_CORONA,
                    observerHeightM: seen.heightM,
                    horizonAltitude: apparentHorizon(seen.model, seen.heightM),
                    planetRadiusKm: seen.model.planet.groundRadiusKm,
                    ev100: light.ev100,
                },
                sunlightAt: byMoon ? (altitudeKm, elevation) => sunlightAt(altitudeKm, elevation, scale) : null,
            };
        },

        /** `exposed`, a frame as the renderer exposed it or something drawn into one, back in cd/m², the voxel pass'
         *  background. */
        background: (encoder: GPUCommandEncoder, exposed: GPUTexture, light: FrameLight) =>
            unexposed(encoder, exposed, light, "cloudsBackground"),

        /**
         * The test models into `exposed` before the clouds, lit by the frame's lights with its air in front, and what
         * the cloud passes take of them: the scene and its light back in cd/m². Nothing without a model.
         */
        models(
            encoder: GPUCommandEncoder,
            exposed: GPUTexture,
            seen: SkyAt,
            light: FrameLight,
            models: TestModels | null,
            writes?: (name: string) => GPURenderPassTimestampWrites | undefined,
        ): { scene?: GPUTexture; sceneLight?: GPUTexture } {
            const drawn = models?.encode(
                encoder,
                exposed,
                {
                    ...{ width: exposed.width, height: exposed.height, heightM: seen.heightM },
                    planetRadiusKm: seen.model.planet.groundRadiusKm,
                    ...{ sunDirection: seen.sunDirection, sunLux: light.lights?.sunIlluminance ?? [0, 0, 0] },
                    ...{ moonDirection: seen.moonDirection, moonLux: light.lights?.moonIlluminance ?? [0, 0, 0] },
                    ...{ ev100: light.ev100, aerial: light.sky.aerialPerspective ?? null },
                    ...{ fromSky: ambient.sky, fromGround: ambient.ground },
                },
                writes,
            );
            if (!drawn) return {};
            // The page's environment, which the models take the sky's light and reflections from, of this frame's sky.
            const key = `${seen.sunDirection} ${seen.moonDirection} ${seen.heightM}`;
            if (key !== announced.key || light.sky !== announced.pass) {
                announced = { key, pass: light.sky };
                const sunDirection = [...seen.sunDirection] as Rgb;
                skyViewChanged({
                    pass: light.sky,
                    sunDirection,
                    apparentSun: sunDirection,
                    sunAngularDiameter: seen.sunAngularDiameter,
                    observerHeightM: seen.heightM,
                });
            }
            return { scene: drawn.scene, sceneLight: unexposed(encoder, drawn.light, light, "cloudsSceneLight") };
        },

        /** The air in front of the clouds, the frame's sky pass' volume, where it has one. */
        aerialPerspective: (light: FrameLight) => light.sky.aerialPerspective ?? undefined,
    };
}
