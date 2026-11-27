/** Matches the renderer's deterministic wrapping; boxes remain the clipping authority. */
export function wrapText(
  text: string,
  width: number,
  fontSize: number,
): string[] {
  const limit = Math.max(1, Math.floor(width / (fontSize * 0.62)));
  const lines: string[] = [];
  for (const paragraph of text.split("\n")) {
    let line = "";
    for (const word of paragraph.split(/\s+/)) {
      if (Array.from(`${line} ${word}`).length > limit && line) {
        lines.push(line);
        line = "";
      }
      const letters = Array.from(word);
      while (letters.length > limit) {
        if (line) {
          lines.push(line);
          line = "";
        }
        lines.push(letters.splice(0, limit).join(""));
      }
      line = line ? `${line} ${letters.join("")}` : letters.join("");
    }
    lines.push(line);
  }
  return lines;
}
export function textHeight(
  text: string,
  width: number,
  fontSize: number,
): number {
  return Math.ceil(
    wrapText(text, width, fontSize).length * fontSize * 1.35 + 4,
  );
}

export function estimatedTextWidth(text: string, fontSize: number): number {
  return (
    Math.max(
      ...text
        .split("\n")
        .map((line) => Array.from(line).length * fontSize * 0.62),
    ) + 2
  );
}
