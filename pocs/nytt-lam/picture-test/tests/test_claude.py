"""Runs the command against a fake Claude: a server on this machine that answers
as the API does. The key is made up and nothing here can reach the real one."""

import base64
import contextlib
import csv
import io
import json
import os
import subprocess
import sys
import tempfile
import threading
import time
import unittest
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from unittest.mock import patch

from PIL import Image

from picture_test import claude, compare
from picture_test.__main__ import main

MADE_UP_KEY = "sk-ant-made-up-0123456789"
COLUMNS = ["picture", "kind", "clip", "order", "part", "lamb", "posture", "pawing"]
HAIKU, SONNET = "claude-haiku-5-5", "claude-sonnet-5-6"
YES = {"posture": "upright", "pawing": "no", "lamb": "yes"}
NO = {**YES, "lamb": "no"}


def message(given, stop_reason="end_turn", tokens=(1000, 200)):
    text = given if isinstance(given, str) else json.dumps(given)
    return 200, {
        "id": "msg_1", "type": "message", "role": "assistant", "model": HAIKU, "stop_reason": stop_reason, "stop_sequence": None,
        "content": [{"type": "thinking", "thinking": "", "signature": "x"}, {"type": "text", "text": text}],
        "usage": {"input_tokens": tokens[0], "output_tokens": tokens[1]},
    }


def error(status, text="no", **more):
    return status, {"type": "error", "error": {"type": "some_error", "message": text, **more}}


class FakeClaude(BaseHTTPRequestHandler):
    def do_POST(self):
        body = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
        self.server.asked.append((dict(self.headers), body))
        answers = self.server.answers
        answer = answers[min(len(self.server.asked), len(answers)) - 1]
        if answer == "hang up":
            self.close_connection = True
            return
        if answer == "silence":
            time.sleep(0.6)
            answer = message(NO)
        status, reply = answer
        data = json.dumps(reply).encode()
        with contextlib.suppress(BrokenPipeError, ConnectionResetError):
            self.send_response(status)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(data)))
            self.end_headers()
            self.wfile.write(data)

    def log_message(self, *_):
        pass


