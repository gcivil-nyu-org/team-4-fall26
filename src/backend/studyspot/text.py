import unicodedata

_FILLER_AND_BLANK_CHARACTERS = frozenset("\u115f\u1160\u2800\u3164\uffa0")


def has_visible_text(value: str) -> bool:
    # Marks and format controls need a visible base; Unicode fillers are blank letters.
    return any(
        unicodedata.category(char)[0] in "LNPS" and char not in _FILLER_AND_BLANK_CHARACTERS
        for char in value
    )
