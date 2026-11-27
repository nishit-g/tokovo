import { getActiveThread, getCurrentUser, getVisibleDMMessages } from "../runtime/selectors.js";
import { instagramMessageGeometry } from "./message.js";
import type { ChatLayoutState, LayoutContext, SemanticRegion } from "@tokovo/core";
import { instagramSpacing } from "../config/tokens.js";
import { buildSemantic, rect } from "./shared.js";

export function computeInstagramChatLayout(ctx: LayoutContext): ChatLayoutState {
  const { viewportWidth: w, viewportHeight: h, appViewport } = ctx;
  const contentTop = appViewport.interactiveInsets.top;
  const contentBottom = appViewport.interactiveInsets.bottom;
  const headerH = contentTop + instagramSpacing.headerHeight;
  const composerH = 64;
  const composerY = h - contentBottom - composerH;
  const regions: Record<string, SemanticRegion> = {
    device: { id: "device", rect: rect(0, 0, w, h), tags: ["device"] },
    app: { id: "app", rect: rect(0, 0, w, h), tags: ["app"] },
    thread_header: {
      id: "thread_header",
      rect: rect(0, 0, w, headerH),
      tags: ["header", "sticky"],
      metadata: { sticky: true },
    },
    dm_thread: {
      id: "dm_thread",
      rect: rect(0, headerH, w, composerY - headerH),
      tags: ["dm", "thread"],
    },
    reply_composer: {
      id: "reply_composer",
      rect: rect(0, composerY, w, composerH),
      tags: ["composer", "sticky"],
      metadata: { sticky: true },
    },
    reply_input: {
      id: "reply_input",
      rect: rect(16, composerY + 14, w - 110, 42),
      tags: ["composer", "input"],
    },
    reply_send_button: {
      id: "reply_send_button",
      rect: rect(w - 80, composerY + 14, 56, 42),
      tags: ["composer", "send"],
    },
  };

  const thread = getActiveThread(ctx.world, ctx.activeDeviceId);
  const self = getCurrentUser(ctx.world, ctx.activeDeviceId);
  const messages = getVisibleDMMessages(ctx.world, ctx.activeDeviceId, thread?.id ?? null);
  const messageLayouts: ChatLayoutState["messageLayouts"] = {};
  let y = 16;
  for (const [index, message] of messages.entries()) {
    const previous = messages[index - 1];
    if (!previous || message.createdAt - previous.createdAt > 45 * 60 * 1000) y += 36;
    const isSelf = message.senderId === self?.id;
    const geometry = instagramMessageGeometry(message, w, isSelf);
    const x = isSelf ? w - 16 - geometry.width : 52;
    messageLayouts[message.id] = {
      id: message.id,
      y,
      height: geometry.height,
      opacity: 1,
      translateX: 0,
      translateY: 0,
      rect: rect(x, y, geometry.width, geometry.height),
    };
    y += geometry.height + 10;
  }
  const contentHeight = y + (thread?.typingUserId ? 38 : 0) + 16;
  const scrollY = Math.max(0, contentHeight - (composerY - headerH));
  for (const item of Object.values(messageLayouts)) {
    item.y += headerH - scrollY;
    if (!item.rect) throw new Error(`MESSAGE_BOUNDS_MISSING: ${item.id}`);
    item.rect = { ...item.rect, y: item.y };
    regions[item.id] = {
      id: item.id,
      rect: item.rect,
      tags: ["dm", "message"],
      metadata: { messageId: item.id, textSizePx: 14 },
    };
  }
  const lastId = messages.at(-1)?.id;
  if (lastId) regions.dm_message_latest = { ...regions[lastId], id: "dm_message_latest" };

  return {
    kind: "CHAT",
    scrollY,
    contentHeight,
    isAtBottom: true,
    messageLayouts,
    typingLayout: thread?.typingUserId
      ? { y: headerH + y - scrollY, height: 28, opacity: 1 }
      : null,
    meta: {},
    semantic: buildSemantic(regions),
  };
}
