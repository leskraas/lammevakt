"""QA drive of the running receiver over real FTP/HTTP (never imports it)."""
import ftplib, io, json, os, socket, struct, subprocess, sys, time, urllib.request
from pathlib import Path
Q = Path(os.environ["QA_DIR"]); PORT=int(os.environ["PORT"]); FP=int(os.environ["FTP_PORT"]); KEY=os.environ["KEY"]
PW="qa-password"; E=Path(sys.argv[2])
pics=Q/"data/pictures"
def jpeg(n): return b"\xff\xd8\xff\xda\x00\x02"+b"\0"*n+b"\xff\xd9"
def newest(c="cam-1"):
    r=urllib.request.Request(f"http://127.0.0.1:{PORT}/cameras/{c}/newest",headers={"Authorization":f"Bearer {KEY}"})
    return json.load(urllib.request.urlopen(r))["picture"]
def disk(): return sorted(str(f.relative_to(pics)) for f in pics.rglob("*") if f.is_file())
def everything(): return sorted(str(f.relative_to(Q)) for f in Q.rglob("*") if f.is_file())
def loglines(): return Q.joinpath("log").read_text().splitlines()
def cam(n="cam-1"):
    f=ftplib.FTP(); f.connect("127.0.0.1",FP,timeout=int(os.environ.get("T","200"))); f.login(n,PW); return f
def stor(f,path,data):
    try: return f.storbinary(f"STOR {path}",io.BytesIO(data))
    except ftplib.Error as e: return str(e)
mark=[0]
def report(label,answer):
    time.sleep(0.3)
    new=loglines()[mark[0]:]; mark[0]=len(loglines())
    n=newest()
    print(f"- {label}\n    answer: {answer}\n    newest cam-1: {n and n['id'][:8]}  files on disk: {len(disk())}\n    new log: {[l.split(' ',2)[2] for l in new]}")
mark[0]=len(loglines())
which=sys.argv[1]
if which=="1":
    report("whole picture (baseline)", stor(cam(),"a.jpg",jpeg(1000)))
    before=newest(); files=everything()
    half=jpeg(400000)[:200000]
    for how in ("closed","reset","ABOR","quiet","login lost"):
        f=cam(); t0=time.time(); s=f.transfercmd("STOR a.jpg"); s.sendall(half); time.sleep(0.3)
        ans=""
        try:
            if how=="ABOR": f.putcmd("ABOR"); ans=f.getresp()
            elif how=="login lost": f.sock.shutdown(socket.SHUT_RDWR); f.close(); ans="(control connection gone)"; time.sleep(0.5); s.close()
            elif how=="quiet": ans=f.getresp()
            else:
                if how=="reset": s.setsockopt(socket.SOL_SOCKET,socket.SO_LINGER,struct.pack("ii",1,0))
                s.close(); ans=f.voidresp()
        except (ftplib.Error,EOFError,OSError) as e: ans=str(e)
        report(f"half upload, {how} (after {time.time()-t0:.0f}s)",ans)
        assert newest()==before, how
        assert [x for x in everything() if x not in ("log","data/pictures.db")]==[x for x in files if x not in ("log","data/pictures.db")], everything()
    print("newest unchanged and no new file anywhere under the QA folder after all five:", newest()==before)
    print("files:",everything())
elif which=="2":
    report("whole picture (baseline)", stor(cam(),"a.jpg",jpeg(1000)))
    before=newest()
    (pics/"cam-1").rename(pics/"cam-1-away")
    a=stor(cam(),"a.jpg",jpeg(2000)); (pics/"cam-1-away").rename(pics/"cam-1")
    report("picture folder gone",a); assert a.startswith("452") and newest()==before
    import sqlite3
    db=sqlite3.connect(Q/"data/pictures.db"); db.execute("BEGIN EXCLUSIVE")
    a=stor(cam(),"a.jpg",jpeg(2000)); db.rollback(); db.close()
    report("index locked (database error)",a); assert a.startswith("452") and newest()==before
    pid=int(os.environ["RPID"])
    subprocess.run(["prlimit",f"--pid={pid}","--fsize=50000:unlimited"],check=True)
    a=stor(cam(),"a.jpg",jpeg(200000))
    report("write fails part way (file size limit 50 kB, as a full disk)",a); assert a.startswith("452") and newest()==before
    subprocess.run(["prlimit",f"--pid={pid}","--fsize=unlimited:unlimited"],check=True)
    report("after the faults are lifted",stor(cam(),"a.jpg",jpeg(3000)))
