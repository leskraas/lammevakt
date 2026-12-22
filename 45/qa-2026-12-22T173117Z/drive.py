"""Drives a launched receiver over real FTP and HTTP. Phases: memory, cap, lost."""
import ftplib, io, json, os, socket, sys, time, urllib.request

FTP_PORT, PORT, KEY, PW = int(os.environ["FTP_PORT"]), os.environ["PORT"], os.environ["KEY"], os.environ["CAMPW"]
PID = os.environ["RPID"]
def jpeg(n): return b"\xff\xd8\xff\xda\x00\x02" + bytes(n) + b"\xff\xd9"
BIG = jpeg(4_900_000)

def rss():
    for line in open(f"/proc/{PID}/status"):
        if line.startswith("VmRSS"): return round(int(line.split()[1]) / 1024, 1)

def login(user="cam-1"):
    f = ftplib.FTP(); f.connect("127.0.0.1", FTP_PORT, timeout=200); f.login(user, PW); f.voidcmd("TYPE I"); return f

def ask(path):
    r = urllib.request.Request(f"http://127.0.0.1:{PORT}{path}", headers={"Authorization": f"Bearer {KEY}"})
    return urllib.request.urlopen(r).read()

def newest(cam): return json.loads(ask(f"/cameras/{cam}/newest"))["picture"]

def put(user, data=BIG):
    f = login(user)
    try: return f.storbinary("STOR a.jpg", io.BytesIO(data))
    except ftplib.all_errors as e: return str(e)
    finally: f.close()

def hold(data):
    """Log in, open an upload, send data, do not close it."""
    f = login()
    try: c = f.transfercmd("STOR a.jpg")
    except ftplib.all_errors as e: f.close(); return str(e)
    c.sendall(data); return f, c

def phase_memory():
    print(f"RSS idle: {rss()} MB")
    for round_ in (1, 2, 3):
        held, refused = [], []
        for _ in range(50):
            r = hold(BIG)
            (refused if isinstance(r, str) else held).append(r)
        time.sleep(1)
        print(f"round {round_}: 50 logins as cam-1, each STOR 4.9 MB not closed: taken {len(held)}, refused {len(refused)}"
              f" {sorted(set(refused))}; RSS {rss()} MB; other camera: {put('cam-2')}")
        for f, c in held: c.close(); print("  closed one:", f.voidresp()); f.close()
        time.sleep(1)
        print(f"  all closed: RSS {rss()} MB; cam-1 again: {put('cam-1')}")

def phase_cap():
    held = []
    for i in range(5):
        f, c = hold(BIG[:2_000_000]); held.append((f, c))
    print("5 uploads under way, half sent")
    for i in (6, 7): print(f"upload {i}: {hold(b'x')}")
    print("cam-2 meanwhile:", put("cam-2"))
    before = newest("cam-1")
    for i, (f, c) in enumerate(held, 1):
        c.sendall(BIG[2_000_000:]); c.close(); answer = f.voidresp()
        p = newest("cam-1")
        same = ask(f"/cameras/cam-1/pictures/{p['id']}") == BIG
        print(f"upload {i} finished: {answer} | newest changed: {p != before}, bytes equal the sent: {same}"); before = p; f.close()
    print("after they finish, a new upload:", put("cam-1"))

def phase_lost():
    """What a lost line leaves: uploads that stay open and silent. And a data connection that never opens."""
    held = [hold(BIG[:100_000]) for _ in range(3)]
    for _ in range(2):
        f = login(); f.sendcmd("PASV"); print("PASV, never connect:", f.sendcmd("STOR a.jpg")); held.append((f, None))
    t = time.monotonic()
    def tried(label): print(f"t+{time.monotonic()-t:5.1f}s {label}: cam-1 one more upload: {put('cam-1', jpeg(1000))}")
    tried("5 open")
    time.sleep(36); tried("after 30 s data-connection wait")
    taken = [hold(b"\xff\xd8") for _ in range(3)]
    print("   places freed by the two never-opened:", [r if isinstance(r, str) else "taken" for r in taken])
    for r in taken:
        if not isinstance(r, str): r[1].close(); r[0].voidresp(); r[0].close()
    for f, c in held[:3]:
        try: print("   quiet upload answer:", f.voidresp(), f"at t+{time.monotonic()-t:.0f}s")
        except ftplib.all_errors as e: print("   quiet upload answer:", e, f"at t+{time.monotonic()-t:.0f}s")
    got = [hold(b"\xff\xd8") for _ in range(6)]
    print(f"t+{time.monotonic()-t:.0f}s 6 new uploads:", [r if isinstance(r, str) else "taken" for r in got])

for name in sys.argv[1:]: globals()["phase_" + name]()
