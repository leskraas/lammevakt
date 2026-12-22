"""A camera whose PORT is refused (425) and that sends STOR anyway. Usage: refused-port.py <receiver folder> [login idle seconds]"""
import ftplib, io, sys, time, unittest
folder = sys.argv[1]; idle = sys.argv[2] if len(sys.argv) > 2 else None
sys.path.insert(0, folder)
from tests.test_receiver import ReceiverTest, PICTURE, free_port

class Probe(ReceiverTest):
    def test_probe(self):
        self.start(f"import receiver.ftp; receiver.ftp.FTPHandler.timeout = {idle}" if idle else "pass")
        def ask(ftp, line):
            try: return ftp.sendcmd(line)
            except ftplib.Error as error: return str(error)
        logins = [self.camera() for _ in range(5)]
        for ftp in logins:
            port = free_port()
            print("PORT to a closed port ->", ask(ftp, f"PORT 127,0,0,1,{port >> 8},{port & 255}"), "| STOR ->", ask(ftp, "STOR a.jpg"))
        def another():
            try: return self.camera().storbinary("STOR a.jpg", io.BytesIO(PICTURE))
            except ftplib.Error as error: return str(error)
        print("a new cam-1 login uploads ->", another())
        if idle:
            time.sleep(int(idle) + 2)
            print(f"the same, after the logins' idle limit (set to {idle} s) ->", another())
unittest.main(argv=["probe", "Probe.test_probe"])
