import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { readDesktopVersion, writeHarmonyPayload } from "../src/payload.mjs";

const harmonyRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const repoRoot = path.resolve(harmonyRoot, "../..");
const desktopRoot = path.join(repoRoot, "apps/desktop");
const outDir = path.join(harmonyRoot, "out/app");

function run(command, args, cwd) {
  const result = spawnSync(command, args, { cwd, stdio: "inherit" });
  if (result.status !== 0) {
    throw new Error(`${command} ${args.join(" ")} failed`);
  }
}

run("pnpm", ["--filter", "@rakazo/desktop", "build"], repoRoot);
await writeHarmonyPayload({
  desktopRoot,
  harmonyRoot,
  outDir,
  version: await readDesktopVersion(desktopRoot),
});
console.log(`Wrote HarmonyOS Electron payload to ${outDir}`);
