import { measureBodyText, wrapBodyText } from "@tokovo/core";

export function instagramMessageGeometry(
  message: { text: string; storyId?: string | null },
  width: number,
  self: boolean,
) {
  const maximum = (width - 32) * (self ? 0.74 : 0.72);
  const lines = wrapBodyText(message.text, maximum - 26, 14);
  const bubbleWidth = Math.min(
    maximum,
    Math.max(
      40,
      ...lines.map((line) => measureBodyText(line, 14) + 26),
      !self && message.storyId ? 180 : 0,
    ),
  );
  const textLines = wrapBodyText(message.text, bubbleWidth - 26, 14);
  return {
    width: bubbleWidth,
    height: 20 + textLines.length * 20 + (!self && message.storyId ? 42 : 0),
    textLines,
  };
}
