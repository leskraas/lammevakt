"""Runs the fetch command against a small web server of our own, with
generated pictures. The real sources are never asked."""

import csv
import io
import shutil
import tempfile
import threading
import unittest
from collections import Counter
from contextlib import redirect_stdout
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from unittest.mock import patch

from PIL import Image

from picture_test import fetch
from picture_test.__main__ import main as score

FAR = "0123456789abcdef"
LIST = f"""# a comment
[judge: LambingSheep]
0_204_000 2_205_011+ 2_205_012?
[judge: blurred]
0_204_000
[judge: sheep far away]
validation/{FAR}
[tune: LambingSheep]
4_001_003
[tune: dark]
4_001_003
"""


def jpeg():
    out = io.BytesIO()
    Image.effect_noise((64, 48), 80).convert("RGB").save(out, "JPEG")
    return out.getvalue()


class Sources(BaseHTTPRequestHandler):
    def do_GET(self):
        self.server.asked.append(self.path)
        faults = self.server.faults.get(Path(self.path).name, [])
        fault = faults.pop(0) if faults else None
        if fault == "silent":
            self.server.closing.wait(5)
            return
        body = b"Too many requests" if fault == "text" else self.server.picture
        half = body[: len(body) // 2]
        self.send_response(429 if fault == "busy" else 200)
        # "short" promises more than it sends; "cut" is half a picture that says it is whole.
        self.send_header("Content-Length", str(len(half if fault == "cut" else body)))
        self.end_headers()
        self.wfile.write(half if fault in ("short", "cut") else body)

    def log_message(self, *args):
        pass


class FetchTest(unittest.TestCase):
    def setUp(self):
        self.root = Path(tempfile.mkdtemp())
        self.addCleanup(shutil.rmtree, self.root)
        self.folder = self.root / "pictures"
        self.marks = self.root / "marks.txt"
        self.marks.write_text(LIST)
        self.server = ThreadingHTTPServer(("127.0.0.1", 0), Sources)
        self.server.asked, self.server.faults, self.server.picture = [], {}, jpeg()
        self.server.closing = threading.Event()
        threading.Thread(target=self.server.serve_forever, daemon=True).start()
        self.addCleanup(self.server.server_close)
        self.addCleanup(self.server.shutdown)
        self.addCleanup(self.server.closing.set)
        address = f"http://127.0.0.1:{self.server.server_port}"
        for name, value in {"LAMBING_SHEEP_URL": address, "OPEN_IMAGES_URL": address, "TIMEOUT": 0.5, "WAITS": (0, 0)}.items():
            patcher = patch.object(fetch, name, value)
            patcher.start()
            self.addCleanup(patcher.stop)

    def run_command(self):
        with redirect_stdout(io.StringIO()) as out:
            fetch.main([str(self.folder), "--marks", str(self.marks)])
        with open(self.folder / "answers.csv", newline="") as file:
            self.rows = {row["picture"]: row for row in csv.DictReader(file)}
        return out.getvalue()

    def test_1_writes_the_folder_and_answer_file_the_test_reads(self):
        self.run_command()
        self.assertEqual(sorted(self.server.asked), [
            "/test/0_204_000.jpg", "/test/2_205_011.jpg", "/test/2_205_012.jpg", "/train/4_001_003.jpg", f"/validation/{FAR}.jpg",
        ])
        columns = ("kind", "clip", "order", "part", "lamb", "posture", "pawing")
        self.assertEqual({name: tuple(row[column] for column in columns) for name, row in self.rows.items()}, {
            "0_204_000.jpg": ("calm ewe", "0_204", "000", "judge", "no", "upright", "no"),
            "2_205_011.jpg": ("lamb", "2_205", "011", "judge", "yes", "upright", "yes"),
            "2_205_012.jpg": ("ewe pawing", "2_205", "012", "judge", "", "upright", "yes"),
            "0_204_000-blurred.jpg": ("blurred", "0_204", "", "judge", "no", "", ""),
            f"{FAR}.jpg": ("sheep far away", "", "", "judge", "no", "", ""),
            "4_001_003.jpg": ("ewe lying down or getting up", "4_001", "003", "tune", "no", "changing", "no"),
            "4_001_003-dark.jpg": ("dark", "4_001", "", "tune", "no", "", ""),
        })
        with redirect_stdout(io.StringIO()) as out:
            score([str(self.folder), str(self.folder / "answers.csv"), "always-right", "--part", "judge", "--runs", str(self.root / "runs")])
        self.assertTrue(out.getvalue().startswith("passed"))
        with Image.open(self.folder / "4_001_003.jpg") as bright, Image.open(self.folder / "4_001_003-dark.jpg") as dark:
            self.assertLess(dark.convert("L").getextrema()[1], bright.convert("L").getextrema()[1] / 4)

    def test_2_run_again_fetches_only_what_is_missing(self):
        self.run_command()
        self.server.asked.clear()
        self.run_command()
        self.assertEqual(self.server.asked, [])
        (self.folder / "2_205_011.jpg").unlink()
        self.run_command()
        self.assertEqual(self.server.asked, ["/test/2_205_011.jpg"])

    def test_3_one_changed_sign_corrects_a_picture_and_its_copy(self):
        self.run_command()
        self.marks.write_text(LIST.replace("0_204_000 ", "0_204_000+ "))
        self.run_command()
        self.assertEqual([self.rows[name]["lamb"] for name in ("0_204_000.jpg", "0_204_000-blurred.jpg")], ["yes", "yes"])
        self.assertEqual(self.rows["0_204_000.jpg"]["kind"], "lamb")

    def test_4_the_kind_follows_the_sign_for_open_images_too(self):
        for sign, kind, lamb in (("", "sheep far away", "no"), ("+", "lamb", "yes"), ("?", "sheep far away", "")):
            with self.subTest(sign):
                self.marks.write_text(LIST.replace(FAR, FAR + sign))
                self.run_command()
                self.assertEqual((self.rows[f"{FAR}.jpg"]["kind"], self.rows[f"{FAR}.jpg"]["lamb"]), (kind, lamb))

    def test_5_a_bad_download_is_tried_again(self):
        for fault in ("text", "busy", "short", "cut", "silent"):
            with self.subTest(fault):
                shutil.rmtree(self.folder, ignore_errors=True)
                self.server.asked.clear()
                self.server.faults = {"0_204_000.jpg": [fault]}
                self.run_command()
                self.assertEqual(self.server.asked.count("/test/0_204_000.jpg"), 2)
                self.assertEqual((self.folder / "0_204_000.jpg").read_bytes(), self.server.picture)

    def test_6_a_download_that_keeps_failing_is_named_and_not_saved(self):
        for fault in ("text", "busy", "short", "cut", "silent"):
            with self.subTest(fault):
                shutil.rmtree(self.folder, ignore_errors=True)
                self.server.faults = {"0_204_000.jpg": [fault] * 3}
                with self.assertRaises(SystemExit) as stopped:
                    self.run_command()
                self.assertRegex(str(stopped.exception), r"0_204_000\.jpg: \w")
                if fault == "text":
                    self.assertIn("0_204_000.jpg: the source answered with something that is no JPEG", str(stopped.exception))
                self.assertEqual([path.name for path in self.folder.iterdir() if "0_204_000" in path.name], [])
                self.assertFalse((self.folder / "answers.csv").exists())

    def test_7_an_error_without_a_message_is_named_by_its_type(self):
        with patch.object(fetch, "download", side_effect=TimeoutError()), self.assertRaises(SystemExit) as stopped:
            self.run_command()
        self.assertIn(".jpg: TimeoutError", str(stopped.exception))

    def test_8_a_wrong_list_stops_before_the_first_download(self):
        for text, why in (
            (LIST + "3_001\n", "'3_001' does not fit under [tune: dark]"),
            (LIST + "[judge: LambingSheep]\n0_204_000\n", "'0_204_000' is listed twice"),
            (LIST + "[tune: LambingSheep]\n0_204_001\n", "clip '0_204' is in both parts"),
            (LIST + "[tune: blurred]\n0_204_000\n", "'0_204_000' is listed twice"),
            (LIST + "[tune: blurred]\n2_205_011\n", "no original in the part 'tune'"),
            (LIST + "[test: dog]\n", "is not [part: kind]"),
            (LIST.replace("0_204_000\n[", "0_204_000+\n["), "'0_204_000+' is a copy: change the sign of its original"),
            (LIST + "[judge: Blurred]\n0_204_000\n", "'0_204_000' does not fit under [judge: Blurred]"),
        ):
            with self.subTest(why), self.assertRaises(SystemExit) as stopped:
                self.marks.write_text(text)
                self.run_command()
            self.assertIn(why, str(stopped.exception))
        self.assertEqual(self.server.asked, [])

    def test_9_the_real_list_holds_what_a_verdict_needs(self):
        rows = fetch.read_marks(fetch.MARKS)
        lambs = Counter((row["part"], row["lamb"]) for row in rows)
        self.assertGreaterEqual(lambs["judge", "no"], 300)
        self.assertGreaterEqual(lambs["judge", "yes"], 30)
        self.assertTrue(lambs["tune", "no"] and lambs["tune", "yes"])
        kinds = {(row["part"], row["kind"]) for row in rows if row["lamb"] == "no"}
        for kind in ("calm ewe", "person", "dog", "cat", "sack", "hay or straw", "sheep far away", "blurred", "dark", "no sheep"):
            self.assertLessEqual({("judge", kind), ("tune", kind)}, kinds)


if __name__ == "__main__":
    unittest.main()
