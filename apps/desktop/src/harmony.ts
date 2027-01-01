/**
 * HarmonyOS Electron reports `ohos` or `openharmony`. The HAP bootstrap also sets
 * `RAKAZO_HARMONY=1` because some runtime builds leave `process.platform` unchanged.
 */
export function isHarmonyDesktop(
  platform: string = process.platform,
  env: NodeJS.ProcessEnv = process.env,
): boolean {
  if (env.RAKAZO_HARMONY === "1") return true;
  return platform === "ohos" || platform === "openharmony";
}

/** Local Docker, host-computer control, and GitHub auto-update stay off on HarmonyOS. */
export function harmonyDesktopCapabilities(harmony = isHarmonyDesktop()) {
  return {
    localStack: !harmony,
    hostComputer: !harmony,
    autoUpdate: !harmony,
    nativeWindowFrame: harmony,
  };
}

/** A copied `mode: "new"` profile cannot start Docker here, so treat it as unset. */
export function setupAllowedOnHarmony<T extends { mode: string }>(
  setup: T | null,
  harmony = isHarmonyDesktop(),
): T | null {
  if (setup === null) return null;
  if (harmony && setup.mode === "new") return null;
  return setup;
}
