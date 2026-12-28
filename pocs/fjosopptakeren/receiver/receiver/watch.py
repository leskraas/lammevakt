"""Notices that pictures have stopped, and that they are back, and has the app tell the phones (ADR 0011)."""

import logging
import os
import sqlite3
import threading
import time
from contextlib import closing
from dataclasses import astuple, dataclass, replace
from datetime import UTC, datetime, timedelta

from .app import App
from .store import as_text

FIRST_LOOK = 60  # seconds after the start: a camera that sends has time to do it when the machine has been down
LOOK_EVERY = 10
ASK_AGAIN = 30  # for the first hour, and then more seldom: each question wakes the app's database (ADR 0004)
SELDOM, SELDOM_AFTER = 15 * 60, 60 * 60
GIVE_UP_AFTER = timedelta(days=1)


@dataclass(frozen=True)
class Gap:
    """The last gap past the limit from one camera, with its times as texts."""

    start: str  # the last picture before it
    end: str | None = None  # the first one after, or None while it goes on
    blind_told_at: str | None = None  # when the app said that every phone knew
    back_told_at: str | None = None  # the same for «Bildene er tilbake»
    is_given_up: bool = False  # nobody is told any more that the pictures are back

    @property
    def waits(self):
        """Whether somebody is still to be told."""
        return not (self.back_told_at or self.is_given_up) if self.end else not self.blind_told_at


class Told:
    """What has been told, on this machine's disk, so that a restart repeats nothing.
    When the disk fails it is only in memory: that may repeat an alert, and never holds one back."""

    def __init__(self, folder):
        self._file = folder / "alerts.db"
        self.gaps = {}
        try:
            self._open()
        except (OSError, sqlite3.Error, TypeError, ValueError):
            logging.exception("what has been told can't be read, and starts anew")
            try:
                os.replace(self._file, self._file.with_suffix(".broken"))
                self._open()
            except (OSError, sqlite3.Error):
                logging.exception("what has been told is not kept on disk")

    def _db(self):
        db = sqlite3.connect(self._file)
        db.execute("PRAGMA synchronous = EXTRA")  # as for the pictures
        return db

    def _open(self):
        with closing(self._db()) as db, db:
            db.execute("CREATE TABLE IF NOT EXISTS gap (camera TEXT PRIMARY KEY, start TEXT NOT NULL, end TEXT, blind_told_at TEXT, back_told_at TEXT, is_given_up INTEGER NOT NULL)")
            gaps = {camera: Gap(*rest) for camera, *rest in db.execute("SELECT * FROM gap")}
        for gap in gaps.values():
            for at in (gap.start, gap.end or gap.start):
                datetime.fromisoformat(at)
        self.gaps = gaps

    def keep(self, camera, gap):
        self.gaps[camera] = gap
        try:
            with closing(self._db()) as db, db:
                db.execute("INSERT OR REPLACE INTO gap VALUES (?, ?, ?, ?, ?, ?)", (camera, *astuple(gap)))
        except (OSError, sqlite3.Error):
            logging.exception("what has been told can't be stored camera=%s", camera)


class Watch:
    def __init__(self, settings, store):
        self._cameras, self._store, self._limit = list(settings.cameras), store, timedelta(minutes=settings.minutes)
        self._minutes = settings.minutes
        self._app = App(settings.app, settings.key) if settings.app else None
        self._told = Told(settings.data)
        self._last = {}  # the time of each camera's newest picture, as last read
        self._asking = {}  # what is asked of the app now for each camera, since when, and when to ask next, by the clock that never jumps
        self._faults = {}

    def start(self):
        """Starts to look, and gives the words for the log."""
        if not self._app:
            return "no alerts are sent: the app's address is not in the settings (app under [alerts])"
        threading.Thread(target=self._run, name="watch", daemon=True).start()
        return f"alerts after {self._minutes} min through {self._app.address}"

    def _run(self):
        time.sleep(FIRST_LOOK)
        while True:
            for camera in self._cameras:
                try:
                    self.look(camera)
                    self._faults.pop(camera, None)
                except Exception as error:  # whatever it is, the next look must come
                    self._say_fault(camera, error)
            time.sleep(LOOK_EVERY)

    def _say_fault(self, camera, error):
        """Once for each new fault, and not at every look."""
        if self._faults.get(camera) != repr(error):
            self._faults[camera] = repr(error)
            logging.error("the watch failed camera=%s", camera, exc_info=error)

    def look(self, camera):
        """One look at how long ago the camera's last picture came, and one question to the app when somebody is to be told."""
        gap, now = self._told.gaps.get(camera), datetime.now(UTC)
        is_open = gap is not None and gap.end is None
        try:
            newest = self._store.newest(camera)
            self._last[camera] = newest and newest[1]
            end = self._store.first_after(camera, gap.start) if is_open else None
        except (OSError, sqlite3.Error) as error:
            self._say_fault(camera, error)
            end = None  # no picture gets through to the farmer either, so the last one we know of counts
        last = self._last.get(camera)
        if end:
            gap = replace(gap, end=end)
            self._told.keep(camera, gap)
            is_open = False
        if last and not is_open and now - datetime.fromisoformat(last) >= self._limit:
            if gap and gap.waits:
                logging.warning("given up telling that the pictures are back camera=%s, since they have stopped again", camera)
            gap = Gap(last)
            self._told.keep(camera, gap)
        if not gap or not gap.waits:
            return
        if gap.end and now - datetime.fromisoformat(gap.end) > GIVE_UP_AFTER:
            logging.warning("given up telling that the pictures are back camera=%s, after a day", camera)
            return self._told.keep(camera, replace(gap, is_given_up=True))
        self._ask(camera, gap)

    def _ask(self, camera, gap):
        now, about = time.monotonic(), (gap.start, gap.end)
        what = "the pictures are back" if gap.end else "no pictures"
        asked, since, due = self._asking.get(camera, (None, now, now))
        if asked != about:
            since = due = now
            logging.info("alert asked for camera=%s %s since=%s", camera, what, gap.start)
        if now < due:
            return
        self._asking[camera] = about, since, now + (ASK_AGAIN if now - since < SELDOM_AFTER else SELDOM)
        if why := self._app.tell({"camera": camera, "from": gap.start, "to": gap.end, "minutes": self._minutes}):
            return logging.warning("alert not sent camera=%s %s: %s", camera, what, why)
        logging.info("alert sent camera=%s %s since=%s", camera, what, gap.start)
        at = as_text(datetime.now(UTC))
        self._told.keep(camera, replace(gap, back_told_at=at) if gap.end else replace(gap, blind_told_at=at))

    def state(self):
        """What the app may tell the farmer: the limit, whether alerts are sent at all, and each camera's last gap past the limit."""
        gaps = {camera: {"from": gap.start, "to": gap.end, "toldAt": gap.back_told_at if gap.end else gap.blind_told_at}
                for camera, gap in self._told.gaps.items() if camera in self._cameras}
        return {"minutes": self._minutes, "sends": self._app is not None, "gaps": gaps}