elif which=="3":
    report("whole picture (baseline)", stor(cam(),"a.jpg",jpeg(1000)))
    before=newest()
    for p in ("../a.jpg","/../a.jpg","../cam-2/a.jpg","snap/../../a.jpg","/snap/../../../a.jpg","../../../../../../tmp/qa38-escape.jpg","//../a.jpg"):
        a=stor(cam(),p,jpeg(1000)); report(f"STOR {p}",a); assert a.startswith("550") and newest()==before,p
    print("escape file exists:",os.path.exists("/tmp/qa38-escape.jpg"))
    f=cam(); f.cwd("..") ; report("CWD .. at top then STOR ../x", stor(f,"../x.jpg",jpeg(10)))
    f=cam(); f.cwd("snap"); report("inside /snap: STOR ../a.jpg (stored per M2)", stor(f,"../a.jpg",jpeg(10)))
    report("cam-1: STOR /cam-2/a.jpg (stored under cam-1 per M2)", stor(cam(),"/cam-2/a.jpg",jpeg(10)))
    print("cam-2 newest:",newest("cam-2")); print("disk:",[d[:14] for d in disk()])
elif which=="4":
    f=cam()
    report("5,000,000 bytes", stor(f,"a.jpg",jpeg(5_000_000-8)))
    report("5,000,001 bytes", stor(f,"a.jpg",jpeg(5_000_001-8)))
    report("next upload, same login", stor(f,"a.jpg",jpeg(100)))
    s=f.transfercmd("STOR a.jpg"); sent=0; t0=time.time(); s.settimeout(20)
    try:
        s.sendall(jpeg(6_000_000)[:5_100_000]); sent=5_100_000
    except OSError as e: print("  send stopped:",e)
    f.sock.settimeout(10)
    try: a=f.voidresp()
    except ftplib.Error as e: a=str(e)
    s.close(); report(f"over 5 MB with the upload kept open, answered in {time.time()-t0:.1f}s",a); assert a.startswith("552")
    report("next upload, same login", stor(f,"a.jpg",jpeg(100)))
    before=newest()
    for label,d in (("text",b"test\n"),("PNG named .jpg",b"\x89PNG\r\n"+b"x"*100),("empty",b""),("truncated JPEG",jpeg(1000)[:-1]),
                    ("cut after preview",b"\xff\xd8\xff\xe1\x00\x08\xff\xd8\xff\xd9ab\xff\xda\x00\x02zz"),("end before image data",b"\xff\xd8\xff\xd9")):
        a=stor(f,"a.jpg",d); report(label,a); assert a.startswith("226") and newest()==before,label
    report("JPEG with bytes after the end, named .txt (stored per M6)", stor(f,"a.txt",jpeg(10)+b"extra"))
    print("waiting 61 s for the rate window of the above to empty"); time.sleep(61); mark[0]=len(loglines())
    n0=len(disk()); ans=[]
    t0=time.time()
    for i in range(1,62):
        d=b"junk" if i==1 else jpeg(100)
        ans.append(stor(f,"a.jpg",d)[:3])
    print(f"- 61 uploads in {time.time()-t0:.1f}s: first 60 -> {sorted(set(ans[:60]))} (#1 is junk), 61st -> {ans[60]}; stored {len(disk())-n0}")
    report("61st","see above")
    f.voidcmd("PASV"); 
    try: r=f.sendcmd("STOR a.jpg")
    except ftplib.Error as e: r=str(e)
    report("STOR over the rate: answered before any data",r)
    report("cam-2 meanwhile", stor(cam("cam-2"),"a.jpg",jpeg(10)))
    for i in range(30): stor(f,"a.jpg",jpeg(10))
    print("waiting 61 s"); time.sleep(61); mark[0]=len(loglines())
    report("after 60 s (30 refused ones did not lock it out)", stor(f,"a.jpg",jpeg(10)))
