import csv,glob,collections,sys
d=collections.defaultdict(lambda:collections.defaultdict(int))
for f in sorted(glob.glob('INSEE_prenoms_2025_national_partie_0*.csv')):
    for r in csv.DictReader(open(f,encoding='utf-8'),delimiter=';'):
        p=r['prenom']
        if p.startswith('_') or len(p)<2: continue
        try: y=int(r['periode']); v=int(r['valeur'])
        except: continue
        d[(p,r['sexe'])][y]+=v
years=set()
for k in d: years|=set(d[k])
print(min(years),max(years),len(d))
import pickle; pickle.dump({k:dict(v) for k,v in d.items()},open('/home/claude/insee.pkl','wb'))
