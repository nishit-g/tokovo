import { measureBodyText } from "@tokovo/visual-system";

const segmenter = new Intl.Segmenter("en", { granularity: "grapheme" });
const graphemes = (text: string) =>
  /^[\x20-\x7e]*$/.test(text)
    ? [...text]
    : [...segmenter.segment(text)].map((part) => part.segment);
const wrappedText = new Map<string, string[]>();

function textAdvance(text: string, size = 17): number {
  return measureBodyText(text, size);
}

/** Headless wrapping shared by the bubble and camera layout. */
export function wrapBodyText(text: string, width: number, size = 17): string[] {
  const key = JSON.stringify([text, width, size]);
  const cached = wrappedText.get(key);
  if (cached) return cached;
  // Shape complete runs so kerning and ligatures match the painted line.
  const advance = (value: string) => textAdvance(value, size);
  const result = text.split("\n").flatMap((paragraph) => {
    const lines: string[] = [];
    let line = "";
    for (const word of paragraph.split(/(\s+)/u)) {
      if (line && advance(line + word) > width + 0.5) {
        lines.push(line.trimEnd());
        line = "";
      }
      if (advance(word) <= width + 0.5) {
        if (line || !/^\s+$/u.test(word)) line += word;
        continue;
      }
      for (const char of graphemes(word)) {
        if (line && advance(line + char) > width + 0.5) {
          lines.push(line);
          line = "";
        }
        if (line || !/\s/u.test(char)) line += char;
      }
    }
    lines.push(line);
    return lines;
  });
  if (wrappedText.size >= 1024) {
    const oldest = wrappedText.keys().next().value;
    if (oldest !== undefined) wrappedText.delete(oldest);
  }
  wrappedText.set(key, result);
  return result;
}
