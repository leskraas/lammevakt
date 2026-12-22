"""A camera that reconnects for every picture and overlaps sessions, on a fresh receiver (under 60 files a minute)."""
import ftplib, io, os, time
JPG = b"\xff\xd8\xff\xda\x00\x02\xff\xd9"
def cam():
    f = ftplib.FTP(); f.connect("127.0.0.1", int(os.environ["FTP_PORT"]), timeout=8); f.login("cam-1", "qa-password"); f.set_pasv(False); return f
def up(f):
    try: return f.storbinary("STOR a.jpg", io.BytesIO(JPG))[:3]
    except ftplib.all_errors as e: return f"{type(e).__name__}: {e}"
previous = cam(); answers = [up(previous)]
for i in range(50):
    current = cam(); answers.append(up(current))
    previous.close() if i % 2 else previous.quit()
    previous = current
    time.sleep(0.05)
print(f"{len(answers)} uploads over overlapping logins:", {a: answers.count(a) for a in set(answers)})
