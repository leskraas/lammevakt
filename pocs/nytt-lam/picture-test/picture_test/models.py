"""What the command can ask. A model is a function that takes a picture's path
and gives a posture, pawing and lamb answer, each one of the values in
QUESTIONS or CANNOT_TELL. These stand-ins never open the picture."""

from .answers import CANNOT_TELL, QUESTIONS


def _always(**answer):
    return lambda rows: lambda picture: answer


def _always_right(rows):
    key = {row["picture"]: {q: row[q] or CANNOT_TELL for q in QUESTIONS} for row in rows}
    return lambda picture: key[picture.name]


# Name -> a function that takes the rows to be asked about and gives the model.
# Only the stand-in that answers right looks at the rows.
MODELS = {
    "always-yes": _always(posture="upright", pawing="yes", lamb="yes"),
    "always-no": _always(posture="upright", pawing="no", lamb="no"),
    "always-right": _always_right,
}
