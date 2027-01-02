"""What Claude is asked, about one picture or several in a row. All the words live here, but for the wording `count`: those are
the ones the barn uses, and stand in the receiver (ADR 0012). Tune them in these two files only."""

import hashlib
import importlib.util
import json
from pathlib import Path

from .answers import CANNOT_TELL, QUESTIONS


def _of_the_receiver():
    """Its own file and nothing beside it, so that what the barn asks is what the test judges. It imports nothing."""
    file = Path(__file__).parents[3] / "fjosopptakeren/receiver/receiver/question.py"
    spec = importlib.util.spec_from_file_location("receiver_question", file)
    found = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(found)
    return found


BARN = _of_the_receiver()

LOOK_AT_ONE = "Look at this one picture and answer three things."
LOOK_AT_SEVERAL = (
    "Look at these pictures and answer three things. They show the same place one after another, numbered in that order. "
    "Give one answer to each, for all the pictures together."
)
# Stands before each picture when there are several.
PICTURE_LABEL = "Picture {}:"
# Per wording: what the answer about the lamb is called, and the question about one picture and about several.
WORDINGS = {
    "plain": ("lamb", "is there a lamb anywhere in the picture, newborn or older?", "is there a lamb anywhere in any of the pictures, newborn or older?"),
    "turned": ("without_lamb", "is the picture without a lamb, newborn or older?", "are all the pictures without a lamb, newborn or older?"),
}
# How many lambs there are, about one picture only. 1 or more is a yes.
COUNT = "count"
WORDING_NAMES = (*WORDINGS, COUNT)


def words(wording, several):
    if wording == COUNT:
        return BARN.WORDS
    name, about_one, about_several = WORDINGS[wording]
    return f"""{LOOK_AT_SEVERAL if several else LOOK_AT_ONE}

- posture: the posture of the ewe (the adult female sheep) nearest the middle. "upright" is standing or walking, "lying" is lying down, "changing" is on her way down or up.
- pawing: is that ewe pawing, scraping the ground with a front leg?
- {name}: {about_several if several else about_one}

Most pictures may show no lamb, no pawing, or no sheep at all. "{CANNOT_TELL}" is a fine answer to any of the three, also when there is no ewe to answer about."""


def form(wording):
    """The API holds the answer to this form, so nothing is read out of free text."""
    if wording == COUNT:
        return BARN.FORM
    values = {WORDINGS[wording][0] if question == "lamb" else question: values for question, values in QUESTIONS.items()}
    return {
        "type": "object",
        "properties": {name: {"type": "string", "enum": [*given, CANNOT_TELL]} for name, given in values.items()},
        "required": list(values),
        "additionalProperties": False,
    }


def translated(wording, lamb):
    """From an answer to the question that was asked to an answer about a lamb, and back. The model never does this."""
    return {"yes": "no", "no": "yes"}.get(lamb, lamb) if wording == "turned" else lamb


def read(wording, given):
    """The model's answer in the form it was asked for, as answers under the names in QUESTIONS. The barn doesn't ask about pawing."""
    if wording == COUNT:
        lambs, posture = BARN.read(given)
        lamb = CANNOT_TELL if lambs is None else "yes" if lambs else "no"
        return {"lamb": lamb, "posture": CANNOT_TELL if posture == BARN.UNSURE else posture, "pawing": CANNOT_TELL, "lambs": lambs}
    return {**given, "lamb": translated(wording, given[WORDINGS[wording][0]])}


# Changes with any change to the words or the forms, so two runs with the same version differ only in their settings.
VERSION = hashlib.sha256(json.dumps([PICTURE_LABEL, *([words(w, False), words(w, True), form(w)] for w in WORDING_NAMES)]).encode()).hexdigest()[:8]
