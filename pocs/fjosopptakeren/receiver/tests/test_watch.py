"""When the receiver asks for an alert, and when it doesn't. The clock is moved by hand, and a stand-in takes the app's place."""

import json
import runpy
import shutil
import sqlite3
import tempfile
import threading
import time
import tomllib
import unittest
from contextlib import closing, nullcontext, suppress
from datetime import UTC, datetime, timedelta
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch

from receiver import watch
from receiver.app import App, origin
from receiver.settings import load
from receiver.store import Store, as_text

from . import test_receiver
from .test_receiver import KEY, PICTURE

NIGHT = datetime(2027, 4, 7, 0, 34, 12, tzinfo=UTC)  # 02:34 in Norway
GAP = {"camera": "cam-1", "from": as_text(NIGHT), "to": None, "minutes": 10}
HOUR = 3600


class WatchTest(unittest.TestCase):
    def setUp(self):
        folder = Path(tempfile.mkdtemp())
        self.addCleanup(shutil.rmtree, folder)
        self.settings = SimpleNamespace(cameras={"cam-1": "x"}, data=folder, minutes=10, app="https://app.example", key=KEY)
        self.now, self.uptime = NIGHT, 1000.0
        test = self

        class Clock(datetime):
            @classmethod
            def now(cls, tz=None):
                return test.now

        for what, by in ("datetime", Clock), ("time", SimpleNamespace(monotonic=lambda: self.uptime)):
            patcher = patch.object(watch, what, by)
            patcher.start()
            self.addCleanup(patcher.stop)
        self.asked, self.answer = [], None  # None: the app says yes
        self.store = Store(folder, ["cam-1", "cam-2"])
        self.start()

    def start(self):
        """As the receiver does, also after a stop."""
        self.watch = watch.Watch(self.settings, self.store)
        self.watch._app = SimpleNamespace(tell=lambda gap: self.asked.append(gap) or self.answer)

    def picture(self, camera="cam-1"):
        with closing(self.store._db()) as db, db:
            db.execute("INSERT INTO pictures (camera, id, received_at, camera_file_name) VALUES (?, hex(randomblob(16)), ?, '')", (camera, as_text(self.now)))

    def go(self, seconds, sends=False):
        """Time goes, with a look every 10 seconds. Gives what the app was asked meanwhile, and when."""
        asked = []
        for _ in range(0, seconds, 10):
            self.now += timedelta(seconds=10)
            self.uptime += 10
            if sends:
                self.picture()
            before = len(self.asked)
            self.watch.look("cam-1")
            asked += [(self.now, gap) for gap in self.asked[before:]]
        return asked

    def test_one_alert_when_the_limit_is_reached_and_not_again_after_a_restart(self):
        self.picture()
        self.assertEqual(self.go(590), [])
        self.assertEqual(self.go(10), [(NIGHT + timedelta(minutes=10), GAP)])
        self.assertEqual(self.go(5 * HOUR), [])
        self.start()
        self.assertEqual(self.go(HOUR), [])
        self.assertEqual(self.watch.state(), {"minutes": 10, "sends": True, "gaps": {"cam-1": {"from": GAP["from"], "to": None, "toldAt": as_text(NIGHT + timedelta(minutes=10))}}})

    def test_a_camera_that_never_sent_or_goes_on_sending_gives_none(self):
        self.assertEqual(self.go(2 * HOUR), [])
        self.picture()
        self.assertEqual(self.go(2 * HOUR, sends=True), [])
        self.assertEqual(self.watch.state()["gaps"], {})

    def test_back_says_when_the_first_picture_came_and_a_new_stop_is_a_new_alert(self):
        self.picture()
        self.go(37 * 60 - 10)
        self.asked.clear()
        back = NIGHT + timedelta(minutes=37)
        self.assertEqual(self.go(60, sends=True), [(back, {**GAP, "to": as_text(back)})])
        self.start()
        self.assertEqual(self.go(HOUR, sends=True), [])
        self.assertEqual(self.go(540), [], "a gap under the limit gives no message")
        self.assertEqual(self.go(20, sends=True), [])
        last = as_text(self.now)
        self.assertEqual([gap for _, gap in self.go(HOUR)], [{**GAP, "from": last}])

    def test_the_first_picture_after_is_found_also_when_it_came_while_the_receiver_was_down(self):
        self.picture()
        self.go(HOUR)
        self.asked.clear()
        self.now += timedelta(hours=1)
        back = self.now
        self.picture()
        self.now += timedelta(minutes=5)
        self.picture()
        self.start()
        self.go(10)
        self.assertEqual(self.asked, [{**GAP, "to": as_text(back)}])

    def test_no_from_the_app_is_asked_again_every_30_seconds_for_an_hour_then_every_15_minutes(self):
        self.answer = "the app answered 503"
        self.picture()
        with self.assertLogs(level="INFO") as log:
            times = [int((at - NIGHT).total_seconds()) for at, _ in self.go(3 * HOUR)]
        first = [at for at in times if at < 600 + HOUR]
        self.assertEqual(first, list(range(600, 600 + HOUR, 30)))
        later = times[len(first):]
        self.assertEqual({b - a for a, b in zip(later, later[1:])}, {900})
        said = [line.split(":", 2)[2] for line in log.output]
        self.assertEqual(said[0], f"alert asked for camera=cam-1 no pictures since={GAP['from']}")
        self.assertEqual(said[1:], ["alert not sent camera=cam-1 no pictures: the app answered 503"] * len(times))
        self.assertIsNone(self.watch.state()["gaps"]["cam-1"]["toldAt"])
        self.answer = None
        self.assertEqual(len(self.go(HOUR)), 1)
        self.assertIsNotNone(self.watch.state()["gaps"]["cam-1"]["toldAt"])

    def test_an_alert_that_did_not_get_out_is_not_sent_when_the_pictures_are_back(self):
        self.answer = "no answer"
        self.picture()
        self.go(20 * 60)
        self.start()  # and a restart in the middle asks again
        self.assertEqual({gap["to"] for _, gap in self.go(60)}, {None})
        times = self.go(10 * 60, sends=True)
        self.assertEqual({gap["to"] for _, gap in times}, {as_text(NIGHT + timedelta(minutes=21, seconds=10))})
        self.start()
        self.answer = None
        self.assertEqual(len(self.go(HOUR, sends=True)), 1)

    def test_back_is_given_up_when_the_pictures_stop_again_or_after_a_day(self):
        self.answer = "no answer"
        self.picture()
        self.go(HOUR)
        self.go(60, sends=True)
        last = as_text(self.now)
        self.asked.clear()
        with self.assertLogs(level="WARNING") as log:
            self.go(20 * 60)
        self.assertEqual(sum("given up" in line and "stopped again" in line for line in log.output), 1)
        self.assertEqual(self.asked[-1], {**GAP, "from": last})
        with self.assertLogs(level="WARNING") as log:
            self.go(25 * HOUR, sends=True)
        self.assertEqual(sum("given up" in line and "after a day" in line for line in log.output), 1)
        self.start()
        self.assertEqual(self.go(HOUR, sends=True), [])

    def test_a_disk_that_fails_holds_no_alert_back(self):
        self.picture()
        self.go(60)
        with patch.object(watch.Told, "_db", side_effect=sqlite3.OperationalError("disk full")), self.assertLogs(level="ERROR"):
            self.assertEqual(len(self.go(HOUR)), 1, "once, though it can't be stored")
        self.go(HOUR, sends=True)
        self.asked.clear()
        with patch.object(self.store, "newest", side_effect=sqlite3.OperationalError("disk I/O error")), self.assertLogs(level="ERROR") as log:
            self.assertEqual(len(self.go(HOUR)), 1, "nobody can see the barn then either")
        self.assertEqual(len(log.output), 1, "the fault is told once, not at every look")

    def test_a_broken_memory_starts_anew(self):
        self.picture()
        self.go(HOUR)
        for content in b"not a database", b"":
            (self.settings.data / "alerts.db").write_bytes(content)
            with self.assertLogs(level="ERROR") if content else nullcontext():
                self.start()
            self.asked.clear()
            self.assertEqual(len(self.go(HOUR)), 1, "again rather than never")

    def test_no_fault_stops_the_watch(self):
        looks = []

        def look(camera):
            looks.append(camera)
            if camera == "cam-1":
                raise RuntimeError("anything")

        self.settings.cameras["cam-2"] = "x"
        self.start()
        self.watch.look = look
        naps = iter([None, None, None])
        with patch.object(watch, "time", SimpleNamespace(sleep=lambda _: next(naps))), self.assertLogs(level="ERROR") as log, self.assertRaises(StopIteration):
            self.watch._run()
        self.assertEqual(looks, ["cam-1", "cam-2"] * 3)
        self.assertEqual(len(log.output), 1)


