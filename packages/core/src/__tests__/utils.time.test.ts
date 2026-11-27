import { describe, expect, it } from "vitest";
import { frames, parseTimeToFrames } from "../utils/time.js";
describe("authoring time", () => {
  it("uses one rounding and unit contract", () => {
    expect(parseTimeToFrames("500ms", 30)).toBe(15);
    expect(parseTimeToFrames("1.5s", 24)).toBe(36);
    expect(parseTimeToFrames("12f", 60)).toBe(12);
    expect(parseTimeToFrames(frames(12), 60)).toBe(12);
  });
  it.each([
    "1garbages",
    "90oops",
    "1.2.3s",
    "",
    "Infinity",
    Number.NaN,
    Infinity,
  ])("rejects malformed time %s", (time) => {
    expect(() => parseTimeToFrames(time, 30)).toThrow(/Invalid time/);
  });
  it("rejects invalid fps and fractional explicit frames", () => {
    expect(() => parseTimeToFrames("1s", 0)).toThrow(/fps/);
    expect(() => frames(1.5)).toThrow(/frame count/);
  });
});
