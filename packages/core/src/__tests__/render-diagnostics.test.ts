import { expect, it } from "vitest";
import { assertHealthyRender } from "../utils/render-diagnostics.js";

it("rejects successful renderer results containing media failures or browser errors", async () => {
  for (const log of [
    { type: "log", text: "Could not play audio due to following error: unsupported format" },
    { type: "warning", text: "Could not load image with source /missing.svg, retrying" },
    { type: "warning", text: "EncodingError: The source image cannot be decoded." },
    { type: "error", text: "App view crashed" },
  ]) {
    await expect(
      assertHealthyRender(async (emit) => {
        emit(log);
        return "identical black frames";
      }),
    ).rejects.toThrow(log.text);
  }
  await expect(
    assertHealthyRender(async (emit) => {
      emit({ type: "warning", text: "Optional debug trace enabled" });
      return 42;
    }),
  ).resolves.toBe(42);
  await expect(
    assertHealthyRender(async () => {
      throw new Error("Renderer failed");
    }),
  ).rejects.toThrow("Renderer failed");
});
