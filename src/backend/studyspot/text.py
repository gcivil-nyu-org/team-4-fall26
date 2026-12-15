"""Validation for user-entered text that needs a visible base character."""

import unicodedata

FILLER_AND_BLANK_CHARACTERS = frozenset("\u115f\u1160\u2800\u3164\uffa0")


def has_visible_text(value: str) -> bool:
    # Mirrored by hasVisibleText in src/frontend/src/lib/visible-text.ts, which
    # enables the send button; change the two together or the button allows
    # text this rejects with a 422.
    return any(
        unicodedata.category(char)[0] in "LNPS" and char not in FILLER_AND_BLANK_CHARACTERS
        for char in value
    )
