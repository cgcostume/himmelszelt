// Makes the reference pictures, `pnpm reference [--force]`, or measures the baselines, `pnpm baseline [--sheets dir]`.
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: { force: { type: "boolean", default: false }, sheets: { type: "string" } },
});
const cwd = fileURLToPath(new URL("..", import.meta.url));
const baseline = positionals[0] === "baseline";
const env = {
    ...process.env,
    GEWOELK_GPU: "1",
    ...(baseline
        ? { GEWOELK_BASELINE: "1", ...(values.sheets && { GEWOELK_SHEETS: values.sheets }) }
        : { GEWOELK_REFERENCE: values.force ? "force" : "make" }),
};
const spec = baseline ? ["tests/baseline.spec.ts"] : ["tests/reference.spec.ts", "--grep", "are made"];
const args = ["exec", "playwright", "test", ...spec, "--workers", "1", "--reporter", "list"];
const { status } = spawnSync("pnpm", args, { cwd, env, stdio: "inherit" });
process.exit(status ?? 1);
