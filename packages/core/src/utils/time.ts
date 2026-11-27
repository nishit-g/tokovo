/** Authoring time uses seconds/milliseconds strings or integer frame counts. */
export type Time = `${number}s` | `${number}ms` | `${number}f` | number;

export function frames(value: number): number {
  if (!Number.isSafeInteger(value))
    throw new Error(`Invalid frame count: ${value}`);
  return value;
}

/** Fractional positions are retained while accumulating sequential waits. */
export function parseTimePosition(time: string | number, fps: number): number {
  if (!Number.isFinite(fps) || fps <= 0) throw new Error(`Invalid fps: ${fps}`);
  let value: number;
  if (typeof time === "number") value = time;
  else {
    const match = /^([+-]?(?:\d+(?:\.\d+)?|\.\d+))(ms|s|f)?$/.exec(time.trim());
    if (!match) throw new Error(`Invalid time format: ${JSON.stringify(time)}`);
    value =
      Number(match[1]) *
      (match[2] === "ms" ? fps / 1000 : match[2] === "s" ? fps : 1);
  }
  const result = Math.round(value);
  if (!Number.isSafeInteger(result))
    throw new Error(`Invalid time value: ${time}`);
  return value;
}

export function parseTimeToFrames(time: string | number, fps: number): number {
  return Math.round(parseTimePosition(time, fps));
}

export const parseDurationToFrames = parseTimeToFrames;