if which=="5":
    report("whole picture (baseline)", stor(cam(),"a.jpg",jpeg(1000)))
    f=cam(); f.encoding="latin-1"; report("file name with a non-UTF-8 byte", stor(f,"bl\xe5.jpg",jpeg(10)))
    f=cam()
    try: r=f.sendcmd("STOR a.jpg")
    except ftplib.Error as e: r=str(e)
    report("STOR with no PASV/PORT, then close",r); f.close(); report("(after close)","-")
    f=cam(); f.set_pasv(False); report("active mode upload", stor(f,"a.jpg",jpeg(10)))
    f=cam(); report("STOR ..", stor(f,"..",jpeg(10)))
    f=cam(); s=f.transfercmd("STOR a.jpg"); s.sendall(jpeg(10)[:5])
    try: f.sendcmd("PASV"); r=f.transfercmd("STOR b.jpg")
    except ftplib.Error as e: r=str(e)
    report("second STOR in a login while the first is under way",r); s.close(); time.sleep(.3); report("(first closed)","-")
    if os.environ.get("TMPFS"): pass
if which=="6":
    report("whole picture (baseline)", stor(cam(),"a.jpg",jpeg(1000)))
    before=newest()
    subprocess.run(["sh","-c",f"cat /dev/zero > {Q}/data/filler 2>/dev/null"])
    st=os.statvfs(Q/"data"); print("free bytes on the data disk:",st.f_bavail*st.f_frsize)
    a=stor(cam(),"a.jpg",jpeg(100_000)); report("upload with the disk full (real ENOSPC, tmpfs)",a); assert a.startswith("452") and newest()==before
    a=stor(cam(),"a.jpg",jpeg(10)); report("small upload, disk still full",a); assert a.startswith("452")
    (Q/"data/filler").unlink()
    report("after space is freed", stor(cam(),"a.jpg",jpeg(10)))
if which=="7":
    def c():
        f=cam(); f.sock.settimeout(10); return f
    def step(label,fn):
        t0=time.time()
        try: r=fn()
        except Exception as e: r=type(e).__name__+": "+str(e)
        report(f"{label} ({time.time()-t0:.1f}s)",r)
    step("baseline",lambda: stor(c(),"a.jpg",jpeg(10)))
    f=c(); f.set_pasv(False)
    step("active mode upload #1",lambda: stor(f,"a.jpg",jpeg(10)))
    step("active mode upload #2 same login",lambda: stor(f,"a.jpg",jpeg(10)))
    g=None
    def new():
        global g; g=c(); return g.sendcmd("NOOP")
    step("new login after active mode: NOOP",new)
    step("then TYPE I",lambda: g.voidcmd("TYPE I"))
    step("STOR ..",lambda: stor(c(),"..",jpeg(10)))
    step("STOR .",lambda: stor(c(),".",jpeg(10)))
    step("STOR /",lambda: stor(c(),"/",jpeg(10)))
    def second():
        f=c(); s=f.transfercmd("STOR a.jpg"); s.sendall(jpeg(10)[:5])
        try: f.sendcmd("PASV"); r=f.sendcmd("STOR b.jpg")
        except ftplib.Error as e: r=str(e)
        report("second STOR while first under way",r); s.sendall(jpeg(10)[5:]); s.close(); return f.voidresp()
    step("first upload then completes",second)
    step("new login afterwards",lambda: stor(c(),"a.jpg",jpeg(10)))
