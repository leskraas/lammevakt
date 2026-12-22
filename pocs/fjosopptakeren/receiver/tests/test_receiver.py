"""Drives the real program over HTTP, as the app does."""

import shutil
import socket
import subprocess
import sys
import tempfile
import time
import unittest
import urllib.error
import urllib.request
from pathlib import Path

ROOT = Path(__file__).parent.parent
KEY = "app-key-1"
PASSWORD = "made-up-password"
GOOD = f'key = "{KEY}"\n[cameras]\ncam-1 = "{PASSWORD}"\n'


def free_port():
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        return s.getsockname()[1]


class ReceiverTest(unittest.TestCase):
    def setUp(self):
        folder = Path(tempfile.mkdtemp())
        self.addCleanup(shutil.rmtree, folder)
        self.settings = folder / "settings.toml"
        self.command = [sys.executable, "-m", "receiver", str(self.settings)]

    def start(self):
        self.port = free_port()
        self.settings.write_text(GOOD + f"[http]\nport = {self.port}\n")
        process = subprocess.Popen(self.command, cwd=ROOT, stderr=subprocess.DEVNULL)
        self.addCleanup(process.wait)
        self.addCleanup(process.kill)
        for _ in range(100):
            try:
                return socket.create_connection(("127.0.0.1", self.port)).close()
            except OSError:
                time.sleep(0.05)
        self.fail("the receiver did not start")

    def ask(self, path, authorization=f"Bearer {KEY}", method="GET"):
        """The status, the headers (without the time) and the body."""
        request = urllib.request.Request(f"http://127.0.0.1:{self.port}{path}", method=method)
        if authorization is not None:
            request.add_header("Authorization", authorization)
        try:
            answer = urllib.request.urlopen(request, timeout=10)
        except urllib.error.HTTPError as error:
            answer = error
        with answer:
            headers = tuple(h for h in answer.headers.items() if h[0] != "Date")
            return answer.status, headers, answer.read()

    def test_1_a_camera_that_has_sent_nothing_has_no_picture_yet(self):
        self.start()
        status, _, body = self.ask("/cameras/cam-1/newest")
        self.assertEqual((status, body), (200, b'{"camera": "cam-1", "picture": null}'))

    def test_2_a_camera_without_an_account_is_unknown(self):
        self.start()
        status, _, body = self.ask("/cameras/cam-9/newest")
        self.assertEqual((status, body), (404, b'{"error": "unknown camera"}'))

    def test_3_does_not_start_with_wrong_settings_and_says_what_is_wrong(self):
        name_rule = "small letters, digits and hyphens"
        for settings, reason in (
            (GOOD.replace("key", "# key"), "the app's key is missing or empty"),
            (GOOD.replace(KEY, ""), "the app's key is missing or empty"),
            (GOOD.replace(KEY, KEY + " "), "the app's key may only hold"),
            (GOOD.replace(PASSWORD, ""), "account number 1 under [cameras] has no password"),
            (GOOD.replace("cam-1", "Cam_1"), name_rule),
            (GOOD.replace("cam-1", "cam.1"), name_rule),
            (GOOD.replace("cam-1", '"cam/1"'), name_rule),
            # Name and password swapped: the wrong name is the password.
            (f'key = "{KEY}"\n[cameras]\n"{PASSWORD}!" = "cam-1"\n', name_rule),
            (f'key = "{KEY}"\n[cameras]\n{PASSWORD} = ""\n', "has no password"),
            # What TOML itself refuses, and would answer with the name in it.
            (GOOD.replace("cam-1", "cam/1"), "(at line 3, column 4): the key"),
            (f'key = "{KEY}"\ncameras = {{{PASSWORD} = "a", {PASSWORD} = "b"}}', "each name stands once"),
            (GOOD.replace("[cameras]", "[camera]"), "no account under [cameras]"),
            (GOOD + '[http]\nport = "8080"\n', "port under [http]"),
            (GOOD + "[http]\nport = 99999\n", "port under [http]"),
        ):
            with self.subTest(settings):
                self.settings.write_text(settings)
                run = subprocess.run(
                    self.command, cwd=ROOT, capture_output=True, text=True, timeout=10
                )
                self.assertEqual(run.returncode, 1)
                self.assertIn("receiver not started: ", run.stderr)
                self.assertIn(reason, run.stderr)
                self.assertNotIn(KEY, run.stdout + run.stderr)
                self.assertNotIn(PASSWORD, run.stdout + run.stderr)

    def test_4_without_the_key_every_address_gives_the_same_401(self):
        self.start()
        paths = ("/", "/cameras/cam-1/newest", "/cameras/cam-9/newest")
        wrong = (None, "", "Bearer", "Bearer wrong", KEY)
        answers = {self.ask(path, sent, method)
                   for path in paths for sent in wrong for method in ("GET", "POST")}  # fmt: skip
        self.assertEqual(len(answers), 1, answers)
        status, _, body = answers.pop()
        self.assertEqual((status, body), (401, b'{"error": "key missing or wrong"}'))


if __name__ == "__main__":
    unittest.main()
