import { measureBodyText, wrapBodyText } from "@tokovo/core";
import type { SnapchatMessage } from "../types/messages.js";

export function snapchatMessageGeometry(message: SnapchatMessage, width: number) {
  if (message.isSystem) {
    const textLines = wrapBodyText(
      (message.text ?? message.systemText ?? "").toUpperCase(),
      width - 28,
      11,
    );
    return { width: width - 28, height: textLines.length * 16 + 12, textLines };
  }
  if (message.kind === "snap") return { width: 100, height: 24, textLines: [] };
  const maximum = (width - 28) * 0.72;
  const lines = wrapBodyText(message.text ?? "", maximum - 24, 15);
  const bubbleWidth = Math.min(
    maximum,
    Math.max(40, ...lines.map((line) => measureBodyText(line, 15) + 24)),
  );
  const textLines = wrapBodyText(message.text ?? "", bubbleWidth - 24, 15);
  return { width: bubbleWidth, height: 18 + textLines.length * 20, textLines };
}
