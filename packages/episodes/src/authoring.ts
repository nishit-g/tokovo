import { parseTimeToFrames, type DeviceOptions } from "@tokovo/dsl";
import type { TrackEpisodeIR } from "@tokovo/ir";
import {
  createEpisodeBuilder,
  type CodeFirstEpisodeBuilder,
  type ScheduleEntry,
  type AuthoringSource,
} from "./code-first-episode.js";
import {
  EpisodeMetaSchema,
  EpisodeConfigSchema,
  type EpisodeMeta,
  type EpisodeConfig,
  type EpisodeDefinition,
} from "./types/episode-definition.js";
import { getFormat } from "./templates/formats.js";
import { Phone } from "./authoring-device.js";
import type { PacingOptions } from "./creator-language.js";

export { actor, cast } from "./creator-language.js";
export type {
  ActorRef,
  ConversationFor,
  ConversationApp,
  MessageOptionsFor,
  SocialFor,
  ConversationOptionsFor,
  MessageHandle,
  PostHandle,
  TimeReference,
  ActionPhases,
  PacingOptions,
  SceneOptions,
  SurfaceHandle,
  CallHandle,
  ActionOptions,
  FrameOptions,
  MessageMedia,
  MessageReaction,
} from "./creator-language.js";
export {
  frames,
  cameraSubject,
  cinematicProgram,
  cinematicShot,
} from "@tokovo/dsl";

export interface EpisodeOptions extends Omit<EpisodeMeta, "category"> {
  category?: EpisodeMeta["category"];
  format?: EpisodeConfig["format"];
  fps?: number;
  duration?: string | number;
  seed?: string | number;
  clock?: string | number;
  pacing?: PacingOptions;
  voice?: EpisodeConfig["voice"];
}
export type StoryBuilder = CodeFirstEpisodeBuilder & {
  phone(
    id: string,
    options?: Partial<DeviceOptions> & { profile?: string },
  ): Phone;
};

export interface AuthoredEpisode extends EpisodeDefinition {
  inspect(): readonly ScheduleEntry[];
  /** Opt-in source capture for local diagnostics; normal builds remain identical. */
  diagnose(captureSource: () => AuthoringSource | undefined): {
    ir: TrackEpisodeIR;
    schedule: readonly ScheduleEntry[];
    declarations: Readonly<Record<number, AuthoringSource>>;
    snapshots: Readonly<Record<string, AuthoringSource>>;
    inputs: Readonly<Record<string, AuthoringSource>>;
    cameras: Readonly<Record<string, AuthoringSource>>;
  };
}
export type { ScheduleEntry, AuthoringSource } from "./code-first-episode.js";

