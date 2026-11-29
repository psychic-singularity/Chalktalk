"""The SVG text renderer's deterministic code-point wrapping policy."""

import math
import re


def wrap_text(text, width, font_size):
    limit = max(1, math.floor(width / (font_size * 0.62)))
    lines = []
    for paragraph in text.split("\n"):
        line = ""
        for word in re.split(r"\s+", paragraph):
            if len(f"{line} {word}") > limit and line:
                lines.append(line)
                line = ""
            while len(word) > limit:
                if line:
                    lines.append(line)
                    line = ""
                lines.append(word[:limit])
                word = word[limit:]
            line = f"{line} {word}" if line else word
        lines.append(line)
    return lines


def text_height(text, width, font_size):
    return math.ceil(len(wrap_text(text, width, font_size)) * font_size * 1.35 + 4)
