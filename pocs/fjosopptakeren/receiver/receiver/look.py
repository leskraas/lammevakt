import json
import logging
import sqlite3
import time
import uuid
from contextlib import closing
from datetime import UTC, datetime, timedelta
from typing import NamedTuple
from zoneinfo import ZoneInfo

from .app import OFTEN, SELDOM, tell
from .claude import Answer, Claude
from .lambs import APART, DAY, Look, new_lamb
from .question import HIGHEST_PRICE
from .store import as_text

NORWAY = ZoneInfo("Europe/Oslo")
# It can't look after so many looks in a row without a count, or when none has got an answer for as long as they take. With a
# look every 55 seconds that is 9 minutes, so that the alert comes within 10.
ENOUGH = 10
LONG = 9.8


class Blind(NamedTuple):
    """A time when pictures came and nobody could look for lambs in them. `end` is None while it goes on."""

    start: str  # the last picture that could be judged before it
    why: str  # "no answer", "unclear" or "limit"
    until: str | None  # when it is looked again, when that is known
    end: str | None
    heard: bool  # the app has taken that it began
    told: bool  # the app has taken it as it stands here


def _time(text):
    return datetime.fromisoformat(text)


class Looks:
    """What was seen, on the disk, without the pictures: every look, and the last time nobody could look (ADR 0012)."""

    def __init__(self, folder, is_on):
        self._index = folder / "looks.db"
        self._is_on = is_on
        self._last = {}  # the last picture that could be judged, by camera, when it came
        self._blind = {}
        with closing(self.db()) as db, db:
            db.execute(
                "CREATE TABLE IF NOT EXISTS looks (number INTEGER PRIMARY KEY AUTOINCREMENT, camera TEXT NOT NULL,"
                " picture TEXT NOT NULL, picture_at TEXT NOT NULL, asked_at TEXT NOT NULL, answered_at TEXT,"
                " lambs INTEGER, posture TEXT, price REAL NOT NULL, why TEXT)"
            )
            db.execute("CREATE INDEX IF NOT EXISTS by_picture_time ON looks (camera, picture_at)")
            db.execute("CREATE INDEX IF NOT EXISTS by_asked ON looks (asked_at)")
            # What the app is to know of, until it says that it does.
            db.execute("CREATE TABLE IF NOT EXISTS found (key TEXT PRIMARY KEY, body TEXT NOT NULL, told INTEGER NOT NULL DEFAULT 0)")
            db.execute(
                "CREATE TABLE IF NOT EXISTS blind (camera TEXT PRIMARY KEY, start TEXT NOT NULL, why TEXT NOT NULL,"
                " until TEXT, end TEXT, heard INTEGER NOT NULL, told INTEGER NOT NULL)"
            )
            for camera, *rest in db.execute("SELECT * FROM blind"):
                self._blind[camera] = Blind(*rest[:4], bool(rest[4]), bool(rest[5]))
            self._last = dict(db.execute("SELECT camera, max(picture_at) FROM looks WHERE lambs IS NOT NULL GROUP BY camera"))

    def db(self):
        db = sqlite3.connect(self._index)
        db.execute("PRAGMA synchronous = EXTRA")
        return db

    def judged(self, camera, at):
        self._last[camera] = at

    def last(self, camera):
        return self._last.get(camera)

    def blind(self, camera):
        return self._blind.get(camera)

    def keep_blind(self, camera, blind):
        """It holds from now on also when it can't be stored."""
        self._blind[camera] = blind
        with closing(self.db()) as db, db:
            db.execute("INSERT OR REPLACE INTO blind VALUES (?, ?, ?, ?, ?, ?, ?)", (camera, *blind))

    def now(self, camera):
        """How the looking goes, for the answer about the newest picture. Nothing is read from the disk."""
        if not self._is_on:
            return {"on": False}
        blind = self._blind.get(camera)
        going = blind and blind.end is None
        return {"on": True, "lastAt": self._last.get(camera), "blind": {"from": blind.start, "why": blind.why, "until": blind.until} if going else None}

    def looked(self, camera):
        """Since when it has been looked, and each time longer than 10 minutes that nothing could be judged since, whatever the
        reason, oldest first. `"to": null` while it goes on."""
        with closing(self.db()) as db:
            times = [at for at, in db.execute("SELECT picture_at FROM looks WHERE camera = ? AND lambs IS NOT NULL ORDER BY picture_at", (camera,))]
        pairs = [*zip(times, times[1:]), *((at, None) for at in times[-1:])]
        now = datetime.now(UTC)
        blind = [{"from": a, "to": b} for a, b in pairs if (_time(b) if b else now) - _time(a) > APART]
        return {"on": self._is_on, "since": times[0] if times else None, "blind": blind}


