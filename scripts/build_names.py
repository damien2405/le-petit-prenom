# Génère public/names.json à partir du fichier Insee des prénoms (CSV ; séparateur ;).
# Usage : python3 analyze.py (crée insee.pkl) puis python3 build_names.py 1000 30000
import pickle,collections,unicodedata,json,sys
d=pickle.load(open('insee.pkl','rb'))
def key(p): return ''.join(c for c in unicodedata.normalize('NFD',p) if unicodedata.category(c)!='Mn')
groups=collections.defaultdict(list)
for (p,s),ys in d.items(): groups[key(p)].append((p,s,ys))
def tot(ys,a,b): return sum(v for y,v in ys.items() if a<=y<=b)
def pretty(p): return '-'.join(w[:1]+w[1:].lower() for w in p.split('-'))
RECENT=int(sys.argv[1]); OLD=int(sys.argv[2])
out=[]
for k,lst in groups.items():
    sp=collections.Counter(); M=collections.Counter(); F=collections.Counter()
    for p,s,ys in lst:
        sp[p]+=tot(ys,2010,2025)+tot(ys,1900,2009)*0.02
        (M if s=='1' else F).update(ys)
    allc=M+F
    rec=tot(allc,2000,2025); old=tot(allc,1900,1969)
    if not(rec>=RECENT or old>=OLD): continue
    m=tot(M,2000,2025)+tot(M,1900,1999)*.15; f=tot(F,2000,2025)+tot(F,1900,1999)*.15
    r=m/(m+f)
    g='g' if r>0.92 else 'f' if r<0.08 else 'm'
    main=sp.most_common(1)[0][0]
    if main==k:
        acc=[p for p,v in sp.most_common() if p!=k and v>=0.3*sp[main]]
        if acc: main=acc[0]
    alts=[pretty(p) for p,_ in sp.most_common() if p!=main and p!=k and sp[p]>0.08*max(sp.values())][:2]
    spark=[tot(allc,y,y+4) for y in range(1950,2025,5)]+[allc.get(2025,0)*5]
    full=[tot(allc,y,y+4) for y in range(1900,2025,5)]
    peak=1900+5*full.index(max(full))
    last5=tot(allc,2021,2025); prev5=tot(allc,2016,2020)
    tags=[]
    if peak<1960: tags.append('rétro')
    if last5>1.4*prev5 and last5>=300: tags.append('en vogue')
    out.append({'n':pretty(main),'g':g,'a':alts,'y':allc.get(2025,0),'s':spark,'pop':tot(allc,2015,2025),'old':old,'peak':peak,'t':tags,'m25':M.get(2025,0),'f25':F.get(2025,0)})
c=collections.Counter(o['g'] for o in out); print(len(out),c)
json.dump(out,open('names_raw.json','w'),ensure_ascii=False)

# rangs 2025 par sexe
for sx in ('m25','f25'):
    for i,o in enumerate(sorted(out,key=lambda o:-o[sx])):
        o['rk'+sx[0]]=i+1 if o[sx]>0 else None
final=[]
for o in out:
    rk=o['rkm'] if o['g']=='g' else o['rkf'] if o['g']=='f' else min(x for x in (o['rkm'],o['rkf'],9999) if x)
    t=o['t']
    if rk and rk<=50: t=['top 50']+t
    final.append([o['n'],o['g'],o['a'],o['y'],o['s'],o['pop'],o['peak'],t,rk if rk and rk<9999 else 0])
final.sort(key=lambda x:-x[5])
json.dump(final,open('names.json','w'),ensure_ascii=False,separators=(',',':'))
import os;print(os.path.getsize('names.json'))
