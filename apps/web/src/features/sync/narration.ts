import exceptions from "./casefold.json";

// Unicode 15.0 casefold exceptions to lowercase, generated from Python 3.12.
// NFKD keeps combining marks (including Devanagari) rather than stripping accents.
export function normalizePhrase(text: string): string {
  return Array.from(
    text.normalize("NFKD"),
    (char) =>
      (exceptions as Record<string, string>)[char] ?? char.toLowerCase(),
  )
    .join("")
    .replace(/[\p{P}\s\u0085\u001c-\u001f]+/gu, " ")
    .trim();
}
export function hasPhrase(
  narration: string,
  phrase: string,
  occurrence: number,
): boolean {
  const text = normalizePhrase(narration),
    needle = normalizePhrase(phrase);
  if (!needle) return false;
  let position = -needle.length;
  for (let index = 0; index < occurrence; index++) {
    position = text.indexOf(needle, position + needle.length);
    if (position < 0) return false;
  }
  return true;
}
