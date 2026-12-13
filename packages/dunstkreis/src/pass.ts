import type { WhiteBalance } from "@himmelszelt/helldunkel";
import type { Camera, Lights, Vec3 } from "../../../reisszeug/hz.js";
import type { AtmosphereModel, PrecomputedTextureConfig, QualityLevel } from "./model.js";

/**
 * The precomputed lookup tables, owned by this package. Recomputed only when the model parameters change, not
 * per frame.
 */
export interface AtmosphereLUTs {
    /** The GPU bytes it owns now, textures and buffers as made; 0 once destroyed. */
    readonly memoryBytes: number;
    readonly model: AtmosphereModel;
    readonly config: PrecomputedTextureConfig;
    /** The quality level the tables were made at, which a sky pass on them takes over by default; null where a
     *  `config` of one's own set their sizes. */
    readonly quality: QualityLevel | null;
    readonly transmittance: GPUTexture;
    /** The multiple scattering, log2-encoded so the linear filter interpolates it geometrically: a texel read from it
     *  is decoded by `dkMultiScatteringDecode` in `wgsl.lut`, as the passes do. */
    readonly multiScattering: GPUTexture;
    /** The sampler the tables are read with, and the model packed as the shaders take it, for the passes to reuse. */
    readonly sampler: GPUSampler;
    readonly atmosphereBuffer: GPUBuffer;
    /** Frees the tables; idempotent. A pass made on them must not be used after. */
    destroy(): void;
}

/** Everything that can change per frame. Every field has a default, so `update` takes any part of it. */
export interface SkyParams {
    /**
     * The frame's camera, as every himmelszelt pass takes it (`Camera`): the matrix that turns pixels back into rays,
     * the target's size, the bend towards a fisheye, the eye's height through `position`, `originKm` and
     * `metersPerUnit`, held within 1 m and 408 km, and the exposure's `ev100`. Above the atmosphere the sky is
     * raymarched per pixel instead of looked up, and the planet shows, lit by the Sun. By default a camera looking
     * north with a 90° field of view from 1 m up at EV100 14, at the target's own size.
     */
    camera: Camera;
    /**
     * Unit vector towards the Sun in the observer's ENU frame (x east, y north, z up), as `@himmelszelt/sternzeit`'s
     * `sun.direction` returns it. The true (geometric) direction: the pass bends the view rays by the model's
     * refractivity, and an already refracted direction would lift the Sun twice. [0, 0, 1] by default, overhead.
     */
    sunDirection: Vec3;
    /** The Sun's apparent angular diameter, in degrees, as `@himmelszelt/sternzeit`'s `sun.angularDiameter` returns
     *  it. 0.533 by default. */
    sunAngularDiameter: number;
    /** Towards the Moon, its true direction like `sunDirection`, for a sky pass made with `moonlight` and for a solar
     *  eclipse. [0, 0, -1] by default, underfoot. */
    moonDirection: Vec3;
    /**
     * The Moon's illuminance above the air, in lux, for a sky pass made with `moonlight`: some 0.3 at full Moon, as
     * `@himmelszelt/nachtgestirn`'s `moonIlluminance` gives it. One number, where light is per channel elsewhere: the
     * sky by moonlight is the sky by day at that share of the Sun's light, marched at the model's four wavelengths,
     * which a color could not be put into. 0 by default, none.
     */
    moonIlluminance: number;
    /**
     * The Moon's apparent angular diameter, in degrees, as the observer sees it, with `moonDirection`: a solar eclipse
     * wherever the Moon stands before the Sun. Its disc hides the sun disc behind it, the Sun's light at the observer
     * falls by the share of the disc it covers, and so does the sky's, by what each point of the air sees of the Sun:
     * under the Moon's shadow the sky goes as dark as dusk, lit from the air outside, with a glow all round the horizon.
     * The Moon's distance is taken from the diameter. 0 by default, no Moon in the way.
     */
    moonAngularDiameter: number;
    /**
     * Stops added to the metered exposure of a pass made with `autoExposure`: +1 is twice as bright. 0 by default. A
     * ramp over the day, darker towards the night, is a function of the Sun's altitude an application sets here.
     */
    exposureCompensation: number;
    /**
     * The EV100s a pass made with `autoExposure` may expose with, after the compensation, [4, 20] by default. The
     * lower bound keeps night dark: exposed like day, a night sky would look like one. The day meters around 14, a
     * sunset around 12, and twilight follows down to 4, the Sun 6° down, the end of civil twilight.
     */
    autoExposureRange: readonly [min: number, max: number];
    /**
     * What the sun disc's brightest channel stops at, its color kept, as a multiple of display white, the stored value
     * 1: every pixel of the disc's edge is far above white, however little of it the disc covers, and through a later
     * tone curve the edge comes out hard. In an "rgba16float" scene layer 2 by default, twice the white of a display
     * without headroom; the light above it is lost to a meter that reads the layer. 0 for none: the disc at its 1.6
     * billion cd/m², held only to what the format stores. 0 by default in "rgba32float", which holds cd/m² at an
     * exposure of 1, and in display output, where the pass curves sky and disc apart.
     */
    sunDiscCeiling: number;
    /**
     * The white balance of display output, helldunkel's `whiteBalance(white)`: a 3x3 matrix over linear sRGB,
     * column-major, applied to the sky and the sun disc before the exposure. Free per frame, unlike the rest of the
     * `display` group, since the light's color follows the Sun; the group's own by default. Scene output takes none.
     */
    whiteBalance: WhiteBalance;
    /** What the sky grid is drawn in, for a pass made with `skyGrid`: the stored value, 1 by default, white on a
     *  display. In scene output a later pass exposes, the value it shows as the gray wanted. */
    skyGridInk: number;
    /** Device pixels per CSS pixel, `devicePixelRatio`, so the sky grid keeps its size on screen. 1 by default. */
    pixelRatio: number;
}

