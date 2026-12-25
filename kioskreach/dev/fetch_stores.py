"""Weekly store list from OpenStreetMap (ODbL), run by .github/workflows/kioskreach-data.yml.
Writes ../data/<lat>_<lng>.json, 5 degree tiles of [id, name, lat, lng, wheelchair, brand]."""
import json,math,os,shutil,socket,sys,time,urllib.parse,urllib.request
os.chdir(os.path.dirname(os.path.abspath(__file__)))
HOSTS=['https://overpass-api.de/api/interpreter','https://overpass.private.coffee/api/interpreter']
# GitHub runners have no IPv6 route.
_g=socket.getaddrinfo
socket.getaddrinfo=lambda h,p,f=0,*a,**k:_g(h,p,socket.AF_INET,*a,**k)
class TooBig(Exception):pass
def ask(q):
    for i in range(8):
        try:
            r=urllib.request.Request(HOSTS[i%2],urllib.parse.urlencode({'data':q}).encode(),{'User-Agent':'KioskReach weekly store list (github.com/Black-tea666888/nick-lixiang)'})
            d=json.loads(urllib.request.urlopen(r,timeout=150).read())
            if 'timed out' in d.get('remark','') or 'out of memory' in d.get('remark',''):raise TooBig
            if d.get('remark'):raise RuntimeError(d['remark'])
            return d['elements']
        except TooBig:raise
        except Exception as e:print('retry',HOSTS[i%2],str(e)[:120],flush=True);time.sleep(15*(i//2+1))
    sys.exit('Overpass failed; old data kept')
def grab(wd,box,depth=0):
    """Query one box; split it in four when it is too big for the server."""
    s,w,n,e=box
    try:
        x=ask('[out:json][timeout:100];nwr["brand:wikidata"="%s"]["amenity"](%s,%s,%s,%s);out tags center;'%(wd,s,w,n,e))
        print(box,len(x),flush=True);time.sleep(4);return x
    except TooBig:
        if depth>4:sys.exit('Box still too big; old data kept')
        print('split',box,flush=True);a,b=(s+n)/2,(w+e)/2
        return sum((grab(wd,q,depth+1) for q in((s,w,a,b),(s,b,a,e),(a,w,n,b),(a,b,n,e))),[])
KR=[(33,124,38.7,131)]
WORLD=[(-56,-180,15,-30),(15,-180,33,-100),(15,-100,33,-60),(33,-180,72,-100),(33,-100,41,-85),(33,-85,41,-50),(41,-100,72,-50),
 (-40,-30,30,60),(30,-30,45,5),(45,-30,72,-1),(45,-1,50,10),(50,-1,72,10),(30,5,45,60),(45,10,72,60),(-50,60,20,180),(20,60,72,118),(20,118,30,130),(30,118,72,130),(20,130,35.3,138),(35.3,130,72,139.4),(20,138,35.3,180),(35.3,139.4,72,180)]
SETS=[('m','Q38076',WORLD),('k','Q524757',WORLD),('l','Q249525',KR),('b','Q177054',WORLD),('o','Q1204169',[(20,118,46,146),(20,95,30,118),(-45,95,20,180)])]
def rows(elements,b):
    for e in elements:
        c=e.get('center',e);t=e.get('tags',{})
        if e['type'] not in('node','way') or 'lat' not in c:continue
        n=(t.get('name') or t.get('brand') or '')[:60];br=t.get('branch','')
        if br and br not in n:n=(n+' '+br)[:80]
        if n:yield [e['type'][0]+str(e['id']),n,round(c['lat'],5),round(c['lon'],5),{'yes':'y','limited':'l','no':'n'}.get(t.get('wheelchair'),''),b]
def main():
    tiles={};count={};seen=set()
    for b,q,boxes in SETS:
        for r in rows([e for x in boxes for e in grab(q,x)],b):
            if r[0] in seen:continue
            seen.add(r[0])
            tiles.setdefault('%d_%d'%(math.floor(r[2]/5),math.floor(r[3]/5)),[]).append(r);count[b]=count.get(b,0)+1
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
