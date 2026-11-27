import { measureBodyText, wrapBodyText } from "@tokovo/core";
import type { TeamsMessage } from "../types/index.js";

/** Shared by the headless camera and the painted bubble. */
export function teamsMessageGeometry(message: TeamsMessage, viewportWidth: number, reply?: string) {
  const maxWidth = Math.max(64, (viewportWidth - 32) * 0.86 - 38);
  const lines = wrapBodyText(message.text, maxWidth - 26, 14);
  const width = Math.min(
    maxWidth,
    Math.max(
      96,
      ...lines.map((line) => Math.ceil(measureBodyText(line, 14)) + 26),
      !message.isFromMe ? measureBodyText(message.senderName, 11) + 26 : 0,
      reply ? 220 : 0,
    ),
  );
  const textLines = wrapBodyText(message.text, width - 26, 14);
  const replyLines = reply ? wrapBodyText(reply, width - 44, 11).slice(0, 3) : [];
  const height =
    22 +
    (message.isFromMe ? 0 : 20) +
    textLines.length * 20 +
    20 +
    (reply ? 22 + replyLines.length * 15 : 0);
  const reactionHeight = !message.isFromMe && (message.mentionedUserIds.length || reply) ? 19 : 0;
  return { width, height, textLines, replyLines, reactionHeight };
}
