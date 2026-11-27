import { expect, it } from "vitest";
import { formatRelativeFrameTime } from "../runtime/selectors.js";

it.each([24, 30, 60])(
  "formats authored frame timestamps at %ifps without accelerated time",
  (fps) => {
    expect(formatRelativeFrameTime(0, 3 * fps, fps)).toBe("Now");
    expect(formatRelativeFrameTime(0, 120 * fps, fps)).toBe("2m");
    expect(formatRelativeFrameTime(0, 3600 * fps, fps)).toBe("1h");
    expect(() => formatRelativeFrameTime(0, 30, 0)).toThrow(/fps/);
  },
);
