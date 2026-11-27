import { instagramMessageGeometry } from "../layout/message.js";
import React from "react";
import type { WorldState, ChatLayoutState } from "@tokovo/core";
import { pulse, useLayout, useFps, useInputField, useTime } from "@tokovo/react";
import { AppShell } from "./AppShell.js";
import { Avatar, Icon, formatRelativeTime } from "./components.js";
import { useInstagramTheme } from "./ThemeContext.js";
import {
  getActiveThread,
  getCurrentUser,
  getThreadDraft,
  getUserById,
  getVisibleDMMessages,
} from "../runtime/selectors.js";

export const DMThread: React.FC<{
  world: WorldState;
  deviceId: string;
  t: number;
}> = ({ world, deviceId }) => {
  const layout = useLayout<ChatLayoutState>();
  if (!layout) throw new Error("CHAT_LAYOUT_MISSING: instagram");
  const threadRect = layout.semantic?.regions.dm_thread?.rect;
  const viewportWidth = layout.semantic?.regions.app?.rect.width;
  if (!threadRect || viewportWidth === undefined)
    throw new Error("CHAT_REGIONS_MISSING: instagram");
  const theme = useInstagramTheme();
  const frame = useTime();
  const fps = useFps();
  const currentUser = getCurrentUser(world, deviceId);
  const thread = getActiveThread(world, deviceId);
  const messages = getVisibleDMMessages(world, deviceId, thread?.id ?? null);
  const input = useInputField("composer");
  const storedDraft = getThreadDraft(world, deviceId, thread?.id ?? null);
  const typedDraft = input?.value ?? storedDraft;
  const nowMs = messages.reduce((max, message) => Math.max(max, message.createdAt), 0);

  if (!thread) {
    return (
      <AppShell>
        <div style={{ padding: 20, color: theme.colors.textSecondary }}>Thread not found.</div>
      </AppShell>
    );
  }

  const participants = thread.participantIds.filter((id) => id !== currentUser?.id);
  const lead = getUserById(world, deviceId, participants[0]) ?? undefined;
  const title =
    thread.title ??
    participants.map((id) => getUserById(world, deviceId, id)?.displayName ?? "Unknown").join(", ");

  return (
    <AppShell>
      <div
        style={{
          height: theme.spacing.headerHeight,
          boxSizing: "border-box",
          display: "flex",
          alignItems: "center",
          gap: 12,
          padding: "0 14px",
          borderBottom: `1px solid ${theme.colors.border}`,
          flexShrink: 0,
        }}
      >
        <Icon name="back" />
        <Avatar size={34} src={lead?.avatarUrl} ring />
        <div style={{ flex: 1, minWidth: 0 }}>
          <div
            style={{
              fontSize: 15,
              fontWeight: 700,
              whiteSpace: "nowrap",
              overflow: "hidden",
              textOverflow: "ellipsis",
            }}
          >
            {title}
          </div>
          <div style={{ fontSize: 12, color: theme.colors.textSecondary }}>
            {thread.typingUserId
              ? `${getUserById(world, deviceId, thread.typingUserId)?.displayName ?? "Someone"} is typing…`
              : participants.length > 1
                ? `${participants.length} people`
                : `@${lead?.username ?? "unknown"}`}
          </div>
        </div>
        <Icon name="camera" />
        <Icon name="more" />
      </div>

      <div
        style={{
          flex: 1,
          minHeight: 0,
          overflow: "hidden",
          position: "relative",
        }}
      >
        {messages.map((message, index) => {
          const sender = getUserById(world, deviceId, message.senderId);
          const isSelf = message.senderId === currentUser?.id;
          const item = layout.messageLayouts[message.id];
          if (!item?.rect) throw new Error(`INSTAGRAM_MESSAGE_LAYOUT_MISSING: ${message.id}`);
          const geometry = instagramMessageGeometry(message, viewportWidth, isSelf);
          const previous = messages[index - 1];
          const showTime = !previous || message.createdAt - previous.createdAt > 45 * 60 * 1000;
          return (
            <React.Fragment key={message.id}>
              {showTime ? (
                <div
                  style={{
                    position: "absolute",
                    top: item.y - threadRect.y - 36,
                    left: "50%",
                    transform: "translateX(-50%)",
                    lineHeight: "14px",
                    padding: "6px 10px",
                    borderRadius: 999,
                    background: theme.colors.surfaceRaised,
                    fontSize: 11,
                    color: theme.colors.textSecondary,
                  }}
                >
                  {formatRelativeTime(message.createdAt, nowMs)}
                </div>
              ) : null}

              {!isSelf ? (
                <div
                  style={{
                    position: "absolute",
                    top: item.y - threadRect.y,
                    left: 16,
                    display: "flex",
                    alignItems: "flex-end",
                    gap: 8,
                  }}
                >
                  <Avatar size={28} src={sender?.avatarUrl} />
                  <div
                    style={{
                      width: geometry.width,
                      boxSizing: "border-box",
                      padding: "10px 13px",
                      borderRadius: 18,
                      borderBottomLeftRadius: 8,
                      background: theme.colors.surfaceRaised,
                      color: theme.colors.textPrimary,
                      fontSize: 14,
                      lineHeight: "20px",
                      whiteSpace: "pre-wrap",
                    }}
                  >
                    {message.storyId ? (
                      <div
                        style={{
                          marginBottom: 8,
                          padding: "8px 10px",
                          borderRadius: 12,
                          background: theme.colors.accentSoft,
                          fontSize: 12,
                          lineHeight: "18px",
                          whiteSpace: "nowrap",
                          color: theme.colors.textSecondary,
                        }}
                      >
                        Replied to your story
                      </div>
                    ) : null}
                    {geometry.textLines.join("\n")}
                  </div>
                </div>
              ) : (
                <div style={{ position: "absolute", top: item.y - threadRect.y, right: 16 }}>
                  <div
                    style={{
                      width: geometry.width,
                      boxSizing: "border-box",
                      padding: "10px 13px",
                      borderRadius: 18,
                      borderBottomRightRadius: 8,
                      background: `linear-gradient(135deg, ${theme.colors.accentWarm}, ${theme.colors.accent})`,
                      color: "#FFFFFF",
                      fontSize: 14,
                      lineHeight: "20px",
                      whiteSpace: "pre-wrap",
                    }}
                  >
                    {geometry.textLines.join("\n")}
                  </div>
                </div>
              )}
            </React.Fragment>
          );
        })}

        {thread.typingUserId ? (
          <div
            style={{
              position: "absolute",
              top: (layout.typingLayout?.y ?? threadRect.y) - threadRect.y,
              left: 16,
              display: "flex",
              alignItems: "center",
              gap: 8,
            }}
          >
            <Avatar size={28} src={getUserById(world, deviceId, thread.typingUserId)?.avatarUrl} />
            <div
              style={{
                display: "inline-flex",
                gap: 4,
                padding: "10px 12px",
                borderRadius: 18,
                background: theme.colors.surfaceRaised,
              }}
            >
              {[0, 1, 2].map((index) => {
                const progress = pulse(frame, fps, 1.2, index * 0.15);
                return (
                  <div
                    key={index}
                    style={{
                      width: 6,
                      height: 6,
                      borderRadius: "50%",
                      background: theme.colors.textSecondary,
                      opacity: 0.35 + progress * 0.65,
                      transform: `scale(${0.95 + progress * 0.05})`,
                    }}
                  />
                );
              })}
            </div>
          </div>
        ) : null}
      </div>

      <div
        style={{
          padding: "10px 12px 12px",
          height: 64,
          boxSizing: "border-box",
          flexShrink: 0,
          borderTop: `1px solid ${theme.colors.border}`,
          display: "flex",
          alignItems: "center",
          gap: 10,
          background: theme.colors.surface,
        }}
      >
        <div
          lang={input?.locale.tag}
          style={{
            width: 34,
            height: 34,
            borderRadius: "50%",
            background: theme.colors.surfaceRaised,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <Icon name="camera" size={18} color={theme.colors.textSecondary} />
        </div>
        <div
          style={{
            flex: 1,
            minHeight: 40,
            borderRadius: 999,
            border: `1px solid ${theme.colors.border}`,
            background: theme.colors.backgroundAlt,
            display: "flex",
            alignItems: "center",
            padding: "0 14px",
            color: typedDraft ? theme.colors.textPrimary : theme.colors.textSecondary,
            direction: input?.direction,
            unicodeBidi: "plaintext",
            fontSize: 14,
          }}
        >
          {typedDraft || "Message…"}
        </div>
        <Icon name="heart" size={24} />
      </div>
    </AppShell>
  );
};
