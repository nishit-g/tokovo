import type { ScheduleEntry } from "./code-first-episode.js";

/** Human and agent views share the exact schedule returned by inspect(). */
export function formatSchedule(schedule: readonly ScheduleEntry[], fps: number): string {
  return schedule
    .map((entry) => {
      const label = `${entry.scene}/${entry.action}`;
      const range = `${entry.start}..${entry.end}f (${(entry.start / fps).toFixed(2)}..${(entry.end / fps).toFixed(2)}s)`;
      const parts = entry.breakdown
        ? `\n  ${Object.entries(entry.breakdown)
            .map(([name, frames]) => `${name} ${frames}f`)
            .join(" + ")}`
        : "";
      return `${range}  ${entry.kind ?? "action"} ${label} [${entry.timing}]${parts}${entry.reason ? `\n  ${entry.reason}` : ""}`;
    })
    .join("\n");
}
