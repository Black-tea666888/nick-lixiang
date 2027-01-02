"""Weekly everyday places in Taiwan from OpenStreetMap (ODbL), run by .github/workflows/kioskreach-data.yml.
Writes ../places/<lat*20>_<lng*20>.json, 0.05 degree tiles of [id, categories, name, lat, lng, details]. Categories come from src/cats.json, the details match pickTags in src/life.js."""
import json,math,os,re,shutil,sys,time
import fetch_stores as F
CATS=json.load(open('src/cats.json',encoding='utf8'))
BOXES=[(21.85,120.05,22.7,121.1),(22.7,120.0,23.3,121.6),(23.3,120.0,23.9,121.7),(23.9,120.2,24.3,121.8),(24.3,120.4,24.75,121.95),(24.75,120.8,24.98,122.05),(24.98,120.95,25.06,122.05),(25.06,121.0,25.35,122.05),(22.6,121.4,22.72,121.55),(21.98,121.48,22.12,121.63),(23.15,119.3,23.85,119.75),(24.38,118.2,24.53,118.48),(25.9,119.88,26.4,120.52)]
def query(b):
    return '[out:json][timeout:150][bbox:%s,%s,%s,%s];('%b+''.join('nwr["%s"~"^(%s)$"];'%tuple(m) for c in CATS for m in c['m'])+');out tags center;'
def grab(b,depth=0):
    try:
        x=F.ask(query(b));print(b,len(x),flush=True);time.sleep(5);return x
    except F.TooBig:
        if depth>3:sys.exit('Box still too big; old data kept')
        s,w,n,e=b;a,o=(s+n)/2,(w+e)/2;return sum((grab(q,depth+1) for q in((s,w,a,o),(s,o,a,e),(a,w,n,o),(a,o,n,e))),[])
def cats(t):
    return [c['k'] for c in CATS if any(re.fullmatch(v,t.get(k,'')) for k,v in c['m']) and not('x' in c and re.fullmatch(c['x'][1],t.get(c['x'][0],'')))]
def details(t):
    g={}
    def put(k,*n):
        for x in n:
            if t.get(x):g[k]=t[x][:160];return
    put('h','opening_hours');put('tel','phone','contact:phone');put('web','website','contact:website');put('fee','fee');put('wc','wheelchair');put('bb','changing_table');put('cu','cuisine')
    put('lv','level');put('op','operator');put('net','internet_access');put('cap','capacity');put('wp','wikipedia');put('ad','addr:full');put('loc','defibrillator:location')
    if 'ad' not in g and t.get('addr:street'):g['ad']=''.join(t.get('addr:'+k,'') for k in('city','district','street','housenumber'))[:120]
    return g
def main():
    tiles={};seen=set()
    for b in BOXES:
        for e in grab(b):
            c=e.get('center',e);t=e.get('tags',{});ks=cats(t);i=e['type'][0]+str(e['id'])
            if 'lat' not in c or not ks or i in seen:continue
            seen.add(i);n=(t.get('name') or t.get('brand') or '')[:60];br=t.get('branch','')
            if br and br not in n:n=(n+' '+br)[:80]
            la,lo=round(c['lat'],5),round(c['lon'],5)
            tiles.setdefault('%d_%d'%(math.floor(la*20),math.floor(lo*20)),[]).append([i,' '.join(ks),n,la,lo,details(t)])
    total=len(seen);print('total',total)
    try:old=json.load(open('../places/index.json'))['total']
    except Exception:old=0
    if total<20000 or total<old*.8:sys.exit('Too few places (%d, was %d); old data kept'%(total,old))
    shutil.rmtree('../places',ignore_errors=True);os.makedirs('../places')
    for k,v in tiles.items():
        v.sort();open('../places/%s.json'%k,'w',encoding='utf8').write('[\n'+',\n'.join(json.dumps(r,ensure_ascii=False,separators=(',',':')) for r in v)+'\n]\n')
    json.dump({'total':total,'date':time.strftime('%Y-%m-%d'),'license':'ODbL 1.0, © OpenStreetMap contributors, https://www.openstreetmap.org/copyright','boxes':BOXES,'tiles':sorted(tiles)},open('../places/index.json','w',encoding='utf8'),ensure_ascii=False)
if __name__=='__main__':main()
