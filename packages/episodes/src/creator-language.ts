import type { Phone } from "./authoring-device.js";
import { parseTimePosition } from "@tokovo/core";
import type {
  IMessageTapbackType,
  IMessageTrackBuilder,
} from "@tokovo/apps-imessage";
import type { InstagramTrackBuilder } from "@tokovo/apps-instagram";
import type {
  LIReactionType,
  LinkedInTrackBuilder,
} from "@tokovo/apps-linkedin";
import type { SnapchatTrackBuilder } from "@tokovo/apps-snapchat";
import type { TeamsMessageTarget, TeamsTrackBuilder } from "@tokovo/apps-teams";
import type { TypewriterTrackBuilder } from "@tokovo/apps-typewriter";
import type { WhatsAppTrackBuilder } from "@tokovo/apps-whatsapp";
import type { XTrackBuilder } from "@tokovo/apps-x";
import {
  cameraSubject,
  parseDurationToFrames,
  parseTimeToFrames,
  type AudioTrackBuilder,
  type DeviceTrackBuilderV2,
  type OverlayTrackBuilder,
  type OSTrackBuilder,
  type CameraShotFrameOptions,
  type NotificationIntentOptions,
  type NotificationInteractionOptions,
} from "@tokovo/dsl";
import type {
  VoiceScriptDefinition,
  CinematicSubjectRefIR,
  StructuredTextInputOptions,
} from "@tokovo/ir";
import {
  resolveInputTiming,
  type CodeFirstEpisodeBuilder,
} from "./code-first-episode.js";

export type BuiltInApp =
  | "whatsapp"
  | "imessage"
  | "instagram"
  | "x"
  | "linkedin"
  | "snapchat"
  | "teams"
  | "typewriter";

export interface ActorIdentity {
  id?: string;
  name?: string;
  handle?: string;
  avatar?: string;
  [key: string]: unknown;
}

export interface ActorProfile {
  name: string;
  avatar?: string;
  identities?: Partial<Record<BuiltInApp, ActorIdentity>>;
}

export interface ActorRef {
  readonly id: string;
  readonly name: string;
  readonly avatar?: string;
  identity(
    app: BuiltInApp,
  ): Required<Pick<ActorIdentity, "id" | "name">> & ActorIdentity;
}

export function actor(id: string, profile: ActorProfile): ActorRef {
  if (!id.trim()) throw new Error("Actor id must not be empty");
  if (!profile.name.trim()) throw new Error(`Actor "${id}" must have a name`);

  return Object.freeze({
    id,
    name: profile.name,
    avatar: profile.avatar,
    identity(app: BuiltInApp) {
      const identity = profile.identities?.[app] ?? {};
      return {
        avatar: profile.avatar,
        ...identity,
        id: identity.id ?? id,
        name: identity.name ?? profile.name,
      };
    },
  });
}

export function cast<const T extends Record<string, ActorRef>>(
  actors: T,
): Readonly<T> {
  return Object.freeze({ ...actors });
}

export type StoryHandleKind =
  | "message"
  | "post"
  | "comment"
  | "notification"
  | "reaction"
  | "call"
  | "navigation"
  | "media";

export interface StoryHandle<
  K extends StoryHandleKind = StoryHandleKind,
> extends ActionPhases {
  readonly episodeId: string;
  readonly conversationId?: string;
  readonly id: string;
  readonly kind: K;
  readonly app: BuiltInApp;
  readonly appId: string;
  readonly deviceId: string;
  readonly subject: CinematicSubjectRefIR;
  readonly frame: number;
  region(subjectId: string): CinematicSubjectRefIR;
}

export type MessageHandle = StoryHandle<"message">;
export type PostHandle = StoryHandle<"post">;
export type CommentHandle = StoryHandle<"comment">;

export interface TimeReference {
  readonly episodeId: string;
  readonly frame: number;
}
export interface ActionPhases {
  readonly start: TimeReference;
  readonly submitted: TimeReference;
  readonly visible: TimeReference;
  readonly settled: TimeReference;
  readonly end: TimeReference;
}
export interface PacingOptions {
  hold?: string | number;
  typing?: "auto" | false;
  wordsPerMinute?: number;
  minHold?: string | number;
  maxHold?: string | number;
  settle?: string | number;
}
export interface SceneOptions {
  at?: string | number | TimeReference;
  duration?: string | number;
  pacing?: PacingOptions;
  clock?: number;
}
export interface ActionOptions {
  at?: string | number | TimeReference;
  after?: TimeReference;
  hold?: string | number;
}
export type MessageMedia = {
  kind: "image" | "video";
  url: string;
  caption?: string;
  duration?: number;
};
export type MessageReaction =
  | { tapback: IMessageTapbackType }
  | { emoji: string };
export interface SurfaceHandle extends ActionPhases {
  readonly id: string;
  readonly episodeId: string;
  readonly deviceId: string;
  readonly subject: CinematicSubjectRefIR;
  readonly kind: "notification" | "call" | "reaction" | "navigation" | "media";
}
export interface CallHandle extends SurfaceHandle {
  readonly kind: "call";
  readonly answered: TimeReference;
  readonly ended: TimeReference;
}
export interface FrameOptions {
  at?: string | number | TimeReference;
  duration?: string | number;
  frame?: CameraShotFrameOptions;
  /** Keep these phones fully visible alongside the primary subject. */
  context?: readonly Phone[];
}

export interface ConversationMessageOptions {
  id?: string;
  createdAt?: number;
  silent?: boolean;
  replyTo?: MessageHandle;
  hold?: string | number;
  at?: string | number | TimeReference;
  after?: TimeReference;
  submitAt?: string | number | TimeReference;
  typing?: "auto" | false | StructuredTextInputOptions;
}

export type ConversationApp = Exclude<BuiltInApp, "typewriter">;
export type ConversationOptionsFor<A extends ConversationApp> = {
  app: A;
  deviceId: string;
  conversationId: string;
} & (A extends "instagram" | "linkedin" | "x"
  ? { currentActor: ActorRef }
  : { currentActor?: ActorRef }) &
  (A extends "teams" ? { target?: TeamsMessageTarget } : {});
export type ConversationOptions = {
  [A in ConversationApp]: ConversationOptionsFor<A>;
}[ConversationApp];

type QuotedApp = "whatsapp" | "imessage" | "teams" | "x";
export type MessageOptionsFor<A extends ConversationApp> = Omit<
  ConversationMessageOptions,
  "typing" | "replyTo"
> &
  (A extends "whatsapp" | "x" | "imessage"
    ? Pick<ConversationMessageOptions, "typing">
    : { typing?: false }) &
  (A extends QuotedApp
    ? Pick<ConversationMessageOptions, "replyTo">
    : { replyTo?: never });
export type ConversationFor<A extends ConversationApp> = {
  open(): ConversationFor<A>;
  at(time: string | number | TimeReference): ConversationFor<A>;
  wait(duration: string | number): ConversationFor<A>;
  send(text: string, options?: MessageOptionsFor<A>): MessageHandle;
  receive(
    from: ActorRef | string,
    text: string,
    options?: MessageOptionsFor<A>,
  ): MessageHandle;
} & (A extends QuotedApp
  ? {
      reply(
        text: string,
        to: MessageHandle,
        options?: MessageOptionsFor<A>,
      ): MessageHandle;
    }
  : {}) &
  (A extends "whatsapp" | "imessage" | "snapchat"
    ? Pick<SceneConversation, "sendMedia" | "receiveMedia">
    : {}) &
  (A extends "snapchat" ? Pick<SceneConversation, "viewMedia"> : {}) &
  (A extends "whatsapp" | "imessage"
    ? {
        react(
          to: MessageHandle,
          reaction: A extends "whatsapp"
            ? { emoji: string }
            : { tapback: IMessageTapbackType },
          options?: ActionOptions,
        ): SurfaceHandle;
      }
    : {});

