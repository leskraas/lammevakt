import logging
import sys

from .settings import load
from .web import web_server


def main():
    if len(sys.argv) != 2:
        sys.exit("usage: python -m receiver <settings.toml>")
    try:
        web = web_server(load(sys.argv[1]))
    except (OSError, ValueError) as error:
        sys.exit(f"receiver not started: {error}")
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(message)s")
    logging.info("receiver ready http=%s:%s", *web.server_address)
    web.serve_forever()


if __name__ == "__main__":
    main()
