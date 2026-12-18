"""Build bundled map paths from Natural Earth v5.1.2, 1:50m admin-0 countries."""
import json, urllib.request, re
from pathlib import Path
ids=set(re.findall(r'\b[A-Z]{3}\b',Path('map-data.js').read_text()))
url='https://raw.githubusercontent.com/nvkelso/natural-earth-vector/v5.1.2/geojson/ne_50m_admin_0_countries.geojson'
with urllib.request.urlopen(url,timeout=30) as f: geo=json.load(f)
found={}; extra=[]
for f in geo['features']:
 p=f['properties']; k={'PSX':'PSE','SDS':'SSD'}.get(p['ADM0_A3'],p['ADM0_A3'])
 if p['ADMIN']=='Antarctica':continue
 if k in ids:found[k]=f['geometry']
 else:extra.append(f['geometry'])
assert len(found)==195, (len(found), sorted(ids-set(found)))
def project(p):return (round(12+(p[0]+180)*(976/360),1),round(12+(84-p[1])*(496/142),1))
def area(a):return abs(sum(x[0]*y[1]-y[0]*x[1] for x,y in zip(a,a[1:]+a[:1]))/2)
def simplify(a,eps=.33):
 if len(a)<=3:return a
 x,y=a[0];xx,yy=a[-1];dx,dy=xx-x,yy-y;den=dx*dx+dy*dy
 def dist(p):
  u=0 if not den else max(0,min(1,((p[0]-x)*dx+(p[1]-y)*dy)/den))
  return (p[0]-x-u*dx)**2+(p[1]-y-u*dy)**2
 i=max(range(1,len(a)-1),key=lambda i:dist(a[i]))
 return [a[0],a[-1]] if dist(a[i])<=eps**2 else simplify(a[:i+1],eps)[:-1]+simplify(a[i:],eps)
def fmt(n):return str(n).removesuffix('.0')
def ring(a):
 s=simplify(a)
 if len(set(s))<3:s=a
 return 'M'+' '.join(','.join(map(fmt,p)) for p in s[:-1])+'Z' if len(set(s))>=3 else ''
def measure(g,only_large=False,minimum=1.65):
 polys=[g['coordinates']] if g['type']=='Polygon' else g['coordinates']
 groups=sorted([[list(map(project,r)) for r in rs] for rs in polys],key=lambda rs:area(rs[0]),reverse=True)
 largest=groups[0][0][:-1]; a=area(largest)
 d=''.join(ring(r) for i,rs in enumerate(groups) if area(rs[0])>=minimum or not only_large and i==0 for j,r in enumerate(rs) if j==0 or area(r)>=1.6)
 xy=[round(sum(p[i] for p in largest)/len(largest),1) for i in [0,1]]
 return [d,xy if a<11 else None]
paths={k:measure(g,minimum=.2 if k=="PSE" else 1.65) for k,g in sorted(found.items())}
base=''.join(measure(g,True)[0] for g in extra)
assert all(d or xy for d,xy in paths.values())
Path('map-geometry.js').write_text('// Natural Earth v5.1.2: 1:50m Admin 0 Countries (public domain), simplified.\nexport const GEOMETRY='+json.dumps(paths,separators=(',',':'))+';\nexport const TERRITORIES='+json.dumps(base)+';\n')