export interface SocialOptions {
  app: "instagram" | "linkedin" | "x";
  deviceId: string;
  currentActor: ActorRef;
}

export type SocialFor<A extends SocialOptions["app"]> = Pick<
  SceneSocial,
  "comment"
> & {
  at(time: string | number | TimeReference): SocialFor<A>;
  wait(duration: string | number): SocialFor<A>;
  open(post: PostHandle): SocialFor<A>;
  post(
    text: string,
    ...options: A extends "instagram"
      ? [SocialPostOptions & { mediaUrl: string }]
      : [SocialPostOptions?]
  ): PostHandle;
  react(
    post: PostHandle,
    reaction?: A extends "linkedin" ? LIReactionType : "like",
    options?: ActionOptions,
  ): SurfaceHandle;
};

export interface SocialPostOptions {
  id?: string;
  author?: ActorRef;
  createdAt?: number;
  mediaUrl?: string;
  hold?: string | number;
}

export interface SocialCommentOptions {
  id?: string;
  createdAt?: number;
  hold?: string | number;
}

type TimedTrack = {
  _events: { at: number; duration?: number }[];
  at(time: string | number): unknown;
  span(start: string | number, end: string | number): unknown;
};

function appId(app: BuiltInApp): string {
  return `app_${app}`;
}

function normalizeId(value: string): string {
  return value.replace(/[^a-zA-Z0-9_-]+/g, "-").replace(/^-|-$/g, "");
}

function createHandle<K extends StoryHandleKind>(input: {
  id: string;
  kind: K;
  app: BuiltInApp;
  deviceId: string;
  frame: number;
  episodeId: string;
  conversationId?: string;
  phases: ActionPhases;
}): StoryHandle<K> {
  const resolvedAppId = appId(input.app);
  const semanticSubjectByKind: Record<
    BuiltInApp,
    Partial<Record<StoryHandleKind, string>>
  > = {
    whatsapp: { message: "lastMessage" },
    imessage: { message: "imessage_last_message" },
    instagram: {
      message: "dm_message_latest",
      post: "feed_post_focus",
      comment: "feed_post_focus",
    },
    linkedin: {
      message: "li_dm_focus_message",
      post: "li_post_focus",
      comment: "li_post_focus",
    },
    snapchat: { message: "snapchat_last_message" },
    teams: { message: "teams_thread" },
    typewriter: { message: "textArea" },
    x: {},
  };
  const subject: CinematicSubjectRefIR =
    input.app === "x" && input.kind === "message"
      ? {
          kind: "entity",
          deviceId: input.deviceId,
          appId: resolvedAppId,
          entityType: "message",
          entityId: input.id,
          region: "bubble",
        }
      : input.app === "x" && (input.kind === "post" || input.kind === "comment")
        ? {
            kind: "entity",
            deviceId: input.deviceId,
            appId: resolvedAppId,
            entityType: "tweet",
            entityId: input.id,
            region: "card",
          }
        : input.app !== "typewriter" && input.kind === "message"
          ? {
              kind: "entity",
              deviceId: input.deviceId,
              appId: resolvedAppId,
              entityType: "message",
              entityId: input.id,
              region: "bubble",
            }
          : {
              kind: "semantic",
              deviceId: input.deviceId,
              appId: resolvedAppId,
              subjectId: semanticSubjectByKind[input.app][input.kind] ?? "app",
            };
  return Object.freeze({
    ...input,
    ...input.phases,
    appId: resolvedAppId,
    subject,
    region(subjectId: string): CinematicSubjectRefIR {
      return {
        kind: "semantic",
        deviceId: input.deviceId,
        appId: resolvedAppId,
        subjectId,
      };
    },
  });
}

function scopeTrack<T extends TimedTrack>(
  track: T,
  offset: number,
  fps: number,
  reserve: (frame: number) => void,
): T {
  const absolute = (time: string | number) =>
    offset + parseTimeToFrames(time, fps);

  const observe = (point: unknown) => {
    if (!point || typeof point !== "object") return point;
    return new Proxy(point, {
      get(target, property, receiver) {
        const value = Reflect.get(target, property, receiver);
        if (typeof value !== "function") return value;
        return (...args: unknown[]) => {
          const first = track._events.length;
          const result: unknown = Reflect.apply(value, target, args);
          for (const event of track._events.slice(first))
            reserve(event.at + Math.max(1, event.duration ?? 0));
          return result;
        };
      },
    });
  };
  return new Proxy(track, {
    get(target, property, receiver) {
      if (property === "at") {
        return (time: string | number) => {
          reserve(absolute(time) + 1);
          return observe(target.at(absolute(time)));
        };
      }
      if (property === "span") {
        return (start: string | number, end: string | number) => {
          reserve(absolute(end));
          return observe(target.span(absolute(start), absolute(end)));
        };
      }
      const value = Reflect.get(target, property, receiver);
      if (typeof value !== "function") return value;
      return (...args: unknown[]) => {
        const first = target._events.length;
        const result: unknown = Reflect.apply(value, target, args);
        for (const event of target._events.slice(first)) {
          event.at += offset;
          reserve(event.at + Math.max(1, event.duration ?? 0));
        }
        return result;
      };
    },
  });
}

function actorIdentity(
  value: ActorRef | string,
  app: BuiltInApp,
): { id: string; name: string } {
  return typeof value === "string"
    ? { id: value, name: value }
    : value.identity(app);
}

interface ConversationEmitter {
  conversationId: string;
  app: ConversationOptions["app"];
  deviceId: string;
  open(frame: number): void;
  media?(
    frame: number,
    id: string,
    media: MessageMedia,
    from?: { id: string; name: string },
  ): void;
  viewMedia?(frame: number, id: string, end: number): void;
  react?(frame: number, id: string, reaction: MessageReaction): void;
  send(
    frame: number,
    id: string,
    text: string,
    options: ConversationMessageOptions,
  ): void;
  receive(
    frame: number,
    id: string,
    from: { id: string; name: string },
    text: string,
    options: ConversationMessageOptions,
  ): void;
}

export class SceneConversation {
  constructor(
    private readonly scene: SceneBuilder,
    private readonly emitter: ConversationEmitter,
  ) {}

  open(): this {
    this.emitter.open(this.scene.absoluteNow);
    return this;
  }

  at(time: string | number | TimeReference): this {
    this.scene.at(time);
    return this;
  }

  wait(duration: string | number): this {
    this.scene.wait(duration);
    return this;
  }

  send(text: string, options: ConversationMessageOptions = {}): MessageHandle {
    this.assertReplyTarget(options.replyTo);
    const id = options.id ?? this.scene.nextId("message");
    const planned = this.scene.planMessage(
      text,
      { ...options, id },
      this.emitter.app,
      true,
    );
    const frame = planned.phases.visible.frame;
    this.emitter.send(frame, id, text, {
      ...options,
      typing: planned.input ?? false,
    });
    const handle = createHandle({
      id,
      kind: "message",
      app: this.emitter.app,
      deviceId: this.emitter.deviceId,
      frame,
      episodeId: this.scene.episodeId,
      conversationId: this.emitter.conversationId,
      phases: planned.phases,
    });

    return handle;
  }

