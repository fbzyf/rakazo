/**
 * HarmonyOS Electron entry. Loaded from the HAP `resources/app` directory.
 * Hardware acceleration has caused blank windows on this runtime, so it stays off.
 */
import { app } from "electron";

process.env.RAKAZO_HARMONY = "1";
process.env.RAKAZO_DISABLE_AUTO_UPDATE = "1";

try {
  app.disableHardwareAcceleration();
} catch {
  // Older HarmonyOS Electron builds may not expose this; the window still opens.
}

await import("./dist/main.js");