class FillInTest(unittest.TestCase):
    def test_the_installer_puts_the_apps_address_in_any_settings_file(self):
        with_app = runpy.run_path(str(Path(__file__).parent.parent / "deploy/fill_in.py"))["with_app"]
        good, new = test_receiver.GOOD, "https://new.example"
        for text, minutes in (good, 10), (good.rstrip("\n"), 10), (good + '[alerts]\n# app = "x"\nminutes = 7\n', 7), (good.replace("[cameras]", '[alerts]\nminutes = 7\napp = "https://old.example"  # ours\n[cameras]'), 7):
            changed = with_app(text, new)
            self.assertEqual(tomllib.loads(changed)["alerts"], {"app": new, "minutes": minutes})
            self.assertEqual(with_app(changed, new), changed, "twice is once")
            self.assertEqual({**tomllib.loads(changed), "alerts": 0}, {**tomllib.loads(text), "alerts": 0})


def an_app(test, status=200, body=b'{"told": 2}', headers=(), wait=0):
    """A stand-in for the app. Gives its address, and what it is asked."""
    asked = []

    class Handler(BaseHTTPRequestHandler):
        def do_POST(self):
            asked.append((self.path, self.headers["Authorization"], json.loads(self.rfile.read(int(self.headers["Content-Length"])))))
            time.sleep(wait)
            self.send_response(status)
            for name, value in headers:
                self.send_header(name, value)
            self.send_header("Content-Length", str(len(body)))
            with suppress(BrokenPipeError):  # the receiver has let go
                self.end_headers()
                self.wfile.write(body)

        def log_message(self, *args):
            pass

        def do_GET(self):
            asked.append((self.path, self.headers["Authorization"], "GET"))

    server = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    test.addCleanup(server.server_close)
    test.addCleanup(server.shutdown)
    return f"http://127.0.0.1:{server.server_port}", asked