  receive(
    from: ActorRef | string,
    text: string,
    options: ConversationMessageOptions = {},
  ): MessageHandle {
    this.assertReplyTarget(options.replyTo);
    const id = options.id ?? this.scene.nextId("message");
    const planned = this.scene.planMessage(
      text,
      { ...options, id },
      this.emitter.app,
      false,
    );
    const frame = planned.phases.visible.frame;
    this.emitter.receive(
      frame,
      id,
      actorIdentity(from, this.emitter.app),
      text,
      options,
    );
    const handle = createHandle({
      id,
      kind: "message",
      app: this.emitter.app,
      deviceId: this.emitter.deviceId,
      frame,
      episodeId: this.scene.episodeId,
      conversationId: this.emitter.conversationId,
      phases: planned.phases,
    });

    return handle;
  }

  reply(
    text: string,
    to: MessageHandle,
    options: ConversationMessageOptions = {},
  ): MessageHandle {
    return this.send(text, { ...options, replyTo: to });
  }

  sendMedia(
    media: MessageMedia,
    options: ActionOptions & { id?: string } = {},
  ): MessageHandle & { media: MessageMedia } {
    return this.media(media, undefined, options);
  }

  receiveMedia(
    from: ActorRef | string,
    media: MessageMedia,
    options: ActionOptions & { id?: string } = {},
  ): MessageHandle & { media: MessageMedia } {
    return this.media(media, actorIdentity(from, this.emitter.app), options);
  }

  private media(
    media: MessageMedia,
    from: { id: string; name: string } | undefined,
    options: ActionOptions & { id?: string },
  ): MessageHandle & { media: MessageMedia } {
    if (!this.emitter.media)
      throw new Error(`Message media is not supported by ${this.emitter.app}`);
    if (!media.url.trim()) throw new Error("Message media requires a URL");
    if (
      media.duration !== undefined &&
      (!Number.isFinite(media.duration) || media.duration <= 0)
    )
      throw new Error("Media duration must be positive seconds");
    if (
      media.kind === "video" &&
      media.duration === undefined &&
      options.hold === undefined
    )
      throw new Error("Video media requires a duration or an explicit hold");
    const id = options.id ?? this.scene.nextId("message");
    const { phases } = this.scene.planMessage(
      media.caption ?? "",
      {
        ...options,
        id,
        typing: false,
        hold:
          options.hold ??
          (media.kind === "video" && media.duration
            ? `${media.duration}s`
            : undefined),
      },
      this.emitter.app,
      false,
    );
    this.emitter.media(phases.visible.frame, id, media, from);
    return Object.freeze({
      ...createHandle({
        id,
        kind: "message",
        app: this.emitter.app,
        deviceId: this.emitter.deviceId,
        conversationId: this.emitter.conversationId,
        episodeId: this.scene.episodeId,
        frame: phases.visible.frame,
        phases,
      }),
      media: Object.freeze({ ...media }),
    });
  }

  viewMedia(
    message: MessageHandle & { media: MessageMedia },
    options: ActionOptions = {},
  ): SurfaceHandle {
    this.assertMessageBelongsHere(message);
    if (!this.emitter.viewMedia)
      throw new Error(`Media viewer is not supported by ${this.emitter.app}`);
    if (
      message.media.kind === "video" &&
      message.media.duration === undefined &&
      options.hold === undefined
    )
      throw new Error("Video media requires a duration or an explicit hold");
    const id = this.scene.nextId("media");
    const { phases } = this.scene.planMessage(
      message.media.caption ?? "",
      {
        ...options,
        id,
        typing: false,
        hold:
          options.hold ??
          (message.media.duration ? `${message.media.duration}s` : "3s"),
      },
      this.emitter.app,
      false,
    );
    if (phases.visible.frame < message.visible.frame)
      throw new Error("Cannot view media before it arrives");
    this.emitter.viewMedia(phases.visible.frame, message.id, phases.end.frame);
    return Object.freeze({
      id,
      kind: "media",
      deviceId: message.deviceId,
      episodeId: this.scene.episodeId,
      subject: cameraSubject.device(message.deviceId, "body"),
      ...phases,
    });
  }

  react(
    to: MessageHandle,
    reaction: MessageReaction,
    options: ActionOptions = {},
  ): SurfaceHandle {
    this.assertMessageBelongsHere(to);
    if (!this.emitter.react)
      throw new Error(
        `Message reactions are not supported by ${this.emitter.app}`,
      );
    const id = this.scene.nextId("reaction");
    const { phases } = this.scene.planMessage(
      "",
      { ...options, id, typing: false },
      this.emitter.app,
      false,
    );
    if (phases.visible.frame < to.visible.frame)
      throw new Error("Cannot react before the message is visible");
    this.emitter.react(phases.visible.frame, to.id, reaction);
    return Object.freeze({
      id,
      kind: "reaction",
      episodeId: this.scene.episodeId,
      deviceId: to.deviceId,
      subject: to.subject,
      ...phases,
    });
  }

  private assertReplyTarget(to: MessageHandle | undefined): void {
    if (!to) return;
    this.assertMessageBelongsHere(to);
    if (
      this.emitter.app === "instagram" ||
      this.emitter.app === "linkedin" ||
      this.emitter.app === "snapchat"
    )
      throw new Error(
        `Quoted message replies are not supported by ${this.emitter.app}`,
      );
  }

  private assertMessageBelongsHere(to: MessageHandle): void {
    if (
      to.episodeId !== this.scene.episodeId ||
      to.conversationId !== this.emitter.conversationId ||
      to.app !== this.emitter.app ||
      to.deviceId !== this.emitter.deviceId
    ) {
      throw new Error(
        `Cannot use a message handle in ${this.scene.episodeId}/${this.emitter.app}/${this.emitter.deviceId}/${this.emitter.conversationId} to a handle from ${to.episodeId}/${to.app}/${to.deviceId}/${to.conversationId}`,
      );
    }
  }
}

interface SocialEmitter {
  app: SocialOptions["app"];
  deviceId: string;
  post(
    frame: number,
    id: string,
    actor: { id: string; name: string },
    text: string,
    options: SocialPostOptions,
  ): void;
  comment(
    frame: number,
    id: string,
    post: PostHandle,
    actor: { id: string; name: string },
    text: string,
    options: SocialCommentOptions,
  ): void;
  open(frame: number, handle: PostHandle): void;
  react(
    frame: number,
    post: PostHandle,
    userId: string,
    reaction: LIReactionType,
  ): void;
}

export class SceneSocial {
  constructor(
    private readonly scene: SceneBuilder,
    private readonly emitter: SocialEmitter,
    private readonly currentActor: ActorRef,
  ) {}

  at(time: string | number | TimeReference): this {
    this.scene.at(time);
    return this;
  }

  wait(duration: string | number): this {
    this.scene.wait(duration);
    return this;
  }

