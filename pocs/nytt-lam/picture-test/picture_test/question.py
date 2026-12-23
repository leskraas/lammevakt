"""What Claude is asked about one picture. All the words live here: tune them in this file only."""

import hashlib
import json

from .answers import CANNOT_TELL, QUESTIONS

QUESTION = """Look at this one picture and answer three things.

- posture: the posture of the ewe (the adult female sheep) nearest the middle. "upright" is standing or walking, "lying" is lying down, "changing" is on her way down or up.
- pawing: is that ewe pawing, scraping the ground with a front leg?
- lamb: is there a lamb anywhere in the picture, newborn or older?

Most pictures may show no lamb, no pawing, or no sheep at all. "cannot tell" is a fine answer to any of the three, also when there is no ewe to answer about."""

# The API holds the answer to this form, so nothing is read out of free text.
FORM = {
    "type": "object",
    "properties": {question: {"type": "string", "enum": [*values, CANNOT_TELL]} for question, values in QUESTIONS.items()},
    "required": list(QUESTIONS),
    "additionalProperties": False,
}
# Changes with any change to the words or the form, so two runs with the same version asked the same.
VERSION = hashlib.sha256(json.dumps([QUESTION, FORM]).encode()).hexdigest()[:8]
