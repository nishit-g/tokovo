/**
 * Time Utilities - Parse time strings to frames
 *
 * @description Converts time strings ("3s", "500ms") to frame numbers.
 * Uses Math.round() for fractional frames to avoid drift.
 *
 * @see docs/ENGINEERING_HANDBOOK.md
 */

/**
 * Parse a time value to frames.
 *
 * @param time - Time value: "3s", "500ms", or frame number
 * @param fps - Frames per second
 * @returns Frame number (rounded to nearest)
 *
 * @example
 * parseTimeToFrames("1s", 30) // => 30
 * parseTimeToFrames("500ms", 30) // => 15
 * parseTimeToFrames("1.5s", 30) // => 45
 * parseTimeToFrames(90, 30) // => 90
 */
export {
  parseTimeToFrames,
  parseDurationToFrames,
  frames,
  type Time,
} from "@tokovo/core";

/**
 * Convert frames to seconds.
 */
export function framesToSeconds(frames: number, fps: number): number {
  return frames / fps;
}

/**
 * Convert frames to time string.
 */
export function framesToTimeString(frames: number, fps: number): string {
  const seconds = frames / fps;
  if (seconds < 1) {
    return `${Math.round(seconds * 1000)}ms`;
  }
  return `${seconds.toFixed(2).replace(/\.?0+$/, "")}s`;
}
