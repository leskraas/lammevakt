"""Active mode with overlapping logins, and the neighbouring paths. FTP_PORT and HTTP_PORT from the env."""
import ftplib, io, json, os, socket, sys, time, urllib.request
P = int(os.environ["FTP_PORT"]); H = int(os.environ["HTTP_PORT"])
JPG = b"\xff\xd8\xff\xda\x00\x02\xff\xd9"
def cam(name="cam-1", passive=False):
    f = ftplib.FTP(); f.connect("127.0.0.1", P, timeout=8); f.login(name, "qa-password"); f.set_pasv(passive); return f
def up(f, data=JPG):
    try: return f.storbinary("STOR a.jpg", io.BytesIO(data))[:3]
    except ftplib.all_errors as e: return f"{type(e).__name__}: {str(e)[:60]}"
def cmd(f):
    try: return f.voidcmd("TYPE I")[:3]
    except ftplib.all_errors as e: return type(e).__name__
def newest(name):
    r = urllib.request.Request(f"http://127.0.0.1:{H}/cameras/{name}/newest", headers={"Authorization": "Bearer <redacted>"})
    return json.load(urllib.request.urlopen(r, timeout=5))["picture"]
def end(f, how):
    if how == "upload again": up(f)
    else: getattr(f, how)()
    time.sleep(0.3)
def case(label, *results): print(f"{label:58s}", *results, flush=True)

# criteria: old ends by close / quit, same and other account; PORT and EPRT
for verb in ("PORT", "EPRT"):
    for how in ("close", "quit", "upload again"):
        for name in ("cam-1", "cam-2"):
            old = cam()
            if verb == "EPRT":  # ftplib sends PORT on IPv4, so send EPRT by hand
                def makeport(f=old):
                    s = socket.create_server(("127.0.0.1", 0)); s.settimeout(8)
                    f.voidcmd(f"EPRT |1|127.0.0.1|{s.getsockname()[1]}|"); return s
                old.makeport = makeport
            a = up(old); new = cam(name); end(old, how)
            before = newest(name); t = cmd(new); u = up(new); after = newest(name)
            case(f"{verb} old={how:12s} new={name}", f"old-upload={a} next-command={t} new-upload={u} stored={after != before}")
            new.close()

# neighbours: paths where the connector is not handed over, or the upload is refused
def overlap(label, first):
    for how in ("close", "quit"):
        old = cam(); r = first(old); new = cam()
        try: getattr(old, how)()
        except ftplib.all_errors: old.close()
        time.sleep(0.3)
        case(f"{label}, old={how}", f"old={r} new: next-command={cmd(new)} upload={up(new)}"); new.close()
def refused(f):
    s = socket.socket(); s.bind(("127.0.0.1", 0)); port = s.getsockname()[1]; s.close()
    try: return f.sendport("127.0.0.1", port)[:3]
    except ftplib.all_errors as e: return str(e)[:3]
overlap("PORT to a closed port (425)", refused)
def port_only(f):
    f.keep = f.makeport(); time.sleep(0.3); return f.getresp()[:3] if False else "connected, no STOR"
overlap("PORT connected, no upload", port_only)
overlap("active upload over 5 MB", lambda f: up(f, JPG[:6] + b"0" * 5_000_100 + JPG[-2:]))
overlap("three active uploads in one login", lambda f: [up(f) for _ in range(3)])
overlap("passive then active upload", lambda f: [(f.set_pasv(True), up(f))[1], (f.set_pasv(False), up(f))[1]])

