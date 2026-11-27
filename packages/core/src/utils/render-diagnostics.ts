/** Rendering identical broken frames is not a successful render. */
export async function assertHealthyRender<T>(
  render: (onBrowserLog: (log: { type: string; text: string }) => void) => Promise<T>,
): Promise<T> {
  const failures = new Set<string>();
  const result = await render((log) => {
    if (failures.size >= 10) return;
    if (
      log.type === "error" ||
      /(?:Could not (?:load|play)|Failed to load|Error loading) (?:image|video|audio)|Failed to load resource|EncodingError/i.test(
        log.text,
      )
    ) {
      failures.add(log.text);
    }
  });
  if (failures.size)
    throw new Error(`Render reported browser/media failures:\n${[...failures].join("\n")}`);
  return result;
}
