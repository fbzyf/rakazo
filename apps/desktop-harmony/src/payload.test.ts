import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  ensureHarmonyEntryPermissions,
  harmonyAppPackage,
  writeHarmonyPayload,
} from "./payload.mjs";

const dirs: string[] = [];

afterEach(async () => {
  await Promise.all(dirs.splice(0).map((dir) => rm(dir, { recursive: true, force: true })));
});

describe("HarmonyOS Electron payload", () => {
  it("boots through the HarmonyOS entry and pins the desktop version", () => {
    expect(harmonyAppPackage("0.8.0")).toEqual({
      name: "rakazo",
      productName: "Rakazo",
      version: "0.8.0",
      type: "module",
      main: "bootstrap.mjs",
    });
  });

  it("writes stubs so the desktop bundle can start without native addons", async () => {
    const root = await mkdtemp(path.join(tmpdir(), "rakazo-harmony-"));
    dirs.push(root);
    const desktopRoot = path.join(root, "desktop");
    const harmonyRoot = path.join(root, "harmony");
    const outDir = path.join(root, "out");
    const { mkdir, writeFile } = await import("node:fs/promises");
    await mkdir(path.join(desktopRoot, "dist"), { recursive: true });
    await mkdir(path.join(harmonyRoot, "src"), { recursive: true });
    await writeFile(path.join(desktopRoot, "dist", "main.js"), "export {};\n");
    await writeFile(path.join(harmonyRoot, "src", "bootstrap.mjs"), "export {};\n");

    await writeHarmonyPayload({
      desktopRoot,
      harmonyRoot,
      outDir,
      version: "0.8.0",
    });

    const pkg = JSON.parse(await readFile(path.join(outDir, "package.json"), "utf8"));
    expect(pkg.main).toBe("bootstrap.mjs");
    await expect(readFile(path.join(outDir, "dist", "main.js"), "utf8")).resolves.toContain(
      "export",
    );
    await expect(
      readFile(path.join(outDir, "node_modules", "koffi", "index.js"), "utf8"),
    ).resolves.toContain("unavailable on HarmonyOS");
    const koffi = await import(path.join(outDir, "node_modules", "koffi", "index.js"));
    expect(koffi.default.load).toBeTypeOf("function");
  });

  it("adds network and microphone permissions to a bare HAP entry module", () => {
    const patched = ensureHarmonyEntryPermissions(`{
  "module": {
    "installationFree": false,
    "pages": "$profile:main_pages"
  }
}
`);
    expect(patched).toContain("ohos.permission.INTERNET");
    expect(patched).toContain("ohos.permission.MICROPHONE");
    expect(patched).toContain("$string:microphone_reason");
  });
});
