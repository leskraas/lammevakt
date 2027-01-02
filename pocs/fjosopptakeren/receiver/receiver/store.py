import os
import secrets
import sqlite3
from contextlib import closing
from datetime import UTC, datetime, timedelta
from itertools import pairwise
from typing import NamedTuple

# The day tells of each gap longer than this.
_LIMIT = timedelta(minutes=10)


def sync(folder):
    """Make the names of new files in the folder survive a power cut."""
    fd = os.open(folder, os.O_RDONLY)
    try:
        os.fsync(fd)
    finally:
        os.close(fd)


def write_safely(file, data):
    """The whole file or the one before it, also after a power cut. Only for our own eyes."""
    new = file.with_suffix(".new")
    with open(os.open(new, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600), "wb") as opened:
        opened.write(data)
        opened.flush()
        os.fsync(opened.fileno())
    os.replace(new, file)
    sync(file.parent)


def as_text(at):
    """Always as long, so that texts sort as the times do, and the first 15 characters name the ten minutes."""
    return at.isoformat(timespec="milliseconds").replace("+00:00", "Z")


class Day(NamedTuple):
    """The 24 hours up to `now`, the receiver's clock. Both lists are newest first."""

    now: str
    before: bool  # any picture came earlier
    pictures: list  # the id and the time of the first picture in each ten minutes
    gaps: list  # the times of the last picture before and the first after, or None while the gap goes on


class Ten(NamedTuple):
    """The pictures in ten minutes, each its id and time, and what the receiver's clock says."""

    now: str
    pictures: list  # in the order received
    before: tuple | None  # the last one before them, unless it is from before the last 24 hours
    after: tuple | None  # the first one after them


class Gap(NamedTuple):
    """A gap past the limit that the app is to know of. `end` is None while it goes on. `told`: the app has taken it as it stands here."""

    start: str
    end: str | None
    told: bool


