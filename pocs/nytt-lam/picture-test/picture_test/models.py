"""The stand-ins the command can ask; Claude is in claude.py. A stand-in is a
function that takes a picture's path and gives a posture, pawing and lamb
answer, each one of the values in QUESTIONS or CANNOT_TELL. Asked whether the
picture is without a lamb, its lamb answer is to that. It never opens the picture."""

from .answers import CANNOT_TELL, QUESTIONS
from .question import translated

MODELS = {
    "always-yes": lambda picture: {"posture": "upright", "pawing": "yes", "lamb": "yes"},
    "always-no": lambda picture: {"posture": "upright", "pawing": "no", "lamb": "no"},
}
# Not in MODELS: the only one that is given the right answers.
ALWAYS_RIGHT = "always-right"


def always_right(rows, wording):
    key = {row["picture"]: {q: row[q] or CANNOT_TELL for q in QUESTIONS} for row in rows}
    for given in key.values():
        given["lamb"] = translated(wording, given["lamb"])
    return lambda picture: key[picture.name]
