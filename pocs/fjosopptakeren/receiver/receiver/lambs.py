"""When more lambs than before are seen: the looks in, a new lamb out. It knows no clock, no disk and no app."""

from datetime import datetime, timedelta
from typing import NamedTuple

APART = timedelta(minutes=10)  # two looks further apart than this are not in a row
HIDDEN = timedelta(hours=2)  # a lamb may be behind the ewe this long without being new when it comes out
DAY = timedelta(days=1)  # how far back a count may stand when nobody has looked since


class Look(NamedTuple):
    at: datetime  # when its picture came
    picture: str
    lambs: int | None  # None: it can't tell


class Found(NamedTuple):
    after: Look  # the last look with fewer
    seen: Look  # the first of the two looks that saw it
    lambs: int  # how many more than before


def new_lamb(looks):
    """What the last of these looks, oldest first, makes certain, or None. Two in a row are two that could be judged, and the
    lower of them counts. It is set against the highest such in the last 2 hours, or the last one before when there is none."""
    judged = [look for look in looks if look.lambs is not None]
    if len(judged) < 2 or looks[-1].lambs is None:
        return None
    now = judged[-1].at
    pairs = [(two.at, min(one.lambs, two.lambs)) for one, two in zip(judged, judged[1:]) if two.at - one.at <= APART]
    if not pairs or pairs[-1][0] != now:
        return None
    (_, count), earlier = pairs[-1], pairs[:-1]
    recent = [n for at, n in earlier if now - at <= HIDDEN] or [n for at, n in earlier[-1:] if now - at <= DAY]
    if not recent or count <= max(recent):
        return None
    before = max(recent)
    return Found(next(look for look in reversed(judged[:-2]) if look.lambs <= before), judged[-2], count - before)