  post(text: string, options: SocialPostOptions = {}): PostHandle {
    const id = options.id ?? this.scene.nextId("post");
    const planned = this.scene.planMessage(
      text,
      { ...options, id },
      this.emitter.app,
      false,
    );
    const frame = planned.phases.visible.frame;
    const author = actorIdentity(
      options.author ?? this.currentActor,
      this.emitter.app,
    );
    this.emitter.post(frame, id, author, text, options);
    const handle = createHandle({
      id,
      kind: "post",
      app: this.emitter.app,
      deviceId: this.emitter.deviceId,
      frame,
      episodeId: this.scene.episodeId,
      phases: planned.phases,
    });

    return handle;
  }

  comment(
    post: PostHandle,
    from: ActorRef,
    text: string,
    options: SocialCommentOptions = {},
  ): CommentHandle {
    this.assertPostBelongsHere(post);
    const id = options.id ?? this.scene.nextId("comment");
    const planned = this.scene.planMessage(
      text,
      { ...options, id },
      this.emitter.app,
      false,
    );
    const frame = planned.phases.visible.frame;
    this.emitter.comment(
      frame,
      id,
      post,
      actorIdentity(from, this.emitter.app),
      text,
      options,
    );
    const handle = createHandle({
      id,
      kind: "comment",
      app: this.emitter.app,
      deviceId: this.emitter.deviceId,
      frame,
      episodeId: this.scene.episodeId,
      phases: planned.phases,
    });

    return handle;
  }

  open(post: PostHandle): this {
    this.assertPostBelongsHere(post);
    this.emitter.open(this.scene.absoluteNow, post);
    return this;
  }

  react(
    post: PostHandle,
    reaction: LIReactionType = "like",
    options: ActionOptions = {},
  ): SurfaceHandle {
    this.assertPostBelongsHere(post);
    const id = this.scene.nextId("reaction");
    const { phases } = this.scene.planMessage(
      "",
      { ...options, id, typing: false },
      this.emitter.app,
      false,
    );
    if (phases.visible.frame < post.visible.frame)
      throw new Error("Cannot react before the post is visible");
    this.emitter.react(
      phases.visible.frame,
      post,
      this.currentActor.identity(this.emitter.app).id,
      reaction,
    );
    return Object.freeze({
      id,
      kind: "reaction",
      deviceId: post.deviceId,
      episodeId: this.scene.episodeId,
      subject: post.subject,
      ...phases,
    });
  }

  private assertPostBelongsHere(post: PostHandle): void {
    if (
      post.episodeId !== this.scene.episodeId ||
      post.app !== this.emitter.app ||
      post.deviceId !== this.emitter.deviceId
    ) {
      throw new Error(
        `Cannot use a ${post.app}/${post.deviceId} post handle on ${this.emitter.app}/${this.emitter.deviceId}`,
      );
    }
  }
}

export class SceneBuilder {
  private cursor = 0;
  private idCounter = 0;
  private highWater = 0;

  constructor(
    private readonly episode: CodeFirstEpisodeBuilder,
    readonly id: string,
    readonly startFrame: number,
    private readonly fps: number,
    private readonly durationFrames?: number,
    private readonly pacing: PacingOptions = {},
    private readonly clock = Date.UTC(2026, 0, 1),
  ) {}

  get episodeId(): string {
    return this.episode.id;
  }
  get endFrame(): number {
    return (
      this.startFrame +
      Math.round(Math.max(this.highWater, this.durationFrames ?? 0))
    );
  }

  private resolveTime(time: string | number | TimeReference): number {
    if (typeof time === "object") {
      if (time.episodeId !== this.episodeId)
        throw new Error(`Scene "${this.id}" references another episode`);
      return parseTimeToFrames(time.frame, this.fps);
    }
    return this.startFrame + parseTimeToFrames(time, this.fps);
  }

  private reserve(frame: number): void {
    if (frame < this.startFrame)
      throw new Error(`Scene "${this.id}" action precedes its start`);
    this.highWater = Math.max(this.highWater, frame - this.startFrame);
    if (
      this.durationFrames !== undefined &&
      this.highWater > this.durationFrames
    )
      throw new Error(
        `Scene "${this.id}" action ends at ${frame}, beyond its fixed end ${this.startFrame + this.durationFrames}`,
      );
    this.episode.extendTo(frame);
  }

  /** Each branch starts at the current cursor; continuation joins the longest branch. */
  parallel(...branches: ((scene: SceneBuilder) => void)[]): this {
    const start = this.cursor;
    let end = start;
    for (const branch of branches) {
      this.cursor = start;
      const result: unknown = branch(this);
      if (result instanceof Promise)
        throw new Error("Parallel branches must be synchronous");
      end = Math.max(end, this.cursor, this.highWater);
    }
    this.cursor = end;
    this.assertInBounds();
    return this;
  }

  after(reference: TimeReference, offset: string | number = 0): this {
    const absolute =
      this.resolveTime(reference) + parseTimeToFrames(offset, this.fps);
    return this.at({ episodeId: this.episodeId, frame: absolute });
  }

  planMessage(
    text: string,
    options: ConversationMessageOptions,
    app: BuiltInApp | null,
    outgoing: boolean,
  ) {
    if (options.after)
      this.cursor = Math.max(
        this.cursor,
        this.resolveTime(options.after) - this.startFrame,
      );
    const start =
      options.at === undefined
        ? this.absoluteNow
        : this.resolveTime(options.at);
    if (start < this.absoluteNow)
      throw new Error(
        `Scene "${this.id}" action "${options.id ?? "message"}" pinned at frame ${start} overlaps its sequence ending at ${this.absoluteNow}; move at to ${this.absoluteNow} or use parallel() for independent actions`,
      );
    const supported = app === "whatsapp" || app === "x" || app === "imessage";
    const typing = outgoing
      ? (options.typing ?? (supported ? (this.pacing.typing ?? "auto") : false))
      : false;
    if (typing !== false && !supported)
      throw new Error(`Structured typing is not supported by ${app}`);
    const input =
      typing === false ? undefined : typing === "auto" ? {} : typing;
    const typingFrames = input
      ? resolveInputTiming(text, input, this.fps).durationFrames
      : 0;
    const submitted =
      options.submitAt === undefined
        ? start + typingFrames
        : this.resolveTime(options.submitAt);
    if (submitted < start + typingFrames)
      throw new Error(
        `Scene "${this.id}" action "${options.id ?? "message"}" submit pin at ${submitted} leaves fewer than ${typingFrames} frames for typing; earliest submit is ${start + typingFrames}. Move submitAt or set typing: false`,
      );
    const settle = parseTimeToFrames(
      this.pacing.settle ?? (input ? "300ms" : "150ms"),
      this.fps,
    );
    const rate = this.pacing.wordsPerMinute ?? 240;
    if (!Number.isFinite(rate) || rate <= 0 || settle < 0)
      throw new Error(`Invalid pacing in scene "${this.id}"`);
    const minimum = parseTimeToFrames(this.pacing.minHold ?? "600ms", this.fps);
    const maximum = parseTimeToFrames(this.pacing.maxHold ?? "5s", this.fps);
    if (minimum < 0 || maximum < minimum)
      throw new Error(`Invalid reading hold bounds in scene "${this.id}"`);
    const wordCount = [
      ...new Intl.Segmenter("en", { granularity: "word" }).segment(text),
    ].filter((part) => part.isWordLike).length;
    const holdOption = options.hold ?? this.pacing.hold ?? "auto";
    const hold =
      holdOption === "auto"
        ? Math.min(
            maximum,
            Math.max(minimum, Math.round((wordCount * 60 * this.fps) / rate)),
          )
        : parseTimeToFrames(holdOption, this.fps);
    if (hold < 0)
      throw new Error(`Negative reading hold in scene "${this.id}"`);
    const settled = submitted + settle;
    const end = settled + hold;
    this.reserve(end);
    this.cursor = end - this.startFrame;
    const ref = (frame: number): TimeReference =>
      Object.freeze({ episodeId: this.episodeId, frame });
    const phases = Object.freeze({
      start: ref(start),
      submitted: ref(submitted),
      visible: ref(submitted),
      settled: ref(settled),
      end: ref(end),
    });
    this.episode.recordSchedule({
      scene: this.id,
      action: options.id ?? "message",
      kind: "action",
      app: app ?? undefined,
      breakdown: {
        typing: typingFrames,
        waiting: submitted - start - typingFrames,
        settling: settle,
        reading: hold,
      },
      reason: `${input ? (input.duration === undefined ? "Typing: natural cadence" : "Typing: duration override") : "Typing: disabled/incoming"}; reading: ${holdOption === "auto" ? `${wordCount} words at ${rate} wpm, clamped to ${minimum}..${maximum} frames` : "hold override"}; settling: ${this.pacing.settle === undefined ? "default" : "pacing override"}`,
      start,
      visible: submitted,
      end,
      timing:
        options.at !== undefined || options.submitAt !== undefined
          ? "pinned"
          : "auto",
    });
    return { phases, input };
  }

