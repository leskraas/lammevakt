import os
import secrets
import sqlite3
from contextlib import closing
from datetime import UTC, datetime, timedelta


def _sync(folder):
    """Make the names of new files in the folder survive a power cut."""
    fd = os.open(folder, os.O_RDONLY)
    try:
        os.fsync(fd)
    finally:
        os.close(fd)


def as_text(at):
    """Always as long, so that texts sort as the times do, and the first 15 characters name the ten minutes."""
    return at.isoformat(timespec="milliseconds").replace("+00:00", "Z")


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
        for changed in (self._pictures, folder, folder.parent):
            _sync(changed)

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
            _sync(path.parent)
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
        """The id and the time of the picture received last, or None."""
        with closing(self._db()) as db:
            return db.execute(
                "SELECT id, received_at FROM pictures WHERE camera = ?"
                " ORDER BY number DESC LIMIT 1",
                (camera,),
            ).fetchone()

    def day(self, camera):
        """What the clock says, the id and the time of the first picture in each ten minutes of
        the 24 hours up to then, newest first, and whether any picture came before them."""
        now = datetime.now(UTC)
        start = as_text(now - timedelta(days=1))
        with closing(self._db()) as db:
            pictures = db.execute(
                "SELECT id, received_at FROM pictures WHERE number IN ("
                " SELECT min(number) FROM pictures WHERE camera = ? AND received_at >= ?"
                " GROUP BY substr(received_at, 1, 15)) ORDER BY number DESC",
                (camera, start),
            ).fetchall()
            before = db.execute(
                "SELECT 1 FROM pictures WHERE camera = ? AND received_at < ? LIMIT 1", (camera, start)
            ).fetchone()
        return as_text(now), pictures, before is not None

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
        """What the clock says, and the id and the time of every picture in the ten minutes from
        `start`, in the order received."""
        now = datetime.now(UTC)
        last = start + timedelta(minutes=10, milliseconds=-1)  # times are in whole milliseconds
        with closing(self._db()) as db:
            pictures = db.execute(
                "SELECT id, received_at FROM pictures WHERE camera = ? AND received_at BETWEEN ? AND ?"
                " ORDER BY number",
                (camera, as_text(start), as_text(last)),
            ).fetchall()
        return as_text(now), pictures

    def read(self, camera, id):
        """The picture's bytes, or None when this camera has no such picture."""
        with closing(self._db()) as db:
            known = db.execute(
                "SELECT 1 FROM pictures WHERE camera = ? AND id = ?", (camera, id)
            ).fetchone()
        return self._file(camera, id).read_bytes() if known else None
