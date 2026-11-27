import type {
  ChatLayoutState,
  ChatMessageLayout,
  LayoutContext,
  LayoutRect,
  SemanticRegion,
} from "@tokovo/core";
import {
  selectActiveTypingUserIds,
  selectActiveThread,
  selectTeamsState,
  selectVisibleMessages,
} from "../selectors/index.js";

function rect(x: number, y: number, width: number, height: number): LayoutRect {
  return { x, y, width, height };
}

function semantic(regions: Record<string, SemanticRegion>, groups: Record<string, string[]>) {
  return { regions, groups };
}

import { teamsMessageGeometry } from "./message.js";

export function computeTeamsChatLayout(ctx: LayoutContext): ChatLayoutState {
  const state = selectTeamsState(ctx.world, ctx.activeDeviceId);
  const { viewportWidth: width, viewportHeight: height, appViewport } = ctx;
  const messages = state ? selectVisibleMessages(state) : [];
  const typingIds = state
    ? selectActiveTypingUserIds(state).filter((id) => id !== state.currentUserId)
    : [];
  const headerHeight = appViewport.interactiveInsets.top + 72;
  const composerHeight =
    146 + (typingIds.length ? 36 : 0) + 52 + appViewport.interactiveInsets.bottom;
  const contentTop = headerHeight;
  const contentBottom = composerHeight;
  const messageLayouts: Record<string, ChatMessageLayout> = {};
  const regions: Record<string, SemanticRegion> = {
    device: { id: "device", rect: rect(0, 0, width, height), tags: ["device"] },
    app: { id: "app", rect: rect(0, 0, width, height), tags: ["app"] },
    teams_surface: { id: "teams_surface", rect: rect(0, 0, width, height), tags: ["surface"] },
    teams_header: {
      id: "teams_header",
      rect: rect(0, 0, width, headerHeight),
      tags: ["header", "sticky"],
    },
    teams_thread: {
      id: "teams_thread",
      rect: rect(0, headerHeight, width, Math.max(0, height - headerHeight)),
      tags: ["thread", "surface"],
    },
    teams_message_list: {
      id: "teams_message_list",
      rect: rect(0, contentTop, width, Math.max(0, height - contentTop - contentBottom)),
      tags: ["content", "messages"],
    },
    teams_composer: {
      id: "teams_composer",
      rect: rect(0, height - composerHeight, width, composerHeight),
      tags: ["composer", "sticky"],
    },
  };
  const groups: Record<string, string[]> = {
    message: [],
    mine: [],
    theirs: [],
  };

  let y =
    contentTop +
    12 +
    74 +
    12 +
    26 +
    12 +
    (state && selectActiveThread(state)?.unreadCount ? 40 : 0);
  let lastMessageId: string | undefined;
  for (const message of messages) {
    const geometry = teamsMessageGeometry(
      message,
      width,
      message.replyToMessageId ? state?.messages[message.replyToMessageId]?.text : undefined,
    );
    const heightEstimate = geometry.height;
    const bubbleWidth = geometry.width;
    const x = message.isFromMe ? width - bubbleWidth - 54 : 54;
    const messageRect = rect(x, y, bubbleWidth, heightEstimate);
    messageLayouts[message.id] = {
      id: message.id,
      y,
      height: heightEstimate,
      opacity: 1,
      translateY: 0,
      translateX: 0,
      rect: messageRect,
    };
    const regionId = `teams_message_${message.id}`;
    regions[regionId] = {
      id: regionId,
      rect: messageRect,
      tags: ["message", message.isFromMe ? "mine" : "theirs"],
      metadata: {
        messageId: message.id,
        senderId: message.senderId,
      },
    };
    groups.message.push(regionId);
    groups[message.isFromMe ? "mine" : "theirs"].push(regionId);
    lastMessageId = message.id;
    y += heightEstimate + geometry.reactionHeight + 12;
  }

  const scrollY = Math.max(0, y + 4 - (height - composerHeight));
  for (const message of Object.values(messageLayouts)) {
    message.y -= scrollY;
    // The semantic region shares this rectangle with the renderer.
    if (message.rect) message.rect.y -= scrollY;
  }
  regions.teams_thread_context = {
    id: "teams_thread_context",
    rect: rect(16, contentTop + 12 - scrollY, width - 32, 74),
    tags: ["context"],
  };
  regions.teams_thread_date = {
    id: "teams_thread_date",
    rect: rect(16, contentTop + 98 - scrollY, width - 32, 26),
    tags: ["date"],
  };

  return {
    kind: "CHAT",
    scrollY,
    contentHeight: Math.max(height, y + composerHeight),
    isAtBottom: true,
    messageLayouts,
    typingLayout: null,
    meta: {
      lastMessageId,
      isGroupChat: Boolean(state?.activeThreadId),
    },
    semantic: semantic(regions, groups),
  };
}
