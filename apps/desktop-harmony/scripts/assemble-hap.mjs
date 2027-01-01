import { cp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { ensureHarmonyEntryPermissions } from "../src/payload.mjs";

const harmonyRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const hapSource = process.env.HARMONY_OHOS_HAP?.trim();
const payloadDir = path.join(harmonyRoot, "out/app");
const hapOut = path.join(harmonyRoot, "out/ohos_hap");
const overlayDir = path.join(harmonyRoot, "ohos");

if (!hapSource) {
  throw new Error(
    "Set HARMONY_OHOS_HAP to the unpacked HarmonyOS Electron ohos_hap directory from the Electron 40 release.",
  );
}

await readFile(path.join(payloadDir, "package.json"), "utf8").catch(() => {
  throw new Error("Run pnpm --filter @rakazo/desktop-harmony pack:app before assembling the HAP.");
});
await readFile(path.join(hapSource, "build-profile.json5"), "utf8").catch(() => {
  throw new Error("HARMONY_OHOS_HAP does not look like a HarmonyOS Electron ohos_hap project.");
});

await rm(hapOut, { recursive: true, force: true });
await mkdir(path.dirname(hapOut), { recursive: true });
await cp(hapSource, hapOut, { recursive: true });
await cp(overlayDir, hapOut, { recursive: true });
await mergeStringFile(
  path.join(hapSource, "electron/src/main/resources/base/element/string.json"),
  path.join(overlayDir, "electron/src/main/resources/base/element/string.json"),
  path.join(hapOut, "electron/src/main/resources/base/element/string.json"),
);
await copyDesktopIcon(hapOut);

const appDir = path.join(hapOut, "web_engine/src/main/resources/resfile/resources/app");
await rm(appDir, { recursive: true, force: true });
await mkdir(appDir, { recursive: true });
await cp(payloadDir, appDir, { recursive: true });

const modulePath = path.join(hapOut, "electron/src/main/module.json5");
await writeFile(modulePath, ensureHarmonyEntryPermissions(await readFile(modulePath, "utf8")));

const engineModulePath = path.join(hapOut, "web_engine/src/main/module.json5");
const engineModule = await readFile(engineModulePath, "utf8");
if (
  !engineModule.includes("ohos.permission.INTERNET") ||
  !engineModule.includes("ohos.permission.MICROPHONE")
) {
  throw new Error(
    "HarmonyOS Electron web_engine/src/main/module.json5 must declare INTERNET and MICROPHONE.",
  );
}

console.log(`Assembled HarmonyOS HAP project at ${hapOut}`);

async function mergeStringFile(basePath, overlayPath, outPath) {
  const overlay = JSON.parse(await readFile(overlayPath, "utf8"));
  let base = { string: [] };
  try {
    base = JSON.parse(await readFile(basePath, "utf8"));
  } catch {
    // A template without this file still gets the overlay strings.
  }
  const merged = new Map();
  for (const entry of [...(base.string ?? []), ...(overlay.string ?? [])]) {
    if (entry && typeof entry.name === "string") merged.set(entry.name, entry);
  }
  await mkdir(path.dirname(outPath), { recursive: true });
  await writeFile(outPath, `${JSON.stringify({ string: [...merged.values()] }, null, 2)}\n`);
}

async function copyDesktopIcon(hapRoot) {
  const icon = path.resolve(harmonyRoot, "../desktop/assets/icon.png");
  const destinations = [
    path.join(hapRoot, "AppScope/resources/base/media/app_icon.png"),
    path.join(hapRoot, "electron/src/main/resources/base/media/app_icon.png"),
  ];
  for (const dest of destinations) {
    await mkdir(path.dirname(dest), { recursive: true });
    await cp(icon, dest);
  }
}
