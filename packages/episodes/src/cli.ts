#!/usr/bin/env node
import { formatSchedule } from "./format-schedule.js";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { prepareTrackEpisode } from "@tokovo/compiler";
import { EpisodeDefinitionSchema } from "./types/episode-definition.js";
import { createTokovoRuntime } from "./runtime-bootstrap.js";
import type { AuthoredEpisode } from "./authoring.js";

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  if (!args.length || args.includes("--help")) {
    process.stdout.write(
      "Usage: tokovo-validate <episode.ts|episode.js> [--json] [--schedule]\nValidates the canonical authored episode through the rendering compiler.\n",
    );
    return;
  }
  const file = args.find((arg) => !arg.startsWith("-"));
  if (!file || args.some((arg) => arg.startsWith("-") && !["--json", "--schedule"].includes(arg)))
    throw new Error("Expected an episode module and optional --json / --schedule");
  const imported = await import(pathToFileURL(resolve(file)).href);
  const episode = imported.default as AuthoredEpisode;
  EpisodeDefinitionSchema.parse(episode);
  const ir = episode.build();
  const runtime = createTokovoRuntime("showcase");
  const plugins = episode.config.apps.map((id) => {
    const plugin = runtime.pluginManager.get(id);
    if (!plugin) throw new Error(`Missing registered app plugin: ${id}`);
    return plugin;
  });
  prepareTrackEpisode(ir, plugins, { validate: true, log: false });
  const result = {
    valid: true,
    id: ir.id,
    fps: ir.fps,
    durationInFrames: ir.durationInFrames,
    apps: episode.config.apps,
    eventCount: ir.events.length,
    ...(args.includes("--schedule") ? { schedule: episode.inspect() } : {}),
  };
  process.stdout.write(
    args.includes("--json")
      ? `${JSON.stringify(result, null, 2)}\n`
      : `Validated ${ir.id}: ${ir.durationInFrames} frames at ${ir.fps}fps, ${ir.events.length} events.\n${"schedule" in result ? formatSchedule(result.schedule ?? [], ir.fps) + "\n" : ""}`,
  );
}
main().catch((error: unknown) => {
  process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
  process.exitCode = 1;
});