  get now(): number {
    return Math.round(this.cursor);
  }

  get absoluteNow(): number {
    return this.startFrame + this.now;
  }

  /** Stable high-level authoring clock for surfaces that require real epoch milliseconds. */
  epochAt(frame: number): number {
    return this.clock + Math.round((frame / this.fps) * 1_000);
  }

  at(time: string | number | TimeReference): this {
    this.cursor = this.resolveTime(time) - this.startFrame;
    this.assertInBounds();
    return this;
  }

  wait(duration: string | number): this {
    const frames = parseTimePosition(duration, this.fps);
    if (frames < 0)
      throw new Error(`Scene "${this.id}" cannot wait a negative duration`);
    this.cursor += frames;
    this.assertInBounds();
    return this;
  }

  nextId(kind: StoryHandleKind): string {
    return normalizeId(`${this.id}-${kind}-${this.idCounter++}`);
  }

  private assertInBounds(): void {
    this.highWater = Math.max(this.highWater, this.cursor);
    if (this.cursor < 0)
      throw new Error(`Scene "${this.id}" cannot seek before its start`);
    if (
      this.durationFrames !== undefined &&
      this.cursor > this.durationFrames
    ) {
      throw new Error(
        `Scene "${this.id}" cursor ${this.cursor} exceeds its ${this.durationFrames}-frame duration`,
      );
    }
  }

  private scoped<T extends TimedTrack>(track: T): T {
    return scopeTrack(track, this.startFrame, this.fps, (frame) =>
      this.reserve(frame),
    );
  }

  whatsapp(
    deviceId: string,
    conversationId: string,
    fn: (track: WhatsAppTrackBuilder) => void,
  ): this {
    this.episode.whatsapp(deviceId, conversationId, (track) =>
      fn(this.scoped(track)),
    );
    return this;
  }

  imessage(
    deviceId: string,
    conversationId: string,
    fn: (track: IMessageTrackBuilder) => void,
  ): this {
    this.episode.imessage(deviceId, conversationId, (track) =>
      fn(this.scoped(track)),
    );
    return this;
  }

  snapchat(
    deviceId: string,
    conversationId: string,
    fn: (track: SnapchatTrackBuilder) => void,
  ): this {
    this.episode.snapchat(deviceId, conversationId, (track) =>
      fn(this.scoped(track)),
    );
    return this;
  }

  instagram(
    deviceId: string,
    fn: (track: InstagramTrackBuilder) => void,
  ): this {
    this.episode.instagram(deviceId, (track) => fn(this.scoped(track)));
    return this;
  }

  linkedin(deviceId: string, fn: (track: LinkedInTrackBuilder) => void): this {
    this.episode.linkedin(deviceId, (track) => fn(this.scoped(track)));
    return this;
  }

  teams(
    deviceId: string,
    fn: (track: InstanceType<typeof TeamsTrackBuilder>) => void,
  ): this {
    this.episode.teams(deviceId, (track) => fn(this.scoped(track)));
    return this;
  }

  x(deviceId: string, fn: (track: XTrackBuilder) => void): this {
    this.episode.x(deviceId, (track) => fn(this.scoped(track)));
    return this;
  }

  typewriter(
    deviceId: string,
    fn: (track: TypewriterTrackBuilder) => void,
  ): this {
    this.episode.typewriter(deviceId, (track) => fn(this.scoped(track)));
    return this;
  }

  /** Frame an action, one phone, or a group without stage-coordinate arithmetic. */
  frame(handle: StoryHandle | SurfaceHandle, options?: FrameOptions): this;
  frame(
    phones: Phone | readonly Phone[],
    options: FrameOptions & { duration: string | number },
  ): this;
  frame(
    target: StoryHandle | SurfaceHandle | Phone | readonly Phone[],
    options: FrameOptions = {},
  ): this {
    let subject: CinematicSubjectRefIR;
    let guard: CinematicSubjectRefIR;
    let start: number;
    let end: number;
    let id: string;
    if ("visible" in target) {
      if (target.episodeId !== this.episodeId)
        throw new Error("Camera handle belongs to another episode");
      if (
        target.subject.kind !== "entity" &&
        !["call", "notification", "navigation", "media"].includes(target.kind)
      )
        throw new Error(
          `Exact entity focus is not available for ${"app" in target ? target.app : target.kind}; use direct() with an explicit semantic subject`,
        );
      subject = target.subject;
      guard = cameraSubject.device(target.deviceId, "body");
      start = this.resolveTime(options.at ?? target.visible);
      end =
        options.duration === undefined
          ? target.end.frame
          : start + parseTimeToFrames(options.duration, this.fps);
      id = target.id;
    } else {
      const phones: readonly Phone[] = Array.isArray(target)
        ? target
        : [target as Phone];
      if (
        !phones.length ||
        new Set(phones.map((phone) => phone.id)).size !== phones.length
      )
        throw new Error("Camera framing needs distinct phones");
      for (const phone of phones)
        if (phone.episodeId !== this.episodeId)
          throw new Error("Camera phone belongs to another episode");
      if (options.duration === undefined)
        throw new Error("Phone framing requires a duration");
      const subjects = phones.map((phone) =>
        cameraSubject.device(phone.id, "body"),
      );
      subject =
        subjects.length === 1 ? subjects[0]! : cameraSubject.group(...subjects);
      guard = subject;
      start =
        options.at === undefined
          ? this.absoluteNow
          : this.resolveTime(options.at);
      end = start + parseTimeToFrames(options.duration, this.fps);
      id = `phones-${this.idCounter++}`;
    }
    if (options.context?.length) {
      for (const phone of options.context)
        if (phone.episodeId !== this.episodeId)
          throw new Error("Camera context belongs to another episode");
      guard = cameraSubject.group(
        guard,
        ...options.context.map((phone) =>
          cameraSubject.device(phone.id, "body"),
        ),
      );
    }
    if (end <= start)
      throw new Error("Camera focus requires a positive duration");
    this.reserve(end);
    this.episode.claimCameraFocus(start, end, `${this.id}/${id}`);
    this.episode.recordSchedule({
      scene: this.id,
      action: id,
      kind: "camera",
      start,
      end,
      timing: options.at === undefined ? "auto" : "pinned",
      reason:
        options.duration === undefined
          ? "Follows the action visible..end phases"
          : "Authored camera duration; reserves the scene tail",
    });
    this.episode.direct((camera) =>
      camera.shot(
        `${this.id}-focus-${id}`,
        "portrait-main",
        start,
        end,
        (shot) =>
          shot
            .target(subject)
            .mount(
              options.context?.length ? guard : subject,
              options.context?.length ? { maxDriftPx: [0, 0] } : {},
            )
            .guard(guard, { paddingPx: 24 })
            .frame({
              targetFill: subject.kind === "entity" ? 0.6 : 0.84,
              maxScale: 2,
              ...options.frame,
            }),
      ),
    );
    return this;
  }