class Store:
    """Pictures on this machine's disk: the bytes as files, the rest in SQLite.

    A picture exists once its row is committed, and the row is written after
    the file is safely on disk, so nobody ever sees half a picture."""

    def __init__(self, folder, cameras):
        self._pictures = folder / "pictures"
        self._index = folder / "pictures.db"
        folder.mkdir(mode=0o700, parents=True, exist_ok=True)
        for camera in cameras:
            (self._pictures / camera).mkdir(parents=True, exist_ok=True)
        with closing(self._db()) as db, db:
            db.execute(
                "CREATE TABLE IF NOT EXISTS pictures ("
                " number INTEGER PRIMARY KEY AUTOINCREMENT,"  # the order received
                " camera TEXT NOT NULL, id TEXT NOT NULL UNIQUE,"
                " received_at TEXT NOT NULL, camera_file_name TEXT NOT NULL)"
            )
            db.execute("CREATE INDEX IF NOT EXISTS by_camera ON pictures (camera, number)")
            db.execute("CREATE INDEX IF NOT EXISTS by_time ON pictures (camera, received_at)")
            db.execute(
                "CREATE TABLE IF NOT EXISTS last_gap"
                " (camera TEXT PRIMARY KEY, start TEXT NOT NULL, end TEXT, told INTEGER NOT NULL)"
            )
        for changed in (self._pictures, folder, folder.parent):
            sync(changed)

    def _db(self):
        db = sqlite3.connect(self._index)
        # The default can lose the last commit in a power cut.
        db.execute("PRAGMA synchronous = EXTRA")
        return db

    def _file(self, camera, id):
        return self._pictures / camera / f"{id}.jpg"

    def save(self, camera, camera_file_name, data):
        """Returns when the picture would survive a power cut."""
        received_at = as_text(datetime.now(UTC))
        id = secrets.token_hex(16)
        path = self._file(camera, id)
        try:
            with open(path, "xb") as file:
                file.write(data)
                file.flush()
                os.fsync(file.fileno())
            sync(path.parent)
            with closing(self._db()) as db, db:
                db.execute(
                    "INSERT INTO pictures (camera, id, received_at, camera_file_name)"
                    " VALUES (?, ?, ?, ?)",
                    (camera, id, received_at, camera_file_name),
                )
        except (OSError, sqlite3.Error):
            path.unlink(missing_ok=True)
            raise

    def newest(self, camera):
        """The id and the time of the picture received last, and whether it is
        the camera's first ever, or None."""
        with closing(self._db()) as db:
            found = db.execute(
                "SELECT id, received_at FROM pictures WHERE camera = ?"
                " ORDER BY number DESC LIMIT 2",
                (camera,),
            ).fetchall()
        return (*found[0], len(found) == 1) if found else None

    def day(self, camera):
        now = datetime.now(UTC)
        start = as_text(now - timedelta(days=1))
        firsts, times, before = {}, [], []
        with closing(self._db()) as db:
            # One read, so that pictures and gaps agree. It stops at the start of the day, however much is older.
            for id, at in db.execute(
                "SELECT id, received_at FROM pictures WHERE camera = ? ORDER BY number DESC", (camera,)
            ):
                if at < start:
                    before = [at]
                    break
                firsts[at[:15]] = (id, at)  # the one received first is read last, and stays
                times.append(at)
        # Sorted, since two pictures saved at once can be numbered in the other order.
        times = before + sorted(times)
        gaps = [(a, b) for a, b in pairwise(times) if datetime.fromisoformat(b) - datetime.fromisoformat(a) > _LIMIT]
        if times and now - datetime.fromisoformat(times[-1]) > _LIMIT:
            gaps.append((times[-1], None))
        return Day(as_text(now), bool(before), [firsts[ten] for ten in sorted(firsts, reverse=True)], gaps[::-1])

    def week(self, camera):
        """What the clock says, when the first picture ever came, or None, and the
        time and size of each from the last 8 days (7 days and the night before
        them), after the last one before those. Only the time counts of that
        one before, so it has no size, and its file may be gone."""
        since = as_text(datetime.now(UTC) - timedelta(days=8))
        mine = "FROM pictures WHERE camera = ?"
        with closing(self._db()) as db:
            (first,) = db.execute(f"SELECT min(received_at) {mine}", (camera,)).fetchone()
            found = db.execute(
                f"SELECT received_at, id {mine} AND received_at >="
                f" ifnull((SELECT max(received_at) {mine} AND received_at < ?), ?)"
                " ORDER BY received_at, number",
                (camera, camera, since, since),
            ).fetchall()
        folder = self._pictures / camera  # joined as text below: 100,000 Paths are slow
        pictures = [
            (at, os.stat(f"{folder}/{id}.jpg").st_size if at >= since else None)
            for at, id in found
        ]
        return as_text(datetime.now(UTC)), first, pictures

    def ten_minutes(self, camera, start):
        now = datetime.now(UTC)
        last = start + timedelta(minutes=10, milliseconds=-1)  # times are in whole milliseconds
        mine = "SELECT id, received_at FROM pictures WHERE camera = ? AND received_at"
        with closing(self._db()) as db:
            pictures = db.execute(
                f"{mine} BETWEEN ? AND ? ORDER BY number", (camera, as_text(start), as_text(last))
            ).fetchall()
            before = db.execute(
                f"{mine} >= ? AND received_at < ? ORDER BY received_at DESC, number DESC LIMIT 1",
                (camera, as_text(now - timedelta(days=1)), as_text(start)),
            ).fetchone()
            after = db.execute(
                f"{mine} > ? ORDER BY received_at, number LIMIT 1", (camera, as_text(last))
            ).fetchone()
        return Ten(as_text(now), pictures, before, after)

    def read(self, camera, id):
        """The picture's bytes, or None when this camera has no such picture."""
        with closing(self._db()) as db:
            known = db.execute(
                "SELECT 1 FROM pictures WHERE camera = ? AND id = ?", (camera, id)
            ).fetchone()
        return self._file(camera, id).read_bytes() if known else None

    def last(self, camera):
        """What the clock says, and when the last picture came, or None."""
        with closing(self._db()) as db:
            (last,) = db.execute("SELECT max(received_at) FROM pictures WHERE camera = ?", (camera,)).fetchone()
        return as_text(datetime.now(UTC)), last

    def last_two(self, camera):
        """When the last two pictures came, newest first. Fewer when fewer have."""
        with closing(self._db()) as db:
            return [at for at, in db.execute("SELECT received_at FROM pictures WHERE camera = ? ORDER BY number DESC LIMIT 2", (camera,))]

    def first_after(self, camera, at):
        with closing(self._db()) as db:
            return db.execute(
                "SELECT min(received_at) FROM pictures WHERE camera = ? AND received_at > ?", (camera, at)
            ).fetchone()[0]

    def gap(self, camera):
        """The last gap that was kept, or None."""
        with closing(self._db()) as db:
            found = db.execute("SELECT start, end, told FROM last_gap WHERE camera = ?", (camera,)).fetchone()
        return found and Gap(found[0], found[1], bool(found[2]))

    def keep_gap(self, camera, gap):
        with closing(self._db()) as db, db:
            db.execute("INSERT OR REPLACE INTO last_gap VALUES (?, ?, ?, ?)", (camera, *gap))
