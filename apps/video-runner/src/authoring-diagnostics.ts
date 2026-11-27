import { fileURLToPath } from "node:url";
import { createLoweringContext, lowerTrackEvent } from "@tokovo/compiler";
import {
  createConfig,
  createKeyframedEventIndex,
  createStateCache,
  replayIncremental,
  type RuntimeEvent,
  type LayoutRect,
} from "@tokovo/core";
import {
  evaluateCameraOutput,
  prepareCameraTracking,
  applyMatrix3,
} from "@tokovo/camera";
import { evaluateStageFrame } from "@tokovo/stage";
import {
  computeLayoutEngine,
  createLayoutEngineRuntime,
  projectCinematicFrame,
} from "@tokovo/renderer";
import { projectInputAudioCues } from "@tokovo/device-keyboard";
import { computeVoiceDuckingRanges } from "@tokovo/voice";
import { projectNotificationAudio } from "@tokovo/device-notifications";
import type {
  AuthoredEpisode,
  AuthoringSource,
  ScheduleEntry,
} from "@tokovo/episodes";
import { getSharedVideoRunnerRuntime } from "./runtime.js";
import { getEpisodeRenderData } from "./render-data.js";

/** Node-only, opt-in capture. Paths never enter the rendering IR or its hashes. */
export function captureAuthoringSource(): AuthoringSource | undefined {
  for (const line of new Error().stack?.split("\n").slice(1) ?? []) {
    const match = line.match(/(?:\(|at )((?:file:\/\/|\/).+):(\d+):(\d+)\)?$/);
    if (!match) continue;
    const file = match[1].startsWith("file:")
      ? fileURLToPath(match[1])
      : match[1];
    if (/\/authoring-diagnostics\.[jt]s$/.test(file)) {
      if (!line.includes("captureAuthoringSource")) return undefined;
      continue;
    }
    if (
      file.includes("/node_modules/") ||
      /\/packages\/(?:dsl|apps-[^/]+)\//.test(file) ||
      /\/packages\/episodes\/(?:src|dist)\/(?:authoring[^/]*|creator-language|code-first-episode)\.[jt]s$/.test(
        file,
      )
    )
      continue;
    return { file, line: Number(match[2]), column: Number(match[3]) };
  }
  return undefined;
}

export function diagnoseEpisode(episodeId: string) {
  const episode = getSharedVideoRunnerRuntime().episodeRegistry.get(episodeId);
  if (!episode) throw new Error(`Unknown episode "${episodeId}".`);
  if (!("diagnose" in episode) || typeof episode.diagnose !== "function")
    throw new Error(
      `Episode "${episodeId}" must use defineEpisode() for authoring diagnostics.`,
    );
  const previousLimit = Error.stackTraceLimit;
  Error.stackTraceLimit = 80;
  try {
    return (episode as AuthoredEpisode).diagnose(captureAuthoringSource);
  } finally {
    Error.stackTraceLimit = previousLimit;
  }
}

export function selectPreviewRange(
  schedule: readonly ScheduleEntry[],
  durationInFrames: number,
  selection: { scene?: string; from?: string; to?: string },
): [number, number] {
  if (
    selection.scene
      ? selection.from !== undefined || selection.to !== undefined
      : !selection.from
  )
    throw new Error(
      "Choose --scene <id> or --from <scene/action> [--to <scene/action>].",
    );
  const find = (selector: string, scene: boolean) => {
    const matches = schedule.filter((entry) =>
      scene
        ? entry.kind === "scene" && entry.scene === selector
        : entry.kind !== "scene" &&
          entry.kind !== "camera" &&
          `${entry.scene}/${entry.action}` === selector,
    );
    if (matches.length !== 1)
      throw new Error(
        `${matches.length ? "Ambiguous" : "Unknown"} ${scene ? "scene" : "action"} "${selector}". Use preview --list to see selectors.`,
      );
    return matches[0];
  };
  const selector = selection.scene ?? selection.from;
  if (!selector)
    throw new Error("Preview requires a nonempty scene or action selector.");
  const first = find(selector, Boolean(selection.scene));
  const last =
    selection.scene || !selection.to ? first : find(selection.to, false);
  if (last.start < first.start || last.end < first.end)
    throw new Error(
      "Preview action range is reversed; --to must end at or after --from.",
    );
  const end = Math.min(durationInFrames, last.end);
  if (!Number.isInteger(first.start) || first.start < 0 || end <= first.start)
    throw new Error("Preview selection contains no renderable frames.");
  // Schedule ends are exclusive. Remotion ranges are inclusive; keep source time.
  return [first.start, end - 1];
}

