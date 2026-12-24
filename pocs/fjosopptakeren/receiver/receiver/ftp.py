import io
import logging
import posixpath
import sqlite3
import time
from collections import defaultdict, deque
from weakref import WeakSet

from pyftpdlib.authorizers import DummyAuthorizer
from pyftpdlib.exceptions import FilesystemError
from pyftpdlib.filesystems import AbstractedFS
from pyftpdlib.handlers import DTPHandler, FTPHandler
from pyftpdlib.handlers.ftp.dispatchers import PassiveDTP
from pyftpdlib.log import logger
from pyftpdlib.servers import FTPServer

from .jpeg import is_whole_jpeg

# The log's reasons and the answers below name the first three in words.
MAX_BYTES = 5_000_000
MAX_PER_MINUTE = 60
MAX_AT_ONCE = 5  # a camera needs one; the rest is for uploads a lost line left open
QUIET_SECONDS = 60  # without a byte before an upload is given up
ABOVE_TOP = "/../"  # in front of a path that climbs out of the account's folder


class RateLimit:
    """Counts each camera's uploads over the last 60 seconds. One that is
    refused does not count, or a too-eager camera would lock itself out."""

    def __init__(self):
        self._taken = defaultdict(deque)

    def take(self, camera):
        now, taken = time.monotonic(), self._taken[camera]
        while taken and taken[0] <= now - 60:
            taken.popleft()
        if len(taken) >= MAX_PER_MINUTE:
            return False
        taken.append(now)
        return True


class OpenUploads:
    """Every upload that may still hold memory, and no other: one that is
    closed or let go of no longer counts, however it ended."""

    def __init__(self):
        self._uploads = WeakSet()

    def add(self, upload):
        self._uploads.add(upload)

    def full(self, camera):
        still_open = [u for u in self._uploads if u.camera == camera and not u.closed]
        return len(still_open) >= MAX_AT_ONCE


class Incoming(io.BytesIO):
    """An upload under way, in memory: one that never ends leaves nothing on
    disk. It keeps the camera it began with, since a new USER during the
    upload changes the session's name."""

    def __init__(self, camera, name):
        super().__init__()
        self.camera = camera
        self.name = name


class NameOnlyFolders(AbstractedFS):
    """The camera's folders exist only as a name remembered for the session.
    Nothing an upload-only account may do looks a path up on disk. What is not
    overridden here still would, from the machine's own root."""

    def ftp2fs(self, ftppath):
        path = self.ftpnorm(ftppath)  # ".." at the top stays at the top
        # A path without a leading "/" keeps the ".." that climb above its start.
        asked = posixpath.normpath("./" + posixpath.join(self.cwd, ftppath))
        return ABOVE_TOP + path[1:] if asked.split("/")[0] == ".." else path

    def fs2ftp(self, fspath):
        return "/" + fspath.removeprefix(ABOVE_TOP).removeprefix("/")

    def validpath(self, path):
        return True  # ftp_STOR refuses ABOVE_TOP, and logs it

    def chdir(self, path):
        self.cwd = self.fs2ftp(path)

    def mkdir(self, path):
        pass

    def open(self, filename, mode):
        session = self.cmd_channel
        if session.data_channel is not None and session.data_channel.receive:
            raise FilesystemError("Another upload is under way")
        upload = Incoming(session.username, filename)
        session.open_uploads.add(upload)
        return upload


