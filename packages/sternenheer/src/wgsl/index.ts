/**
 * The WGSL layer, exported as plain strings so a consumer can compose these snippets into their own shaders instead of
 * using this package's pass. All binding-free.
 *
 * `camera`, `air` and `seeing` are dunstkreis', the camera's rays, the air table's lookups and a star's flicker, bundled
 * at build time: one source, nothing else to install. helldunkel's `glare`, `whitebalance`, `tonemap` and `vision`,
 * which the pass inlines, are exported by helldunkel alone.
 */
export { air, camera, seeing } from "@himmelszelt/dunstkreis/wgsl";
