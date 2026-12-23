# Holds the receiver for 1 s between opening the HTTP and the FTP port, then logs in as the tests do.
import importlib, sys, unittest
from pathlib import Path
here, receiver = Path(__file__).parent, Path(sys.argv[1]).resolve()
sys.path[:0] = [str(receiver), str(here)]
DELAY = ("import time, receiver.ftp as f\n"
         "opened = f.ftp_server\n"
         "f.ftp_server = lambda *a: (time.sleep(1), opened(*a))[1]")
failed = 0
for name in ("test_main", "test_pr"):
    module = importlib.import_module(name)
    module.ROOT = receiver
    class Early(module.ReceiverTest):
        def test_log_in_at_once(self):
            self.start(before=DELAY)
            self.camera()
    result = unittest.TextTestRunner(stream=sys.stdout, verbosity=2).run(
        unittest.defaultTestLoader.loadTestsFromName("test_log_in_at_once", Early))
    print(name, "passed" if result.wasSuccessful() else "FAILED", flush=True)