/** A sky cube map's settings, fixed when its pass is made. */
export interface SkyCubePassOptions {
    /** "rgba16float", the default, or "rgba32float", which the sun disc needs, being far brighter than half floats
     *  hold. */
    format?: "rgba16float" | "rgba32float";
    /** Rays per texel, spread over it by the R2 sequence, 1 by default: more smooth the edges a texel straddles, the
     *  horizon's and the sun disc's, and cost as many times the rays. 8 smooths them for a background or export. */
    samples?: number;
    /**
     * Spread the texels evenly over the sphere, as osgHimmel's `CubeMappedHimmel` did: sample it with
     * `rbCubeFromSphere(d)` from rundbild's `wgsl.cube` rather than d, and make the irradiance pass with `cubified`
     * too. Off by default.
     */
    cubify?: boolean;
    /** Draw the sun disc into it, for exporting it as one image; off by default, to light a scene with. */
    sunDisc?: boolean;
    /**
     * Write the luminance times `SkyPass.environmentScale` at the time of `encode`, rather than in cd/m²: a power of
     * two that follows the Sun, so rgba16float holds the sky from noon into the night, where cd/m² fall below its
     * normal values in deep twilight. Divide by the same factor to read cd/m², and the irradiance and its coefficients
     * from it too; the lights hold it as `environmentScale`. Off by default.
     */
    scaled?: boolean;
}

/** What one `encode` of a pass takes besides its target. */
export interface SkyEncodeOptions {
    /** Timestamps of the compute pass: where a call records several, the beginning on its first and the end on its
     *  last. */
    timestampWrites?: GPUComputePassTimestampWrites;
}

/**
 * A pass that writes the sky of its sky pass into a cube map, the environment a scene is lit by: the luminance in
 * cd/m², or times `environmentScale` with `scaled`, linear, neither exposed nor tone mapped, indexed by ENU
 * directions, so a y-up engine samples it with (x, -z, y). It reads the sky pass' sky-view table, rebuilt first where
 * its `update()` asks for it, and dies with it.
 */
export interface SkyCubePass {
    /** The GPU bytes it owns now, textures and buffers as made; 0 once destroyed. */
    readonly memoryBytes: number;
    /**
     * Records the sky into the six faces of `target`: a square 2D texture with six layers, of the pass' format, with
     * `STORAGE_BINDING` usage. One with more than one mip level gets them all, each texel the mean of the four below
     * it, which reads the level above as a cube: it needs `TEXTURE_BINDING` usage too.
     */
    encode(encoder: GPUCommandEncoder, target: GPUTexture, options?: SkyEncodeOptions): void;
    /** Lets the pass go; idempotent, and any later `encode` throws. Its sky pass' `destroy()` does the same. */
    destroy(): void;
}