function intersection(a: LayoutRect, b: LayoutRect): LayoutRect | undefined {
  const x = Math.max(a.x, b.x),
    y = Math.max(a.y, b.y);
  const width = Math.min(a.x + a.width, b.x + b.width) - x;
  const height = Math.min(a.y + a.height, b.y + b.height) - y;
  return width > 0 && height > 0 ? { x, y, width, height } : undefined;
}

function referencesEntity(value: unknown, id: string): boolean {
  if (!value || typeof value !== "object") return false;
  return Object.entries(value).some(
    ([key, item]) =>
      (["id", "messageId", "postId", "tweetId", "replyToId"].includes(key) &&
        item === id) ||
      referencesEntity(item, id),
  );
}

export async function explainEpisodeFrame(input: {
  episodeId: string;
  frame: number;
  cameraPlanId?: string;
  outputId?: string;
}) {
  const authored = diagnoseEpisode(input.episodeId);
  const { frame } = input;
  if (
    !Number.isInteger(frame) ||
    frame < 0 ||
    frame >= authored.ir.durationInFrames
  )
    throw new Error(
      `Frame ${frame} is outside 0..${authored.ir.durationInFrames - 1}.`,
    );
  const renderData = await getEpisodeRenderData(input.episodeId);
  const { prepared } = renderData;
  const runtime = getSharedVideoRunnerRuntime();
  const plugins = runtime.pluginManager.getAll();
  const lowering = createLoweringContext(plugins, prepared.fps);
  lowering.appSnapshots = authored.ir.appSnapshots;
  const loweredSources = new Map<string, (AuthoringSource | undefined)[]>();
  for (const event of authored.ir.events) {
    for (const lowered of lowerTrackEvent(event, lowering)) {
      const key = JSON.stringify(lowered);
      const sources = loweredSources.get(key) ?? [];
      sources.push(
        event._declarationOrder === undefined
          ? undefined
          : authored.declarations[event._declarationOrder],
      );
      loweredSources.set(key, sources);
    }
  }
  const eventSources = new Map<RuntimeEvent, AuthoringSource | undefined>();
  for (const event of prepared.events) {
    const order = (event as RuntimeEvent & { _declarationOrder?: number })
      ._declarationOrder;
    eventSources.set(
      event,
      loweredSources.get(JSON.stringify(event))?.shift() ??
        (order === undefined ? undefined : authored.declarations[order]),
    );
  }
  const describeEvent = (event: RuntimeEvent) => ({
    event,
    source: eventSources.get(event) ?? null,
  });
  const describeCause = (event: RuntimeEvent | undefined) =>
    event ? describeEvent(event) : null;
  const config = createConfig();
  const interval =
    prepared.keyframeInterval ?? config.rendering.cacheKeyframeInterval;
  const index = createKeyframedEventIndex(prepared.events, interval);
  const cache = createStateCache(interval);
  const soundCauses = new Map<string, RuntimeEvent>();
  const musicCauses = new Map<string, RuntimeEvent>();
  // Observe the real reducer result, including generated app sounds and music changes.
  const removeObserver = runtime.tokovoRegistries.engine.middleware.use({
    name: "frame-explanation",
    order: -10000,
    middleware(event, draft, _ctx, next) {
      const before = new Set(Object.keys(draft.audio.activeSounds));
      const musicBefore = draft.audio.musicBed;
      next();
      for (const id of Object.keys(draft.audio.activeSounds))
        if (!before.has(id)) soundCauses.set(id, event);
      if (draft.audio.musicBed && draft.audio.musicBed !== musicBefore)
        musicCauses.set(
          `${draft.audio.musicBed.soundId}/${draft.audio.musicBed.startFrame}`,
          event,
        );
    },
  });
  const worldAt = (at: number) =>
    replayIncremental(
      prepared.initialWorld,
      prepared.events,
      at,
      {
        mode: "render",
        fps: prepared.fps,
        config,
        registries: runtime.tokovoRegistries.engine,
      },
      index,
      cache,
    );
  let world;
  try {
    world = worldAt(frame);
  } finally {
    removeObserver();
  }
  const cinematics = prepared.cinematics;
  if (!cinematics)
    throw new Error("Frame inspection requires prepared cinematics.");
  const program = cinematics.cameraPrograms.find(
    (p) => p.plan.id === (input.cameraPlanId ?? cinematics.defaultCameraPlanId),
  );
  if (!program) throw new Error(`Unknown camera plan "${input.cameraPlanId}".`);
  const outputId = input.outputId ?? program.plan.outputs[0]?.id;
  if (
    !outputId ||
    !program.plan.outputs.some((output) => output.id === outputId)
  )
    throw new Error(`Unknown camera output "${outputId}".`);
  const layoutRuntime = createLayoutEngineRuntime();
  const layoutAt = (at: number) => {
    const state = at === frame ? world : worldAt(at);
    const stage = evaluateStageFrame(cinematics.stageProgram, at);
    const layouts = stage.nodes.flatMap((node) =>
      node.source.kind === "device"
        ? [
            computeLayoutEngine(
              {
                world: state,
                t: at,
                fps: prepared.fps,
                focusDeviceId: node.source.deviceId,
                mode: "render",
                config,
                inputProgram: prepared.inputProgram,
                notificationProgram: prepared.notificationProgram,
              },
              runtime.rendererRegistries,
              layoutRuntime,
            ),
          ]
        : [],
    );
    return {
      layouts,
      subjects: projectCinematicFrame({
        frame: at,
        world: state,
        layouts,
        stage,
        registry: runtime.tokovoRegistries.plugins.cinematicSubjects,
      }),
    };
  };
  const current = layoutAt(frame);
  const subjectFrameAt = (at: number) => layoutAt(at).subjects;
  const tracking = program.plan.shots.some((shot) => shot.direction?.tracking)
    ? prepareCameraTracking(program, subjectFrameAt)
    : undefined;
  const camera = evaluateCameraOutput(
    {
      program,
      outputId,
      frame,
      subjectFrame: current.subjects,
      subjectFrameAt,
      tracking,
      mode: "render",
    },
    runtime.rendererRegistries.camera,
  );
  const applied = prepared.events.filter((event) => event.at <= frame);
  const inputSource = (sessionId: string) => {
    const session = prepared.inputProgram?.sessions.find(
      (candidate) => candidate.id === sessionId,
    );
    return session
      ? (authored.inputs[
          `${session.deviceId}/${session.fieldId}/${session.startFrame}`
        ] ?? null)
      : null;
  };
  const entities = current.subjects.subjects.flatMap((subject) => {
    const ref = subject.ref;
    if (ref.kind !== "entity" || !subject.visible || camera.pose.opacity <= 0)
      return [];
    let node = cinematics.stageProgram.nodesById[subject.nodeId];
    while (node && node.id !== camera.sourceStageNodeId && node.parentId)
      node = cinematics.stageProgram.nodesById[node.parentId];
    if (!node || node.id !== camera.sourceStageNodeId) return [];
    const layout = current.layouts.find(
      (candidate) => candidate.deviceId === ref.deviceId,
    );
    if (!layout)
      throw new Error(`Missing layout for device "${ref.deviceId}".`);
    if (layout.systemSurfaceProjection) return [];
    const region = layout.layout.semantic?.regions[subject.provenance.regionId];
    if (
      !region ||
      !intersection(region.rect, layout.appViewport.interactiveRect)
    )
      return [];
    const threads = Object.values(layout.layout.semantic?.regions ?? {}).filter(
      (candidate) =>
        candidate.tags.includes("thread") &&
        !candidate.tags.includes("message"),
    );
    if (
      ref.entityType === "message" &&
      threads.length &&
      !threads.some((thread) => intersection(region.rect, thread.rect))
    )
      return [];
    if (
      layout.layout.kind === "CHAT" &&
      layout.layout.messageLayouts[ref.entityId]?.opacity === 0
    )
      return [];
    const rect = subject.clippedWorldRect ?? subject.worldRect;
    const corners = [
      [rect.x, rect.y],
      [rect.x + rect.width, rect.y],
      [rect.x, rect.y + rect.height],
      [rect.x + rect.width, rect.y + rect.height],
    ].map(([x, y]) => applyMatrix3(camera.viewMatrix, { x, y }));
    const x = Math.min(...corners.map((p) => p.x)),
      y = Math.min(...corners.map((p) => p.y));
    const outputBounds = {
      x,
      y,
      width: Math.max(...corners.map((p) => p.x)) - x,
      height: Math.max(...corners.map((p) => p.y)) - y,
    };
    if (!intersection(outputBounds, camera.pose.clipRect)) return [];
    const relatedEvents = applied.filter(
      (event) =>
        "deviceId" in event &&
        event.deviceId === ref.deviceId &&
        "appId" in event &&
        event.appId === ref.appId &&
        "payload" in event &&
        referencesEntity(event.payload, ref.entityId),
    );
    return [
      {
        subject: ref,
        outputBounds,
        relatedEvents: relatedEvents.map(describeEvent),
        seedSource: authored.snapshots[`${ref.deviceId}/${ref.appId}`] ?? null,
      },
    ];
  });
  const voice =
    renderData.voiceManifest && renderData.voiceConfig?.audioPath
      ? renderData.voiceConfig.usePerSegmentControl
        ? computeVoiceDuckingRanges(
            (renderData.voiceConfig.segmentSchedule ?? []).map((segment) => ({
              kind: "voice",
              type: "play",
              at: segment.at,
              payload: segment,
            })),
            renderData.voiceManifest,
            prepared.fps,
          )
        : [
            {
              segmentId: "full-track",
              startFrame: renderData.voiceConfig.startFrame ?? 0,
              endFrame:
                (renderData.voiceConfig.startFrame ?? 0) +
                Math.max(
                  1,
                  Math.ceil(
                    (renderData.voiceManifest.durationMs * prepared.fps) / 1000,
                  ),
                ),
            },
          ]
      : [];
  const trigger = (at: number) => at === frame;
  return {
    episodeId: input.episodeId,
    frame,
    fps: prepared.fps,
    sourceSignature: renderData.sourceSignature,
    actions: authored.schedule.filter(
      (entry) => entry.start <= frame && frame < entry.end,
    ),
    entities,
    devices: current.layouts.map((layout) => ({
      deviceId: layout.deviceId,
      app: layout.appId,
      view: layout.viewKind,
      keyboard: layout.inputProjection
        ? {
            ...layout.inputProjection,
            source: inputSource(layout.inputProjection.sessionId),
          }
        : null,
      notifications: layout.notificationProjection ?? null,
    })),
    camera: {
      ...camera.trace,
      source: camera.activeShotId
        ? (authored.cameras[`${program.plan.id}/${camera.activeShotId}`] ??
          authored.cameras[camera.activeShotId] ??
          null)
        : (authored.cameras[program.plan.id] ?? null),
    },
    audio: {
      voice: voice
        .filter(
          (segment) => segment.startFrame <= frame && frame < segment.endFrame,
        )
        .map((segment) => ({
          ...segment,
          source:
            authored.schedule.find(
              (entry) =>
                entry.kind === "voice" &&
                entry.action === segment.segmentId &&
                entry.start === segment.startFrame,
            )?.source ?? null,
        })),
      activeSounds: Object.entries(world.audio.activeSounds).map(
        ([id, sound]) => ({
          id,
          ...sound,
          cause: describeCause(soundCauses.get(id)),
        }),
      ),
      music: [world.audio.musicBed, world.audio.outgoingMusicBed]
        .filter((bed) => bed !== undefined)
        .map((bed) => ({
          ...bed,
          cause: describeCause(
            musicCauses.get(`${bed.soundId}/${bed.startFrame}`),
          ),
        })),
      inputTriggers: projectInputAudioCues(prepared.inputProgram)
        .filter((cue) => trigger(cue.at))
        .map((cue) => ({ ...cue, source: inputSource(cue.sessionId) })),
      notificationTriggers: projectNotificationAudio(
        prepared.notificationProgram,
      )
        .filter((cue) => trigger(cue.at))
        .map((cue) => {
          const record = prepared.notificationProgram?.records.find(
            (record) => `notification:${record.id}` === cue.id,
          );
          return {
            ...cue,
            source: record
              ? (authored.declarations[record.sequence] ?? null)
              : null,
          };
        }),
    },
    eventsAtFrame: applied
      .filter((event) => event.at === frame)
      .map(describeEvent),
  };
}

