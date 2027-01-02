"""Claude as a model: what a run would cost, and asking about one picture, or several in a row, at a time."""

import base64
import json
import math

import anthropic
from PIL import Image

from .answers import CANNOT_TELL, NO_ANSWER, QUESTIONS
from .question import BARN, COUNT, PICTURE_LABEL, WORDING_NAMES, form, read, words

# The price of the model the barn uses stands in the receiver too, with its words.
PRICES_READ = "2026-12-23 from https://platform.claude.com/docs/en/about-claude/pricing"
# Dollars per million tokens in and out. A model that is not here is refused: its cost can't be limited.
# Haiku costs more above 100,000 tokens in, which three pictures never reach.
PRICES = {BARN.MODEL: (BARN.DOLLARS_IN, BARN.DOLLARS_OUT), "claude-sonnet-5-6": (2.00, 10.00)}
EFFORTS = ("low", "medium", "high", "xhigh", "max")
MEDIA_TYPES = {"JPEG": "image/jpeg", "MPO": "image/jpeg", "PNG": "image/png", "GIF": "image/gif", "WEBP": "image/webp"}

ANSWER_TOKENS = 600  # assumed for the estimate; both models think first, and that is paid as tokens out
QUESTION_TOKENS = max(len(words(w, True)) for w in WORDING_NAMES) // 3 + 300  # a guess on the high side, with the form
MOST_PICTURE_TOKENS = 4784  # a larger picture is made smaller by the API
# Above these the API refuses the picture: pixels on a side, and bytes, which base64 makes a third larger.
MOST_PIXELS, MOST_BYTES = 8000, 10_000_000 * 3 // 4
ROOM_FOR_ANSWER = 16000


def room_for(wording):
    """As much as the barn gives it, when its words are judged."""
    return BARN.MOST_TOKENS_OUT if wording == COUNT else ROOM_FOR_ANSWER


SECONDS_TO_ANSWER = 120
RETRIES = 2  # by the SDK, when there was no answer
# How the API's message starts when a limit the owner set is used up. It has no code of its own:
# https://platform.claude.com/docs/en/api/rate-limits#setting-your-own-spend-limit
LIMIT_USED_UP = "You have reached your specified"

KEY = "ANTHROPIC_API_KEY"
KEY_HELP = f"Create a key with a spending limit at https://platform.claude.com/settings/keys and set {KEY} in this shell."

LIMIT_HELP = "a spending limit in the Claude Console is used up. Raise it at https://platform.claude.com/spending/spend-limits or wait until next month."


class CannotGoOn(Exception):
    """No later question would be answered either. The message says what to do, never the key."""


def price(model, tokens_in, tokens_out):
    dollars_in, dollars_out = PRICES[model]
    return (tokens_in * dollars_in + tokens_out * dollars_out) / 1_000_000


def estimated_tokens_in(pictures):
    """For one question that shows these pictures."""
    return sum(_picture_tokens(picture) for picture in pictures) + QUESTION_TOKENS


def _picture_tokens(picture):
    with Image.open(picture) as image:
        if image.format not in MEDIA_TYPES:
            raise ValueError(f"{picture} is {image.format}, and Claude reads only JPEG, PNG, GIF and WebP")
        width, height = image.size
    if max(width, height) > MOST_PIXELS or picture.stat().st_size > MOST_BYTES:
        raise ValueError(f"{picture} is too large, Claude takes at most {MOST_PIXELS} pixels on a side and {MOST_BYTES / 1e6:g} MB")
    return min(math.ceil(width / 28) * math.ceil(height / 28), MOST_PICTURE_TOKENS)


