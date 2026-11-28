// Makes the reference pictures, `pnpm reference [--force]`: refuses to overwrite existing ones without --force.
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const force = process.argv.includes("--force");
const cwd = fileURLToPath(new URL("..", import.meta.url));
const env = { ...process.env, STERNENHEER_GPU: "1", STERNENHEER_REFERENCE: force ? "force" : "make" };
const args = ["exec", "playwright", "test", "tests/reference.spec.ts", "--grep", "are made", "--workers", "1"];
const { status } = spawnSync("pnpm", args, { cwd, env, stdio: "inherit" });
process.exit(status ?? 1);
