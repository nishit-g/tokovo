import { measureBodyText, wrapBodyText } from "@tokovo/core";
import { liSpacing } from "../ui/tokens.js";

export const inMailNotice = "Sponsored or out-of-network messages appear here until you reply.";
export function inMailLines(width: number) {
  return wrapBodyText(inMailNotice, width - 2 * (liSpacing.screenPadding + liSpacing.md), 12);
}
export function linkedInMessageGeometry(text: string, width: number, self: boolean) {
  const maximum = (width - 28) * 0.82 - (self ? 0 : 44);
  const lines = wrapBodyText(text, maximum - 24, 14);
  const bubbleWidth = Math.min(
    maximum,
    Math.max(40, ...lines.map((line) => measureBodyText(line, 14) + 24)),
  );
  const textLines = wrapBodyText(text, bubbleWidth - 24, 14);
  return { width: bubbleWidth, height: 16 + textLines.length * 21, textLines };
}
