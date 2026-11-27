import {
  getActiveThread,
  getCurrentUserId,
  getThreadMessages,
  getUserById,
} from "../runtime/selectors.js";
import { inMailLines, linkedInMessageGeometry } from "./message.js";
import {
  requireAppStateForDevice,
  type ChatLayoutState,
  type FeedLayoutState,
  type FullscreenLayoutState,
  type LayoutContext,
  type LayoutRect,
  type PluginLayoutStrategy,
  type SemanticRegion,
} from "@tokovo/core";

import type { LinkedInState } from "../runtime/state.js";
import { getLinkedInFeedLayoutMetrics } from "../feed-metrics.js";
import { liSpacing } from "../ui/tokens.js";

function rect(x: number, y: number, width: number, height: number): LayoutRect {
  return { x, y, width, height };
}

function buildSemantic(
  regions: Record<string, SemanticRegion>,
  groups: Record<string, string[]> = {},
) {
  return { regions, groups };
}

function getAppState(ctx: LayoutContext): LinkedInState {
  return requireAppStateForDevice<LinkedInState>(ctx.world, "app_linkedin", ctx.activeDeviceId);
}

function getFeedFocusIndex(state: Partial<LinkedInState>): number {
  if (!state.feed?.length) return 0;
  if (!state.activePostId) return 0;
  const index = state.feed.indexOf(state.activePostId);
  return index >= 0 ? index : 0;
}

