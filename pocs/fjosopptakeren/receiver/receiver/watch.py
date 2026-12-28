import json
import logging
import sqlite3
import time
import urllib.error
from datetime import UTC, datetime, timedelta
from http.client import HTTPException

from .app import ask_app
from .store import Gap, as_text

START = 60  # seconds before the first look, so that a camera that sends has had time to do it
LOOK = 10  # seconds between the looks
OFTEN, SELDOM = 30, 15 * 60  # seconds between the tries, in the first hour and after it: the app asks its database each time
HOUR, DAY = timedelta(hours=1), timedelta(days=1)


def _between(start, end):
    return datetime.fromisoformat(end) - datetime.fromisoformat(start)


def _is_other_camera(error):
    """An app from before its alerts answers 404 too, but not with this."""
    try:
        with error:
            return error.code == 404 and json.load(error) == {"error": "unknown camera"}
    except (OSError, HTTPException, ValueError):
        return False


class Watch:
    """Tells the app when a camera's pictures have stopped, and when they are back (ADR 0011). Each is asked for until the
    app says yes. What has been told is kept on the disk, so that a restart repeats nothing."""

    def __init__(self, settings, store):
        self._settings = settings
        self._store = store
        self._limit = timedelta(minutes=settings.minutes)
        self._gaps = {camera: store.gap(camera) for camera in settings.cameras}
        self._seen = {}  # the last picture at the look before, by camera
        self._unread = set()  # the cameras whose pictures could not be read at the look before
        self._next_try = {}  # by the clock that never jumps

    def run(self):
        time.sleep(START)
        while True:
            for camera in self._settings.cameras:
                try:
                    self.look(camera)
                except Exception:  # the watch must go on, whatever it met
                    logging.exception("the watch could not look camera=%s", camera)
            time.sleep(LOOK)

    def look(self, camera):
        gap, seen = self._gaps[camera], self._seen.get(camera)
        now, last = self._last(camera, seen)
        if last is None:
            return
        self._seen[camera] = last
        if gap and gap.end is None:
            if last > gap.start:
                gap = self._keep(camera, Gap(gap.start, self._store.first_after(camera, gap.start), False))
        elif seen and last > seen:
            first = self._store.first_after(camera, seen)
            if _between(seen, first) >= self._limit:  # it began and ended between two looks
                gap = self._keep(camera, Gap(seen, first, False))
        if _between(last, now) >= self._limit and not (gap and gap.start == last):
            if gap and not gap.told:
                logging.info("alert given up camera=%s from=%s to=%s: a new gap has begun", camera, gap.start, gap.end)
            gap = self._keep(camera, Gap(last, None, False))
        if gap and not gap.told:
            self._tell(camera, gap, now)

    def _last(self, camera, seen):
        """What the clock says, and when the last picture came. With a disk that can't be read nobody sees the barn, so the
        last one we knew of stands, and the alert comes in time."""
        try:
            said = self._store.last(camera)
            self._unread.discard(camera)
            return said
        except sqlite3.Error:
            if camera not in self._unread:  # once, and not at every look
                logging.exception("the watch can't read the pictures camera=%s", camera)
            self._unread.add(camera)
            return as_text(datetime.now(UTC)), seen or (self._gaps[camera] and self._gaps[camera].start)

    def _keep(self, camera, gap):
        """It holds from now on also when it can't be stored: a full disk is one reason for a gap."""
        if gap != self._gaps[camera]:
            self._next_try.pop(camera, None)
        self._gaps[camera] = gap
        try:
            self._store.keep_gap(camera, gap)
        except sqlite3.Error:
            logging.exception("what is told can't be stored camera=%s", camera)
        return gap

    def _tell(self, camera, gap, now):
        """Asks the app, unless it was asked a moment ago."""
        about = f"camera={camera} from={gap.start} to={gap.end}"
        for_long = _between(gap.end, now) if gap.end else _between(gap.start, now) - self._limit
        if gap.end and for_long > DAY:
            logging.info("alert given up %s: the pictures have been back for a day", about)
            return self._keep(camera, gap._replace(told=True))
        started = time.monotonic()
        if camera not in self._next_try:
            logging.info("alert asked for %s", about)
        elif started + LOOK / 2 < self._next_try[camera]:
            return
        wait = OFTEN if for_long < HOUR else SELDOM
        try:
            answer = ask_app(self._settings.app, self._settings.key, "/varsel",
                             {"camera": camera, "from": gap.start, "to": gap.end, "minutes": self._settings.minutes})
            why = None if isinstance(answer, dict) and answer.get("told") is True else "the answer is not the app's"
        except urllib.error.HTTPError as error:
            why = f"the app answered {error.code}"
            if _is_other_camera(error):  # it says so every time, until the camera is changed in its settings
                why, wait = "the app shows another camera", SELDOM
        except (OSError, HTTPException, ValueError) as error:  # ValueError: it is not JSON
            why = f"no answer: {type(error).__name__} {getattr(error, 'reason', '')}".strip()
        self._next_try[camera] = started + wait
        if why:
            return logging.warning("alert not taken %s: %s", about, why)
        logging.info("alert taken %s", about)
        self._keep(camera, gap._replace(told=True))