class Looking:
    """Asks the model about the newest picture, keeps every answer without the picture, and tells the app of a new lamb, and when
    it can't look (ADR 0012). The price is written down before the question is asked, at its highest, so the day's limit can't be passed."""

    def __init__(self, settings, store, looks):
        self._settings = settings
        self._store = store
        self._looks = looks
        self._claude = Claude(settings.look.key, settings.look.address)
        self._seen = {}  # the picture looked at last, by camera
        self._stopped = False  # the day's limit is reached, and the log has it
        self._long = timedelta(seconds=settings.look.seconds * LONG)
        self._next_try = 0
        self._next_blind = {}

    def run(self):
        next_look = time.monotonic()
        while True:
            try:
                if time.monotonic() >= next_look:
                    next_look = time.monotonic() + self._settings.look.seconds
                    for camera in self._settings.cameras:
                        self.look(camera)
                        self.judge(camera)
                if time.monotonic() >= self._next_try:
                    self.tell()
                for camera in self._settings.cameras:
                    self.tell_blind(camera)
            except Exception:  # the looking must go on, whatever it met
                logging.exception("the barn could not be looked at")
            time.sleep(1)

    def look(self, camera):
        newest = self._store.newest(camera)
        if not newest or newest[0] == self._seen.get(camera):
            return
        picture, picture_at, _ = newest
        if not self._may_pay():
            return
        self._seen[camera] = picture
        data = self._store.read(camera, picture)
        with closing(self._looks.db()) as db, db:
            number = db.execute(
                "INSERT INTO looks (camera, picture, picture_at, asked_at, price, why) VALUES (?, ?, ?, ?, ?, 'not answered')",
                (camera, picture, picture_at, as_text(datetime.now(UTC)), HIGHEST_PRICE),
            ).lastrowid
        answer = self._claude.ask(data)
        self._keep(number, answer)
        if answer.lambs is not None:
            self._looks.judged(camera, picture_at)
        if answer.why:
            return logging.warning("no look camera=%s: %s", camera, answer.why)
        if found := new_lamb(self._looks_until(camera, picture_at)):
            self._keep_found(camera, found, picture)

    def _may_pay(self):
        """The day ends at midnight in Norway."""
        midnight = _midnight()
        with closing(self._looks.db()) as db:
            (spent,) = db.execute("SELECT total(price) FROM looks WHERE asked_at >= ?", (as_text(midnight),)).fetchone()
        stopped = spent + HIGHEST_PRICE > self._settings.look.dollars_a_day
        if stopped and not self._stopped:
            logging.warning("nobody looks for lambs until midnight: the day's limit of %s dollars is reached", self._settings.look.dollars_a_day)
        self._stopped = stopped
        return not stopped

    def _keep(self, number, answer: Answer):
        with closing(self._looks.db()) as db, db:
            db.execute(
                "UPDATE looks SET answered_at = ?, lambs = ?, posture = ?, price = ?, why = ? WHERE number = ?",
                (as_text(datetime.now(UTC)), answer.lambs, answer.posture, answer.price, answer.why, number),
            )

    def _looks_until(self, camera, until):
        since = as_text(datetime.fromisoformat(until) - DAY - timedelta(hours=1))
        with closing(self._looks.db()) as db:
            rows = db.execute(
                "SELECT picture_at, picture, lambs FROM looks WHERE camera = ? AND picture_at >= ? ORDER BY picture_at, number", (camera, since)
            ).fetchall()
        return [Look(datetime.fromisoformat(at), picture, lambs) for at, picture, lambs in rows]

    def _keep_found(self, camera, found, last):
        # Made from the pictures, so that the same find is the same key however often it is made.
        key = str(uuid.uuid5(uuid.NAMESPACE_OID, f"{camera} {found.seen.picture} {last}"))
        body = {"camera": camera, "key": key, "lambs": found.lambs, "from": as_text(found.after.at), "at": as_text(found.seen.at),
                "pictureBefore": found.after.picture, "picture": found.seen.picture}
        with closing(self._looks.db()) as db, db:
            db.execute("INSERT OR IGNORE INTO found (key, body) VALUES (?, ?)", (key, json.dumps(body)))
        self._next_try = 0
        logging.info("new lamb camera=%s lambs=%s from=%s at=%s", camera, body["lambs"], body["from"], body["at"])

    def tell(self):
        """Tells the app of each new lamb, oldest first, until it says that everybody knows."""
        with closing(self._looks.db()) as db:
            waiting = db.execute("SELECT key, body FROM found WHERE NOT told ORDER BY rowid").fetchall()
        if waiting:
            self._next_try = time.monotonic() + OFTEN
        for key, body in waiting:
            if why := tell(self._settings, "/lam", json.loads(body)).why:
                logging.warning("new lamb not taken key=%s: %s", key, why)
                continue
            logging.info("new lamb taken key=%s", key)
            with closing(self._looks.db()) as db, db:
                db.execute("UPDATE found SET told = 1 WHERE key = ?", (key,))

    def judge(self, camera):
        """Whether it can look. Nothing is said of it while the pictures have stopped: that has its own alert (ADR 0011)."""
        newest, blind, now = self._store.newest(camera), self._looks.blind(camera), datetime.now(UTC)
        if not newest or now - _time(newest[1]) >= timedelta(minutes=self._settings.minutes):
            return
        last, going = self._looks.last(camera), blind and blind.end is None
        why, began = self._why_blind(camera, now)
        if why:
            until = as_text(_midnight(1)) if why == "limit" else None
            if not going:
                start = last if last and _time(began) - _time(last) <= 2 * APART else began
                logging.warning("nobody can look for lambs camera=%s from=%s: %s", camera, start, why)
                self._keep_blind(camera, Blind(start, why, until, None, False, False))
            elif (why, until) != (blind.why, blind.until):
                self._looks.keep_blind(camera, blind._replace(why=why, until=until))
        elif going and last and last > blind.start:
            logging.info("looking for lambs again camera=%s from=%s to=%s", camera, blind.start, last)
            self._keep_blind(camera, blind._replace(end=last, told=not blind.heard))  # nobody hears that it is over who did not hear of it

    def _keep_blind(self, camera, blind):
        self._next_blind.pop(camera, None)
        self._looks.keep_blind(camera, blind)

    def _why_blind(self, camera, now):
        """Why it can't look, or None, and when that began: from the looks since the last one that gave a count, unless there was a pause in them."""
        if self._stopped:
            return "limit", as_text(now)
        with closing(self._looks.db()) as db:
            rows = db.execute("SELECT asked_at, lambs, why FROM looks WHERE camera = ? ORDER BY number DESC LIMIT 100", (camera,)).fetchall()
        run, before = [], now
        for at, lambs, why in rows:
            if lambs is not None or before - _time(at) > APART:
                break
            run.append((at, why))
            before = _time(at)
        silent = []
        for at, why in run:
            if not why:
                break
            silent.append(at)
        if silent and now - _time(silent[-1]) >= self._long:
            return "no answer", silent[-1]
        if len(run) >= ENOUGH:
            return ("no answer" if run[0][1] else "unclear"), run[-1][0]
        return None, None

    def tell_blind(self, camera):
        """Tells the app that nobody can look, or that it is looked again, until it has taken it. With lamb alerts off it only
        says so, without asking its database, and hears it again a while after: somebody may have turned them on."""
        blind = self._looks.blind(camera)
        if not blind or blind.told or time.monotonic() < self._next_blind.get(camera, 0):
            return
        said = tell(self._settings, "/leter", {"camera": camera, "from": blind.start, "to": blind.end, "why": blind.why, "until": blind.until})
        is_quiet = said.answer.get("quiet") is True
        self._next_blind[camera] = time.monotonic() + (SELDOM if is_quiet or said.is_hopeless else OFTEN)
        if said.why:
            return logging.log(logging.INFO if is_quiet else logging.WARNING, "can't look not taken camera=%s: %s", camera, "lamb alerts are off" if is_quiet else said.why)
        logging.info("can't look taken camera=%s from=%s to=%s", camera, blind.start, blind.end)
        self._looks.keep_blind(camera, blind._replace(heard=True, told=True))


def _midnight(days=0):
    """The midnight in Norway that today began with, or the one some days after it."""
    today = datetime.now(NORWAY).replace(hour=0, minute=0, second=0, microsecond=0)
    return (today + timedelta(days=days)).astimezone(UTC)