  caption(
    text: string,
    options: {
      at?: string | number | TimeReference;
      duration: string | number;
    },
  ): this {
    const start =
      options.at === undefined
        ? this.absoluteNow
        : this.resolveTime(options.at);
    const duration = parseTimeToFrames(options.duration, this.fps);
    if (duration <= 0) throw new Error("Caption requires a positive duration");
    this.episode.overlay((track) =>
      track.span(start, start + duration).caption(text),
    );
    this.reserve(start + duration);
    this.episode.recordSchedule({
      scene: this.id,
      action: text,
      kind: "caption",
      start,
      end: start + duration,
      timing: options.at === undefined ? "auto" : "pinned",
      reason: "Authored caption duration; reserves the scene tail",
    });
    return this;
  }

  voice<T extends string>(
    script: VoiceScriptDefinition<T>,
    segmentId: T,
    options: {
      at?: string | number | TimeReference;
      speed?: number;
      volume?: number;
    } = {},
  ): TimeReference {
    const segment = script.segments[segmentId];
    if (!segment) throw new Error(`Unknown voice segment: ${segmentId}`);
    const speed = options.speed ?? 1;
    if (!Number.isFinite(speed) || speed <= 0)
      throw new Error("Voice speed must be positive");
    const start =
      options.at === undefined
        ? this.absoluteNow
        : this.resolveTime(options.at);
    const end =
      start +
      Math.ceil(
        ((segment.endMs - segment.startMs) * this.fps) / (1000 * speed),
      );
    if (end <= start)
      throw new Error("Voice segment requires a positive duration");
    this.episode.voice(script, (track) =>
      track.at(start).play(segmentId, options),
    );
    this.reserve(end);
    this.episode.recordSchedule({
      scene: this.id,
      action: segmentId,
      kind: "voice",
      start,
      end,
      timing: options.at === undefined ? "auto" : "pinned",
      reason: `Voice segment ${segment.endMs - segment.startMs}ms at ${speed}x; advances the sequence`,
    });
    this.cursor = Math.max(this.cursor, end - this.startFrame);
    return Object.freeze({ episodeId: this.episodeId, frame: end });
  }

  /** Open an app using the bound phone context and reserve its transition. */
  open(
    target: { deviceId: string; app: BuiltInApp },
    options: ActionOptions = {},
  ): SurfaceHandle {
    const id = this.nextId("navigation");
    const { phases } = this.planMessage(
      "",
      { ...options, id, hold: options.hold ?? "500ms", typing: false },
      target.app,
      false,
    );
    this.episode.deviceTrack(target.deviceId, (track) =>
      track.at(phases.start.frame).openApp(appId(target.app)),
    );
    return Object.freeze({
      id,
      kind: "navigation",
      episodeId: this.episodeId,
      deviceId: target.deviceId,
      subject: cameraSubject.device(target.deviceId, "body"),
      ...phases,
    });
  }

  notify(
    target: {
      deviceId: string;
      app: BuiltInApp;
      conversationId?: string;
      target?: TeamsMessageTarget;
    },
    options: Omit<
      NotificationIntentOptions,
      "at" | "appId" | "bannerDurationFrames"
    > &
      ActionOptions,
  ): SurfaceHandle & { kind: "notification" } {
    const id = options.id ?? this.nextId("notification");
    const { phases } = this.planMessage(
      options.content.body,
      { ...options, id, hold: options.hold ?? "3s", typing: false },
      target.app,
      false,
    );
    const { at: _at, after: _after, hold: _hold, ...intent } = options;
    this.episode.notify(target.deviceId, {
      ...intent,
      id,
      appId: appId(target.app),
      at: phases.visible.frame,
      threadId: intent.threadId ?? target.conversationId,
      metadata: {
        ...(target.app === "teams" && target.conversationId
          ? target.target?.kind === "thread"
            ? { channelId: target.target.channelId }
            : { dmId: target.conversationId }
          : {}),
        ...intent.metadata,
      },
      bannerDurationFrames: Math.max(
        1,
        phases.end.frame - phases.visible.frame,
      ),
    });
    return Object.freeze({
      id,
      kind: "notification",
      episodeId: this.episodeId,
      deviceId: target.deviceId,
      subject: cameraSubject.device(target.deviceId, "body"),
      ...phases,
    });
  }

  interact(
    notification: SurfaceHandle & { kind: "notification" },
    options: Omit<NotificationInteractionOptions, "at"> & ActionOptions,
  ): TimeReference {
    if (notification.episodeId !== this.episodeId)
      throw new Error("Notification belongs to another episode");
    const id = this.nextId("notification");
    const { phases } = this.planMessage(
      "",
      { ...options, id, typing: false },
      null,
      false,
    );
    if (phases.start.frame < notification.visible.frame)
      throw new Error("Cannot interact before notification delivery");
    const { at: _at, after: _after, hold: _hold, ...interaction } = options;
    this.episode.interactWithNotification(
      notification.deviceId,
      notification.id,
      {
        ...interaction,
        at: phases.start.frame,
      },
    );
    return phases.end;
  }

  tap(
    notification: SurfaceHandle & { kind: "notification" },
    options: ActionOptions = {},
  ): TimeReference {
    return this.interact(notification, { ...options, type: "tap" });
  }

  call(
    phone: { id: string },
    caller: ActorRef,
    options: Omit<ActionOptions, "hold"> & {
      ring?: string | number;
      duration: string | number;
      video?: boolean;
    },
  ): CallHandle {
    const ring = parseTimeToFrames(options.ring ?? "2s", this.fps);
    const duration = parseTimeToFrames(options.duration, this.fps);
    if (ring < 1 || duration < 1)
      throw new Error("Call ring and conversation durations must be positive");
    const id = this.nextId("call");
    const { phases } = this.planMessage(
      "",
      { ...options, id, hold: ring + duration, typing: false },
      null,
      false,
    );
    const answered = {
      episodeId: this.episodeId,
      frame: phases.start.frame + ring,
    };
    const ended = {
      episodeId: this.episodeId,
      frame: answered.frame + duration,
    };
    this.episode.claimDeviceCall(phone.id, phases.start.frame, ended.frame);
    this.episode.deviceTrack(phone.id, (track) => {
      track.at(phases.start.frame).incomingCall({
        callerId: caller.id,
        callerName: caller.name,
        callerAvatar: caller.avatar,
        isVideo: options.video,
      });
      track.at(answered.frame).answerCall();
      track.at(ended.frame).endCall();
    });
    return Object.freeze({
      id,
      kind: "call",
      episodeId: this.episodeId,
      deviceId: phone.id,
      subject: cameraSubject.device(phone.id, "body"),
      ...phases,
      answered: Object.freeze(answered),
      ended: Object.freeze(ended),
    });
  }

