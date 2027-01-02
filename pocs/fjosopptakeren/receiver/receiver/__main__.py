import logging
import sqlite3
import sys
import threading

from .access import Access
from .ftp import ftp_server
from .lambings import Clock, Lambings
from .look import Looking, Looks
from .progress import Progress
from .settings import load
from .store import Store
from .watch import Watch
from .web import web_server


def main():
    if len(sys.argv) != 2:
        sys.exit("usage: python -m receiver <settings.toml>")
    try:
        settings = load(sys.argv[1])
        store = Store(settings.data, settings.cameras)
        progress = Progress(settings.cameras)
        access = Access(settings.data)
        lambings = Lambings(settings.data)
        watch = Watch(settings, store)
        looks = Looks(settings.data, is_on=bool(settings.look and settings.app))
        looking = Looking(settings, store, looks) if settings.look and settings.app else None
        web = web_server(settings, store, progress, access, lambings, looks)
        ftp = ftp_server(settings, store, progress)
    except (OSError, ValueError, sqlite3.Error) as error:
        sys.exit(f"receiver not started: {error}")
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(message)s")
    logging.getLogger("pyftpdlib").setLevel(logging.WARNING)
    if settings.app:
        threading.Thread(target=watch.run, daemon=True).start()
        threading.Thread(target=Clock(settings, lambings).run, daemon=True).start()
    else:
        logging.warning("no alerts are sent: write the app's address, app = \"https://...\", under [alerts] in the settings")
    if looking:
        threading.Thread(target=looking.run, daemon=True).start()
    else:
        logging.info("nobody looks for lambs: that needs key and sees_barn under [look], and app under [alerts]")
    threading.Thread(target=web.serve_forever, daemon=True).start()
    logging.info("receiver ready ftp=%s:%s http=%s:%s", *ftp.address, *web.server_address)
    ftp.serve_forever()


if __name__ == "__main__":
    main()
