import { cp, mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

export const HARMONY_APP_MAIN = "bootstrap.mjs";

export const HARMONY_RUNTIME_STUBS = {
  koffi: {
    "package.json": `${JSON.stringify({ name: "koffi", type: "module", main: "index.js" }, null, 2)}\n`,
    "index.js": `const unavailable = () => {\n  throw new Error("koffi is unavailable on HarmonyOS");\n};\nexport default { load: unavailable, struct: unavailable, sizeof: unavailable, offsetof: unavailable };\n`,
  },
  "electron-updater": {
    "package.json": `${JSON.stringify(
      { name: "electron-updater", type: "module", main: "index.js" },
      null,
      2,
    )}\n`,
    "index.js": `export const autoUpdater = undefined;\nexport default { autoUpdater };\n`,
  },
  "@sentry/electron": {
    "package.json": `${JSON.stringify(
      {
        name: "@sentry/electron",
        type: "module",
        exports: { "./main": "./main.js" },
      },
      null,
      2,
    )}\n`,
    "main.js": `export function init() {}\nexport function close() {}\nexport function setUser() {}\nexport function makeElectronTransport() { return undefined; }\n`,
  },
};

export function harmonyAppPackage(version) {
  return {
    name: "rakazo",
    productName: "Rakazo",
    version,
    type: "module",
    main: HARMONY_APP_MAIN,
  };
}

export async function writeHarmonyPayload(options) {
  const { desktopRoot, harmonyRoot, outDir, version } = options;
  await mkdir(outDir, { recursive: true });
  await cp(path.join(desktopRoot, "dist"), path.join(outDir, "dist"), { recursive: true });
  await cp(path.join(harmonyRoot, "src", "bootstrap.mjs"), path.join(outDir, "bootstrap.mjs"));
  await writeFile(
    path.join(outDir, "package.json"),
    `${JSON.stringify(harmonyAppPackage(version), null, 2)}\n`,
  );
  for (const [name, files] of Object.entries(HARMONY_RUNTIME_STUBS)) {
    const dir = path.join(outDir, "node_modules", name);
    await mkdir(dir, { recursive: true });
    for (const [file, contents] of Object.entries(files)) {
      await writeFile(path.join(dir, file), contents);
    }
  }
}

const HARMONY_ENTRY_PERMISSIONS = `"requestPermissions": [
      { "name": "ohos.permission.INTERNET" },
      { "name": "ohos.permission.MICROPHONE", "reason": "$string:microphone_reason", "usedScene": { "abilities": ["EntryAbility"], "when": "inuse" } }
    ],`;

/** Adds network and microphone declarations when the HAP entry module omitted them. */
export function ensureHarmonyEntryPermissions(moduleJson) {
  if (
    moduleJson.includes("ohos.permission.INTERNET") &&
    moduleJson.includes("ohos.permission.MICROPHONE")
  ) {
    return moduleJson;
  }
  if (moduleJson.includes('"requestPermissions"')) return moduleJson;
  const patched = moduleJson.replace(
    /"installationFree": false,/,
    `"installationFree": false,\n    ${HARMONY_ENTRY_PERMISSIONS}`,
  );
  if (patched === moduleJson) {
    throw new Error("Could not add HarmonyOS permissions to the HAP module.json5.");
  }
  return patched;
}

export async function readDesktopVersion(desktopRoot) {
  const raw = await readFile(path.join(desktopRoot, "package.json"), "utf8");
  const parsed = JSON.parse(raw);
  if (typeof parsed.version !== "string" || parsed.version === "") {
    throw new Error("Desktop package.json is missing a version.");
  }
  return parsed.version;
}