class AppTest(unittest.TestCase):
    def test_only_a_yes_from_the_app_itself_is_a_yes(self):
        address, asked = an_app(self)
        self.assertIsNone(App(address, KEY).tell(GAP))
        self.assertEqual(asked, [("/varsel", f"Bearer {KEY}", GAP)])
        for status, body, why in (503, b"", "503"), (401, b"", "401"), (200, b"<html>", "not the app"), (200, b'{"told": true}', "not the app"), (204, b"", "204"):
            said = App(an_app(self, status, body)[0], KEY).tell(GAP)
            self.assertIn(why, said)
            self.assertNotIn(KEY, said)
        self.assertIn("no answer", App("http://127.0.0.1:1", KEY).tell(GAP))

    def test_a_redirect_is_not_followed_and_a_slow_app_is_let_go(self):
        elsewhere, got = an_app(self)
        for status in 301, 302, 303, 307, 308:
            address, _ = an_app(self, status, headers=[("Location", f"{elsewhere}/varsel")])
            self.assertIn(str(status), App(address, KEY).tell(GAP))
        self.assertEqual(got, [])
        with patch("receiver.app.PATIENCE", 0.2):
            self.assertIn("no answer", App(an_app(self, wait=0.6)[0], KEY).tell(GAP))

    def test_the_check_says_whether_the_app_takes_alerts_and_sends_no_gap(self):
        address, asked = an_app(self, 400)
        self.assertIsNone(App(address, KEY).takes_alerts())
        self.assertEqual(asked[0][2], {})
        for status, why in (401, "another key"), (503, "503"), (200, "200"):
            self.assertIn(why, App(an_app(self, status)[0], KEY).takes_alerts())

    def test_the_key_goes_only_over_https_or_to_this_machine(self):
        for good, called in ("https://app.example", "https://app.example"), ("https://app.example/", "https://app.example"), ("http://127.0.0.1:4110", "http://127.0.0.1:4110"):
            self.assertEqual(origin(good), called)
        for bad in ("http://app.example", "app.example", "https://", "https://app.example/varsler", "https://a:b@app.example", "https://app.example?x", "http://127.0.0.1.example",
                    "https://app.example:x", "ftp://app.example", "https://app .example", "https://[", 1, None, True, []):
            self.assertIsNone(origin(bad), bad)


