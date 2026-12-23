"""Weekly store list from OpenStreetMap (ODbL), run by .github/workflows/kioskreach-data.yml.
Writes ../data/<lat>_<lng>.json, 5 degree tiles of [id, name, lat, lng, wheelchair, brand]."""
import json,math,os,shutil,sys,time,urllib.parse,urllib.request
os.chdir(os.path.dirname(os.path.abspath(__file__)))
HOSTS=['https://overpass-api.de/api/interpreter','https://overpass.private.coffee/api/interpreter']
def ask(q):
    for i in range(6):
        try:
            r=urllib.request.Request(HOSTS[i%2],urllib.parse.urlencode({'data':q}).encode(),{'User-Agent':'KioskReach weekly store list (github.com/Black-tea666888/nick-lixiang)'})
            d=json.load(urllib.request.urlopen(r,timeout=400))
            if d.get('remark'):raise RuntimeError(d['remark'])
            return d['elements']
        except Exception as e:print('retry',HOSTS[i%2],e,flush=True);time.sleep(45*(i+1))
    sys.exit('Overpass failed; old data kept')
Q='[out:json][timeout:300][maxsize:1073741824];'
KR=Q+'area["ISO3166-1"="KR"][admin_level=2]->.a;nwr["brand:wikidata"="%s"]["amenity"](area.a);out tags center;'
SETS=[('m',Q+'nwr["brand:wikidata"="Q38076"]["amenity"];out tags center;'),('k',KR%'Q524757'),('l',KR%'Q249525')]
def rows(elements,b):
    for e in elements:
        c=e.get('center',e);t=e.get('tags',{})
        if e['type'] not in('node','way') or 'lat' not in c:continue
        n=(t.get('name') or t.get('brand') or '')[:60];br=t.get('branch','')
        if br and br not in n:n=(n+' '+br)[:80]
        if n:yield [e['type'][0]+str(e['id']),n,round(c['lat'],5),round(c['lon'],5),{'yes':'y','limited':'l','no':'n'}.get(t.get('wheelchair'),''),b]
def main():
    tiles={};count={}
    for b,q in SETS:
        for r in rows(ask(q),b):
            tiles.setdefault('%d_%d'%(math.floor(r[2]/5),math.floor(r[3]/5)),[]).append(r);count[b]=count.get(b,0)+1
        time.sleep(20)
    total=sum(count.values());print(count)
    try:old=json.load(open('../data/index.json'))['total']
    except Exception:old=0
    if count.get('m',0)<15000 or total<old*.8:sys.exit('Too few stores (%d, was %d); old data kept'%(total,old))
    shutil.rmtree('../data',ignore_errors=True);os.makedirs('../data')
    for k,v in tiles.items():
        v.sort();open('../data/%s.json'%k,'w',encoding='utf8').write('[\n'+',\n'.join(json.dumps(r,ensure_ascii=False,separators=(',',':')) for r in v)+'\n]\n')
    json.dump({'total':total,'date':time.strftime('%Y-%m-%d'),'license':'ODbL 1.0, © OpenStreetMap contributors, https://www.openstreetmap.org/copyright','tiles':sorted(tiles)},open('../data/index.json','w',encoding='utf8'),indent=0,ensure_ascii=False)
    print(total,'stores in',len(tiles),'tiles')
if __name__=='__main__':main()