  os(deviceId: string, fn: (track: OSTrackBuilder) => void): this {
    this.episode.os(deviceId, (track) => fn(this.scoped(track)));
    return this;
  }

  audio(fn: (track: AudioTrackBuilder) => void): this {
    this.episode.audio((track) => {
      const first = track._events.length;
      fn(this.scoped(track));
      for (const event of track._events.slice(first)) {
        this.episode.recordSchedule({
          scene: this.id,
          action: event.type,
          kind: "audio",
          start: event.at,
          end: event.at + Math.max(1, event.duration ?? 0),
          timing: "pinned",
          reason: event.duration
            ? "Authored audio span/fade; reserves the scene tail"
            : "Audio cue only; sample duration is resolved by the audio director",
        });
      }
    });
    return this;
  }

  overlay(fn: (track: OverlayTrackBuilder) => void): this {
    this.episode.overlay((track) => fn(this.scoped(track)));
    return this;
  }

  deviceTrack(
    deviceId: string,
    fn: (track: DeviceTrackBuilderV2) => void,
  ): this {
    this.episode.deviceTrack(deviceId, (track) => fn(this.scoped(track)));
    return this;
  }

  conversation<A extends ConversationApp>(
    options: ConversationOptionsFor<A>,
    fn: (conversation: ConversationFor<A>) => void,
  ): this;
  conversation(
    options: ConversationOptions,
    fn: (conversation: SceneConversation) => void,
  ): this {
    const emit = (emitter: ConversationEmitter) =>
      fn(new SceneConversation(this, emitter));
    const teamsSnapshot =
      options.app === "teams"
        ? (this.episode.getAppSnapshot("app_teams", options.deviceId) as
            | { currentUserId?: string }
            | undefined)
        : undefined;
    const current =
      options.currentActor ??
      actor(
        options.app === "teams"
          ? (teamsSnapshot?.currentUserId ?? "u_me")
          : "me",
        {
          name: "Me",
        },
      );
    const currentIdentity = actorIdentity(current, options.app);
    const common = {
      app: options.app,
      deviceId: options.deviceId,
      conversationId: options.conversationId,
    } as const;

    if (options.app === "whatsapp") {
      this.episode.whatsapp(
        options.deviceId,
        options.conversationId,
        (track) => {
          emit({
            ...common,
            open: (frame) => track.switchTo(options.conversationId, frame),
            media: (frame, id, media, from) => {
              const point = track.at(frame);
              const opts = {
                messageId: id,
                caption: media.caption,
                duration: media.duration,
              };
              if (media.kind === "image") {
                if (from) point.receiveImage(from.name, media.url, opts);
                else point.sendImage(media.url, opts);
              } else {
                if (from) point.receiveVideo(from.name, media.url, opts);
                else point.sendVideo(media.url, opts);
              }
            },
            react: (frame, id, reaction) => {
              if (!("emoji" in reaction) || !reaction.emoji.trim())
                throw new Error("WhatsApp reactions require an emoji");
              track.at(frame).react(id, reaction.emoji);
            },
            send: (frame, id, text, message) =>
              track.at(frame).send(text, {
                messageId: id,
                input:
                  typeof message.typing === "object"
                    ? message.typing
                    : undefined,
                silent: message.silent,
                replyTo: message.replyTo
                  ? { messageId: message.replyTo.id }
                  : undefined,
              }),
            receive: (frame, id, from, text, message) =>
              track.at(frame).receive(from.name, text, {
                messageId: id,
                silent: message.silent,
                replyTo: message.replyTo
                  ? { messageId: message.replyTo.id }
                  : undefined,
              }),
          });
        },
      );
    } else if (options.app === "imessage") {
      this.episode.imessage(
        options.deviceId,
        options.conversationId,
        (track) => {
          emit({
            ...common,
            open: (frame) =>
              track.at(frame).openConversation(options.conversationId),
            media: (frame, id, media, from) => {
              if (from)
                track
                  .at(frame)
                  .receiveMedia(from.name, [media], {
                    messageId: id,
                    text: media.caption,
                  });
              else
                track
                  .at(frame)
                  .sendMedia([media], { messageId: id, text: media.caption });
            },
            react: (frame, id, reaction) => {
              if (!("tapback" in reaction))
                throw new Error("iMessage reactions require a tapback");
              track
                .at(frame)
                .tapback({
                  messageId: id,
                  type: reaction.tapback,
                  fromMe: true,
                });
            },
            send: (frame, id, text, message) =>
              track.at(frame).send(text, {
                ...message,
                input:
                  typeof message.typing === "object"
                    ? message.typing
                    : undefined,
                messageId: id,
                replyTo: message.replyTo
                  ? { id: message.replyTo.id }
                  : undefined,
              }),
            receive: (frame, id, from, text, message) =>
              track.at(frame).receive(from.name, text, {
                ...message,
                messageId: id,
                replyTo: message.replyTo
                  ? { id: message.replyTo.id }
                  : undefined,
              }),
          });
        },
      );
    } else if (options.app === "snapchat") {
      this.episode.snapchat(
        options.deviceId,
        options.conversationId,
        (track) => {
          emit({
            ...common,
            open: (frame) =>
              track.at(frame).openConversation(options.conversationId),
            viewMedia: (frame, id, end) => {
              track.at(frame).openSnap(id);
              track.at(end).openConversation(options.conversationId);
            },
            media: (frame, id, media, from) => {
              const opts = { messageId: id, attachments: [media] };
              if (from)
                track.at(frame).receive(from.name, media.caption ?? "", opts);
              else track.at(frame).send(media.caption ?? "", opts);
            },
            send: (frame, id, text, message) =>
              track.at(frame).send(text, { ...message, messageId: id }),
            receive: (frame, id, from, text, message) =>
              track
                .at(frame)
                .receive(from.name, text, { ...message, messageId: id }),
          });
        },
      );
    } else if (options.app === "teams") {
      const target = (options as ConversationOptionsFor<"teams">).target ?? {
        kind: "dm",
        dmId: options.conversationId,
      };
      this.episode.teams(options.deviceId, (track) => {
        emit({
          ...common,
          open: (frame) =>
            target.kind === "dm"
              ? track.at(frame).openDm(target.dmId)
              : track.at(frame).openThread(target.channelId, target.threadId),
          send: (frame, id, text, message) =>
            track.at(frame).sendMessage({
              target,
              text,
              messageId: id,
              senderId: currentIdentity.id,
              senderName: currentIdentity.name,
              replyToMessageId: message.replyTo?.id,
            }),
          receive: (frame, id, from, text, message) =>
            track.at(frame).receiveMessage({
              target,
              text,
              messageId: id,
              senderId: from.id,
              senderName: from.name,
              replyToMessageId: message.replyTo?.id,
            }),
        });
      });
    } else if (options.app === "instagram") {
      this.episode.instagram(options.deviceId, (track) => {
        emit({
          ...common,
          open: (frame) =>
            track
              .at(frame)
              .navigate("thread", { threadId: options.conversationId }),
          send: (frame, id, text, message) =>
            track.at(frame).addDMMessage({
              id,
              threadId: options.conversationId,
              senderId: currentIdentity.id,
              text,
              createdAt: message.createdAt ?? this.epochAt(frame),
            }),
          receive: (frame, id, from, text, message) =>
            track.at(frame).addDMMessage({
              id,
              threadId: options.conversationId,
              senderId: from.id,
              text,
              createdAt: message.createdAt ?? this.epochAt(frame),
            }),
        });
      });
    } else if (options.app === "linkedin") {
      this.episode.linkedin(options.deviceId, (track) => {
        emit({
          ...common,
          open: (frame) =>
            track
              .at(frame)
              .navigate("thread", { threadId: options.conversationId }),
          send: (frame, id, text, message) =>
            track.at(frame).sendDM({
              id,
              threadId: options.conversationId,
              senderId: currentIdentity.id,
              text,
              createdAt: message.createdAt ?? frame,
            }),
          receive: (frame, id, from, text, message) =>
            track.at(frame).sendDM({
              id,
              threadId: options.conversationId,
              senderId: from.id,
              text,
              createdAt: message.createdAt ?? frame,
            }),
        });
      });
    } else {
      this.episode.x(options.deviceId, (track) => {
        emit({
          ...common,
          open: (frame) =>
            track
              .at(frame)
              .navigate("thread", { threadId: options.conversationId }),
          send: (frame, id, text, message) =>
            track.at(frame).sendMessage(
              {
                id,
                threadId: options.conversationId,
                senderId: currentIdentity.id,
                text,
                createdAt: message.createdAt ?? this.epochAt(frame),
                replyToMessageId: message.replyTo?.id,
              },
              {
                input:
                  typeof message.typing === "object"
                    ? message.typing
                    : undefined,
              },
            ),
          receive: (frame, id, from, text, message) =>
            track.at(frame).receiveMessage({
              id,
              threadId: options.conversationId,
              senderId: from.id,
              text,
              createdAt: message.createdAt ?? this.epochAt(frame),
              replyToMessageId: message.replyTo?.id,
            }),
        });
      });
    }

    return this;
  }

