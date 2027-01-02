# The rule for a new lamb, on looks one a minute. None: can't tell. Two looks in a row are two that could be judged, at most 10 minutes apart.
DAY=24*60
def find(looks, window=120, apart=10):
    out=[]; pairs=[]; judged=[]
    for t,n in enumerate(looks):
        if n is None: continue
        if judged and t-judged[-1][0]<=apart:
            start,prev=judged[-1]; p=min(n,prev)
            recent=[v for m,v in pairs if t-m<=window] or [v for m,v in pairs[-1:] if t-m<=DAY]
            if recent and p>(before:=max(recent)):
                fewer=max((m for m,v in judged[:-1] if v<=before),default=None)
                out.append({'after':fewer,'seen':start,'told':t,'lambs':p-before})
            pairs.append((t,p))
        judged.append((t,n))
    return out
N=None
for name,looks in {
 'a lamb is born':[0]*5+[1]*5,
 'one wrong look':[0]*5+[1]+[0]*5,
 'there from the first look':[1]*9,
 'hidden for 119 min':[1]*5+[0]*117+[1]*5,
 'hidden for 130 min':[1]*5+[0]*130+[1]*5,
 'a second lamb':[0]*3+[1]*20+[2]*3,
 'twins between two looks':[0]*3+[2]*3,
 "can't tell for 6 looks, then a lamb":[0]*3+[N]*6+[1,1],
 "can't tell every other look, and a lamb":[0,N,0]+[N,1]*5,
 'no looks for 3 hours, and a lamb meanwhile':[0]*5+[N]*180+[1]*4,
 'the wrong lamb again after an hour':[0]*3+[1]*3+[0]*60+[1]*3,
}.items(): print(f'{name}: {find(looks)}')
