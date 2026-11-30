"""Unicode-aware phrase matching; spans always refer to original code points."""

import unicodedata


def normalized_text(text: str):
    output, spans = [], []
    index = 0
    while index < len(text):
        end = index + 1
        while end < len(text) and unicodedata.combining(text[end]):
            end += 1
        for char in unicodedata.normalize("NFKD", text[index:end]).casefold():
            if char.isspace() or unicodedata.category(char).startswith("P"):
                char = " "
            if char == " " and (not output or output[-1] == " "):
                continue
            output.append(char)
            spans.append((index, end))
        index = end
    if output and output[-1] == " ":
        output.pop()
        spans.pop()
    return "".join(output), spans


def phrase_span(narration: str, phrase: str, occurrence: int):
    text, spans = normalized_text(narration)
    needle, _ = normalized_text(phrase)
    if not needle:
        raise ValueError("Cue phrase must contain spoken text")
    position = -len(needle)
    for _ in range(occurrence):
        position = text.find(needle, position + len(needle))
        if position < 0:
            raise ValueError("Cue trigger phrase is absent from narration")
    return spans[position][0], spans[position + len(needle) - 1][1]
