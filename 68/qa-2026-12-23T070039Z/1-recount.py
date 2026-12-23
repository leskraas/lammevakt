# QA's own check: makes a mixed answer file, runs the command with a model of
# QA's own (seeded random answers) and recounts every number independently.
import csv, random, re, subprocess, sys, os, json
from pathlib import Path
from collections import Counter
pkg=Path(sys.argv[1]); tmp=Path(sys.argv[2])
pics=tmp/"mix"; pics.mkdir(parents=True,exist_ok=True)
V={"posture":["upright","lying","changing"],"pawing":["yes","no"],"lamb":["yes","no"]}
bad=0
for seed in range(40):
    r=random.Random(seed); rows=[]; given={}
    for i in range(r.randint(8,60)):
        n=f"{seed}-{i}.jpg"; (pics/n).write_bytes(b"\xff\xd8\xff\xd9")
        row=dict(picture=n,kind=r.choice(["calm ewe","person","blurred","ewe with lamb"]),clip=r.choice(["","1","2","3"]),order=str(i),part=r.choice(["judge","judge","tune"]))
        for q,v in V.items(): row[q]=r.choice(v+[""])
        rows.append(row); given[n]={q:(row[q] if row[q] and r.random()<0.9 else r.choice(v+["cannot tell"])) for q,v in V.items()}
    with open(tmp/"mix.csv","w",newline="") as f:
        w=csv.DictWriter(f,list(rows[0])); w.writeheader(); w.writerows(rows)
    code="import json,sys;from picture_test.models import MODELS;from picture_test.__main__ import main;g=json.load(open(sys.argv[1]));MODELS['qa']=lambda p:g[p.name];main(sys.argv[2:])"
    (tmp/"given.json").write_text(json.dumps(given))
    out=subprocess.run([sys.executable,"-c",code,str(tmp/"given.json"),str(pics),str(tmp/"mix.csv"),"qa","--part","judge","--runs",str(tmp/"mixruns")],cwd=pkg,capture_output=True,text=True)
    assert out.returncode==0,out.stderr
    rep=Path(out.stdout.split(": ",1)[1].strip()).read_text()
    J=[x for x in rows if x["part"]=="judge"]
    def cnt(a,b): return f"{a} of {b} ({100*a/b:.1f} %)" if b else "no pictures"
    exp=[f"- Pictures used: {len(J)}",f"- Clips used: {len({x['clip'] for x in J if x['clip']})} (pictures from no clip: {sum(not x['clip'] for x in J)})"]
    for q,v in V.items():
        sec=rep.split(f"## {q.capitalize()}\n")[1].split("\n## ")[0]
        c=[x for x in J if x[q]]
        e=[f"| {k} | {cnt(sum(given[x['picture']][q]==k for x in c if x[q]==k),sum(x[q]==k for x in c))} |" for k in v]
        e+=[f'- "cannot tell": {cnt(sum(given[x["picture"]][q]=="cannot tell" for x in c),len(c))}',f"- Not counted, nobody can say: {len(J)-len(c)}"]
        bad+=sum(l not in sec for l in e)
    W=[x for x in J if x["lamb"]=="no"]; L=[x for x in J if x["lamb"]=="yes"]
    al=sum(given[x["picture"]]["lamb"]=="yes" for x in W)
    if W:
        exp.append(f"- In all: {cnt(al,len(W))}")
        for k in {x["kind"] for x in W}:
            s=[x for x in W if x["kind"]==k]; exp.append(f"| {k} | {cnt(sum(given[x['picture']]['lamb']=='yes' for x in s),len(s))} |")
    lines=rep.splitlines(); bad+=sum(l not in lines for l in exp)
    wrong={(x["picture"],x["kind"],q,x[q],given[x["picture"]][q]) for x in J for q in V if x[q] and given[x["picture"]][q]!=x[q]}
    got={tuple(c.strip() for c in l.strip("|").split("|")) for l in rep.split("## Wrong pictures")[1].splitlines() if l.startswith("| ") and ".jpg" in l}
    bad+=wrong!=got
    if L and W:
        ok = sum(given[x["picture"]]["lamb"]=="yes" for x in L)*10>=9*len(L) and al*480<=len(W)
        o="passed" if ok else "failed"
    else: o="not judged"
    bad+=not lines[0].endswith(": "+o)
    if seed==0: (tmp/"mix-report.md").write_text(rep)
print("40 random answer files, mismatches between QA's recount and the reports:",bad)

# pass line at its edges, and the no-false-alarm bound
def run(found,lambs,alarms,without,extra=()):
    rows=[]; given={}
    for i in range(lambs+without):
        n=f"e{i}.jpg"; (pics/n).write_bytes(b"x")
        rows.append([n,"calm ewe","","","judge","yes" if i<lambs else "no","",""])
        yes = i<found or lambs<=i<lambs+alarms
        given[n]={"posture":"upright","pawing":"no","lamb":"yes" if yes else "no"}
    with open(tmp/"mix.csv","w",newline="") as f:
        csv.writer(f).writerows([["picture","kind","clip","order","part","lamb","posture","pawing"],*rows])
    (tmp/"given.json").write_text(json.dumps(given))
    out=subprocess.run([sys.executable,"-c",code,str(tmp/"given.json"),str(pics),str(tmp/"mix.csv"),"qa","--part","judge","--runs",str(tmp/"mixruns"),*extra],cwd=pkg,capture_output=True,text=True)
    rep=Path(out.stdout.split(": ",1)[1].strip()).read_text()
    night=next((l for l in rep.splitlines() if l.startswith("- Per night")),"")
    print(f"found {found}/{lambs}, false alarms {alarms}/{without} {' '.join(extra)} -> {rep.splitlines()[0].rsplit(': ',1)[1]} | {night}")
for a in [(90,100,0,300),(89,100,0,300),(9,10,0,300),(27,30,0,300),(26,30,0,300),(30,30,1,480),(30,30,1,479),(30,30,0,1),(30,30,0,10),(30,30,0,300),(30,30,300,300),(0,30,0,300)]: run(*a)
run(30,30,1,960,("--questions-a-minute","2"))
run(30,30,1,959,("--questions-a-minute","2"))
