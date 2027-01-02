"""What the model is asked about one picture from the barn, the form it answers in, and what a question costs.
All the words live here: tune them in this file only."""

MODEL = "claude-haiku-5-5"
# Dollars per million tokens in and out, read 2026-12-23 from https://platform.claude.com/docs/en/about-claude/pricing
DOLLARS_IN, DOLLARS_OUT = 0.10, 0.50
MOST_PICTURE_TOKENS = 4784  # a larger picture is made smaller by the API
MOST_TOKENS_OUT = 2000  # it thinks first, and that counts too

UNSURE = "unsure"
POSTURES = ("upright", "lying", "changing", UNSURE)

WORDS = f"""This is a picture from a camera in a sheep barn. Answer two things about it.

- lambs: how many lambs, newborn or older, can you see anywhere in the picture? Do not count ewes. 0 means that you can see the pen, and no lamb in it. Answer "{UNSURE}" when you can't tell, when the picture is black, fogged or too dark, or when you would have to guess the number.
- posture: the posture of the ewe (the adult female sheep) nearest the middle. "upright" is standing or walking, "lying" is lying down, "changing" is on her way down or up. Answer "{UNSURE}" when you can't tell, or when there is no ewe.

Most pictures may show no lamb, or no sheep at all."""

# The API holds the answer to this form, so nothing is read out of free text.
FORM = {
    "type": "object",
    "properties": {
        "lambs": {"anyOf": [{"type": "integer"}, {"type": "string", "enum": [UNSURE]}]},
        "posture": {"type": "string", "enum": list(POSTURES)},
    },
    "required": ["lambs", "posture"],
    "additionalProperties": False,
}


def price(tokens_in, tokens_out):
    return (tokens_in * DOLLARS_IN + tokens_out * DOLLARS_OUT) / 1_000_000


# A third of a token for each sign is a guess on the high side, and so is the room for the form.
HIGHEST_PRICE = price(MOST_PICTURE_TOKENS + len(WORDS) // 3 + 300, MOST_TOKENS_OUT)


def read(given):
    """How many lambs, or None when it can't tell, and the posture. Raises ValueError for anything but the form."""
    lambs, posture = (given.get("lambs"), given.get("posture")) if isinstance(given, dict) else (None, None)
    if posture not in POSTURES or not (lambs == UNSURE or (type(lambs) is int and lambs >= 0)):
        raise ValueError("not in the form asked for")
    return (None if lambs == UNSURE else lambs), posture
