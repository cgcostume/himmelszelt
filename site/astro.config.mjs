import { createReadStream, existsSync, statSync } from "node:fs";
import { basename, join } from "node:path";
import { fileURLToPath } from "node:url";
import mdx from "@astrojs/mdx";
import { defineConfig } from "astro/config";
import { createCssVariablesTheme } from "shiki/core";

const source = (path) => fileURLToPath(new URL(`../packages/${path}`, import.meta.url));

// The libraries' shaders are .wgsl files their own builds inline as strings; the site reads its source, so it does the same.
const wgsl = {
    name: "wgsl",
    transform: (code, id) =>
        id.endsWith(".wgsl") ? { code: `export default ${JSON.stringify(code)};`, map: null } : null,
};

// The star tiers and Yale's original catalog are not published yet: a build leaves their files out, and the figures,
// which ask for them under `pnpm dev` alone (sternenheer/tiers.ts), draw today's catalogs. Dropped once they are on the
// asset mirror, with STAR_TIERS there.
const unpublished = {
    name: "unpublished-stars",
    apply: "build",
    enforce: "pre",
    transform: (code, id) =>
        id.endsWith("sternenheer/src/tiers.ts")
            ? {
                  code: code.replace(
                      /new URL\("\.\.\/data\/(stars-\d\.bin\.gz|yale\/catalog\.gz)", import\.meta\.url\)/g,
                      'new URL("$1", "https://unpublished.invalid/")',
                  ),
                  map: null,
              }
            : null,
};

// The owner's test scenes, glTF models of unknown licenses beside the repo: served under `pnpm dev` alone, at
// /test-scenes/<file>, for the hero's test models (hero/models.ts). Never copied, built or published.
const TEST_SCENES = process.env.HIMMELSZELT_TEST_SCENES ?? "/mnt/data/Development/himmelszelt-test-scenes";
const testScenes = {
    name: "test-scenes",
    apply: "serve",
    configureServer(server) {
        server.middlewares.use("/test-scenes/", (request, response, next) => {
            const name = decodeURIComponent((request.url ?? "").split("?")[0].replace(/^\//, ""));
            const file = join(TEST_SCENES, basename(name));
            if (!name.endsWith(".glb") || !existsSync(file)) return next();
            response.setHeader("Content-Type", "model/gltf-binary");
            response.setHeader("Content-Length", statSync(file).size);
            createReadStream(file).pipe(response);
        });
    },
};

// Static output only: served locally by `pnpm dev` and deployed as plain files to GitHub Pages at himmelszelt.dev.
export default defineConfig({
    site: "https://himmelszelt.dev",
    output: "static",
    integrations: [mdx()],
    markdown: {
        shikiConfig: {
            // Every kind of token a CSS variable, which global.css sets from the page's own colors, in either theme.
            theme: createCssVariablesTheme({ name: "sternwarte" }),
            // Drops the theme's inline background, so code blocks take the site's own (see pre in global.css).
            transformers: [
                {
                    pre(node) {
                        node.properties.style = String(node.properties.style ?? "").replace(
                            /background-color:[^;]+;?/,
                            "",
                        );
                    },
                },
            ],
        },
    },
    vite: {
        plugins: [wgsl, unpublished, testScenes],
        // Shiki's pieces for the code built in the page (code.ts), bundled up front: found late, a dev server serves 504s.
        optimizeDeps: {
            include: ["shiki/core", "shiki/engine/javascript", "shiki/langs/typescript.mjs"],
        },
        // The site always shows the libraries' current source, no package build needed in between.
        resolve: {
            alias: [
                { find: /^@himmelszelt\/sternzeit$/, replacement: source("sternzeit/src/index.ts") },
                { find: /^@himmelszelt\/sternzeit\/approx$/, replacement: source("sternzeit/src/approx.ts") },
                { find: /^@himmelszelt\/dunstkreis$/, replacement: source("dunstkreis/src/index.ts") },
                { find: /^@himmelszelt\/dunstkreis\/wgsl$/, replacement: source("dunstkreis/src/wgsl/index.ts") },
                { find: /^@himmelszelt\/gewoelk$/, replacement: source("gewoelk/src/index.ts") },
                { find: /^@himmelszelt\/gewoelk\/wgsl$/, replacement: source("gewoelk/src/wgsl/index.ts") },
                { find: /^@himmelszelt\/helldunkel$/, replacement: source("helldunkel/src/index.ts") },
                { find: /^@himmelszelt\/nachtgestirn$/, replacement: source("nachtgestirn/src/index.ts") },
                { find: /^@himmelszelt\/nachtgestirn\/wgsl$/, replacement: source("nachtgestirn/src/wgsl/index.ts") },
                { find: /^@himmelszelt\/sternenheer$/, replacement: source("sternenheer/src/index.ts") },
                { find: /^@himmelszelt\/sternenheer\/wgsl$/, replacement: source("sternenheer/src/wgsl/index.ts") },
                { find: /^@himmelszelt\/helldunkel\/wgsl$/, replacement: source("helldunkel/src/wgsl/index.ts") },
                { find: /^@himmelszelt\/rundbild$/, replacement: source("rundbild/src/index.ts") },
                { find: /^@himmelszelt\/rundbild\/wgsl$/, replacement: source("rundbild/src/wgsl/index.ts") },
            ],
        },
    },
});
