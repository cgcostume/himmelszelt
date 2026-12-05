/** A cube map's settings for `createCubeTexture`. */
export interface CubeTextureOptions {
    /** rgba16float by default, what the environment passes write, or rgba32float. */
    format?: "rgba16float" | "rgba32float";
    /** Every mip level down to 1 texel, true by default, or only the first. */
    mips?: boolean;
    /** Usages besides `STORAGE_BINDING` and `TEXTURE_BINDING`, which it always has: `COPY_SRC` to read it back. */
    usage?: GPUTextureUsageFlags;
    /** The texture's label, "rundbild:cube" by default. */
    label?: string;
}

/** The face size of a cube map that holds what an equirectangular panorama `panoramaWidth` texels wide holds: W / pi. */
export function cubeFaceSizeFor(panoramaWidth: number): number {
    if (!(panoramaWidth >= 1)) throw new Error(`rundbild: a panorama is at least 1 texel wide, not ${panoramaWidth}`);
    return Math.ceil(panoramaWidth / Math.PI);
}

/**
 * A cube map the passes here write and read: `size` texels a face, six layers, `STORAGE_BINDING | TEXTURE_BINDING`
 * usage and sampled as a cube (`textureBindingViewDimension`), with its mip levels by default. The caller owns it.
 */
export function createCubeTexture(device: GPUDevice, size: number, options: CubeTextureOptions = {}): GPUTexture {
    const { format = "rgba16float", mips = true, usage = 0, label = "rundbild:cube" } = options;
    if (!Number.isInteger(size) || size < 1) throw new Error(`rundbild: a cube face of ${size} texels`);
    return device.createTexture({
        label,
        size: { width: size, height: size, depthOrArrayLayers: 6 },
        format,
        mipLevelCount: mips ? Math.floor(Math.log2(size)) + 1 : 1,
        usage: GPUTextureUsage.STORAGE_BINDING | GPUTextureUsage.TEXTURE_BINDING | usage,
        textureBindingViewDimension: "cube",
    });
}

/** The bytes of a texture of `texelBytes` per texel with all its levels and layers. */
export function textureBytes(texture: GPUTexture, texelBytes: number): number {
    let bytes = 0;
    for (let mip = 0; mip < texture.mipLevelCount; ++mip) {
        bytes += Math.max(1, texture.width >> mip) * Math.max(1, texture.height >> mip) * texelBytes;
    }
    return bytes * texture.depthOrArrayLayers;
}
