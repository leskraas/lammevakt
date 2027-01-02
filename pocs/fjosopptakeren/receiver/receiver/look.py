import json
import logging
import sqlite3
import time
import urllib.error
import uuid
from contextlib import closing
from datetime import UTC, datetime, timedelta
from http.client import HTTPException
from zoneinfo import ZoneInfo

from .app import ask_app
from .claude import Answer, Claude
from .lambs import DAY, Look, new_lamb
from .question import HIGHEST_PRICE
from .store import as_text

OFTEN = 30  # seconds between the tries to tell the app
NORWAY = ZoneInfo("Europe/Oslo")


class Looking:
    """Asks the model about the newest picture, keeps every answer without the picture, and tells the app of a new lamb
    (ADR 0012). The price is written down before the question is asked, at its highest, so the day's limit can't be passed."""

    def __init__(self, settings, store):
        self._settings = settings
        self._store = store
        self._claude = Claude(settings.look.key, settings.look.address)
        self._index = settings.data / "looks.db"
        self._last = {}  # the picture looked at last, by camera
        self._stopped = False  # the day's limit is reached, and the log has it
        self._next_try = 0
        with closing(self._db()) as db, db:
            db.execute(
                "CREATE TABLE IF NOT EXISTS looks (number INTEGER PRIMARY KEY AUTOINCREMENT, camera TEXT NOT NULL,"
                " picture TEXT NOT NULL, picture_at TEXT NOT NULL, asked_at TEXT NOT NULL, answered_at TEXT,"
                " lambs INTEGER, posture TEXT, price REAL NOT NULL, why TEXT)"
            )
            db.execute("CREATE INDEX IF NOT EXISTS by_picture_time ON looks (camera, picture_at)")
            db.execute("CREATE INDEX IF NOT EXISTS by_asked ON looks (asked_at)")
            # What the app is to know of, until it says that it does.
            db.execute("CREATE TABLE IF NOT EXISTS found (key TEXT PRIMARY KEY, body TEXT NOT NULL, told INTEGER NOT NULL DEFAULT 0)")

    def _db(self):
        db = sqlite3.connect(self._index)
        db.execute("PRAGMA synchronous = EXTRA")
        return db

    def run(self):
        next_look = time.monotonic()
        while True:
            try:
                if time.monotonic() >= next_look:
                    next_look = time.monotonic() + self._settings.look.seconds
                    for camera in self._settings.cameras:
                        self.look(camera)
                if time.monotonic() >= self._next_try:
                    self.tell()
            except Exception:  # the looking must go on, whatever it met
                logging.exception("the barn could not be looked at")
            time.sleep(1)

    def look(self, camera):
        newest = self._store.newest(camera)
        if not newest or newest[0] == self._last.get(camera):
            return
        picture, picture_at, _ = newest
        if not self._may_pay():
            return
        self._last[camera] = picture
        data = self._store.read(camera, picture)
        with closing(self._db()) as db, db:
            number = db.execute(
                "INSERT INTO looks (camera, picture, picture_at, asked_at, price, why) VALUES (?, ?, ?, ?, ?, 'not answered')",
                (camera, picture, picture_at, as_text(datetime.now(UTC)), HIGHEST_PRICE),
            ).lastrowid
        answer = self._claude.ask(data)
        self._keep(number, answer)
        if answer.why:
            return logging.warning("no look camera=%s: %s", camera, answer.why)
        if found := new_lamb(self._looks(camera, picture_at)):
            self._keep_found(camera, found, picture)

    def _may_pay(self):
        """The day ends at midnight in Norway."""
        midnight = datetime.now(NORWAY).replace(hour=0, minute=0, second=0, microsecond=0).astimezone(UTC)
        with closing(self._db()) as db:
            (spent,) = db.execute("SELECT total(price) FROM looks WHERE asked_at >= ?", (as_text(midnight),)).fetchone()
        stopped = spent + HIGHEST_PRICE > self._settings.look.dollars_a_day
        if stopped and not self._stopped:
            logging.warning("nobody looks for lambs until midnight: the day's limit of %s dollars is reached", self._settings.look.dollars_a_day)
        self._stopped = stopped
        return not stopped

    def _keep(self, number, answer: Answer):
        with closing(self._db()) as db, db:
            db.execute(
                "UPDATE looks SET answered_at = ?, lambs = ?, posture = ?, price = ?, why = ? WHERE number = ?",
                (as_text(datetime.now(UTC)), answer.lambs, answer.posture, answer.price, answer.why, number),
            )

    def _looks(self, camera, until):
        since = as_text(datetime.fromisoformat(until) - DAY - timedelta(hours=1))
        with closing(self._db()) as db:
            rows = db.execute(
                "SELECT picture_at, picture, lambs FROM looks WHERE camera = ? AND picture_at >= ? ORDER BY picture_at, number", (camera, since)
            ).fetchall()
        return [Look(datetime.fromisoformat(at), picture, lambs) for at, picture, lambs in rows]

    def _keep_found(self, camera, found, last):
        # Made from the pictures, so that the same find is the same key however often it is made.
        key = str(uuid.uuid5(uuid.NAMESPACE_OID, f"{camera} {found.seen.picture} {last}"))
        body = {"camera": camera, "key": key, "lambs": found.lambs, "from": as_text(found.after.at), "at": as_text(found.seen.at),
                "pictureBefore": found.after.picture, "picture": found.seen.picture}
        with closing(self._db()) as db, db:
            db.execute("INSERT OR IGNORE INTO found (key, body) VALUES (?, ?)", (key, json.dumps(body)))
        self._next_try = 0
        logging.info("new lamb camera=%s lambs=%s from=%s at=%s", camera, body["lambs"], body["from"], body["at"])

    def tell(self):
        """Tells the app of each new lamb, oldest first, until it says that everybody knows."""
        with closing(self._db()) as db:
            waiting = db.execute("SELECT key, body FROM found WHERE NOT told ORDER BY rowid").fetchall()
        if waiting:
            self._next_try = time.monotonic() + OFTEN
        for key, body in waiting:
            try:
                answer = ask_app(self._settings.app, self._settings.key, "/lam", json.loads(body))
                why = None if isinstance(answer, dict) and answer.get("told") is True else "the answer is not the app's"
            except urllib.error.HTTPError as error:
                error.close()
                why = f"the app answered {error.code}"
            except (OSError, HTTPException, ValueError) as error:
                why = f"no answer: {type(error).__name__}"
            if why:
                logging.warning("new lamb not taken key=%s: %s", key, why)
                continue
            logging.info("new lamb taken key=%s", key)
            with closing(self._db()) as db, db:
                db.execute("UPDATE found SET told = 1 WHERE key = ?", (key,))