class Claude:
    def __init__(self, model, effort, key, wording):
        key = (key or "").strip()
        if not key:
            raise CannotGoOn(f"{KEY} is not set. {KEY_HELP}")
        # The HTTP library would repeat such a key in its error.
        if not key.isascii() or not key.isprintable() or " " in key:
            raise CannotGoOn(f"{KEY} has a space, a line break or another sign no key has. {KEY_HELP}")
        self.model, self.effort, self.wording = model, effort, wording
        self.client = anthropic.Anthropic(api_key=key, timeout=SECONDS_TO_ANSWER, max_retries=RETRIES, middleware=[self._count_lost])
        self.lost_tries = 0

    def _count_lost(self, request, call_next):
        """Runs once per try, so it also sees the ones the SDK makes up for."""
        try:
            return call_next(request)
        except anthropic.APIConnectionError:
            self.lost_tries += 1
            raise

    def ask(self, pictures):
        """The answer and what it cost, or NO_ANSWER to everything and why. `api_failed` when the model never got to answer."""
        self.lost_tries = 0
        answer = self._ask(pictures)
        if self.lost_tries:
            # Each may be paid for though no answer says so, and one that took too long may be a long one.
            answer["lost_tries"] = self.lost_tries
            answer["may_have_cost"] = self.lost_tries * price(self.model, estimated_tokens_in(pictures), room_for(self.wording))
        return answer

    def _ask(self, pictures):
        content = []
        for number, picture in enumerate(pictures, 1):
            with Image.open(picture) as image:
                media_type = MEDIA_TYPES[image.format]
            data = base64.standard_b64encode(picture.read_bytes()).decode()
            if len(pictures) > 1:
                content.append({"type": "text", "text": PICTURE_LABEL.format(number)})
            content.append({"type": "image", "source": {"type": "base64", "media_type": media_type, "data": data}})
        content.append({"type": "text", "text": words(self.wording, len(pictures) > 1)})
        try:
            # No fallback to another model on a refusal: the test is about this one.
            message = self.client.messages.create(
                model=self.model,
                max_tokens=room_for(self.wording),
                thinking={"type": "adaptive"},
                output_config={"effort": self.effort, "format": {"type": "json_schema", "schema": form(self.wording)}},
                messages=[{"role": "user", "content": content}],
            )
        except anthropic.APITimeoutError:
            return _api_failed("no reply in time")
        except anthropic.APIConnectionError:
            return _api_failed("no connection")
        except (anthropic.AuthenticationError, anthropic.PermissionDeniedError) as error:
            raise CannotGoOn(f"Claude refused the key (error {error.status_code}). {KEY_HELP}") from None
        except anthropic.PaymentRequiredError:
            raise CannotGoOn("Claude wants payment (error 402). Check the credit and the spending limit in the Claude Console.") from None
        except anthropic.NotFoundError:
            raise CannotGoOn(f"this key can't use {self.model} (error 404). Check the model and the key's workspace.") from None
        except (anthropic.EnforcedSpendLimitReachedError, anthropic.ContractSpendLimitReachedError):
            raise CannotGoOn(LIMIT_HELP) from None
        except anthropic.APIStatusError as error:
            if str(error.api_message).startswith(LIMIT_USED_UP):
                raise CannotGoOn(LIMIT_HELP) from None
            # Its kind and code, never its message, which could repeat the key.
            return _api_failed(" ".join(str(part) for part in ("error", error.status_code, error.type, error.error_code) if part))
        except anthropic.APIError:
            message = None
        # The SDK hands on whatever came, such as a network's login page.
        if not isinstance(message, anthropic.types.Message) or not getattr(message, "usage", None):
            return _api_failed("not a message from Claude")
        used = message.usage
        cost = price(self.model, used.input_tokens, used.output_tokens)
        return {**_read(message, self.wording), "tokens_in": used.input_tokens, "tokens_out": used.output_tokens, "cost": cost}


def _read(message, wording):
    if message.stop_reason == "refusal":
        return _no_answer("refused")
    if message.stop_reason == "max_tokens":
        return _no_answer("cut off")
    texts = [block.text for block in message.content if block.type == "text"]
    try:
        given = read(wording, json.loads(texts[-1]))
        if message.stop_reason == "end_turn" and all(given[q] in (*values, CANNOT_TELL) for q, values in QUESTIONS.items()):
            return {"given": {question: given[question] for question in QUESTIONS}, **({"lambs": given["lambs"]} if wording == COUNT else {})}
    except (IndexError, KeyError, TypeError, ValueError):
        pass
    return _no_answer("wrong form")


def _no_answer(why):
    return {"given": dict.fromkeys(QUESTIONS, NO_ANSWER), "no_answer": why}


def _api_failed(why):
    return {**_no_answer(why), "api_failed": True}