function computeFeedLayout(ctx: LayoutContext): FeedLayoutState {
  const { viewportWidth: w, viewportHeight: h, appViewport } = ctx;
  const contentTop = appViewport.interactiveInsets.top;
  const contentBottom = appViewport.interactiveInsets.bottom;
  const state = getAppState(ctx);
  const screen = state.currentScreen ?? "feed";

  const navH = liSpacing.navHeight;
  const navY = Math.max(0, h - contentBottom - navH);
  const headerH = contentTop + liSpacing.headerHeight;
  const contentY = headerH;
  const contentH = Math.max(0, navY - contentY);
  const cardX = liSpacing.screenPadding;
  const cardW = Math.max(0, w - cardX * 2);
  const gap = liSpacing.sm;

  const regions: Record<string, SemanticRegion> = {
    device: { id: "device", rect: rect(0, 0, w, h), tags: ["device"] },
    app: { id: "app", rect: rect(0, 0, w, h), tags: ["app"] },
    li_header: {
      id: "li_header",
      rect: rect(0, 0, w, headerH),
      tags: ["header", "sticky"],
      metadata: { sticky: true },
    },
    li_nav_bar: {
      id: "li_nav_bar",
      rect: rect(0, navY, w, navH),
      tags: ["nav", "sticky"],
      metadata: { sticky: true },
    },
  };

  if (screen === "feed") {
    const composerH = liSpacing.feedComposerHeight;
    const sortH = liSpacing.sortRowHeight;
    const focusIndex = getFeedFocusIndex(state);
    const feedCount = Math.max(1, state.feed?.length ?? 1);
    const metrics = getLinkedInFeedLayoutMetrics(feedCount, focusIndex, 1, contentH);
    const contentHeight = composerH + gap + sortH + gap + metrics.contentHeight - metrics.feedTop;
    const scrollY = metrics.scrollY;
    const focusCardY =
      contentY +
      composerH +
      gap +
      sortH +
      gap +
      metrics.feedTop +
      focusIndex * (metrics.baseCardHeight + metrics.gap) -
      scrollY;
    const focusCardH = Math.min(metrics.focusedCardHeight, contentH - 12);

    regions.li_feed = {
      id: "li_feed",
      rect: rect(0, contentY, w, contentH),
      tags: ["feed", "scroll"],
    };
    regions.li_feed_composer = {
      id: "li_feed_composer",
      rect: rect(cardX, contentY + 8 - scrollY, cardW, composerH),
      tags: ["feed", "composer"],
    };
    regions.li_feed_sort = {
      id: "li_feed_sort",
      rect: rect(cardX, contentY + composerH + gap + 8 - scrollY, cardW, sortH),
      tags: ["feed", "sort"],
    };
    regions.li_post_focus = {
      id: "li_post_focus",
      rect: rect(cardX, focusCardY, cardW, focusCardH),
      tags: ["post", "card", "focus"],
    };
    regions.li_post_focus_media = {
      id: "li_post_focus_media",
      rect: rect(cardX, focusCardY + 162, cardW, liSpacing.postMediaHeight),
      tags: ["post", "media", "focus"],
    };
    regions.li_post_focus_reactions = {
      id: "li_post_focus_reactions",
      rect: rect(cardX, focusCardY + focusCardH - 118, cardW, 34),
      tags: ["post", "reactions", "focus"],
    };
    regions.li_post_focus_comments = {
      id: "li_post_focus_comments",
      rect: rect(cardX, focusCardY + focusCardH - 82, cardW, 42),
      tags: ["post", "comments", "focus"],
    };
    regions.li_post_card = regions.li_post_focus;
    regions.li_reaction_row = regions.li_post_focus_reactions;
    regions.li_compose_fab = regions.li_feed_composer;

    return {
      kind: "FEED",
      cacheHint: "static",
      scrollY,
      contentHeight,
      isAtBottom: scrollY + contentH >= contentHeight - 2,
      itemLayouts: {},
      meta: {},
      semantic: buildSemantic(regions, {
        focus: [
          "li_post_focus",
          "li_post_focus_media",
          "li_post_focus_reactions",
          "li_post_focus_comments",
        ],
      }),
    };
  }

  if (screen === "profile") {
    const heroH = liSpacing.profileHeroHeight;
    const highlightsH = liSpacing.profileHighlightsHeight;
    const postsY = contentY + heroH + highlightsH + liSpacing.profilePostsTopGap;

    regions.li_profile_header = {
      id: "li_profile_header",
      rect: rect(0, contentY, w, heroH),
      tags: ["profile", "header"],
    };
    regions.li_profile_actions = {
      id: "li_profile_actions",
      rect: rect(
        cardX,
        contentY + heroH - liSpacing.profileActionsHeight - 16,
        cardW,
        liSpacing.profileActionsHeight,
      ),
      tags: ["profile", "actions"],
    };
    regions.li_profile_highlights = {
      id: "li_profile_highlights",
      rect: rect(cardX, contentY + heroH + 8, cardW, highlightsH),
      tags: ["profile", "highlights"],
    };
    regions.li_profile_posts = {
      id: "li_profile_posts",
      rect: rect(0, postsY, w, Math.max(0, navY - postsY)),
      tags: ["profile", "posts", "scroll"],
    };
    regions.li_post_focus = {
      id: "li_post_focus",
      rect: rect(cardX, postsY + 12, cardW, liSpacing.postCardHeight),
      tags: ["post", "card", "focus"],
    };
  } else if (screen === "notifications") {
    regions.li_notifications_list = {
      id: "li_notifications_list",
      rect: rect(0, contentY, w, contentH),
      tags: ["notifications", "list", "scroll"],
    };
    regions.li_notifications_focus_row = {
      id: "li_notifications_focus_row",
      rect: rect(0, contentY + 12, w, liSpacing.listRowHeight),
      tags: ["notifications", "row", "focus"],
    };
  } else if (screen === "messages") {
    const searchBlockH = liSpacing.inputHeight + 96;
    const fabSize = liSpacing.fabSize;

    regions.li_messages_search = {
      id: "li_messages_search",
      rect: rect(cardX, contentY + 8, cardW, searchBlockH),
      tags: ["messages", "search"],
    };
    regions.li_messages_list = {
      id: "li_messages_list",
      rect: rect(0, contentY + searchBlockH, w, Math.max(0, contentH - searchBlockH)),
      tags: ["messages", "list", "scroll"],
    };
    regions.li_messages_focus_row = {
      id: "li_messages_focus_row",
      rect: rect(0, contentY + searchBlockH + 8, w, liSpacing.listRowHeight),
      tags: ["messages", "row", "focus"],
    };
    regions.li_compose_fab = {
      id: "li_compose_fab",
      rect: rect(w - cardX - fabSize, navY - 14 - fabSize, fabSize, fabSize),
      tags: ["messages", "compose", "sticky"],
      metadata: { sticky: true },
    };
  } else if (screen === "post") {
    const composerH = liSpacing.commentComposerHeight;
    const detailH = Math.max(0, contentH - composerH);

    regions.li_post_detail = {
      id: "li_post_detail",
      rect: rect(0, contentY, w, detailH),
      tags: ["post", "detail", "scroll"],
    };
    regions.li_post_detail_card = {
      id: "li_post_detail_card",
      rect: rect(cardX, contentY + 8, cardW, liSpacing.postCardExpandedHeight),
      tags: ["post", "card"],
    };
    regions.li_post_detail_comments = {
      id: "li_post_detail_comments",
      rect: rect(
        cardX,
        contentY + liSpacing.postCardExpandedHeight + 20,
        cardW,
        Math.max(0, detailH - liSpacing.postCardExpandedHeight - 28),
      ),
      tags: ["post", "comments", "scroll"],
    };
    regions.li_comment_composer = {
      id: "li_comment_composer",
      rect: rect(0, navY - composerH, w, composerH),
      tags: ["composer", "sticky"],
      metadata: { sticky: true },
    };
  }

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

function computeChatLayout(ctx: LayoutContext): ChatLayoutState {
  const { viewportWidth: w, viewportHeight: h, appViewport } = ctx;
  const contentTop = appViewport.interactiveInsets.top;
  const contentBottom = appViewport.interactiveInsets.bottom;

  const headerH = contentTop + liSpacing.messageHeaderHeight;
  const composerH = liSpacing.dmComposerHeight + contentBottom;
  const composerY = Math.max(0, h - composerH);
  const threadY = headerH;
  const threadH = Math.max(0, composerY - threadY);

  const regions: Record<string, SemanticRegion> = {
    device: { id: "device", rect: rect(0, 0, w, h), tags: ["device"] },
    app: { id: "app", rect: rect(0, 0, w, h), tags: ["app"] },
    li_dm_header: {
      id: "li_dm_header",
      rect: rect(0, 0, w, headerH),
      tags: ["dm", "header", "sticky"],
      metadata: { sticky: true },
    },
    li_dm_thread: {
      id: "li_dm_thread",
      rect: rect(0, threadY, w, threadH),
      tags: ["dm", "thread", "scroll"],
    },
    li_dm_composer: {
      id: "li_dm_composer",
      rect: rect(0, composerY, w, composerH),
      tags: ["composer", "sticky"],
      metadata: { sticky: true },
    },
  };

  const thread = getActiveThread(ctx.world, ctx.activeDeviceId);
  const currentUserId = getCurrentUserId(ctx.world, ctx.activeDeviceId);
  const currentUser = getUserById(ctx.world, ctx.activeDeviceId, currentUserId);
  const otherId =
    thread?.participantIds.find((id) => id !== currentUserId) ?? thread?.participantIds[0];
  const isInMail = Boolean(currentUser && otherId && !currentUser.connectionIds.includes(otherId));
  const messages = getThreadMessages(ctx.world, ctx.activeDeviceId, thread?.id ?? null);
  const messageLayouts: ChatLayoutState["messageLayouts"] = {};
  let y = 14 + (isInMail ? inMailLines(w).length * 16 + 24 : 0);
  for (const message of messages) {
    const self = message.senderId === currentUserId;
    const geometry = linkedInMessageGeometry(message.text, w, self);
    const x = self ? w - 14 - geometry.width : 58;
    messageLayouts[message.id] = {
      id: message.id,
      y,
      height: geometry.height,
      opacity: 1,
      translateX: 0,
      translateY: 0,
      rect: rect(x, y, geometry.width, geometry.height),
    };
    y += Math.max(geometry.height, self ? 0 : 36) + 24;
  }
  const contentHeight = y + 14;
  const scrollY = Math.max(0, contentHeight - threadH);
  for (const item of Object.values(messageLayouts)) {
    item.y += threadY - scrollY;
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
  if (lastId) regions.li_dm_focus_message = { ...regions[lastId], id: "li_dm_focus_message" };

  return {
    kind: "CHAT",
    scrollY,
    contentHeight,
    isAtBottom: true,
    messageLayouts,
    meta: {},
    semantic: buildSemantic(regions),
  };
}

function computeFullscreenLayout(ctx: LayoutContext): FullscreenLayoutState {
  const { viewportWidth: w, viewportHeight: h, appViewport } = ctx;
  const contentTop = appViewport.interactiveInsets.top;
  const contentBottom = appViewport.interactiveInsets.bottom;

  const headerH = contentTop + liSpacing.headerHeight;
  const bottomBarH = 64 + contentBottom;

  const regions: Record<string, SemanticRegion> = {
    device: { id: "device", rect: rect(0, 0, w, h), tags: ["device"] },
    app: { id: "app", rect: rect(0, 0, w, h), tags: ["app"] },
    li_compose_header: {
      id: "li_compose_header",
      rect: rect(0, 0, w, headerH),
      tags: ["compose", "header", "sticky"],
      metadata: { sticky: true },
    },
    li_compose_sheet: {
      id: "li_compose_sheet",
      rect: rect(0, headerH, w, Math.max(0, h - headerH - bottomBarH)),
      tags: ["compose"],
    },
    li_compose_actions: {
      id: "li_compose_actions",
      rect: rect(0, h - bottomBarH, w, bottomBarH),
      tags: ["compose", "actions", "sticky"],
      metadata: { sticky: true },
    },
  };

  return {
    kind: "FULLSCREEN",
    cacheHint: "static",
    meta: {},
    semantic: buildSemantic(regions),
  };
}

export const linkedInLayoutStrategies: PluginLayoutStrategy[] = [
  { viewKind: "FEED", computeLayout: computeFeedLayout },
  { viewKind: "CHAT", computeLayout: computeChatLayout },
  { viewKind: "FULLSCREEN", computeLayout: computeFullscreenLayout },
];
