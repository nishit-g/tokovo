import { hashBasedId, type ChatSetup } from "@tokovo/core";
import type { CodeFirstEpisodeBuilder } from "./code-first-episode.js";
import type { ActorRef, ConversationOptionsFor } from "./creator-language.js";
import {
  whatsappBootstrap,
  createWhatsAppChat,
  type WhatsAppSnapshot,
  type WhatsAppInitialView,
} from "@tokovo/apps-whatsapp/contract";
import {
  iMessageBootstrap,
  createIMessageChat,
  type IMessageSnapshot,
  type IMessageInitialView,
} from "@tokovo/apps-imessage/contract";
import {
  instagramBootstrap,
  createInstagramChat,
  type InstagramSnapshot,
  type InstagramInitialView,
} from "@tokovo/apps-instagram/contract";
import {
  linkedInBootstrap,
  createLinkedInChat,
  type LinkedInSnapshot,
  type LinkedInInitialView,
} from "@tokovo/apps-linkedin/contract";
import {
  snapchatBootstrap,
  createSnapchatChat,
  type SnapchatSnapshot,
  type SnapchatInitialView,
} from "@tokovo/apps-snapchat/contract";
import {
  teamsBootstrap,
  createTeamsChat,
  type TeamsSnapshot,
  type TeamsInitialView,
} from "@tokovo/apps-teams/contract";
import {
  xBootstrap,
  createXChat,
  type XSnapshot,
  type XInitialView,
} from "@tokovo/apps-x/contract";

interface AppData {
  whatsapp: { snapshot: WhatsAppSnapshot; view: WhatsAppInitialView };
  imessage: { snapshot: IMessageSnapshot; view: IMessageInitialView };
  instagram: { snapshot: InstagramSnapshot; view: InstagramInitialView };
  linkedin: { snapshot: LinkedInSnapshot; view: LinkedInInitialView };
  snapchat: { snapshot: SnapchatSnapshot; view: SnapchatInitialView };
  teams: { snapshot: TeamsSnapshot; view: TeamsInitialView };
  x: { snapshot: XSnapshot; view: XInitialView };
}
const contracts = {
  whatsapp: whatsappBootstrap,
  imessage: iMessageBootstrap,
  instagram: instagramBootstrap,
  linkedin: linkedInBootstrap,
  snapchat: snapchatBootstrap,
  teams: teamsBootstrap,
  x: xBootstrap,
};
const chatRecipes: {
  [A in keyof AppData]: (
    snapshot: AppData[A]["snapshot"] | undefined,
    input: ChatSetup,
  ) => AppData[A];
} = {
  whatsapp: createWhatsAppChat,
  imessage: createIMessageChat,
  instagram: createInstagramChat,
  linkedin: createLinkedInChat,
  snapchat: createSnapchatChat,
  teams: createTeamsChat,
  x: createXChat,
};

export interface ChatDeclaration {
  id?: string;
  with: ActorRef | readonly ActorRef[];
  as: ActorRef;
  title?: string;
  /** The first declared chat opens by default; true explicitly selects a later chat. */
  open?: boolean;
}

export class Phone {
  constructor(
    private readonly story: CodeFirstEpisodeBuilder,
    readonly id: string,
  ) {}
  get episodeId(): string {
    return this.story.id;
  }
  app<A extends keyof AppData>(app: A): PhoneApp<A> {
    return new PhoneApp(this.story, this.id, app);
  }
  track(fn: Parameters<CodeFirstEpisodeBuilder["deviceTrack"]>[1]): this {
    this.story.deviceTrack(this.id, fn);
    return this;
  }
}
export class PhoneApp<A extends keyof AppData> {
  constructor(
    private readonly story: CodeFirstEpisodeBuilder,
    readonly deviceId: string,
    readonly app: A,
  ) {}
  seed(snapshot: Omit<AppData[A]["snapshot"], "schemaVersion">): this {
    const version = contracts[this.app].snapshot!.currentVersion;
    this.story.snapshot(
      `app_${this.app}`,
      this.deviceId,
      this.app === "x" ? { ...snapshot, schemaVersion: version } : snapshot,
      { version },
    );
    return this;
  }
  view(view: Omit<AppData[A]["view"], "schemaVersion">): this {
    const version = contracts[this.app].view!.currentVersion;
    this.story.view(
      `app_${this.app}`,
      this.deviceId,
      this.app === "x" ? { ...view, schemaVersion: version } : view,
      { version },
    );
    return this;
  }
  chat(input: ChatDeclaration): ConversationOptionsFor<A>;
  chat(
    conversationId: string,
    ...actor: A extends "x" | "instagram" | "linkedin" ? [ActorRef] : [ActorRef?]
  ): ConversationOptionsFor<A>;
  chat(input: string | ChatDeclaration, currentActor?: ActorRef): ConversationOptionsFor<A> {
    let conversationId: string;
    if (typeof input === "string") {
      conversationId = input;
      if (!currentActor && ["x", "instagram", "linkedin"].includes(this.app))
        throw new Error(`${this.app} chat requires a current actor`);
    } else {
      currentActor = input.as;
      const contacts: readonly ActorRef[] = Array.isArray(input.with)
        ? input.with
        : [input.with as ActorRef];
      const self = input.as.identity(this.app);
      const others = contacts.map((contact) => contact.identity(this.app));
      if (!others.length) throw new Error("Chat needs at least one other participant");
      const ids = [self, ...others].map((user) => user.id);
      if (ids.some((id) => !id.trim()) || new Set(ids).size !== ids.length)
        throw new Error("Chat participants must have distinct, non-empty identities");
      conversationId =
        input.id ??
        hashBasedId("chat", JSON.stringify([self.id, others.map((user) => user.id).sort()]));
      if (!conversationId.trim()) throw new Error("Chat id must not be empty");
      const appId = `app_${this.app}`;
      const snapshot = this.story.getAppSnapshot(appId, this.deviceId) as
        | AppData[A]["snapshot"]
        | undefined;
      const prepared = chatRecipes[this.app](snapshot, {
        id: conversationId,
        title: input.title ?? others.map((user) => user.name).join(", "),
        self,
        others,
      });
      this.story.snapshot(appId, this.deviceId, prepared.snapshot, {
        version: contracts[this.app].snapshot!.currentVersion,
      });
      if (
        input.open === true ||
        (input.open !== false && !this.story.hasAppInitialView(appId, this.deviceId))
      )
        this.story.view(appId, this.deviceId, prepared.view, {
          version: contracts[this.app].view!.currentVersion,
        });
    }
    return {
      app: this.app,
      deviceId: this.deviceId,
      conversationId,
      currentActor,
    } as ConversationOptionsFor<A>;
  }
}