class Upload(DTPHandler):
    timeout = QUIET_SECONDS

    def enable_receiving(self, type, cmd):
        super().enable_receiving("i", cmd)  # bytes as sent, also without TYPE I

    def handle_read(self):
        super().handle_read()
        if self.tot_bytes_received > MAX_BYTES:
            self.close()

    handle_read_event = handle_read  # the name pyftpdlib calls

    def close(self):
        # Every way an upload can end passes here, before the camera is
        # answered: closed, reset, gone quiet, aborted, or the login lost.
        if not self._closed and self.receive:
            answer = self._store_or_drop(self.file_obj)
            if answer:
                self._resp = (answer, logger.debug)
        super().close()

    def _store_or_drop(self, upload):
        """The content decides, not how the upload ended. Returns the answer
        when it must be another than pyftpdlib's own."""
        if self.tot_bytes_received > MAX_BYTES:
            self.cmd_channel.log_not_stored(upload.camera, "over 5 MB")
            return "552 Picture over 5 MB."
        data = upload.getvalue()
        if not is_whole_jpeg(data):
            # Answered 226 all the same: a camera's test button may send one.
            return self.cmd_channel.log_not_stored(upload.camera, "not a whole JPEG")
        try:
            self.cmd_channel.store.save(upload.camera, upload.name, data)
        except (OSError, sqlite3.Error):
            self.cmd_channel.log_not_stored(upload.camera, "could not be saved")
            return "452 Picture could not be saved."


class Waiting(PassiveDTP):
    """Waits 30 seconds for an upload's data connection. When none comes, the
    upload is let go of, or it would count as open until the login ends."""

    def handle_timeout(self):
        super().handle_timeout()
        self.cmd_channel._shutdown_connecting_dtp()


def ftp_server(settings, store, progress):
    accounts = DummyAuthorizer()
    for camera, password in settings.cameras.items():
        # e: change folder, m: make folder, w: upload. Any other letter opens
        # the machine's own disk (see NameOnlyFolders).
        accounts.add_user(camera, password, str(settings.data), perm="emw")

    class Session(FTPHandler):
        authorizer = accounts
        abstracted_fs = NameOnlyFolders
        dtp_handler = Upload
        passive_dtp = Waiting
        banner = "Fjosopptakeren ready."
        # Without the user name, which is the password when someone swaps the two.
        log_prefix = "%(remote_ip)s:%(remote_port)s"
        masquerade_address = settings.passive_address
        passive_ports = settings.passive_ports
        # Upload permission alone would also allow these three.
        proto_cmds = {
            name: command
            for name, command in FTPHandler.proto_cmds.items()
            if name not in ("APPE", "STOU", "REST")
        }
        rate = RateLimit()
        open_uploads = OpenUploads()

        def on_login(self, username):
            progress.logged_in(username)

        def on_login_failed(self, username, password):
            progress.wrong_password(username)  # the password that was tried goes no further

        def log_not_stored(self, camera, reason):
            """Every file that is not stored passes here, except a second upload
            started while one is under way (see NameOnlyFolders.open)."""
            logging.warning("picture not stored camera=%s reason=%s", camera, reason)
            progress.not_stored(camera, reason)

        def ftp_STOR(self, file, mode="w"):
            if self.open_uploads.full(self.username):
                self.log_not_stored(self.username, "more than 5 uploads at once")
                return self.respond("450 More than 5 uploads at once.")
            if not self.rate.take(self.username):
                self.log_not_stored(self.username, "more than 60 files in a minute")
                return self.respond("450 More than 60 files in a minute.")
            if file.startswith(ABOVE_TOP):
                self.log_not_stored(self.username, "outside its own folder")
                return self.respond("550 Outside the account's own folder.")
            return super().ftp_STOR(file, mode)

        def _on_dtp_connection(self):
            # In active mode the upload has taken over the connector's socket.
            # pyftpdlib 2.2.0 keeps the connector and closes it later, by a file
            # descriptor that may be another login's by then: that login would
            # never be answered again. When test_22 passes without this
            # override, it can go.
            self._dtp_connector = None
            super()._on_dtp_connection()

        def _shutdown_connecting_dtp(self):
            super()._shutdown_connecting_dtp()
            if self._in_dtp_queue is not None:  # an upload still waiting for its connection
                self.log_not_stored(self._in_dtp_queue[0].camera, "no data connection")
                self._in_dtp_queue = None

    Session.store = store
    return FTPServer(settings.ftp_address, Session)
