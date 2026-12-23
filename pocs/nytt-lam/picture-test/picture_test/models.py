"""What the command can ask. A model is a function that takes a picture's path
and gives a posture, pawing and lamb answer, each one of the values in
QUESTIONS or CANNOT_TELL. These stand-ins never open the picture."""

from .answers import CANNOT_TELL, QUESTIONS


MODELS = {
    "always-yes": lambda picture: {"posture": "upright", "pawing": "yes", "lamb": "yes"},
    "always-no": lambda picture: {"posture": "upright", "pawing": "no", "lamb": "no"},
}
# Not in MODELS: the only one that is given the right answers.
ALWAYS_RIGHT = "always-right"


def always_right(rows):
    key = {row["picture"]: {q: row[q] or CANNOT_TELL for q in QUESTIONS} for row in rows}
    return lambda picture: key[picture.name]