  social<A extends SocialOptions["app"]>(
    options: SocialOptions & { app: A },
    fn: (social: SocialFor<A>) => void,
  ): this;
  social(options: SocialOptions, fn: (social: SceneSocial) => void): this {
    const common = {
      app: options.app,
      deviceId: options.deviceId,
    } as const;

    if (options.app === "instagram") {
      this.episode.instagram(options.deviceId, (track) =>
        fn(
          new SceneSocial(
            this,
            {
              ...common,
              post: (frame, id, authorRef, text, post) => {
                if (!post.mediaUrl?.trim()) {
                  throw new Error(
                    `CREATOR_SOCIAL_MEDIA_REQUIRED: Instagram post "${id}" must declare mediaUrl.`,
                  );
                }
                return track.at(frame).addPost({
                  id,
                  authorId: authorRef.id,
                  caption: text,
                  imageUrl: post.mediaUrl,
                  createdAt: post.createdAt,
                });
              },
              comment: (frame, id, post, authorRef, text, comment) =>
                track.at(frame).commentOnPost({
                  id,
                  postId: post.id,
                  authorId: authorRef.id,
                  text,
                  createdAt: comment.createdAt,
                }),
              open: (frame, post) =>
                track.at(frame).navigate("home", { postId: post.id }),
              react: (frame, post, userId, reaction) => {
                if (reaction !== "like")
                  throw new Error("Instagram posts support like reactions");
                track.at(frame).likePost(post.id, userId);
              },
            },
            options.currentActor,
          ),
        ),
      );
    } else if (options.app === "linkedin") {
      this.episode.linkedin(options.deviceId, (track) =>
        fn(
          new SceneSocial(
            this,
            {
              ...common,
              post: (frame, id, authorRef, text, post) =>
                track.at(frame).post({
                  id,
                  authorId: authorRef.id,
                  text,
                  media: post.mediaUrl
                    ? { type: "image", urls: [post.mediaUrl], aspect: "wide" }
                    : undefined,
                  createdAt: post.createdAt ?? frame,
                }),
              comment: (frame, id, post, authorRef, text, comment) =>
                track.at(frame).comment({
                  id,
                  postId: post.id,
                  authorId: authorRef.id,
                  text,
                  createdAt: comment.createdAt ?? frame,
                }),
              open: (frame, post) =>
                track.at(frame).navigate("post", { postId: post.id }),
              react: (frame, post, userId, reaction) =>
                track.at(frame).react(post.id, userId, reaction),
            },
            options.currentActor,
          ),
        ),
      );
    } else {
      this.episode.x(options.deviceId, (track) =>
        fn(
          new SceneSocial(
            this,
            {
              ...common,
              post: (frame, id, authorRef, text, post) =>
                track.at(frame).postTweet({
                  id,
                  authorId: authorRef.id,
                  text,
                  media: post.mediaUrl
                    ? { type: "image", urls: [post.mediaUrl], aspect: "wide" }
                    : undefined,
                  createdAt: post.createdAt ?? this.epochAt(frame),
                }),
              comment: (frame, id, post, authorRef, text, comment) =>
                track.at(frame).replyTweet({
                  id,
                  replyToId: post.id,
                  authorId: authorRef.id,
                  text,
                  createdAt: comment.createdAt ?? this.epochAt(frame),
                }),
              open: (frame, post) =>
                track.at(frame).navigate("tweet", { tweetId: post.id }),
              react: (frame, post, userId, reaction) => {
                if (reaction !== "like")
                  throw new Error("X posts support like reactions");
                track.at(frame).likeTweet(post.id, userId);
              },
            },
            options.currentActor,
          ),
        ),
      );
    }
    return this;
  }
}

export function createScene(
  episode: CodeFirstEpisodeBuilder,
  id: string,
  options: SceneOptions,
  fps: number,
  fn: (scene: SceneBuilder) => void,
): number {
  if (!id.trim()) throw new Error("Scene id must not be empty");
  if (typeof options.at === "object" && options.at.episodeId !== episode.id)
    throw new Error(`Scene "${id}" references another episode`);
  const startFrame = parseTimeToFrames(
    typeof options.at === "object" ? options.at.frame : (options.at ?? 0),
    fps,
  );
  const durationFrames =
    options.duration === undefined
      ? undefined
      : parseDurationToFrames(options.duration, fps);

  if (startFrame < 0)
    throw new Error(`Scene "${id}" cannot start before frame 0`);
  if (durationFrames !== undefined && durationFrames <= 0) {
    throw new Error(`Scene "${id}" duration must be greater than 0`);
  }

  if (durationFrames === undefined) episode.mark(id, startFrame);
  else episode.section(id, startFrame, startFrame + durationFrames);

  const scene = new SceneBuilder(
    episode,
    id,
    startFrame,
    fps,
    durationFrames,
    options.pacing,
    options.clock,
  );
  const result: unknown = fn(scene);
  if (result instanceof Promise)
    throw new Error(
      `Scene "${id}" must be synchronous; prepare assets before authoring`,
    );
  episode.recordSchedule({
    scene: id,
    action: "scene",
    kind: "scene",
    reason:
      options.duration === undefined
        ? "Ends after the longest action, parallel branch, or reserved tail"
        : "Fixed scene duration",
    start: startFrame,
    end: scene.endFrame,
    timing: options.duration === undefined ? "auto" : "pinned",
  });
  return scene.endFrame;
}
