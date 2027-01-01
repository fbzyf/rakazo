/**
 * HarmonyOS Electron exposes `systemPreferences.requestSystemPermission`. Other
 * desktop builds do not, so a missing API is treated as "already handled".
 */
export async function requestHarmonyMicrophone(
  request?: (name: string) => Promise<boolean>,
): Promise<boolean> {
  if (typeof request !== "function") return false;
  try {
    return await request("microphone");
  } catch {
    return false;
  }
}
