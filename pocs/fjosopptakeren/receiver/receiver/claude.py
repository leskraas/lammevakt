"""The one way from the receiver to the model: one question about one picture, and no try of its own after it."""

import base64
import json
from typing import NamedTuple

import anthropic

from .question import FORM, HIGHEST_PRICE, MODEL, MOST_TOKENS_OUT, WORDS, price, read

ADDRESS = "https://api.anthropic.com"  # always given, so that a setting for other programs on the machine changes nothing
PATIENCE = 30  # seconds


class Answer(NamedTuple):
    lambs: int | None  # None: it can't tell, or gave no answer
    posture: str | None
    price: float  # without an answer the highest it can have cost
    why: str | None  # why there was no answer. Never the key, nor the API's own text, which could repeat it


class Claude:
    def __init__(self, key, address=None):
        # A try the SDK made by itself could cost money that nobody has counted.
        self._client = anthropic.Anthropic(api_key=key, base_url=address or ADDRESS, timeout=PATIENCE, max_retries=0)

    def ask(self, picture):
        try:
            message = self._client.messages.create(
                model=MODEL,
                max_tokens=MOST_TOKENS_OUT,
                thinking={"type": "adaptive"},
                output_config={"effort": "low", "format": {"type": "json_schema", "schema": FORM}},
                messages=[{"role": "user", "content": [
                    {"type": "image", "source": {"type": "base64", "media_type": "image/jpeg", "data": base64.b64encode(picture).decode()}},
                    {"type": "text", "text": WORDS},
                ]}],
            )
        except anthropic.APITimeoutError:
            return Answer(None, None, HIGHEST_PRICE, "no answer in time")
        except anthropic.APIStatusError as error:
            return Answer(None, None, HIGHEST_PRICE, f"error {error.status_code}")
        except anthropic.APIError as error:
            return Answer(None, None, HIGHEST_PRICE, type(error).__name__)
        try:
            cost = price(message.usage.input_tokens, message.usage.output_tokens)
        except (AttributeError, TypeError):  # the SDK hands on whatever came, such as a network's login page
            return Answer(None, None, HIGHEST_PRICE, "not a message from Claude")
        if message.stop_reason != "end_turn":
            return Answer(None, None, cost, f"stopped: {message.stop_reason}")
        try:
            lambs, posture = read(json.loads([block.text for block in message.content if block.type == "text"][-1]))
        except (IndexError, ValueError):
            return Answer(None, None, cost, "not in the form asked for")
        return Answer(lambs, posture, cost, None)