if which=="8":
    def probe(label):
        t=time.time()
        try:
            g=ftplib.FTP(); g.connect("127.0.0.1",FP,timeout=5); g.login("cam-2",PW); g.voidcmd("TYPE I"); g.close(); r="ok"
        except Exception as e: r=type(e).__name__+" "+str(e)
        cpu=open(f"/proc/{os.environ['RPID']}/stat").read().split()
        print(f"{label}: server answers a new login: {r} ({time.time()-t:.1f}s) cpu ticks {int(cpu[13])+int(cpu[14])} state {cpu[2]}")
    steps=sys.argv[3].split(",") if len(sys.argv)>3 else os.environ["STEPS"].split(",")
    keep=[]
    for s in steps:
        if s=="latin":
            f=cam(); f.encoding="latin-1"; stor(f,"bl\xe5.jpg",jpeg(10)); keep.append(f)
        if s=="nopasv":
            f=cam(); f.sendcmd("STOR a.jpg"); f.close()
        if s=="active":
            f=cam(); f.set_pasv(False); stor(f,"a.jpg",jpeg(10)); keep.append(f)
        if s=="drop_active": keep.clear()
        time.sleep(.3); probe(s)
    for i in range(3): time.sleep(1); probe("later")
if which=="9":
    order=os.environ["STEPS"].split(",")
    f=None
    for s in order:
        if s=="base": f=cam(); stor(f,"a.jpg",jpeg(10))
        if s=="latin": f=cam(); f.encoding="latin-1"; stor(f,"bl\xe5.jpg",jpeg(10))
        if s=="nopasv": f=cam(); f.sendcmd("STOR a.jpg"); f.close()
        if s=="active": f=cam(); f.set_pasv(False); stor(f,"a.jpg",jpeg(10))
    t=time.time()
    try:
        g=cam(); print("login ok"); f=g; print("old connection dropped"); time.sleep(0.5); print(g.voidcmd("TYPE I")); print(stor(g,"..",jpeg(10)))
    except Exception as e: print("HANG/ERR",type(e).__name__,e,f"{time.time()-t:.1f}s")
    try: h=cam("cam-2"); print("cam-2 after:", h.voidcmd("TYPE I"))
    except Exception as e: print("cam-2 after: ERR",e)
if which=="10":
    import signal, random
    sys.path.insert(0,str(Path(__file__).parent/"pil"))
    from PIL import Image
    from concurrent.futures import ThreadPoolExecutor
    random.seed(1)
    im=Image.frombytes("RGB",(640,480),random.randbytes(640*480*3))
    for label,kw in (("baseline",{}),("progressive",{"progressive":True})):
        b=io.BytesIO(); im.save(b,"JPEG",quality=85,**kw); d=b.getvalue(); n=len(disk())
        for i in range(1,10): a=stor(cam(),"a.jpg",d[:len(d)*i//10]); assert a.startswith("226")
        cut=len(disk())-n; a=stor(cam(),"a.jpg",d)
        report(f"real {label} JPEG ({len(d)} bytes): cut at 10..90 % stored {cut} of 9; whole stored {len(disk())-n-cut}",a)
    f=cam(); s=f.transfercmd("STOR a.jpg"); s.sendall(jpeg(100)[:50])
    try: r=f.sendcmd("STOR b.jpg")
    except ftplib.Error as e: r=str(e)
    report("second STOR, same login, no new PASV, first still under way",r)
    s.sendall(jpeg(100)[50:]); s.close(); report("first upload then finishes",f.voidresp())
    time.sleep(61); mark[0]=len(loglines()); n=len(disk())
    def one(_):
        f=cam(); a=stor(f,"a.jpg",jpeg(10))[:3]; f.close(); return a
    with ThreadPoolExecutor(20) as ex: ans=list(ex.map(one,range(65)))
    print(f"- 65 uploads at once: 226 x{ans.count('226')}, 450 x{ans.count('450')}, stored {len(disk())-n}")
    time.sleep(.5); print("  new log lines:",len(loglines())-mark[0]); mark[0]=len(loglines())
    f=cam("cam-2"); s=f.transfercmd("STOR a.jpg"); s.sendall(jpeg(100)[:50]); time.sleep(.3)
    n=len(disk()); os.kill(int(os.environ["RPID"]),signal.SIGTERM); time.sleep(1)
    print(f"- receiver stopped (SIGTERM) during an upload: files added {len(disk())-n}, new log: {loglines()[mark[0]:]}")