class SettingsTest(unittest.TestCase):
    def test_an_older_file_still_works_and_a_wrong_one_says_what_to_fix(self):
        file = Path(tempfile.mkdtemp()) / "settings.toml"
        self.addCleanup(shutil.rmtree, file.parent)

        def read(alerts):
            file.write_text(test_receiver.GOOD + alerts)
            return load(file)

        for alerts, app, minutes in ("", None, 10), ("[alerts]\n", None, 10), ('[alerts]\napp = ""\n', None, 10), ('[alerts]\napp = "https://app.example/"\nminutes = 3\n', "https://app.example", 3):
            self.assertEqual((read(alerts).app, read(alerts).minutes), (app, minutes))
        for minutes in "0", "-1", "2.5", '"10"', "true", "100000":
            with self.assertRaisesRegex(ValueError, "minutes under .alerts. must be a whole number"):
                read(f"[alerts]\nminutes = {minutes}\n")
        for app in '"app.example"', '"http://app.example"', "1":
            with self.assertRaisesRegex(ValueError, "app under .alerts. must be the app's address"):
                read(f"[alerts]\napp = {app}\n")
        file.write_text("alerts = 1\n" + test_receiver.GOOD)
        with self.assertRaisesRegex(ValueError, "must be a section"):
            load(file)


class RunningTest(test_receiver.ReceiverTest):
    """The real program, with a shorter wait. The camera's picture is made old in the index, as time would."""

    QUICK = "import receiver.watch as w; w.FIRST_LOOK = w.LOOK_EVERY = 0.1; w.ASK_AGAIN = 0.2"

    def start(self, before="pass", alerts=""):
        good = test_receiver.GOOD
        with patch.object(test_receiver, "GOOD", alerts + good if alerts else good):
            super().start(before)

    def age(self, minutes):
        at = as_text(datetime.now(UTC) - timedelta(minutes=minutes))
        with closing(sqlite3.connect(self.folder / "data/pictures.db")) as db, db:
            db.execute("UPDATE pictures SET received_at = ? WHERE number = (SELECT max(number) FROM pictures)", (at,))
        return at

    def until(self, what, seconds=5):
        end = time.monotonic() + seconds
        while not what():
            self.assertLess(time.monotonic(), end, self.log())
            time.sleep(0.05)

    def test_pictures_stop_and_come_back_and_a_restart_repeats_nothing(self):
        address, asked = an_app(self)
        section = f'alerts = {{app = "{address}", minutes = 10}}\n'
        self.start(self.QUICK, section)
        self.assertEqual(self.ask("/alerts", authorization=None)[0], 401)
        self.assertEqual(json.loads(self.ask("/alerts")[2]), {"minutes": 10, "sends": True, "gaps": {}})
        self.upload(self.camera(), "a.jpg", PICTURE)
        time.sleep(0.4)
        self.assertEqual(asked, [])
        at = self.age(12)
        self.until(lambda: asked)
        self.assertEqual(asked, [("/varsel", f"Bearer {KEY}", {"camera": "cam-1", "from": at, "to": None, "minutes": 10})])
        self.process.kill()
        self.process.wait()
        self.start(self.QUICK, section)
        time.sleep(0.6)
        self.assertEqual(len(asked), 1)
        self.upload(self.camera(), "b.jpg", PICTURE)
        self.until(lambda: len(asked) > 1)
        self.assertEqual(asked[1][2], {"camera": "cam-1", "from": at, "to": self.newest()["receivedAt"], "minutes": 10})
        time.sleep(0.4)
        self.assertEqual(len(asked), 2)
        self.assertNotIn(KEY, self.log())
        self.assertEqual(self.log().count("alert asked for"), 2)
        self.assertEqual(self.log().count("alert sent"), 2)

    def test_pictures_are_taken_while_the_app_is_older_silent_or_not_set(self):
        for status, wait in (401, 0), (200, 3):  # today's app answers 401 to the key
            address, asked = an_app(self, status, wait=wait)
            self.start(self.QUICK, f'alerts = {{app = "{address}"}}\n')
            self.upload(self.camera(), "a.jpg", PICTURE)
            self.age(12)
            self.until(lambda: asked)
            ftp = self.camera("cam-2")
            for i in range(3):
                self.upload(ftp, f"{i}.jpg", PICTURE)
            self.assertIsNotNone(self.newest("cam-2"))
            self.process.kill()
            self.process.wait()
        self.start(self.QUICK)
        self.upload(self.camera(), "a.jpg", PICTURE)
        self.assertFalse(json.loads(self.ask("/alerts")[2])["sends"])
        self.assertIn("no alerts are sent", self.log().splitlines()[-1])


for name in dir(test_receiver.ReceiverTest):  # they are run where they stand
    if name.startswith("test_"):
        setattr(RunningTest, name, None)
del name

if __name__ == "__main__":
    unittest.main()
