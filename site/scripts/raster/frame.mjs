// One frame as a renderer would run it with today's public API, in either setting: the passes of every package made
// once (twice, for the variant that skips covered pixels), the moments of day and night, and the faked scene.

import { readFileSync } from "node:fs";
import {
    airAt,
    airTable,
    createAirTexture,
    createSkyPass,
    liftedDirection,
    precomputeAtmosphere,
} from "@himmelszelt/dunstkreis";
import {
    cloudQuality,
    createCloudPass,
    createLayeredCloudPass,
    DEFAULT_CLOUD_PARAMS,
    DEFAULT_CLOUDSCAPE,
    WEATHER,
} from "@himmelszelt/gewoelk";
import { createDisplayPass, createMeterPass, localAdaptation } from "@himmelszelt/helldunkel";
import {
    createMoonMaps,
    createMoonPass,
    earthshineIlluminance,
    horizonZ,
    MOON_MAPS,
    moonEV100,
    moonIlluminance,
    moonOrientation,
    refractionTable,
    SUN_ILLUMINANCE,
} from "@himmelszelt/nachtgestirn";
import { createCubeTexture, createIrradiancePass } from "@himmelszelt/rundbild";
import { createMilkyWay, createStarsPass, loadCatalog, MILKY_WAY_MAPS } from "@himmelszelt/sternenheer";
import { direction, moonInView, NEAR_M } from "./camera.mjs";
import { decodeImage, textureBytes, tracked } from "./gpu.mjs";
import { createSkip } from "./skip.mjs";

const exposureOf = (ev100) => 1 / (1.2 * 2 ** ev100);
const DEG = Math.PI / 180;

/** The moments: where the Sun stands, the frame's EV100, the clouds and what of the night shows. */
export const MOMENTS = {
    day: { sun: direction(150, 35), ev100: 14, clouds: "layered", what: "Sun 35° up, scattered clouds, layered model" },
    sunset: { sun: direction(255, 1), ev100: 11, clouds: "layered", what: "Sun 1° up in the west, scattered clouds" },
    night: { sun: direction(0, -30), ev100: -9, stars: true, what: "moonless, stars and Milky Way" },
    moon: { sun: direction(0, -30), ev100: -6, stars: true, moon: true, what: "the Moon in view, gibbous, 0.12 lux" },
    dayVoxel: { sun: direction(150, 35), ev100: 14, clouds: "voxel", what: "the day with the voxel model" },
};

/** The frame's stages in the encoder's order: each package's work, and the harness' two composing steps. */
export const STAGES = [
    "update",
    "lights",
    "sky",
    "stars",
    "moon",
    "merge",
    "aerial",
    "clouds",
    "over",
    "meter",
    "display",
];

