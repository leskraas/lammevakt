"""Claude as a model: what a run would cost, and asking about one picture at a time."""

import base64
import json
import math

import anthropic
from PIL import Image

from .answers import CANNOT_TELL, NO_ANSWER, QUESTIONS
from .question import FORM, QUESTION

PRICES_READ = "2026-12-23 from https://platform.claude.com/docs/en/about-claude/pricing"
# Dollars per million tokens in and out. A model that is not here is refused: its cost can't be limited.
# Haiku costs more above 100,000 tokens in, which one picture never reaches.
PRICES = {"claude-haiku-5-5": (0.10, 0.50), "claude-sonnet-5-6": (2.00, 10.00)}
EFFORTS = ("low", "medium", "high", "xhigh", "max")
MEDIA_TYPES = {"JPEG": "image/jpeg", "MPO": "image/jpeg", "PNG": "image/png", "GIF": "image/gif", "WEBP": "image/webp"}

ANSWER_TOKENS = 600  # assumed for the estimate; both models think first, and that is paid as tokens out
QUESTION_TOKENS = len(QUESTION) // 3 + 300  # a guess on the high side, with the form
MOST_PICTURE_TOKENS = 4784  # a larger picture is made smaller by the API
ROOM_FOR_ANSWER = 16000
SECONDS_TO_ANSWER = 120
RETRIES = 2  # by the SDK, when there was no answer

KEY = "ANTHROPIC_API_KEY"
KEY_HELP = f"Create a key with a spending limit at https://platform.claude.com/settings/keys and set {KEY} in this shell."


class CannotGoOn(Exception):
    """No later question would be answered either. The message says what to do, never the key."""


def price(model, tokens_in, tokens_out):
    dollars_in, dollars_out = PRICES[model]
    return (tokens_in * dollars_in + tokens_out * dollars_out) / 1_000_000


def estimated_tokens_in(picture):
    with Image.open(picture) as image:
        if image.format not in MEDIA_TYPES:
            raise ValueError(f"{picture} is {image.format}, and Claude reads only JPEG, PNG, GIF and WebP")
        width, height = image.size
    return min(math.ceil(width / 28) * math.ceil(height / 28), MOST_PICTURE_TOKENS) + QUESTION_TOKENS


class Claude:
    def __init__(self, model, effort, key):
        key = (key or "").strip()
        if not key:
            raise CannotGoOn(f"{KEY} is not set. {KEY_HELP}")
        # The HTTP library would repeat such a key in its error.
        if not key.isascii() or not key.isprintable() or " " in key:
            raise CannotGoOn(f"{KEY} has a space, a line break or another sign no key has. {KEY_HELP}")
        self.model, self.effort = model, effort
        self.client = anthropic.Anthropic(api_key=key, timeout=SECONDS_TO_ANSWER, max_retries=RETRIES)

    def ask(self, picture):
        """The answer and what it cost, or NO_ANSWER to everything and why."""
        with Image.open(picture) as image:
            media_type = MEDIA_TYPES[image.format]
        data = base64.standard_b64encode(picture.read_bytes()).decode()
        try:
            # No fallback to another model on a refusal: the test is about this one.
            message = self.client.messages.create(
                model=self.model,
                max_tokens=ROOM_FOR_ANSWER,
                thinking={"type": "adaptive"},
                output_config={"effort": self.effort, "format": {"type": "json_schema", "schema": FORM}},
                messages=[{"role": "user", "content": [
                    {"type": "image", "source": {"type": "base64", "media_type": media_type, "data": data}},
                    {"type": "text", "text": QUESTION},
                ]}],
            )
        except anthropic.APITimeoutError:
            # Each try may be paid for though no answer says so, so it counts against the limit.
            may_have_cost = (RETRIES + 1) * price(self.model, estimated_tokens_in(picture), ANSWER_TOKENS)
            return {**_no_answer("no reply in time"), "may_have_cost": may_have_cost}
        except anthropic.APIConnectionError:
            return _no_answer("no connection")
        except (anthropic.AuthenticationError, anthropic.PermissionDeniedError) as error:
            raise CannotGoOn(f"Claude refused the key (error {error.status_code}). {KEY_HELP}") from None
        except anthropic.PaymentRequiredError:
            raise CannotGoOn("Claude wants payment (error 402). Check the credit and the spending limit in the Claude Console.") from None
        except anthropic.NotFoundError:
            raise CannotGoOn(f"this key can't use {self.model} (error 404). Check the model and the key's workspace.") from None
        except anthropic.APIStatusError as error:
            return _no_answer(f"error {error.status_code}")
        used = message.usage
        cost = price(self.model, used.input_tokens, used.output_tokens)
        return {**_read(message), "tokens_in": used.input_tokens, "tokens_out": used.output_tokens, "cost": cost}


def _read(message):
    if message.stop_reason == "refusal":
        return _no_answer("refused")
    if message.stop_reason == "max_tokens":
        return _no_answer("cut off")
    texts = [block.text for block in message.content if block.type == "text"]
    try:
        given = json.loads(texts[-1])
        if message.stop_reason == "end_turn" and all(given[q] in (*values, CANNOT_TELL) for q, values in QUESTIONS.items()):
            return {"given": {question: given[question] for question in QUESTIONS}}
    except (IndexError, KeyError, TypeError, ValueError):
        pass
    return _no_answer("wrong form")


def _no_answer(why):
    return {"given": dict.fromkeys(QUESTIONS, NO_ANSWER), "no_answer": why}