/** One definition owns authoring, resolved timing, and render metadata. */
export function defineEpisode(
  options: EpisodeOptions,
  author: (story: StoryBuilder) => unknown,
): AuthoredEpisode {
  const meta = EpisodeMetaSchema.parse({
    ...options,
    category: options.category ?? "production",
  });
  const format = options.format ?? "1080x1920";
  const size = typeof format === "string" ? getFormat(format) : format;
  const fps = options.fps ?? size.fps;
  parseTimeToFrames(0, fps);
  if (
    typeof options.clock === "string" &&
    !/(?:Z|[+-]\d{2}:\d{2})$/.test(options.clock)
  )
    throw new Error(
      "Story clock must include an explicit timezone, for example 2026-01-01T10:00:00Z",
    );
  const clock =
    typeof options.clock === "string"
      ? Date.parse(options.clock)
      : options.clock;
  if (clock !== undefined && !Number.isFinite(clock))
    throw new Error(`Invalid story clock: ${options.clock}`);
  const renderFormat =
    fps === size.fps ? format : { width: size.width, height: size.height, fps };
  let config: EpisodeConfig | undefined;
  let schedule: ScheduleEntry[] = [];
  const build = (
    captureSource?: () => AuthoringSource | undefined,
    declarations: Record<number, AuthoringSource> = {},
    snapshots: Record<string, AuthoringSource> = {},
    inputs: Record<string, AuthoringSource> = {},
    cameras: Record<string, AuthoringSource> = {},
  ): TrackEpisodeIR => {
    const builder = createEpisodeBuilder(meta.id, {
      fps,
      duration: options.duration ?? "auto",
      title: meta.title,
      description: meta.description,
      seed: options.seed,
      pacing: options.pacing,
      clock,
    }) as StoryBuilder;
    if (captureSource) {
      builder.captureSource = captureSource;
      builder.onDeclaration = (order) => {
        const source = captureSource();
        if (source) declarations[order] = source;
      };
      const input = builder.input.bind(builder);
      builder.input = (deviceId, fieldId, inputOptions) => {
        const source = captureSource();
        if (source)
          inputs[
            `${deviceId}/${fieldId}/${parseTimeToFrames(inputOptions.at, fps)}`
          ] = source;
        return input(deviceId, fieldId, inputOptions);
      };
      const cinematics = builder.cinematics.bind(builder);
      builder.cinematics = (programs) => {
        const source = captureSource();
        if (source)
          for (const plan of programs.cameraPlans) {
            cameras[plan.id] = source;
            for (const shot of plan.shots)
              cameras[`${plan.id}/${shot.id}`] = source;
          }
        return cinematics(programs);
      };
      const direct = builder.direct.bind(builder);
      builder.direct = (fn) => {
        const callSource = captureSource();
        return direct((camera) => {
          const shot = camera.shot;
          camera.shot = (...args) => {
            const source = captureSource() ?? callSource;
            if (source) cameras[args[0]] = source;
            return shot.apply(camera, args);
          };
          try {
            fn(camera);
          } finally {
            camera.shot = shot;
          }
        });
      };
      const snapshot = builder.snapshot.bind(builder);
      builder.snapshot = (appId, deviceId, data, snapshotOptions) => {
        const source = captureSource();
        if (source) snapshots[`${deviceId}/${appId}`] = source;
        return snapshot(appId, deviceId, data, snapshotOptions);
      };
    }
    builder.outputSize(size);
    builder.phone = (id, { profile = "iphone16", ...device } = {}) => {
      builder.device(id, profile, {
        ...device,
        app: device.app ?? "app_whatsapp",
        os: { ...(clock === undefined ? {} : { time: clock }), ...device.os },
      });
      return new Phone(builder, id);
    };
    const result = author(builder);
    if (result instanceof Promise)
      throw new Error(
        "Episode authoring must be synchronous; prepare assets before building",
      );
    const ir = builder.build();
    schedule = structuredClone(builder.schedule).sort(
      (a, b) => a.start - b.start,
    );
    const apps = [
      ...new Set(
        [
          ...ir.devices.map((device) => device.app),
          ...(ir.appSnapshots ?? []).map((snapshot) => snapshot.appId),
          ...(ir.initialViews ?? []).map((view) => view.appId),
          ...ir.events.map((event) =>
            "appId" in event ? event.appId : undefined,
          ),
          ...(ir.notificationIntents ?? []).map((intent) => intent.appId),
        ].filter(
          (app): app is string => Boolean(app) && app!.startsWith("app_"),
        ),
      ),
    ];
    config = EpisodeConfigSchema.parse({
      format: renderFormat,
      durationInFrames: ir.durationInFrames,
      apps,
      voice: options.voice,
    });
    return ir;
  };
  return {
    meta,
    get config() {
      if (!config) build();
      return config!;
    },
    build: () => build(),
    diagnose(captureSource) {
      const declarations: Record<number, AuthoringSource> = {};
      const snapshots: Record<string, AuthoringSource> = {};
      const inputs: Record<string, AuthoringSource> = {};
      const cameras: Record<string, AuthoringSource> = {};
      const ir = build(captureSource, declarations, snapshots, inputs, cameras);
      return {
        ir,
        schedule: structuredClone(schedule),
        declarations,
        snapshots,
        inputs,
        cameras,
      };
    },
    inspect() {
      build();
      return structuredClone(schedule);
    },
  };
}

export type { ChatDeclaration, Phone, PhoneApp } from "./authoring-device.js";