/** The aerial perspective volume's shape, fixed when its sky pass is made. */
export interface AerialPerspectiveVolumeOptions {
    /** Froxels across the screen, 32 by default, as Hillaire's. */
    width?: number;
    /** Froxels down the screen, 32 by default. */
    height?: number;
    /** Slices in depth, 32 by default. */
    depth?: number;
    /**
     * How far the last slice reaches, in km, 32 by default: as far as the geometry does, since a point beyond takes the
     * last slice's air. The slices lie at the square of their number, so a longer reach keeps the near ones thin, and
     * costs no more. Kept as a half float holds it, up to 65504.
     */
    maxDistanceKm?: number;
}

/**
 * Hillaire's aerial perspective volume: the air between the camera and the geometry in front of it, over the camera's
 * frustum, for fading and tinting distant terrain, clouds, anything inside the atmosphere. Froxels follow the screen in
 * x and y, top left first, and the distance in z, slice k at `maxDistanceKm * ((k + 0.5) / depth) ** 2`. In linear
 * sRGB, and it describes itself, so a shader needs the two textures and a linear, clamping sampler, and nothing else of
 * dunstkreis: `dkAerialPerspective` from `wgsl.aerial` looks it up by the screen's uv, in a fragment or a compute
 * shader. This layout and lookup are frozen.
 */
export interface AerialPerspectiveVolume {
    /** The light the air adds: rgb times 2^alpha is cd/m², the exponent the same in every froxel and set as it is
     *  rebuilt, so half floats hold noon and a moonlit night alike. A 3D rgba16float texture. */
    readonly luminance: GPUTexture;
    /** What the air lets through of the geometry's own light, per channel, and in alpha `maxDistanceKm`. A 3D
     *  rgba16float texture. */
    readonly transmittance: GPUTexture;
    readonly maxDistanceKm: number;
}

/** A pass that lays the air over a rendered scene, its settings fixed when it is made. */
export interface AerialPerspectivePassOptions {
    /** Format of the target the pass writes, linear light, with `STORAGE_BINDING` usage: "rgba16float", the default,
     *  or "rgba32float". */
    format?: "rgba16float" | "rgba32float";
}

/**
 * A rendered scene: its color with the sky behind it, pre-exposed scene-linear light as the sky pass' scene output
 * holds it, and its depth buffer, "depth32float", "depth24plus" or a depth-stencil's depth. Both of the target's size,
 * with `TEXTURE_BINDING` usage, not multisampled. The depth where nothing was drawn and the scene's unit are the
 * camera's `clearDepth` and `metersPerUnit`.
 */
export interface AerialPerspectiveScene {
    color: GPUTexture;
    depth: GPUTexture;
}

/** What one `encode` of the aerial perspective pass takes: the scene, and the timestamps. */
export interface AerialPerspectiveEncodeOptions extends SkyEncodeOptions, AerialPerspectiveScene {}

/**
 * A pass that lays the aerial perspective over a rendered scene, for a renderer that would rather not touch its
 * shaders: every pixel of the scene seen through the air in front of it, as far away as its depth says, by the sky
 * pass' camera and exposure, `color * transmittance + light * exposure`. Not white balanced: that is the finish's. It
 * reads the sky pass' volume, rebuilt first where its `update()` asks for it, and dies with it.
 */
export interface AerialPerspectivePass {
    /** The GPU bytes it owns now, textures and buffers as made; 0 once destroyed. */
    readonly memoryBytes: number;
    /** Records the pass into `encoder`, writing all of `target`, from the scene's `color` and `depth`. */
    encode(encoder: GPUCommandEncoder, target: GPUTexture, options: AerialPerspectiveEncodeOptions): void;
    /** Lets the pass go; idempotent, and any later `encode` throws. Its sky pass' `destroy()` does the same. */
    destroy(): void;
}

/** Outside the frozen surface: the sky pass' own tables, for inspecting or exporting them. Their layout may change
 *  with any release. */
export interface SkyPassDebug {
    /** The sky-view table, its values times `SkyPass.environmentScale`. */
    readonly skyView: GPUTexture;
}

/**
 * A sky pass: a compute pass that writes every pixel of a target the caller owns, with no rasterization. It goes
 * first, as the background the Moon, stars, clouds and the rest of the frame are drawn over. This package never
 * creates a device, a canvas, a context or a swap chain.
 */
