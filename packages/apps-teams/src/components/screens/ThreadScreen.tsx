import React from "react";
import { useLayout, useAppViewport, useInputField } from "@tokovo/react";
import type { ChatLayoutState } from "@tokovo/core";
import { teamsMessageGeometry } from "../../layout/message.js";
import type { TeamsState } from "../../types/index.js";
import {
  selectActiveDm,
  selectActiveDraftText,
  selectActiveThread,
  selectActiveTypingUserIds,
  selectVisibleMessages,
} from "../../selectors/index.js";
import { Composer } from "../shared/Composer.js";
import { HeaderBar } from "../shared/HeaderBar.js";
import { BackIcon, PhoneIcon, VideoIcon } from "../shared/Icons.js";
import { MessageCluster } from "../shared/MessageCluster.js";
import {
  threadContextCardStyle,
  threadContextMetaStyle,
  threadContextTitleStyle,
  threadDatePillStyle,
  topSurfaceStyle,
  unreadDividerStyle,
} from "../../styles.js";

function frameLabel(frame: number): string {
  const seconds = Math.max(0, Math.floor(frame / 30));
  if (seconds < 60) return `${seconds}s`;
  const minutes = Math.floor(seconds / 60);
  return `${minutes}m`;
}

export const ThreadScreen: React.FC<{ state: TeamsState }> = ({ state }) => {
  const layout = useLayout<ChatLayoutState>();
  const viewport = useAppViewport();
  if (!layout || layout.kind !== "CHAT") throw new Error("TEAMS_CHAT_LAYOUT_MISSING");
  const region = (id: string) => {
    const rect = layout.semantic?.regions[id]?.rect;
    if (!rect) throw new Error(`TEAMS_LAYOUT_REGION_MISSING: ${id}`);
    return rect;
  };
  const header = region("teams_header");
  const list = region("teams_message_list");
  const composer = region("teams_composer");
  const context = region("teams_thread_context");
  const date = region("teams_thread_date");
  const composerInput = useInputField("composer");
  const dm = selectActiveDm(state);
  const thread = selectActiveThread(state);
  const messages = selectVisibleMessages(state);
  const storedDraftText = selectActiveDraftText(state);
  const title = dm
    ? (state.users[
        dm.participantIds.find((id) => id !== state.currentUserId) ?? dm.participantIds[0]
      ]?.displayName ?? dm.id)
    : (thread?.title ?? state.activeThreadId ?? "Thread");
  const subtitle = dm
    ? (state.users[dm.participantIds.find((id) => id !== state.currentUserId) ?? ""]?.role ??
      state.presence[dm.participantIds.find((id) => id !== state.currentUserId) ?? ""] ??
      "offline")
    : `#${state.activeChannelId ?? "channel"} • ${thread?.participantIds.length ?? 0} people`;

  const draftText = composerInput?.value ?? storedDraftText;
  const typingIds = selectActiveTypingUserIds(state).filter(
    (userId) => userId !== state.currentUserId,
  );
  const typingLabel =
    typingIds.length > 0
      ? `${typingIds
          .map((userId) => state.users[userId]?.displayName ?? userId)
          .slice(0, 2)
          .join(", ")} typing`
      : undefined;

  return (
    <div style={{ flex: 1, minHeight: 0, position: "relative", overflow: "hidden" }}>
      <div
        style={{
          ...topSurfaceStyle,
          height: header.height - viewport.interactiveInsets.top,
          overflow: "hidden",
        }}
      >
        <HeaderBar
          title={title}
          subtitle={subtitle}
          leading={<BackIcon size={20} color="var(--teams-text-secondary)" />}
          trailing={
            <div style={{ display: "flex", gap: 12 }}>
              <VideoIcon size={20} color="var(--teams-text-secondary)" />
              <PhoneIcon size={20} color="var(--teams-text-secondary)" />
            </div>
          }
        />
      </div>
      <div
        style={{
          position: "absolute",
          left: 0,
          right: 0,
          top: list.y - viewport.interactiveInsets.top,
          height: list.height,
          overflow: "hidden",
        }}
      >
        <div
          style={{
            ...threadContextCardStyle,
            position: "absolute",
            left: context.x,
            top: context.y - list.y,
            width: context.width,
            height: context.height,
            overflow: "hidden",
          }}
        >
          <div style={threadContextTitleStyle}>
            {dm ? "Chat details" : `Thread in #${state.activeChannelId ?? "channel"}`}
          </div>
          <div style={threadContextMetaStyle}>
            {dm
              ? "Priority chat with status, mentions, and live drafting."
              : `${thread?.replyCount ?? 0} replies • ${thread?.state ?? "open"} • updates stay scoped to this thread.`}
          </div>
        </div>
        <div
          style={{
            ...threadDatePillStyle,
            position: "absolute",
            left: "50%",
            transform: "translateX(-50%)",
            top: date.y - list.y,
            height: date.height,
          }}
        >
          Today
        </div>
        {thread?.unreadCount ? (
          <div
            style={{
              ...unreadDividerStyle,
              position: "absolute",
              left: "50%",
              transform: "translateX(-50%)",
              top: date.y - list.y + 38,
              height: 28,
            }}
          >
            New messages
          </div>
        ) : null}
        {messages.map((message, index) => {
          const prev = messages[index - 1];
          const next = messages[index + 1];
          const showAvatar = !prev || prev.senderId !== message.senderId;
          const hasPrevSameSender = Boolean(prev && prev.senderId === message.senderId);
          const hasNextSameSender = Boolean(next && next.senderId === message.senderId);
          const clusterPosition = hasPrevSameSender
            ? hasNextSameSender
              ? "middle"
              : "end"
            : hasNextSameSender
              ? "start"
              : "single";
          const senderPresence = state.presence[message.senderId];
          const replyPreview = message.replyToMessageId
            ? state.messages[message.replyToMessageId]?.text
            : undefined;
          const item = layout.messageLayouts[message.id];
          if (!item?.rect) throw new Error(`TEAMS_MESSAGE_LAYOUT_MISSING: ${message.id}`);
          const geometry = teamsMessageGeometry(message, list.width, replyPreview);
          return (
            <div
              key={message.id}
              data-teams-message={message.id}
              style={{
                position: "absolute",
                left: item.rect.x - (message.isFromMe ? 0 : 38),
                top: item.y - list.y,
                width: item.rect.width + 38,
              }}
            >
              <MessageCluster
                geometry={geometry}
                key={message.id}
                senderName={message.senderName}
                text={message.text}
                isMine={message.isFromMe}
                showAvatar={showAvatar}
                presence={senderPresence}
                timeLabel={frameLabel(message.createdAtFrame)}
                replyPreview={replyPreview}
                clusterPosition={clusterPosition}
                deliveryState={message.status}
                showReactionRail={
                  !message.isFromMe && Boolean(message.mentionedUserIds.length || replyPreview)
                }
              />
            </div>
          );
        })}
      </div>
      <div
        style={{
          position: "absolute",
          left: 0,
          right: 0,
          top: composer.y - viewport.interactiveInsets.top,
          height: composer.height - 52 - viewport.interactiveInsets.bottom,
          overflow: "hidden",
        }}
      >
        <Composer
          text={draftText}
          typingLabel={typingLabel}
          liveTyping={composerInput?.isKeyboardVisible ?? false}
          direction={composerInput?.direction}
          language={composerInput?.locale.tag}
        />
      </div>
    </div>
  );
};
