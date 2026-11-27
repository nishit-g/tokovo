import { appendChat, type ChatSetup } from "@tokovo/core";
import {
  expectArray,
  expectObjectRecord,
  expectString,
  expectOneOf,
  expectOptionalString,
} from "@tokovo/core";
import type { PluginBootstrapContract } from "@tokovo/core";
import type {
  SnapchatConversation,
  SnapchatMessage,
  SnapchatScreen,
  SnapchatState,
} from "./types/index.js";

export interface SnapchatSnapshotConversation extends Omit<
  SnapchatConversation,
  "messages" | "typing" | "lastMessageAt" | "lastSnapAt"
> {
  messages?: SnapchatMessage[];
  typing?: Record<string, boolean>;
}

export interface SnapchatSnapshot {
  conversations?: SnapchatSnapshotConversation[];
}

export interface SnapchatInitialView {
  screen: SnapchatScreen;
  conversationId?: string;
  snapId?: string;
}

function hydrateConversation(conversation: SnapchatSnapshotConversation): SnapchatConversation {
  const messages = [...(conversation.messages ?? [])].sort(
    (a, b) => (a.timestamp ?? 0) - (b.timestamp ?? 0),
  );
  const snapMessages = messages.filter((message) => message.kind === "snap");
  return {
    ...conversation,
    participants: [...conversation.participants],
    messages,
    typing: { ...(conversation.typing ?? {}) },
    unreadCount: conversation.unreadCount ?? 0,
    isGroup: conversation.isGroup ?? false,
    pinned: conversation.pinned ?? false,
    muted: conversation.muted ?? false,
    lastMessageAt: messages[messages.length - 1]?.timestamp,
    lastSnapAt: snapMessages[snapMessages.length - 1]?.timestamp,
  };
}

export const snapchatBootstrap: PluginBootstrapContract<"app_snapchat"> = {
  snapshot: {
    currentVersion: 1,
    validate({ value }) {
      const errors: string[] = [];
      const snapshot = expectObjectRecord(value, "snapshot", errors);
      const conversations =
        snapshot?.conversations === undefined
          ? []
          : expectArray(snapshot.conversations, "snapshot.conversations", errors);
      const ids = new Set<string>();
      conversations?.forEach((value, index) => {
        const path = `snapshot.conversations[${index}]`;
        const conversation = expectObjectRecord(value, path, errors);
        if (!conversation) return;
        const id = expectString(conversation.id, `${path}.id`, errors);
        if (id && ids.has(id)) errors.push(`${path}.id duplicates "${id}"`);
        if (id) ids.add(id);
        expectArray(conversation.participants, `${path}.participants`, errors)?.forEach(
          (value, index) => {
            const participant = expectObjectRecord(value, `${path}.participants[${index}]`, errors);
            if (participant) {
              expectString(participant.id, `${path}.participants[${index}].id`, errors);
              expectString(participant.name, `${path}.participants[${index}].name`, errors);
            }
          },
        );
        if (conversation.messages !== undefined)
          expectArray(conversation.messages, `${path}.messages`, errors);
        if (conversation.typing !== undefined)
          expectObjectRecord(conversation.typing, `${path}.typing`, errors);
      });
      return { errors };
    },
  },
  view: {
    currentVersion: 1,
    validate({ value }) {
      const errors: string[] = [];
      const view = expectObjectRecord(value, "initialView", errors);
      if (view) {
        expectOneOf(view.screen, ["chat_list", "chat", "snap_view"], "initialView.screen", errors);
        expectOptionalString(view.conversationId, "initialView.conversationId", errors);
        expectOptionalString(view.snapId, "initialView.snapId", errors);
      }
      return { errors };
    },
  },
  validate(context) {
    const snapshot = context.snapshot?.snapshot as SnapchatSnapshot | undefined;
    const view = context.initialView?.view as SnapchatInitialView | undefined;
    return {
      errors:
        view?.conversationId &&
        !snapshot?.conversations?.some((conversation) => conversation.id === view.conversationId)
          ? [`initialView.conversationId references unknown conversation "${view.conversationId}"`]
          : [],
    };
  },
  hydrate(context): SnapchatState {
    const snapshot = context.snapshot?.snapshot as SnapchatSnapshot | undefined;
    const initialView = context.initialView?.view as SnapchatInitialView | undefined;
    const state: SnapchatState = {
      ...(context.baseState as SnapchatState),
      conversations: Object.fromEntries(
        (snapshot?.conversations ?? []).map((conversation) => [
          conversation.id,
          hydrateConversation(conversation),
        ]),
      ),
      drafts: {},
      lastNavFrame: 0,
    };

    if (initialView) {
      state.currentScreen = initialView.screen;
      state.activeConversationId = initialView.conversationId;
      state.activeSnapId = initialView.snapId;
      state.viewMode =
        initialView.screen === "chat"
          ? "CHAT"
          : initialView.screen === "snap_view"
            ? "FULLSCREEN"
            : "FEED";
      state.conversationId = initialView.screen === "chat" ? initialView.conversationId : undefined;
    }

    state.statusBarTheme = state.currentScreen === "snap_view" ? "dark" : "light";
    return state;
  },
};

export function createSnapchatChat(
  snapshot: SnapchatSnapshot | undefined,
  input: ChatSetup,
): { snapshot: SnapchatSnapshot; view: SnapchatInitialView } {
  const conversations = appendChat(snapshot?.conversations, {
    id: input.id,
    title: input.title,
    participants: input.others,
    unreadCount: 0,
    isGroup: input.others.length > 1,
  });
  return {
    snapshot: { ...snapshot, conversations },
    view: { screen: "chat", conversationId: input.id },
  };
}