export interface SkyPass {
    /** The GPU bytes it owns now, textures and buffers as made, its own tables with them where it made them, the cube
     *  and aerial perspective passes made from it apart; 0 once destroyed. */
    readonly memoryBytes: number;
    /** The tables the pass reads, the caller's or, made without `luts`, its own, which its `destroy()` frees: for other
     *  passes to share while it lives. */
    readonly luts: AtmosphereLUTs;
    /**
     * The lights at the observer, 80 bytes laid out as `HzLights` in `wgsl.hz`, for an engine or another pass to read
     * on the GPU in the same frame, bound as a uniform or as read-only storage: the Sun's and the Moon's illuminance
     * through the air in lux per channel, where each shows, the sky's irradiance on the ground (with `groundLight`),
     * the whole sky's mean luminance, the view's metered EV100, the exposure and the environment's scale. Without
     * clouds. Written on the GPU, by `encode` or `prepare`, whenever the sky, the Moon or the camera moved.
     */
    readonly lights: GPUBuffer;
    /**
     * What a cube map made with `scaled`, and `debug.skyView`, hold luminance in cd/m² multiplied by: a power of two
     * that follows the Sun, set as the tables are rebuilt, so half floats hold the sky from noon into the night. The
     * lights hold the same as `environmentScale`.
     */
    readonly environmentScale: number;
    /** The aerial perspective volume, rebuilt by `encode` or `prepare` whenever the camera, the Sun, the Moon or the
     *  observer moved; null unless the pass was made with `aerialPerspective`. */
    readonly aerialPerspective: AerialPerspectiveVolume | null;
    /** Outside the frozen surface: the pass' own tables. */
    readonly debug: SkyPassDebug;
    /**
     * Takes the parameters over, any part of them, any number of times, and holds them for every `encode` until the
     * next. It only stores them; the next `encode`, of this pass or of a cube or aerial perspective pass made from it,
     * or `prepare`, writes the uniforms and, when the Sun or the observer moved past the pass' `rebuildTolerance`,
     * rebuilds the sky-view table and the lights, and the aerial perspective volume also when the camera moved. Above
     * the atmosphere only the lights are written; the sky pass raymarches there and reads no table. Throws on a value
     * that cannot take effect.
     */
    update(params?: Partial<SkyParams>): void;
    /** True while the next `encode` would first rebuild a table, the lights or the volume. */
    readonly dirty: boolean;
    /** Does ahead and submits itself what the next `encode` would. Resolves to true when it rebuilt what another output
     *  reads, the sky-view table, the Moon's or the volume: a cube map is worth encoding again only then. Read the
     *  `lights`, `aerialPerspective` and `debug.skyView` on the GPU after it, or after an `encode`. */
    prepare(): Promise<boolean>;
    /**
     * The lights for the parameters `update()` last took, read back from the GPU: a frame late, for a readout or a
     * light an application sets on the CPU. Concurrent calls are served one after the other; one still pending when the
     * pass is destroyed rejects with an `AbortError`.
     */
    readLights(): Promise<Lights>;
    /**
     * Makes a pass that writes this sky into a cube map, its pipelines compiled without blocking. Without the sun disc,
     * a cube map lights a scene, and shows behind it with the disc drawn over it by `dkSunDisc` from `wgsl.sun`.
     * `@himmelszelt/rundbild` lights a scene by it and lays it out as a panorama.
     */
    createCubePass(options?: SkyCubePassOptions): Promise<SkyCubePass>;
    /**
     * Makes a pass that lays this sky's aerial perspective over a rendered scene, by its color and depth buffers, its
     * pipeline compiled without blocking. For a sky pass made with `aerialPerspective`. A renderer that shades its
     * geometry itself reads the volume in its own shader instead, with `dkAerialPerspective` from `wgsl.aerial`.
     */
    createAerialPerspectivePass(options?: AerialPerspectivePassOptions): Promise<AerialPerspectivePass>;
    /**
     * Records the pass into `encoder`, writing all of `target`, which needs `STORAGE_BINDING` usage, the format the
     * pass was created for and, where `update` was given a camera, its size. First it rebuilds what `update` asked for,
     * before the sky, where `prepare` has not. It writes no buffer but after an `update`, so several encodes before
     * one submit hold. The options will take the scene's depth, so the pass can leave covered pixels alone.
     */
    encode(encoder: GPUCommandEncoder, target: GPUTexture, options?: SkyEncodeOptions): void;
    /** Frees the pass' tables and buffers and the passes made from it; idempotent. Any later call throws and a call
     *  still pending rejects, each with an `AbortError`. The `luts` it was given stay the caller's; those it made itself
     *  go with it. */
    destroy(): void;
}
