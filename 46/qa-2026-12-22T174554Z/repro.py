"""One camera: upload (active or passive), log in again, end the old session, use the new one."""
import ftplib, io, os, sys, time
def cam():
    f=ftplib.FTP(); f.connect("127.0.0.1",int(os.environ["FTP_PORT"]),timeout=8); f.login("cam-1","qa-password"); return f
for passive in (True, False):
    for ending in ("close","quit"):
        old=cam(); old.set_pasv(passive)
        a=old.storbinary("STOR a.jpg",io.BytesIO(b"\xff\xd8\xff\xda\x00\x02\xff\xd9"))
        new=cam(); getattr(old,ending)(); time.sleep(.5)
        try: r=new.voidcmd("TYPE I")
        except Exception as e: r=f"NO ANSWER in 8 s ({type(e).__name__})"
        print(f"{'passive' if passive else 'active '} upload ({a[:3]}), old session ends by {ending}: new login's next command -> {r}")
