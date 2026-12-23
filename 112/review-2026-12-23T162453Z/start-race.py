"""start() then an FTP connect at once, with the FTP port held back by 0.3 s, and undelayed. Reads the test file given."""
import ftplib, importlib.util, sys
sys.path.insert(0, ".")
spec = importlib.util.spec_from_file_location("t", sys.argv[1]); t = importlib.util.module_from_spec(spec); spec.loader.exec_module(t)
from pathlib import Path
t.ROOT = Path(".").resolve()
SLOW = ("import time, receiver.ftp as f; old = f.ftp_server\n"
        "def late(*a): time.sleep(0.3); return old(*a)\nf.ftp_server = late")
for name, before, n in (("FTP 0.3 s late", SLOW, 20), ("as it is", "pass", 60)):
    ftp_refused = http_bad = extra_log = 0
    for _ in range(n):
        c = t.ReceiverTest("test_1_a_camera_that_has_sent_nothing_has_no_picture_yet"); c.setUp()
        try:
            c.start(before)
            try: c.camera()
            except ConnectionRefusedError: ftp_refused += 1
            try: http_bad += c.ask("/cameras/cam-1/newest")[0] != 200
            except OSError: http_bad += 1
            extra_log += len(c.log().splitlines()) != 1
        finally: c.doCleanups()
    print(f"{name}: {n} starts, FTP refused {ftp_refused}, HTTP failed {http_bad}, log not exactly one line {extra_log}")