class ClaudeTest(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.folder = Path(folder.name)
        (self.folder / "pictures").mkdir()
        self.fake = ThreadingHTTPServer(("127.0.0.1", 0), FakeClaude)
        self.fake.asked, self.fake.answers = [], [message(NO)]
        threading.Thread(target=self.fake.serve_forever, daemon=True).start()
        self.addCleanup(self.fake.server_close)
        self.addCleanup(self.fake.shutdown)
        # Nothing else from the environment, so that a real key there is never used.
        self.environment = {
            "PATH": os.environ["PATH"], "NO_PROXY": "127.0.0.1", claude.KEY: MADE_UP_KEY,
            "ANTHROPIC_BASE_URL": f"http://127.0.0.1:{self.fake.server_port}",
        }
        self.pictures(["yes", "no", "no"])

    def pictures(self, lambs, size=(280, 280), clips=""):
        rows = [[f"{i}.jpg", "calm ewe", clips[i:i + 1], i, "judge", lamb, "upright", "no"] for i, lamb in enumerate(lambs)]
        for row in rows:
            Image.new("RGB", size, (row[3] * 40, 0, 0)).save(self.folder / "pictures" / row[0])
        with open(self.folder / "answers.csv", "w", newline="") as file:
            csv.writer(file).writerows([COLUMNS, *rows])

    def arguments(self, model, *options):
        return [str(a) for a in (self.folder / "pictures", self.folder / "answers.csv", model, "--part", "judge", "--runs", self.folder / "runs", *options)]

    def run_command(self, model, *options, **environment):
        """What it printed, how it stopped (or None), and the report and saved answers (or None)."""
        out, stopped = io.StringIO(), None
        variables = {k: v for k, v in {**self.environment, **environment}.items() if v is not None}
        with patch.dict(os.environ, variables, clear=True), contextlib.redirect_stdout(out), contextlib.redirect_stderr(out):
            try:
                main(self.arguments(model, *options))
            except SystemExit as error:
                stopped = str(error)
        runs = sorted(self.folder.glob("runs/*"))
        self.run_folder = runs[-1] if runs else None
        self.report = (runs[-1] / "report.md").read_text() if runs else None
        self.saved = json.loads((runs[-1] / "answers.json").read_text()) if runs else None
        return out.getvalue(), stopped

    def test_1_a_dry_run_says_the_price_and_asks_nothing_without_a_key(self):
        self.pictures(["yes", "no"], size=(560, 281))  # 20 * 11 patches
        tokens_in = 2 * (220 + claude.QUESTION_TOKENS)
        for model, dollars_in, dollars_out in ((HAIKU, 0.1, 0.5), (SONNET, 2, 10)):
            with self.subTest(model):
                out, stopped = self.run_command(model, **{claude.KEY: None})
                self.assertIsNone(stopped)
                self.assertIn(f"dry run, nothing asked: 2 questions to {model}, about {tokens_in} tokens in and 1200 out", out)
                self.assertIn(f"about ${(tokens_in * dollars_in + 1200 * dollars_out) / 1e6:.4f}", out)
        self.assertEqual((self.fake.asked, self.report), ([], None))

    def test_2_a_real_run_asks_once_per_picture_and_reports_the_cost(self):
        self.fake.answers = [message(YES, tokens=(1000, 200)), message(NO, tokens=(1500, 400)), message(NO, tokens=(500, 300))]
        out, stopped = self.run_command(SONNET, "--real", "--effort", "medium")
        self.assertIsNone(stopped, out)
        self.assertEqual(len(self.fake.asked), 3)
        for _, body in self.fake.asked:
            self.assertEqual((body["model"], body["output_config"]["effort"]), (SONNET, "medium"))
            self.assertEqual([part["type"] for part in body["messages"][0]["content"]], ["image", "text"])
            self.assertEqual(body["output_config"]["format"]["schema"]["properties"]["lamb"]["enum"], ["yes", "no", "cannot tell"])
        for line in (
            f"# {SONNET} on the part `judge`: passed",
            "- Tokens: 3000 in, 900 out",
            "- The run: $0.0150, of a limit of $10",  # 3000 * $2 + 900 * $10 per million
            "- Per picture: $0.005000",
            "- Per season, one camera, 60480 questions: $302.40",
            "- No usable answer: 0 of 3 (0.0 %)",
        ):
            self.assertIn(line, self.report.splitlines())
        self.assertRegex(self.report, "version `[0-9a-f]{8}`, effort `medium`")
        self.assertEqual(self.saved["questions"][0], self.fake.asked[0][1]["messages"][0]["content"][1]["text"])

    def test_3_does_not_start_over_the_limit(self):
        _, stopped = self.run_command(SONNET, "--real", "--limit", "0.001")
        self.assertIn("nothing asked", stopped)
        self.assertIn("over the limit of $0.001", stopped)
        self.assertEqual((self.fake.asked, self.report), ([], None))
        with patch.dict(claude.PRICES, {SONNET: (10_000, 0)}):
            self.assertIn("over the limit of $10", self.run_command(SONNET, "--real")[1])

    def test_4_stops_when_the_limit_is_reached_and_gives_no_verdict(self):
        self.fake.answers = [message(YES, tokens=(0, 3000))]  # 3 cents each
        _, stopped = self.run_command(SONNET, "--real", "--limit", "0.06")
        self.assertEqual(len(self.fake.asked), 2)
        self.assertIn("not complete, 2 of 3 questions asked: the limit of $0.06 was reached", self.report)
        self.assertNotRegex(self.report + stopped, "passed|failed")
        self.assertEqual(len(self.saved["pictures"]), 2)

    def test_5_no_usable_answer_has_its_own_line_and_is_never_no_lamb(self):
        self.pictures(["yes", *["no"] * 7])
        self.fake.answers = [
            message("", "refusal"), message('{"posture": "upr', "max_tokens"), message("no lamb"), message({**NO, "lamb": "maybe"}),
            message(NO, "schema_enforcement_failed"), error(400), "silence", message(NO),
        ]
        with patch.object(claude, "SECONDS_TO_ANSWER", 0.3), patch.object(claude, "RETRIES", 0):
            self.run_command(HAIKU, "--real")
        for line in (
            "- No usable answer: 7 of 8 (87.5 %)", "  - refused: 1", "  - cut off: 1", "  - wrong form: 3", "  - error 400 some_error: 1", "  - no reply in time: 1",
            "- In all: 0 of 1 (0.0 %)", "| 0.jpg | calm ewe | lamb | yes | no answer |",
            "- Tokens: 6000 in, 1200 out",
        ):
            self.assertIn(line, self.report.splitlines())
        lamb = self.report.split("## Lamb")[1].split("##")[0]
        self.assertIn("| no | 1 of 7 (14.3 %) |", lamb)
        self.assertIn("for 1 try with no reply. It counted against the limit", self.report)

    def test_6_a_missing_or_refused_key_stops_at_once(self):
        for key in (None, "", "made up", "made\nup"):
            with self.subTest(key):
                _, stopped = self.run_command(HAIKU, "--real", **{claude.KEY: key})
                self.assertIn(f"nothing asked: {claude.KEY}", stopped)
                self.assertIn("Create a key", stopped)
        self.assertEqual((self.fake.asked, self.report), ([], None))
        self.fake.answers = [message(YES), error(401)]
        _, stopped = self.run_command(HAIKU, "--real")
        self.assertEqual(len(self.fake.asked), 2)
        self.assertIn("Claude refused the key (error 401). Create a key", stopped)
        self.assertEqual([picture["given"] for picture in self.saved["pictures"]], [YES])

    def test_7_the_key_is_sent_and_found_nowhere_else(self):
        environment = {**self.environment, "ANTHROPIC_LOG": "debug"}
        for answers in ([message(NO)], [message(YES), error(401, f"bad key {MADE_UP_KEY}")], [error(400, MADE_UP_KEY)]):
            with self.subTest(answers):
                self.fake.asked, self.fake.answers = [], answers
                command = [sys.executable, "-m", "picture_test", *self.arguments(HAIKU, "--real")]
                done = subprocess.run(command, env=environment, cwd=Path(claude.__file__).parent.parent, capture_output=True, text=True, timeout=60)
                self.assertIn(MADE_UP_KEY, str(self.fake.asked[0][0]))
                self.assertIn("DEBUG", done.stderr)
                written = [path.read_text() for path in self.folder.glob("runs/*/*")]
                self.assertTrue(written)
                for text in (done.stdout, done.stderr, *written):
                    self.assertNotIn(MADE_UP_KEY, text)

    def test_8_a_model_without_a_price_is_refused(self):
        out, _ = self.run_command("claude-opus-5-6", "--real")
        self.assertIn("has no price", out)
        self.assertEqual(self.fake.asked, [])

    def test_9_each_answer_is_saved_before_the_next_question(self):
        self.fake.answers = [message(YES), message(NO), message(NO)]
        with patch.object(claude.Claude, "ask", side_effect=[{"given": YES, "cost": 0.1}, KeyboardInterrupt]), self.assertRaises(KeyboardInterrupt):
            self.run_command(HAIKU, "--real")
        (saved,) = self.folder.glob("runs/*/answers.json")
        self.assertEqual([picture["given"] for picture in json.loads(saved.read_text())["pictures"]], [YES])

    def test_10_an_api_that_is_down_stops_the_run_without_a_result(self):
        self.pictures(["yes", "yes", *["no"] * 8])
        down = error(529)
        for name, answers, asked in (
            ("three in a row", [message(YES), message(YES), message(NO), down], 6),
            ("with answers between", [message(YES), message(YES), down, down, message(NO), down, down, message(NO)], 10),
        ):
            with self.subTest(name), patch.object(claude, "RETRIES", 0):
                self.fake.asked, self.fake.answers = [], answers
                out, stopped = self.run_command(HAIKU, "--real", "--questions-a-minute", "0.1")
                self.assertEqual(len(self.fake.asked), asked)
                if asked == 10:
                    self.assertIsNone(stopped)
                    self.assertIn("passed, 4 of 10 questions without a usable answer: ", out)
                    continue
                self.assertIn("not complete, 6 of 10 questions asked: 3 questions in a row failed, the last with error 529 some_error", self.report)
                self.assertNotRegex(self.report + stopped, "passed|failed:")
                self.assertEqual((self.saved["questions_in_all"], len(self.saved["pictures"])), (10, 6))
                self.assertIn("3 questions in a row", self.saved["stopped"])

    def test_11_a_used_up_spending_limit_stops_at_once(self):
        for answer in (
            error(400, "You have reached your specified workspace API usage limits. You will regain access on 2027-01-01."),
            error(429, details={"error_code": "enforced_spend_limit_reached"}),
        ):
            with self.subTest(answer[0]), patch.object(claude, "RETRIES", 0):
                self.fake.asked, self.fake.answers = [], [message(YES), answer]
                _, stopped = self.run_command(HAIKU, "--real")
                self.assertEqual(len(self.fake.asked), 2)
                self.assertIn("1 of 3 questions asked: a spending limit in the Claude Console is used up", stopped)

    def test_12_every_try_without_a_reply_counts_against_the_limit(self):
        self.fake.answers = ["silence", "hang up", message(YES)]
        with patch.object(claude, "SECONDS_TO_ANSWER", 0.3):
            _, stopped = self.run_command(SONNET, "--real", "--limit", "0.3")
        self.assertEqual(len(self.fake.asked), 3)
        # Two tries with room for 16,000 tokens out, at $10 per million, and what goes in.
        self.assertAlmostEqual(self.saved["pictures"][0]["may_have_cost"], 2 * (0.16 + 2e-6 * (100 + claude.QUESTION_TOKENS)))
        self.assertIn("for 2 tries with no reply. It counted against the limit", self.report)
        self.assertIn("1 of 3 questions asked: the limit of $0.3 was reached", stopped)

    def test_13_a_reply_that_is_not_from_claude_is_no_usable_answer(self):
        self.pictures(["yes", "no", "no", "no"])
        self.fake.answers = [message(YES), (200, "log in here"), (200, {}), message(NO)]
        _, stopped = self.run_command(HAIKU, "--real")
        self.assertIsNone(stopped)
        self.assertIn("  - not a message from Claude: 2", self.report.splitlines())

    def test_14_a_picture_claude_would_refuse_stops_the_dry_run(self):
        self.pictures(["yes"], size=(8001, 10))
        self.assertIn("nothing asked", self.run_command(HAIKU)[1])
        self.pictures(["yes"])
        with open(self.folder / "pictures" / "0.jpg", "ab") as file:
            file.write(b"x" * 7_600_000)
        self.assertIn("0.jpg is too large", self.run_command(HAIKU)[1])

    def test_15_the_turned_question_is_answered_as_asked_and_turned_back_here(self):
        said = {"posture": "upright", "pawing": "no", "without_lamb": "no"}
        self.fake.answers = [message(said), message({**said, "without_lamb": "yes"}), message(NO)]
        self.run_command(HAIKU, "--real", "--wording", "turned")
        body = self.fake.asked[0][1]
        self.assertIn("- without_lamb: is the picture without a lamb, newborn or older?", body["messages"][0]["content"][1]["text"])
        self.assertEqual(body["output_config"]["format"]["schema"]["required"], ["posture", "pawing", "without_lamb"])
        self.assertEqual([row["given"]["lamb"] for row in self.saved["pictures"]], ["yes", "no", "no answer"])
        turned = self.run_folder
        self.fake.asked, self.fake.answers = [], [message(NO)]
        self.run_command(HAIKU, "--real")
        with contextlib.redirect_stdout(io.StringIO()) as out:
            compare.main([str(turned), str(self.run_folder)])
        for line in ("| In all | 1 of 2 (50.0 %) | 0 of 2 (0.0 %) |", "Not counted, no usable answer in one of the runs: 1.", "| 0.jpg | yes | yes | no |"):
            self.assertIn(line, out.getvalue().splitlines())

    def test_16_pictures_in_a_row_are_numbered_and_priced(self):
        self.pictures(["no"] * 3, clips="111")
        tokens_in = 4 * 100 + 2 * claude.QUESTION_TOKENS  # the first alone, then all three
        out, _ = self.run_command(SONNET, "--in-a-row", "--wording", "turned", **{claude.KEY: None})
        self.assertIn(f"dry run, nothing asked: 2 questions to {SONNET}, about {tokens_in} tokens in and 1200 out", out)
        self.assertIn(f"about ${(tokens_in * 2 + 1200 * 10) / 1e6:.4f}", out)
        self.assertEqual(self.fake.asked, [])
        self.fake.answers = [message(NO, tokens=(500, 0)), message(NO, tokens=(1000, 0))]
        self.run_command(SONNET, "--real", "--in-a-row")
        one, several = (body["messages"][0]["content"] for _, body in self.fake.asked)
        self.assertEqual([part["type"] for part in one], ["image", "text"])
        self.assertEqual([part.get("text") for part in several[:-1]], ["Picture 1:", None, "Picture 2:", None, "Picture 3:", None])
        sent = [base64.b64decode(part["source"]["data"]) for part in several if part["type"] == "image"]
        self.assertEqual(sent, [(self.folder / "pictures" / f"{i}.jpg").read_bytes() for i in range(3)])
        self.assertIn("numbered in that order", several[-1]["text"])
        self.assertIn("- The run: $0.0030, of a limit of $10", self.report)
        self.assertIn("- Per season, one camera, 60480 questions: $120.96", self.report)  # only the questions with several

        first = self.run_folder
        self.run_command(HAIKU, "--real", "--in-a-row", "--wording", "turned")
        self.assertIn("| $120.96 |", "\n".join(self.compared(first, self.run_folder)))

    def compared(self, *runs):
        with contextlib.redirect_stdout(io.StringIO()) as out:
            compare.main([str(run) for run in runs])
        return out.getvalue().splitlines()

    def test_17_a_run_that_was_cut_off_is_compared_as_not_complete(self):
        self.run_command(HAIKU, "--real")
        whole = self.run_folder
        said = {"given": NO, "cost": 0.1}
        with patch.object(claude.Claude, "ask", side_effect=[said, said, KeyboardInterrupt]), self.assertRaises(KeyboardInterrupt):
            self.run_command(HAIKU, "--real", "--wording", "turned")
        (cut_off,) = set(self.folder.glob("runs/*")) - {whole}
        lines = self.compared(whole, cut_off)
        self.assertTrue(lines[4].endswith("| failed |"), lines[4])
        self.assertTrue(lines[5].endswith("| $6048.00 | not judged |"), lines[5])
        self.assertTrue(lines[8].startswith(f"- Run 2: {cut_off}, ") and lines[8].endswith(", not complete, 2 of 3 questions asked"), lines[8])
        for line in ("Asked about in only one of the runs: 1.", "| In all | 0 of 2 (0.0 %) | 0 of 2 (0.0 %) |"):
            self.assertIn(line, lines)

    def test_18_counts_no_flips_when_more_than_the_wording_differs(self):
        self.pictures(["no"] * 3, clips="111")
        self.run_command(HAIKU, "--real")
        first = self.run_folder
        def compared(*options):
            self.run_command(HAIKU, "--real", "--wording", "turned", *options)
            return "\n".join(self.compared(first, self.run_folder))
        self.assertIn("flipped with the wording", compared())
        self.assertNotIn("flipped with the wording", compared("--in-a-row"))
        high = compared("--effort", "high")
        self.assertNotIn("flipped with the wording", high)
        self.assertIn("No flips counted: no two of these runs differ only in wording.", high)
        self.assertIn(", effort `high`, question version `", high)
        with patch("picture_test.__main__.VERSION", "00000000"):
            self.assertNotIn("flipped with the wording", compared())
        self.pictures(["no"] * 3, clips="111", size=(140, 140))  # other pictures under the same names
        with self.assertRaises(SystemExit) as stopped:
            compared()
        self.assertIn(f"nothing compared: {self.run_folder} can't be compared with {first}, it has another set of pictures: ", str(stopped.exception))

    def test_21_the_table_has_the_numbers_of_a_report_with_unusable_answers(self):
        self.pictures(["yes", "no", "no"])
        self.fake.answers = [message(YES), message("", "refusal"), message({**YES, "pawing": "yes"})]
        self.run_command(HAIKU, "--real")
        first = self.run_folder
        for line in ("- Claimed where there was none: 1 of 2 (50.0 %)", "- Right in all: 2 of 3 (66.7 %)"):
            self.assertIn(line, self.report.splitlines())
        self.fake.answers = [message("", "refusal")]
        self.run_command(SONNET, "--real")
        first_row, second_row = self.compared(first, self.run_folder)[4:6]
        self.assertIn("| 1 of 1 (100.0 %) | about 480 (1 of 1) | 2 of 3 (66.7 %) | none | 1 of 2 (50.0 %) |", first_row)
        self.assertIn("| 0 of 1 (0.0 %) | no answer about a picture without a lamb | 0 of 3 (0.0 %) | none | none |", second_row)

    def test_19_pictures_in_a_row_with_the_question_turned(self):
        self.pictures(["yes", "no"], clips="11")
        said = {"posture": "upright", "pawing": "no", "without_lamb": "no"}
        self.fake.answers = [message({**said, "without_lamb": "yes"}), message(said)]
        self.run_command(HAIKU, "--real", "--in-a-row", "--wording", "turned")
        several = self.fake.asked[1][1]["messages"][0]["content"][-1]["text"]
        self.assertIn("- without_lamb: are all the pictures without a lamb, newborn or older?", several)
        self.assertEqual([row["given"]["lamb"] for row in self.saved["pictures"]], ["no", "yes"])
        self.assertEqual(self.saved["questions"][1], several)

    def test_20_a_clip_without_both_answers_is_in_neither_row_about_pawing(self):
        self.pictures(["no"] * 4, clips="1122")
        self.fake.answers = [message("", "refusal"), message({**NO, "pawing": "yes"}), message(NO)]
        self.run_command(HAIKU, "--real", "--in-a-row")
        for line in (
            "The same 1 clips each time. Clips without a usable answer to both questions, left out: 1.",
            "| The clip's first picture | none | 0 of 1 (0.0 %) |", "| Several in a row | none | 0 of 1 (0.0 %) |",
        ):
            self.assertIn(line, self.report.splitlines())


if __name__ == "__main__":
    unittest.main()
