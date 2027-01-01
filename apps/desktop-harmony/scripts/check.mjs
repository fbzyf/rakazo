import { access, readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const harmonyRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

const required = [
  "src/bootstrap.mjs",
  "src/payload.mjs",
  "scripts/pack.mjs",
  "scripts/assemble-hap.mjs",
  "ohos/AppScope/app.json5",
  "ohos/AppScope/resources/base/element/string.json",
  "ohos/electron/src/main/resources/base/element/string.json",
];

for (const file of required) {
  await access(path.join(harmonyRoot, file));
}

const bootstrap = await readFile(path.join(harmonyRoot, "src/bootstrap.mjs"), "utf8");
if (!bootstrap.includes('process.env.RAKAZO_HARMONY = "1"')) {
  throw new Error("HarmonyOS bootstrap must mark the desktop runtime.");
}
if (!bootstrap.includes("disableHardwareAcceleration")) {
  throw new Error("HarmonyOS bootstrap must disable hardware acceleration.");
}

console.log("HarmonyOS desktop shell files are present.");
