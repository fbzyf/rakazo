import { describe, expect, it } from "vitest";
import { harmonyDesktopCapabilities, isHarmonyDesktop, setupAllowedOnHarmony } from "./harmony.js";

describe("HarmonyOS desktop detection", () => {
  it.each(["ohos", "openharmony"])("recognizes the %s Electron platform", (platform) => {
    expect(isHarmonyDesktop(platform, {})).toBe(true);
  });

  it("recognizes the HAP bootstrap flag even when the platform string is unchanged", () => {
    expect(isHarmonyDesktop("linux", { RAKAZO_HARMONY: "1" })).toBe(true);
  });

  it.each(["darwin", "win32", "linux"])("leaves %s as a normal desktop", (platform) => {
    expect(isHarmonyDesktop(platform, {})).toBe(false);
  });
});

describe("HarmonyOS desktop capabilities", () => {
  it("turns off local Docker, host-computer control, and auto-update", () => {
    expect(harmonyDesktopCapabilities(true)).toEqual({
      localStack: false,
      hostComputer: false,
      autoUpdate: false,
      nativeWindowFrame: true,
    });
  });

  it("keeps those capabilities on the other desktop platforms", () => {
    expect(harmonyDesktopCapabilities(false)).toEqual({
      localStack: true,
      hostComputer: true,
      autoUpdate: true,
      nativeWindowFrame: false,
    });
  });
});

describe("saved setup on HarmonyOS", () => {
  it("drops a local-stack profile that this computer cannot run", () => {
    expect(setupAllowedOnHarmony({ mode: "new", serverUrl: "http://127.0.0.1:45173" }, true)).toBe(
      null,
    );
  });

  it("keeps an existing server", () => {
    const setup = { mode: "existing", serverUrl: "https://rakazo.example.com" };
    expect(setupAllowedOnHarmony(setup, true)).toEqual(setup);
  });
});