export function formatFrameExplanation(
  report: Awaited<ReturnType<typeof explainEpisodeFrame>>,
): string {
  const source = (location: AuthoringSource | null | undefined) =>
    location
      ? `[${location.file}:${location.line}:${location.column}](<${location.file}:${location.line}>)`
      : "source unavailable";
  const lines = [
    `# ${report.episodeId} — frame ${report.frame} (${(report.frame / report.fps).toFixed(3)}s)`,
    "",
    "## Active authoring",
    "",
  ];
  for (const entry of report.actions)
    lines.push(
      `- ${entry.kind ?? "action"} ${entry.scene}/${entry.action} (${entry.start}..${entry.end}) — ${source(entry.source)}`,
    );
  lines.push("", "## Visible entities", "");
  for (const entity of report.entities) {
    lines.push(
      `- ${entity.subject.deviceId}/${entity.subject.appId}/${entity.subject.entityId}`,
    );
    for (const related of entity.relatedEvents)
      lines.push(
        `  - ${related.event.at}: ${related.event.type} — ${source(related.source)}`,
      );
    if (!entity.relatedEvents.length)
      lines.push(`  - Seeded state — ${source(entity.seedSource)}`);
  }
  lines.push(
    "",
    "## Camera",
    "",
    `- ${report.camera.shotId ?? "default rig"} — ${source(report.camera.source)}`,
    "",
    "## Keyboard",
    "",
  );
  for (const device of report.devices)
    if (device.keyboard)
      lines.push(
        `- ${device.deviceId}: ${device.keyboard.status}; draft ${JSON.stringify(device.keyboard.displayDraft)} — ${source(device.keyboard.source)}`,
      );
  lines.push(
    "",
    "## Audio state",
    "",
    "Cues without an authored duration follow their audio asset length; retained runtime cues may have finished playing.",
    "",
  );
  for (const segment of report.audio.voice)
    lines.push(`- Voice ${segment.segmentId} — ${source(segment.source)}`);
  for (const sound of [...report.audio.activeSounds, ...report.audio.music])
    lines.push(`- ${sound.soundId} — ${source(sound.cause?.source)}`);
  for (const cue of report.audio.inputTriggers)
    lines.push(
      `- ${cue.deviceId}: keyboard ${cue.kind} — ${source(cue.source)}`,
    );
  for (const cue of report.audio.notificationTriggers)
    lines.push(
      `- ${cue.deviceId}: notification ${cue.id} — ${source(cue.source)}`,
    );
  return `${lines.join("\n")}\n`;
}
