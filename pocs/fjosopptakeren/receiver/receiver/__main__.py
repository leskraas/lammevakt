import logging
import sqlite3
import sys
import threading

from .access import Access
from .ftp import ftp_server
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
        watch = Watch(settings, store)
        web = web_server(settings, store, progress, Access(settings.data), watch)
        ftp = ftp_server(settings, store, progress)
    except (OSError, ValueError, sqlite3.Error) as error:
        sys.exit(f"receiver not started: {error}")
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(message)s")
    logging.getLogger("pyftpdlib").setLevel(logging.WARNING)
    threading.Thread(target=web.serve_forever, daemon=True).start()
    logging.info("receiver ready ftp=%s:%s http=%s:%s %s", *ftp.address, *web.server_address, watch.start())
    ftp.serve_forever()


if __name__ == "__main__":
    main()