export async function createFrame(device) {
    const usage = GPUTextureUsage.STORAGE_BINDING | GPUTextureUsage.TEXTURE_BINDING;
    const memory = {};
    const account = (name) => {
        memory[name] ??= { live: 0 };
        return memory[name];
    };
    const skip = createSkip(device);
    const luts = await precomputeAtmosphere(tracked(device, account("dunstkreis tables")));
    // The frame's layer; the lens' veil still in it, as in every run of this bench so far.
    const skyOptions = {
        luts,
        output: "scene",
        veil: 0.005,
        moonlight: true,
        moonVeil: false,
        aerialPerspective: { maxDistanceKm: 64 },
    };
    const stars = {
        catalog: await loadCatalog(),
        milkyWay: createMilkyWay(
            tracked(device, account("sternenheer maps")),
            await decodeImage(MILKY_WAY_MAPS.small.url),
        ),
    };
    const moonFiles = MOON_MAPS["512"];
    const moonMaps = createMoonMaps(tracked(device, account("nachtgestirn maps")), {
        color: await decodeImage(moonFiles.color),
        heights: await decodeImage(moonFiles.heights),
        meanReflectance: moonFiles.meanReflectance,
        meanColor: moonFiles.meanColor,
    });
    const quality = cloudQuality("medium");
    const atmosphere = {
        atmosphereBuffer: luts.atmosphereBuffer,
        transmittance: luts.transmittance,
        sampler: luts.sampler,
    };

    // The passes, once as they are and once with their per-pixel entry points skipping covered pixels.
    const make = async (skipping) => {
        const d = (name) => tracked(device, skipping ? { live: 0 } : account(name), skipping ? skip : null);
        const sky = await createSkyPass(d("dunstkreis sky"), skyOptions);
        const aerial = await sky.createAerialPerspectivePass();
        const starsPass = await createStarsPass(d("sternenheer stars"), {
            format: "rgba16float",
            toneMap: false,
            background: false,
            catalog: stars.catalog,
            milkyWay: stars.milkyWay,
        });
        const moon = await createMoonPass(d("nachtgestirn moon"), {
            format: "rgba16float",
            toneMap: false,
            background: false,
            maps: moonMaps,
            samples: 4,
        });
        const layered = await createLayeredCloudPass(d("gewoelk layered"), {
            format: "rgba16float",
            toneMap: false,
            background: false,
            quality: quality.layered,
        });
        const voxel = await createCloudPass(d("gewoelk voxel"), {
            format: "rgba16float",
            toneMap: false,
            background: false,
            ...quality.voxel,
            keyframes: false,
            atmosphere,
        });
        return { sky, aerial, stars: starsPass, moon, layered, voxel };
    };
    const plain = await make(false);
    const skipped = await make(true);
    const cube = createCubeTexture(tracked(device, account("rundbild environment")), 128);
    const cubePass = await plain.sky.createCubePass();
    let irradiance = null;
    try {
        irradiance = await createIrradiancePass(tracked(device, account("rundbild environment")));
    } catch (error) {
        console.error(`rundbild's irradiance pass failed, its rows are left out: ${error.message}`);
    }
    const meter = await createMeterPass(tracked(device, account("helldunkel meter")), { source: "2d" });
    const display = await createDisplayPass(tracked(device, account("helldunkel display")));

    // The harness' own passes: the scene, its mask and depth, and the two composing steps.
    const module = (file) =>
        device.createShaderModule({ code: readFileSync(new URL(file, import.meta.url), "utf8"), label: file });
    const sceneModule = module("scene.comp.wgsl");
    const scenePipeline = device.createComputePipeline({ layout: "auto", compute: { module: sceneModule } });
    const maskPipeline = device.createComputePipeline({
        layout: "auto",
        compute: { module: module("mask.comp.wgsl") },
    });
    const depthModule = module("depth.frag.wgsl");
    const depthPipeline = device.createRenderPipeline({
        layout: "auto",
        vertex: { module: depthModule },
        fragment: { module: depthModule, targets: [] },
        depthStencil: { format: "depth32float", depthWriteEnabled: true, depthCompare: "always" },
    });
    const frameModule = module("frame.comp.wgsl");
    const mergePipeline = device.createComputePipeline({
        layout: "auto",
        compute: { module: frameModule, entryPoint: "rzMerge" },
    });
    const overPipeline = device.createComputePipeline({
        layout: "auto",
        compute: { module: frameModule, entryPoint: "rzOver" },
    });
    const sceneUniform = device.createBuffer({ size: 144, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
    const frameUniform = device.createBuffer({ size: 16, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
    const overUniform = device.createBuffer({ size: 16, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
    const blank = device.createTexture({ size: [1, 1], format: "rgba16float", usage });
    const blankMask = device.createTexture({ size: [1, 1], format: "r32uint", usage });

    // Per size: the layers between the passes, the faked scene and its mask.
    let size = null;
    let targets = null;
    const resize = (width, height) => {
        if (size?.[0] === width && size[1] === height) return;
        if (targets) for (const t of Object.values(targets)) t.destroy();
        const texture = (format, extra = 0) =>
            device.createTexture({ size: [width, height], format, usage: usage | extra });
        targets = {
            sky: texture("rgba16float"),
            stars: texture("rgba16float"),
            moon: texture("rgba16float"),
            merged: texture("rgba16float"),
            aerial: texture("rgba16float"),
            clouds: texture("rgba16float"),
            scene: texture("rgba16float"),
            display: texture("rgba8unorm", GPUTextureUsage.COPY_SRC),
            color: texture("rgba16float"),
            sceneDepth: texture("r32float", GPUTextureUsage.COPY_SRC),
            depth: device.createTexture({
                size: [width, height],
                format: "depth32float",
                usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.RENDER_ATTACHMENT,
            }),
            mask: texture("r32uint", GPUTextureUsage.COPY_SRC),
        };
        size = [width, height];
    };

    // The air for the stars and the Moon, by the observer's height, traced once on the CPU.
    const airs = new Map();
    const airFor = (heightM) => {
        let air = airs.get(heightM);
        if (!air) {
            const table = airTable(luts.model, heightM);
            air = { table, texture: createAirTexture(device, table) };
            airs.set(heightM, air);
        }
        return air;
    };

    // The light at the observer per moment, read back from the sky pass once: the scene and the clouds are lit by it.
    const lights = new Map();
    const lightFor = async (name, heightM) => {
        const key = `${name} ${heightM}`;
        if (lights.has(key)) return lights.get(key);
        const m = MOMENTS[name];
        const north = [1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 1, 0, 0];
        const camera = { inverseViewProjection: north, size: [0, 0], originKm: [0, 0, heightM / 1000], ev100: m.ev100 };
        plain.sky.update({ sunDirection: m.sun, camera, moonIlluminance: 0 });
        const read = await plain.sky.readLights();
        const light = { sun: read.sunIlluminance, sky: read.skyIrradiance };
        lights.set(key, light);
        return light;
    };

    /** Draws the faked scene for case `c` into the size's targets, untimed, and reads its mask back for the stats. */
    async function prepareScene(c) {
        resize(c.width, c.height);
        const m = MOMENTS[c.moment];
        const light = await lightFor(c.moment, c.heightM);
        const moonLux = m.moon ? 0.12 : 0;
        const sunLux = m.sun[2] > -0.02 ? light.sun : [moonLux, moonLux * 0.95, moonLux * 0.85];
        const sunDirection = m.sun[2] > -0.02 ? m.sun : c.moonDirection;
        const skyLux = m.sun[2] > -0.02 ? light.sky : [moonLux * 0.1, moonLux * 0.1, moonLux * 0.12];
        const data = new Float32Array(36);
        data.set(c.camera.inverseViewProjection, 0);
        data.set(
            [
                ...c.eyeM,
                NEAR_M,
                ...sunDirection,
                exposureOf(m.ev100),
                ...sunLux,
                80000,
                ...skyLux,
                0,
                ...c.camera.forward,
                0,
            ],
            16,
        );
        device.queue.writeBuffer(sceneUniform, 0, data);
        const encoder = device.createCommandEncoder();
        let pass = encoder.beginComputePass();
        pass.setPipeline(scenePipeline);
        pass.setBindGroup(
            0,
            device.createBindGroup({
                layout: scenePipeline.getBindGroupLayout(0),
                entries: [
                    { binding: 0, resource: { buffer: sceneUniform } },
                    { binding: 1, resource: targets.color.createView() },
                    { binding: 2, resource: targets.sceneDepth.createView() },
                ],
            }),
        );
        pass.dispatchWorkgroups(Math.ceil(c.width / 8), Math.ceil(c.height / 8));
        pass.end();
        pass = encoder.beginComputePass();
        pass.setPipeline(maskPipeline);
        pass.setBindGroup(
            0,
            device.createBindGroup({
                layout: maskPipeline.getBindGroupLayout(0),
                entries: [
                    { binding: 0, resource: targets.sceneDepth.createView() },
                    { binding: 1, resource: targets.mask.createView() },
                ],
            }),
        );
        pass.dispatchWorkgroups(Math.ceil(c.width / 8), Math.ceil(c.height / 8));
        pass.end();
        const render = encoder.beginRenderPass({
            colorAttachments: [],
            depthStencilAttachment: {
                view: targets.depth.createView(),
                depthClearValue: 0,
                depthLoadOp: "clear",
                depthStoreOp: "store",
            },
        });
        render.setPipeline(depthPipeline);
        render.setBindGroup(
            0,
            device.createBindGroup({
                layout: depthPipeline.getBindGroupLayout(0),
                entries: [{ binding: 0, resource: targets.sceneDepth.createView() }],
            }),
        );
        render.draw(3);
        render.end();
        let readback = null;
        if (c.readMask) {
            const bytesPerRow = Math.ceil((c.width * 4) / 256) * 256;
            readback = device.createBuffer({
                size: bytesPerRow * c.height,
                usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST,
            });
            encoder.copyTextureToBuffer({ texture: targets.sceneDepth }, { buffer: readback, bytesPerRow }, [
                c.width,
                c.height,
            ]);
            device.queue.submit([encoder.finish()]);
            await readback.mapAsync(GPUMapMode.READ);
            const depth = new Float32Array(readback.getMappedRange().slice(0));
            readback.destroy();
            return { depth, stride: bytesPerRow / 4 };
        }
        device.queue.submit([encoder.finish()]);
        return null;
    }

    /** What the passes are told for case `c`: built once per case, then the same every frame unless it moves. */
    function paramsFor(c, frame) {
        const m = MOMENTS[c.moment];
        const [azimuth, altitude] = [Math.atan2(m.sun[0], m.sun[1]) / DEG, Math.asin(m.sun[2]) / DEG];
        // A hundredth of a degree a frame, back every 64 frames: the Sun stays where the still case has it.
        const sun = c.moving === "sun" ? direction(azimuth + (frame % 64) * 0.01, altitude) : m.sun;
        const camera = c.moving === "camera" ? c.cameraAt(frame) : c.camera;
        return { m, sun, camera };
    }

    /** Records one frame of case `c` into `encoder`, setting `timer.stage` before each package's work. */
    function draw(encoder, c, timer, frame) {
        const passes = c.skip ? skipped : plain;
        skip.mask = c.skip ? targets.mask : null;
        const { m, sun, camera } = paramsFor(c, frame);
        const view = {
            inverseViewProjection: camera.inverseViewProjection,
            projectionDistance: camera.projectionDistance,
        };
        const air = airFor(c.heightM);
        const moonShown = liftedDirection(air.table, c.moonDirection);
        const ground = horizonZ(c.heightM);

        timer.stage = "update";
        passes.sky.update(
            {
                // A reversed depth buffer over a scene in meters; the sun disc held at twice white by default.
                camera: {
                    ...view,
                    size: [c.width, c.height],
                    originKm: [0, 0, c.heightM / 1000],
                    ev100: m.ev100,
                    clearDepth: 0,
                    metersPerUnit: 1,
                },
                sunDirection: sun,
                moonDirection: c.moonDirection,
                moonIlluminance: m.moon ? c.moonLux : 0,
                moonAngularDiameter: m.moon ? 0.52 : 0,
            },
            encoder,
        );
        if (c.moving === "sun" && irradiance) {
            timer.stage = "lights";
            cubePass.encode(encoder, cube);
            irradiance.encode(encoder, cube);
        }
        timer.stage = "sky";
        passes.sky.encode(encoder, targets.sky);
        if (m.stars) {
            timer.stage = "stars";
            passes.stars.update({
                ...view,
                skyRotation: c.skyRotation,
                years: 26.9,
                ev100: m.ev100,
                horizonZ: ground,
                occluder: m.moon ? { direction: moonShown, angularDiameter: 0.52 } : null,
                air: { texture: air.texture, horizon: air.table.horizon },
                milkyWay: 1,
            });
            passes.stars.encode(encoder, targets.stars);
        }
        if (m.moon) {
            timer.stage = "moon";
            passes.moon.update({ ...c.moonParams, ...view, ev100: m.ev100, horizonZ: ground });
            passes.moon.encode(encoder, targets.moon);
        }
        timer.stage = "merge";
        device.queue.writeBuffer(
            frameUniform,
            0,
            new Uint32Array([m.stars ? 1 : 0, m.moon ? 1 : 0, c.raster ? 1 : 0, 0]),
        );
        let pass = encoder.beginComputePass({ label: "harness:merge" });
        pass.setPipeline(mergePipeline);
        pass.setBindGroup(
            0,
            device.createBindGroup({
                layout: mergePipeline.getBindGroupLayout(0),
                entries: [
                    { buffer: frameUniform },
                    targets.sky.createView(),
                    (m.stars ? targets.stars : blank).createView(),
                    (m.moon ? targets.moon : blank).createView(),
                    (c.raster ? targets.color : blank).createView(),
                    (c.raster ? targets.sceneDepth : blankDepth()).createView(),
                    targets.merged.createView(),
                ].map((resource, binding) => ({ binding, resource })),
            }),
        );
        pass.dispatchWorkgroups(Math.ceil(c.width / 8), Math.ceil(c.height / 8));
        pass.end();
        let behind = targets.merged;
        if (c.raster) {
            timer.stage = "aerial";
            passes.aerial.encode(encoder, targets.aerial, { color: targets.merged, depth: targets.depth });
            behind = targets.aerial;
        }
        let shown = behind;
        if (m.clouds) {
            timer.stage = "clouds";
            const clouds = cloudParams(c, m, sun, view);
            if (m.clouds === "layered") {
                passes.layered.update(clouds.layered, encoder);
                passes.layered.encode(encoder, targets.clouds);
            } else {
                passes.voxel.update(clouds.voxel, encoder);
                passes.voxel.encode(encoder, targets.clouds);
            }
            timer.stage = "over";
            device.queue.writeBuffer(overUniform, 0, new Uint32Array([0, 0, 0, c.skip ? 1 : 0]));
            pass = encoder.beginComputePass({ label: "harness:over" });
            pass.setPipeline(overPipeline);
            pass.setBindGroup(
                0,
                device.createBindGroup({
                    layout: overPipeline.getBindGroupLayout(0),
                    entries: [
                        { buffer: overUniform },
                        targets.clouds.createView(),
                        behind.createView(),
                        (c.skip ? targets.mask : blankMask).createView(),
                        targets.scene.createView(),
                    ].map((resource, binding) => ({ binding, resource })),
                }),
            );
            pass.dispatchWorkgroups(Math.ceil(c.width / 8), Math.ceil(c.height / 8));
            pass.end();
            shown = targets.scene;
        }
        timer.stage = "meter";
        meter.encode(encoder, shown, { maxSize: 256, exposure: exposureOf(m.ev100), frame });
        timer.stage = "display";
        display.encode(encoder, shown, targets.display, { frame });
    }

    let depthBlank = null;
    const blankDepth = () => {
        depthBlank ??= device.createTexture({ size: [1, 1], format: "r32float", usage });
        return depthBlank;
    };

    // The clouds' light as the hero takes it from dunstkreis' readings, and what they move by.
    function cloudParams(c, m, sun, view) {
        const light = lights.get(`${c.moment} ${c.heightM}`) ?? { sun: [1e5, 1e5, 1e5], sky: [2e4, 2e4, 2e4] };
        const ground = light.sun.map((e, i) => 0.2 * (e * Math.max(sun[2], 0) + light.sky[i]));
        const horizon = light.sky.map((e) => e / Math.PI);
        const common = {
            ...view,
            sunDirection: sun,
            sunIlluminance: light.sun,
            skyIrradiance: light.sky,
            horizonLuminance: horizon,
            groundIrradiance: ground,
            observerHeightM: c.heightM,
            ev100: m.ev100,
            timeS: 3600,
        };
        return {
            layered: { ...common, weather: "scattered", evolution: 0, ...quality.clearing, march: quality.march },
            voxel: {
                ...DEFAULT_CLOUD_PARAMS,
                ...common,
                planetRadiusKm: luts.model.planet.groundRadiusKm,
                cloudscape: {
                    ...DEFAULT_CLOUDSCAPE,
                    ...WEATHER.scattered.cloudscape,
                    evolution: 0,
                    ...quality.clearing,
                },
            },
        };
    }

    /** The Moon's parameters for a case: gibbous, lit from 50° off the line to Earth, through the air at its height. */
    function moonFor(c) {
        const d = c.moonDirection;
        const side = [d[1], -d[0], 0];
        const s = Math.hypot(...side) || 1;
        const phase = 50;
        const k = Math.tan((180 - phase) * DEG);
        const toSun = [-d[0] + (side[0] / s) * k, -d[1] + (side[1] / s) * k, -d[2]].map(
            (v, _, a) => v / Math.hypot(...a),
        );
        const air = airFor(c.heightM);
        const bend = (altitude) => airAt(air.table, altitude)?.bend ?? null;
        const through = (altitude) => airAt(air.table, altitude)?.transmittance ?? null;
        const lux = moonIlluminance(phase);
        const ev100 = MOMENTS[c.moment].ev100;
        return {
            lux,
            params: {
                direction: d,
                angularDiameter: 0.52,
                sunDirection: toSun,
                sunIlluminance: SUN_ILLUMINANCE,
                earthshine: earthshineIlluminance(180 - phase, 384400),
                orientation: moonOrientation({
                    direction: d,
                    libration: { longitude: 0, latitude: 0 },
                    positionAngleOfAxis: 0,
                    parallacticAngle: 0,
                }),
                exposureCompensation: localAdaptation(ev100, moonEV100(phase, 0.82)),
                albedoMap: true,
                relief: true,
                shadows: true,
                refraction: refractionTable(d, 0.52, bend, through),
            },
        };
    }

    /** The bytes of the layers between the passes at a size, by what each setting uses. */
    function layerBytes(width, height) {
        const one = (format) => textureBytes({ width, height, depthOrArrayLayers: 1, mipLevelCount: 1, format });
        return {
            "sky layer": one("rgba16float"),
            "stars layer": one("rgba16float"),
            "moon layer": one("rgba16float"),
            "clouds layer": one("rgba16float"),
            "aerial target": one("rgba16float"),
            "engine color + depth": one("rgba16float") + one("depth32float"),
        };
    }

    /** The displayed frame as RGBA bytes, to look at. */
    async function readDisplay() {
        const [width, height] = size;
        const bytesPerRow = Math.ceil((width * 4) / 256) * 256;
        const buffer = device.createBuffer({
            size: bytesPerRow * height,
            usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST,
        });
        const encoder = device.createCommandEncoder();
        encoder.copyTextureToBuffer({ texture: targets.display }, { buffer, bytesPerRow }, [width, height]);
        device.queue.submit([encoder.finish()]);
        await buffer.mapAsync(GPUMapMode.READ);
        const rows = new Uint8Array(buffer.getMappedRange());
        const data = new Uint8Array(width * height * 4);
        for (let y = 0; y < height; y++)
            data.set(rows.subarray(y * bytesPerRow, y * bytesPerRow + width * 4), y * width * 4);
        buffer.destroy();
        return { width, height, data };
    }

    return {
        readDisplay,
        prepareScene,
        draw,
        moonFor,
        airFor,
        lightFor,
        starsInputs: () => stars,
        memory,
        layerBytes,
        skippedPipelines: () => skip.patched,
        hasIrradiance: () => irradiance !== null,
        resize,
        inMoonView: moonInView,
    };
}
