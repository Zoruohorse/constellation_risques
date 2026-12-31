"""Generate documentary chronology from the frozen source-cartography corpus.
Usage: python scripts/build-timeline.py /path/to/corpus_meta.json
No event is assigned a date from the cartography update timestamp.
"""
import json, re, sys, datetime, collections
from pathlib import Path
from urllib.parse import urlparse, unquote

base=Path(__file__).resolve().parents[1]
meta=json.loads((base/'data/meta.json').read_text())
raw={(n,f):v for n,f,v in json.loads(Path(sys.argv[1]).read_text())}
# Earliest retained source specifically identifying the project; contextual sectoral
# publications and unrelated predecessor projects deliberately excluded.
project_ref={
'cagny':'source_cagny_11',
'cartographies_Loire_sur_Rhone':'source_0006',
'cartographies_chateauroux':'source_qual_lemonde_may',
'cartographies_montereau':'source_0014',
'cartographies_B-thune':'s15',
'cartographies_bosquel':'source_0047',
'cartographies_bouc_bel_air':'source_bouc_20261108_municipal_2025feb',
'cartographies_Fos':'source_0063',
'cartographies_Gascogne':'source_0028',
'cartographies_chaingy':'source_0030',
'cartographies_les_pennes_mirabeau':'source_pennes_20261107_tacht',
'cartographies_petit-landau':'pl_src_r55',
'cartographies_poulainville':'source_0005',
'cartographies_besse':'s09',
'cartographies_celtic':'source_0063',
'cartographies_Escaudain':'source_0018',
'cartographies_eguzon':'source_0001',
'cartographies_Fouju':'source_fouju_lot_r87',
'cartographies_Bordeaux':None,
'Cartographies_Amiens':'source_0025',
'cartographies_dunkerque_loon_plage':'source_0019',
}
months={m:i for i,m in enumerate(['janvier','février','mars','avril','mai','juin','juillet','août','septembre','octobre','novembre','décembre'],1)}
def valid(y,m,d):
    try:
        dt=datetime.date(int(y),int(m),int(d))
        if datetime.date(1990,1,1)<=dt<=datetime.date.fromisoformat(meta['version']):return dt.isoformat()
    except (ValueError,TypeError):pass
def date_from(s):
    # Structured dates first. An explicit calendar date in an editorial URL or source
    # title is a documentary reference, not a deduction from an identifier.
    rawdate=str(s.get('date') or '')
    m=re.match(r'^(\d{4})-(\d{2})-(\d{2})$',rawdate)
    if m and (d:=valid(*m.groups())): return d,'date renseignée dans la cartographie'
    path=unquote(urlparse(s.get('url') or '').path)
    patterns=[(r'(?<!\d)(20\d{2})[-/](0[1-9]|1[0-2])[-/]([0-3]\d)(?!\d)',False),
              (r'(?<!\d)([0-3]\d)-(0[1-9]|1[0-2])-(20\d{2})(?!\d)',True),
              (r'/(20\d{2})(0[1-9]|1[0-2])([0-3]\d)\.OBS\d+',False)]
    dates=set()
    for pat,reverse in patterns:
        for m in re.finditer(pat,path):
            vals=m.groups(); vals=vals[::-1] if reverse else vals
            if (d:=valid(*vals)):dates.add(d)
    if len(dates)==1:return dates.pop(),'date explicite dans l’URL de la source'
    # Day in a source title (event/document date); never fill absent day/month.
    title=str(s.get('title') or '').lower()
    ts=set()
    for m in re.finditer(r'\b(\d{1,2})(?:er)?\s+('+'|'.join(months)+r')\s+(20\d{2})\b',title):
        if (d:=valid(m.group(3),months[m.group(2)],m.group(1))):ts.add(d)
    if len(ts)==1:return ts.pop(),'date explicite citée dans le titre'
    return None,None
def ref(s):
    date,basis=date_from(s)
    if not date or not str(s.get('url') or '').startswith(('https://','http://')):return None
    return {'date':date,'basis':basis,'title':s.get('title') or s['url'],'url':s['url'],'publisher':s.get('publisher') or ''}
sources_by_project={}
for p in meta['projects']:
    pid=p['id']; sources_by_project[pid]=collections.defaultdict(list)
    for s in raw[pid,'sources']:
        if s.get('url'):sources_by_project[pid][s['url']].append(s)
projects={}
for p in meta['projects']:
    pid=p['id'];sid=project_ref[pid]
    projects[pid]=ref(next(s for s in raw[pid,'sources'] if s['id']==sid)) if sid else None
    assert projects[pid] or sid is None,(pid,sid)
def key(e):
    return json.dumps([e['source'],e['target'],e['kind'],e['project'],e['label']],ensure_ascii=False,separators=(',',':'))
edges={}
for e in meta['rte_links']+meta['positions']+meta['relations']:
    items=[]
    for s in e['sources']:
        # Prefer direct date in the consolidated source; fill from raw matching URL.
        for source in [s,*sources_by_project[e['project']].get(s.get('url'),[])]:
            if (r:=ref(source)):items.append(r)
    vals=sorted(items,key=lambda q:(q['date'],q['basis']!='date renseignée dans la cartographie',q['url']))
    k=key(e)
    assert k not in edges,k
    edges[k]=vals[0] if vals else None
# A position can be shown only once its project has its own date. This is a
# display constraint, not reassignment of the underlying date.
appearances={}
for e in meta['positions']:
    p=projects[e['project']];r=edges[key(e)]
    if not p or not r:continue
    effective=max(p['date'],r['date'])
    if e['target'] not in appearances or effective<appearances[e['target']]['date']:
        appearances[e['target']]={'date':effective,'source':r,'project':e['project']}
out={'version':meta['version'],'projects':projects,'edges':edges,'organizations':appearances}
(base/'data/timeline.json').write_text(json.dumps(out,ensure_ascii=False,indent=2)+'\n')
(base/'data/timeline.js').write_text('window.RTE_TIMELINE = '+json.dumps(out,ensure_ascii=False,separators=(',',':')).replace('<','\\u003c')+';\n')
print('Dossiers datés:',sum(v is not None for v in projects.values()),'/',len(projects))
print('Organisations à apparition datable:',len(appearances),'/',len(meta['organizations']))
print('Liens avec repères datés:',sum(v is not None for v in edges.values()),'/',len(edges))
print('Dossiers:',[(p['label'],projects[p['id']]['date'] if projects[p['id']] else None) for p in meta['projects']])
print('Types:',collections.Counter(e['kind'] for e in meta['positions']+meta['rte_links']+meta['relations'] if edges[key(e)]))
print('Bornes:',min(v['date'] for v in projects.values() if v),max(v['date'] for v in edges.values() if v))
