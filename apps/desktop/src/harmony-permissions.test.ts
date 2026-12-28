import { describe, expect, it, vi } from "vitest";
import { requestHarmonyMicrophone } from "./harmony-permissions.js";

describe("HarmonyOS microphone permission", () => {
  it("asks the HarmonyOS runtime for microphone access", async () => {
    const request = vi.fn(async () => true);
    await expect(requestHarmonyMicrophone(request)).resolves.toBe(true);
    expect(request).toHaveBeenCalledWith("microphone");
  });

  it("does nothing when this Electron build has no HarmonyOS permission API", async () => {
    await expect(requestHarmonyMicrophone()).resolves.toBe(false);
  });

  it("fails closed when the system request throws", async () => {
    await expect(
      requestHarmonyMicrophone(async () => {
        throw new Error("denied");
      }),
    ).resolves.toBe(false);
  });
});
