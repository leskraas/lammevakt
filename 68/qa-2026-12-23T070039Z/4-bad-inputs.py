# Criterion 4: each bad input, with a QA model that records every question it gets.
import subprocess, sys, shutil
from pathlib import Path
tmp=Path(sys.argv[1])/"probe"; shutil.rmtree(tmp,ignore_errors=True); pics=tmp/"p"; pics.mkdir(parents=True)
for n in ("a.jpg","b.jpg","t.jpg"): (pics/n).write_bytes(b"x")
(pics/"dir.jpg").mkdir()
H="picture,kind,clip,order,part,lamb,posture,pawing"
A="a.jpg,calm ewe,1,1,judge,no,upright,no"
T="t.jpg,calm ewe,1,1,tune,no,upright,no"
def b(**k):
    r=dict(zip(H.split(","),"b.jpg,calm ewe,1,2,judge,yes,lying,no".split(","))); r.update(k); return ",".join(r.values())
asked=tmp/"asked"
code=("import sys,pathlib;from picture_test.models import MODELS;from picture_test.__main__ import main\n"
      "def qa(p):\n pathlib.Path(sys.argv[1]).open('a').write(p.name+chr(10));return {'posture':'upright','pawing':'no','lamb':'no'}\n"
      "MODELS['qa']=qa;main(sys.argv[2:])")
cases={"picture missing":[H,A,b(picture="gone.jpg")],"picture missing, other part":[H,A,T.replace("t.jpg","gone.jpg")],"picture is a folder":[H,A,b(picture="dir.jpg")],
 "lamb maybe":[H,A,b(lamb="maybe")],"lamb Yes":[H,A,b(lamb="Yes")],"lamb ' yes'":[H,A,b(lamb=" yes")],"lamb cannot tell":[H,A,b(lamb="cannot tell")],
 "posture standing":[H,A,b(posture="standing")],"pawing 1":[H,A,b(pawing="1")],"part test":[H,A,b(part="test")],"part empty":[H,A,b(part="")],"order -1":[H,A,b(order="-1")],
 "bad value, other part":[H,A,T.replace(",no,upright",",nei,upright")],"kind blank":[H,A,b(kind="  ")],"two rows":[H,A,A],"path":[H,A,b(picture="../p/b.jpg")],
 "picture empty":[H,A,b(picture="")],"semicolons":[H.replace(",",";"),A.replace(",",";")],"extra value":[H,A,b()+",x"],"short row":[H,A,"b.jpg,calm ewe"],"no lamb column":[H.replace("lamb,",""),"a.jpg,calm ewe,1,1,judge,upright,no"]}
for name,lines in cases.items():
    (tmp/"a.csv").write_text("\n".join(lines)+"\n")
    o=subprocess.run([sys.executable,"-c",code,str(asked),str(pics),str(tmp/"a.csv"),"qa","--part","judge","--runs",str(tmp/"runs")],cwd=".",capture_output=True,text=True)
    print(f"[{name}] exit {o.returncode}, asked {asked.exists()}, runs folder {(tmp/'runs').exists()}: {(o.stderr or o.stdout).strip().replace(str(tmp),'<tmp>')}")
(tmp/"a.csv").write_text("\n".join([H,A,b(),T])+"\n")
o=subprocess.run([sys.executable,"-c",code,str(asked),str(pics),str(tmp/"a.csv"),"qa","--part","judge","--runs",str(tmp/"runs")],capture_output=True,text=True)
print(f"[control, a good file] exit {o.returncode}, asked {asked.read_text().split()}")
