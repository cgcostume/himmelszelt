/**
 * The WGSL layer, exported as plain strings so a consumer can compose these snippets into their own shaders instead of
 * using this package's pass. All binding-free.
 *
 * `hz` is the frame's camera and lights, `HzCamera` and `HzLights` with the camera's rays, the same snippet in every
 * himmelszelt package: a shader that composes several packages' parts includes it once. The stars have no snippet of
 * their own yet; what the pass inlines of dunstkreis and helldunkel, those packages export.
 */
import hz from "../../../../reisszeug/hz.wgsl";

export { hz };
