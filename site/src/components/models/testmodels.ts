import type { AerialPerspectiveVolume } from "@himmelszelt/dunstkreis";
import { createSpecularPass, type SpecularPass } from "@himmelszelt/rundbild";
import { environment, needEnvironment, onEnvironment } from "../dunstkreis/atmosphere";
import { cameraBasis } from "../dunstkreis/skycamera";
import { frameHeight } from "../dunstkreis/skyframe";
import { fetchGlb, type GlbModel, loadGlb } from "./glb";
import { createModelPass, type MaterialMode } from "./modelpass";
import { TEST_MODELS, type TestModel } from "./models";

const DEG = Math.PI / 180;
// The SH basis' order 0 and z constants and the cosine lobe's weights for them, as rundbild's lighting.wgsl.
const SH_0 = 0.282095;
const SH_1 = 0.488603;
type Rgb = readonly number[];

/** What a figure tells the models: how to read its choices, ask for a frame, and the camera and place it flies. */
export interface ModelHost {
    choice: (name: string) => string;
    request: () => void;
    camera: { yaw: number; pitch: number; fov: number };
    flown: { eastKm: number; northKm: number };
}

/** A frame's light for the models: directions ENU, illuminance at the ground in lux, the exposure, the air in front. */
export interface ModelLight {
    width: number;
    height: number;
    heightM: number;
    planetRadiusKm: number;
    sunDirection: Rgb;
    sunLux: Rgb;
    moonDirection: Rgb;
    moonLux: Rgb;
    ev100: number;
    aerial: AerialPerspectiveVolume | null;
    /** The sky's and the ground's irradiance on a level surface, lux: the stand-in until the environment is built. */
    fromSky?: Rgb;
    fromGround?: Rgb;
}

/**
 * The owner's test models under `pnpm dev`, for any figure with the sky's environment on its page: the choice of a model
 * (`testModel`) and of its material (`modelMaterial`), the model fetched, placed on the ground and drawn into the frame
 * in the frame's light, its coefficients for the diffuse light, its cube map by rundbild's split sum for the glossy one.
 */
