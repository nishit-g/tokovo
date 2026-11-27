import { requireAppStateForDevice } from "@tokovo/core";
import type { SnapchatState } from "../types/state.js";
import { snapchatMessageGeometry } from "./message.js";
import type {
  ChatLayoutState,
  FeedLayoutState,
  FullscreenLayoutState,
  LayoutContext,
  LayoutRect,
  PluginLayoutStrategy,
  SemanticRegion,
} from "@tokovo/core";

import { snapchatSpacing } from "../config/tokens.js";

function rect(x: number, y: number, width: number, height: number): LayoutRect {
  return { x, y, width, height };
}

function buildSemantic(
  regions: Record<string, SemanticRegion>,
  groups: Record<string, string[]> = {},
) {
  return { regions, groups };
}

function computeSnapchatFeedLayout(ctx: LayoutContext): FeedLayoutState {
  const { viewportWidth: w, viewportHeight: h, appViewport } = ctx;
  const contentTop = appViewport.interactiveInsets.top;
  const contentBottom = appViewport.interactiveInsets.bottom;

  const headerH = contentTop + snapchatSpacing.headerHeight;
  const listY = headerH;
  const listH = Math.max(0, h - contentBottom - listY);

  const regions: Record<string, SemanticRegion> = {
    device: { id: "device", rect: rect(0, 0, w, h), tags: ["device"] },
    app: { id: "app", rect: rect(0, 0, w, h), tags: ["app"] },
    snapchat_header: {
      id: "snapchat_header",
      rect: rect(0, 0, w, headerH),
      tags: ["header", "sticky"],
      metadata: { sticky: true },
    },
    snapchat_chat_list: {
      id: "snapchat_chat_list",
      rect: rect(0, listY, w, listH),
      tags: ["list"],
    },
    snapchat_chat_row_0: {
      id: "snapchat_chat_row_0",
      rect: rect(16, listY + 8, Math.max(0, w - 32), 72),
      tags: ["list", "row"],
    },
    snapchat_chat_row_0_avatar: {
      id: "snapchat_chat_row_0_avatar",
      rect: rect(16, listY + 14, 54, 54),
      tags: ["list", "avatar"],
    },
    snapchat_chat_row_0_content: {
      id: "snapchat_chat_row_0_content",
      rect: rect(82, listY + 18, Math.max(0, w - 98), 42),
      tags: ["list", "content"],
    },
  };

  return {
    kind: "FEED",
    cacheHint: "static",
    scrollY: 0,
    contentHeight: h,
    isAtBottom: false,
    itemLayouts: {},
    meta: {},
    semantic: buildSemantic(regions),
  };
}

function computeSnapchatChatLayout(ctx: LayoutContext): ChatLayoutState {
  const { viewportWidth: w, viewportHeight: h, appViewport } = ctx;
  const contentTop = appViewport.interactiveInsets.top;
  const contentBottom = appViewport.interactiveInsets.bottom;

  const headerH = contentTop + snapchatSpacing.chatHeaderHeight;
  const composerH = snapchatSpacing.inputHeight + contentBottom;
  const composerY = Math.max(0, h - composerH);
  const threadY = headerH;
  const threadH = Math.max(0, composerY - threadY);

  const regions: Record<string, SemanticRegion> = {
    device: { id: "device", rect: rect(0, 0, w, h), tags: ["device"] },
    app: { id: "app", rect: rect(0, 0, w, h), tags: ["app"] },
    snapchat_header: {
      id: "snapchat_header",
      rect: rect(0, 0, w, headerH),
      tags: ["header", "sticky"],
      metadata: { sticky: true },
    },
    snapchat_thread: {
      id: "snapchat_thread",
      rect: rect(0, threadY, w, threadH),
      tags: ["thread"],
    },
    snapchat_composer: {
      id: "snapchat_composer",
      rect: rect(0, composerY, w, composerH),
      tags: ["composer", "sticky"],
      metadata: { sticky: true },
    },
    snapchat_input: {
      id: "snapchat_input",
      rect: rect(56, composerY + 10, Math.max(0, w - 122), 36),
      tags: ["composer", "input"],
    },
  };

  const state = requireAppStateForDevice<SnapchatState>(
    ctx.world,
    "app_snapchat",
    ctx.activeDeviceId,
  );
  const conversation = state.conversations?.[state.activeConversationId ?? ""];
  const messages = conversation?.messages ?? [];
  const typing = Object.values(conversation?.typing ?? {}).some(Boolean);
  const messageLayouts: ChatLayoutState["messageLayouts"] = {};
  let y = 8;
  for (const [index, message] of messages.entries()) {
    if (index > 0 && messages[index - 1]?.fromMe !== message.fromMe)
      y += snapchatSpacing.groupSpacing;
    const geometry = snapchatMessageGeometry(message, w);
    const x =
      message.isSystem || message.kind === "snap"
        ? 14
        : message.fromMe
          ? w - 21 - geometry.width
          : 21;
    messageLayouts[message.id] = {
      id: message.id,
      y,
      height: geometry.height,
      opacity: 1,
      translateX: 0,
      translateY: 0,
      rect: rect(x, y, geometry.width, geometry.height),
    };
    y += geometry.height + snapchatSpacing.messageSpacing;
  }
  const contentHeight = y + (typing ? 42 : 0) + 8;
  const scrollY = Math.max(0, contentHeight - threadH);
  const offset = threadY + Math.max(0, threadH - contentHeight) - scrollY;
  for (const item of Object.values(messageLayouts)) {
    item.y += offset;
    if (!item.rect) throw new Error(`MESSAGE_BOUNDS_MISSING: ${item.id}`);
    item.rect = { ...item.rect, y: item.y };
    regions[item.id] = {
      id: item.id,
      rect: item.rect,
      tags: ["thread", "message"],
      metadata: { messageId: item.id, textSizePx: 15 },
    };
  }
  const lastId = messages.at(-1)?.id;
  if (lastId) regions.snapchat_last_message = { ...regions[lastId], id: "snapchat_last_message" };

  return {
    kind: "CHAT",
    scrollY,
    contentHeight,
    isAtBottom: true,
    messageLayouts,
    typingLayout: typing ? { y: offset + y + 8, height: 34, opacity: 1 } : null,
    meta: {},
    semantic: buildSemantic(regions),
  };
}

function computeSnapchatFullscreenLayout(ctx: LayoutContext): FullscreenLayoutState {
  const { viewportWidth: w, viewportHeight: h } = ctx;

  const regions: Record<string, SemanticRegion> = {
    device: { id: "device", rect: rect(0, 0, w, h), tags: ["device"] },
    app: { id: "app", rect: rect(0, 0, w, h), tags: ["app"] },
    snapchat_snap_viewer: {
      id: "snapchat_snap_viewer",
      rect: rect(0, 0, w, h),
      tags: ["snap_viewer", "fullscreen"],
    },
    snapchat_snap_content: {
      id: "snapchat_snap_content",
      rect: rect(0, 0, w, h),
      tags: ["snap_viewer", "content"],
    },
  };

  return {
    kind: "FULLSCREEN",
    cacheHint: "static",
    meta: {},
    semantic: buildSemantic(regions),
  };
}

export const snapchatLayoutStrategies: PluginLayoutStrategy[] = [
  { viewKind: "FEED", computeLayout: computeSnapchatFeedLayout },
  { viewKind: "CHAT", computeLayout: computeSnapchatChatLayout },
  { viewKind: "FULLSCREEN", computeLayout: computeSnapchatFullscreenLayout },
];
