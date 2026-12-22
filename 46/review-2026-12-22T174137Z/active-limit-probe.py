"""Main's limit of 5 uploads at once, in active mode, and active connections that never open."""
import sys, time, ftplib, socket, unittest
sys.path.insert(0, sys.argv.pop(1))
from tests.test_receiver import ReceiverTest as Base, PICTURE, free_port
class P(Base):
    def test_active_limit(self):
        self.start(); ups=[]
        for _ in range(5):
            f=self.camera(); f.set_pasv(False); c=f.transfercmd("STOR a.jpg"); c.sendall(PICTURE); ups.append((f,c))
        s=self.camera(); s.set_pasv(False)
        self.assert_refused("450", s.storbinary, "STOR a.jpg", __import__("io").BytesIO(PICTURE))
        ups[0][1].close(); self.assertEqual(ups[0][0].voidresp()[:3],"226")
        time.sleep(.2); s.set_pasv(False); self.upload(s,"a.jpg",PICTURE)
        ups[1][0].close(); time.sleep(.2); self.upload(s,"b.jpg",PICTURE)
        for _,c in ups: c.close()
    def test_refused_port_then_stor(self):
        self.start(); logins=[self.camera() for _ in range(5)]
        for f in logins:
            p=free_port()
            try: print("PORT:", f.sendcmd(f"PORT 127,0,0,1,{p>>8},{p&255}"))
            except ftplib.Error as e: print("PORT:", e)
            try: print("STOR:", f.sendcmd("STOR a.jpg"))
            except ftplib.Error as e: print("STOR:", e)
        try: self.upload(self.camera(),"a.jpg",PICTURE); print("6th: 226")
        except ftplib.Error as e: print("6th:", e)
        self.process.kill()
if __name__=="__main__": unittest.main(argv=["x","P.test_active_limit","P.test_refused_port_then_stor"])