export async function createTestModels(device: GPUDevice, root: HTMLElement, host: ModelHost) {
    const { camera, flown } = host;
    const pass = await createModelPass(device);
    const height = frameHeight(root);
    let shown = "";
    let loading: AbortController | null = null;
    let model: { entry: TestModel; glb: GlbModel; placed: [number, number, number, number] } | null = null;
    let status = "";
    let specular: SpecularPass | null = null;
    let specularFor: GPUTexture | null = null;
    let lit = "by a stand-in";
    // Without the figure's own timer, timestamps of the model's passes of their own: read back a frame later.
    const timed = device.features.has("timestamp-query")
        ? {
              set: device.createQuerySet({ type: "timestamp", count: 4 }),
              resolve: device.createBuffer({ size: 32, usage: GPUBufferUsage.QUERY_RESOLVE | GPUBufferUsage.COPY_SRC }),
              read: device.createBuffer({ size: 32, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ }),
              state: "idle" as "idle" | "written" | "mapping",
              ms: [Number.NaN, Number.NaN],
          }
        : null;
    const ownWrites = (name: string): GPURenderPassTimestampWrites | undefined =>
        timed
            ? {
                  querySet: timed.set,
                  beginningOfPassWriteIndex: name === "models" ? 0 : 2,
                  endOfPassWriteIndex: name === "models" ? 1 : 3,
              }
            : undefined;
    function readTimes() {
        if (timed?.state !== "written") return;
        timed.state = "mapping";
        timed.read.mapAsync(GPUMapMode.READ).then(
            () => {
                const t = new BigInt64Array(timed.read.getMappedRange().slice(0));
                timed.read.unmap();
                timed.state = "idle";
                const span = (a: number) => Number((t[a + 1] ?? 0n) - (t[a] ?? 0n)) / 1e6;
                timed.ms = [span(0), t[3] ? span(2) : (timed.ms[1] ?? Number.NaN)];
            },
            () => {},
        );
    }

    needEnvironment(root);
    onEnvironment(async (env) => {
        if (!env.cube) return;
        specular ??= await createSpecularPass(device, {
            size: 128,
            quality: "medium",
            cubified: env.cubified ?? false,
        });
        const encoder = device.createCommandEncoder({ label: "sternwarte:modelSpecular" });
        specular.encode(encoder, env.cube);
        device.queue.submit([encoder.finish()]);
        specularFor = env.cube;
        host.request();
    });

    // The ground under (east, north) in meters: the model's surface where it is there, else the planet's.
    function groundAt(east: number, north: number) {
        if (!model) return 0;
        const [x, y, z, s] = model.placed;
        const on = model.glb.surfaceAt((east - x) / s, (north - y) / s);
        return Number.isNaN(on) ? 0 : Math.max(z + s * on, 0);
    }

    // The camera where the model reads well from the ground, looking at it.
    function view(entry: TestModel, glb: GlbModel, placed: readonly number[]) {
        const [x, y, z, s] = placed as [number, number, number, number];
        const middle = [0, 1, 2].map((k) => (placed[k] ?? 0) + (s * ((glb.min[k] ?? 0) + (glb.max[k] ?? 0))) / 2);
        const top = z + s * glb.max[2];
        const { distanceM, from, heightM = 2, fov = 70 } = entry.view;
        const eye = [
            (middle[0] ?? x) + distanceM * Math.sin(from * DEG),
            (middle[1] ?? y) + distanceM * Math.cos(from * DEG),
        ];
        flown.eastKm = (eye[0] ?? 0) / 1000;
        flown.northKm = (eye[1] ?? 0) / 1000;
        const ground = groundAt(eye[0] ?? 0, eye[1] ?? 0);
        height.set(ground + heightM);
        // Aimed a little under the middle of what stands over the eye, a floating model at its middle.
        const aim = entry.baseM ? (middle[2] ?? 0) : 0.4 * Math.max(top - heightM, 0);
        Object.assign(camera, {
            yaw: Math.atan2((middle[0] ?? 0) - (eye[0] ?? 0), (middle[1] ?? 0) - (eye[1] ?? 0)),
            pitch: Math.atan2(aim - ground - heightM, distanceM),
            fov: fov * DEG,
        });
    }

    async function choose(name: string) {
        loading?.abort();
        loading = null;
        pass.setModel(null);
        model = null;
        status = "";
        const entry = TEST_MODELS[name];
        if (!entry) return host.request();
        const abort = new AbortController();
        loading = abort;
        try {
            const file = await fetchGlb(
                `/test-scenes/${encodeURIComponent(entry.file)}`,
                (share) => {
                    status = ` · loading ${entry.file} ${Math.round(share * 100)} %`;
                    host.request();
                },
                abort.signal,
            );
            if (loading !== abort) return;
            const glb = loadGlb(device, file, () => host.request(), entry.skip);
            const [lo, hi] = [glb.min, glb.max];
            const s =
                entry.scale ??
                (entry.heightM
                    ? entry.heightM / (hi[2] - lo[2])
                    : (entry.acrossM ?? 100) / Math.max(hi[0] - lo[0], hi[1] - lo[1]));
            const placed: [number, number, number, number] = [
                (-s * (lo[0] + hi[0])) / 2,
                (-s * (lo[1] + hi[1])) / 2,
                (entry.baseM ?? 0) - s * lo[2],
                s,
            ];
            pass.setModel(glb);
            model = { entry, glb, placed };
            const size = [0, 1, 2].map((k) => (s * ((hi[k] ?? 0) - (lo[k] ?? 0))).toFixed(0)).join(" × ");
            const { vertices, triangles, draws, credit } = glb.stats;
            status = ` · ${entry.file}: ${size} m, ${(triangles / 1e6).toFixed(2)} M triangles, ${vertices} vertices, ${draws} draws; ${credit}`;
            view(entry, glb, placed);
            glb.textures.then(() => host.request());
        } catch (error) {
            if (loading === abort) status = ` · ${entry.file} failed: ${(error as Error).message}`;
        }
        host.request();
    }

    // For scripts: the view set in degrees, km and meters over the ground or the model, as `root.heroModels.look`;
    // `plain` draws without shadows and normal maps, `msaa: false` with one sample a pixel, for comparisons.
    type Look = {
        camera?: { yaw?: number; pitch?: number; fov?: number };
        flown?: number[];
        height?: number;
        plain?: boolean;
        msaa?: boolean;
    };
    const look = (s: Look) => {
        for (const [key, degrees] of Object.entries(s.camera ?? {})) Object.assign(camera, { [key]: degrees * DEG });
        if (s.flown) [flown.eastKm, flown.northKm] = s.flown as [number, number];
        if (s.plain !== undefined) pass.setPlain(s.plain);
        if (s.msaa !== undefined) pass.setSamples(s.msaa);
        if (s.height) height.set(groundAt(flown.eastKm * 1000, flown.northKm * 1000) + s.height);
        host.request();
    };
    Object.assign(root, { heroModels: { look } });

    const chosen = () => host.choice("testModel") || "none";
    return {
        status() {
            if (!model) return status;
            const [pass, shadows] = timed?.ms ?? [];
            const times = Number.isFinite(pass) ? `; model pass ${pass?.toFixed(2)} ms` : "";
            const map = Number.isFinite(shadows) ? `, its shadow map ${shadows?.toFixed(2)} ms when drawn` : "";
            return `${status}; the sky's light ${lit}${times}${map}`;
        },
        /** Follows the choice of model, before a frame. */
        follow() {
            readTimes();
            if (chosen() === shown) return;
            shown = chosen();
            choose(shown);
        },
        /**
         * Draws the model into `target`, the frame exposed (rgba16float, render attachment and texture), in `light`;
         * returns the scene for gewoelk's passes and its light with its coverage, exposed, or null without a model.
         */
        encode(
            encoder: GPUCommandEncoder,
            target: GPUTexture,
            light: ModelLight,
            writes?: (name: string) => GPURenderPassTimestampWrites | undefined,
        ) {
            if (!model) return null;
            const own = !writes && timed?.state === "idle";
            const exposure = 1 / (1.2 * 2 ** light.ev100);
            const sky = new Float32Array(27);
            const scale = environment.scale || 1;
            const sh = environment.sky?.pass ? environment.sh : null;
            const scaled = specular && specularFor === environment.cube ? specular : null;
            lit = sh ? `by the environment${scaled ? ", reflected by the split sum" : ""}` : "by a stand-in";
            if (sh) {
                for (let i = 0; i < 27; i++) sky[i] = ((sh[i] ?? 0) / scale) * exposure;
            } else {
                // A level sky above and ground below, as two terms of the coefficients.
                for (let c = 0; c < 3; c++) {
                    const [up, down] = [light.fromSky?.[c] ?? 0, light.fromGround?.[c] ?? 0];
                    sky[c] = (((up + down) / 2) * exposure) / (Math.PI * SH_0);
                    sky[6 + c] = (((up - down) / 2) * exposure) / ((2 * Math.PI) / 3) / SH_1;
                }
            }
            const drawn = pass.encode(
                encoder,
                target,
                {
                    basis: cameraBasis(camera, light.width / light.height),
                    eyeM: [flown.eastKm * 1000, flown.northKm * 1000, light.heightM],
                    planetRadiusM: light.planetRadiusKm * 1000,
                    placed: model.placed,
                    sunDirection: light.sunDirection,
                    sunLight: light.sunLux.map((e) => e * exposure),
                    moonDirection: light.moonDirection,
                    moonLight: light.moonLux.map((e) => e * exposure),
                    sky,
                    material: (host.choice("modelMaterial") || "textured") as MaterialMode,
                    aerial: light.aerial,
                    exposure,
                    specular: scaled
                        ? { prefiltered: scaled.prefiltered, splitSum: scaled.splitSum, scale: exposure / scale }
                        : null,
                },
                writes ?? (own ? ownWrites : undefined),
            );
            if (own && timed && drawn) {
                encoder.resolveQuerySet(timed.set, 0, 4, timed.resolve, 0);
                encoder.copyBufferToBuffer(timed.resolve, 0, timed.read, 0, 32);
                timed.state = "written";
            }
            return drawn;
        },
    };
}
export type TestModels = Awaited<ReturnType<typeof createTestModels>>;
