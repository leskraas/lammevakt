import logging
import threading
from datetime import UTC, datetime, timedelta

MAX_WRONG = 10
WINDOW = timedelta(minutes=10)  # 10 wrong codes within it, and every try is refused for as long again


class CodeTries:
    """One count of wrong farm codes for the whole farm. The app may run in
    several copies, so it can't count itself. A restart forgets the count."""

    def __init__(self):
        self._lock = threading.Lock()  # counted and answered in one step, so many at once can't slip past
        self._wrong = []
        self._refused_until = None

    def take(self, right):
        """`in`, `wrong` or `refused`, and when refused until when."""
        with self._lock:
            now = datetime.now(UTC)  # the clock the farmer reads the time against
            if self._refused_until and now < self._refused_until:
                return "refused", self._refused_until
            if right:
                return "in", None
            self._wrong = [at for at in self._wrong if at > now - WINDOW] + [now]
            if len(self._wrong) < MAX_WRONG:
                return "wrong", None
            self._wrong = []
            self._refused_until = now + WINDOW
            logging.info("farm codes refused for 10 minutes, after %s wrong ones", MAX_WRONG)
            return "refused", self._refused_until
