import io
import sys

from pyftpdlib.authorizers import DummyAuthorizer
from pyftpdlib.exceptions import FilesystemError
from pyftpdlib.filesystems import AbstractedFS
from pyftpdlib.handlers import DTPHandler, FTPHandler
from pyftpdlib.log import logger
from pyftpdlib.servers import FTPServer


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
        return self.ftpnorm(ftppath)  # ".." at the top stays at the top

    def fs2ftp(self, fspath):
        return fspath

    def validpath(self, path):
        return True

    def chdir(self, path):
        self.cwd = path

    def mkdir(self, path):
        pass

    def open(self, filename, mode):
        session = self.cmd_channel
        if session.data_channel is not None and session.data_channel.receive:
            raise FilesystemError("Another upload is under way")
        return Incoming(session.username, filename)


class Upload(DTPHandler):
    def enable_receiving(self, type, cmd):
        super().enable_receiving("i", cmd)  # bytes as sent, also without TYPE I

    def handle_close(self):
        # Saved here, since pyftpdlib answers 226 before on_file_received.
        # When save raises, it answers 426.
        if not self._closed and self.receive:
            # pyftpdlib also calls this from its except when the connection
            # broke: then the camera has not sent everything.
            if sys.exception():
                self._resp = ("426 Connection broken; transfer aborted.", logger.warning)
                return self.close()
            upload = self.file_obj
            self.cmd_channel.store.save(upload.camera, upload.name, upload.getvalue())
        super().handle_close()


def ftp_server(settings, store):
    accounts = DummyAuthorizer()
    for camera, password in settings.cameras.items():
        # e: change folder, m: make folder, w: upload. Any other letter opens
        # the machine's own disk (see NameOnlyFolders).
        accounts.add_user(camera, password, str(settings.data), perm="emw")

    class Session(FTPHandler):
        authorizer = accounts
        abstracted_fs = NameOnlyFolders
        dtp_handler = Upload
        banner = "Fjosopptakeren ready."
        masquerade_address = settings.passive_address
        passive_ports = settings.passive_ports
        # Upload permission alone would also allow these three.
        proto_cmds = {
            name: command
            for name, command in FTPHandler.proto_cmds.items()
            if name not in ("APPE", "STOU", "REST")
        }

    Session.store = store
    return FTPServer(settings.ftp_address, Session)
