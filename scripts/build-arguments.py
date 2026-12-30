"""Rebuild thematic dossier-level evidence from the reviewed source snapshot.
Usage: python scripts/build-arguments.py /path/to/corpus_meta.json
No identity, affiliation, inferred actor relation or risk score is created.
"""
import json, sys, re, datetime
from pathlib import Path
from urllib.parse import urlparse
base=Path(__file__).resolve().parents[1]
meta=json.loads((base/'data/meta.json').read_text())
raw={(p,k):v for p,k,v in json.loads(Path(sys.argv[1]).read_text())}
themes=[
('electricite','Consommation électrique','Électricité','#f5c66d','Besoins, puissance, dimensionnement et justification électrique.'),
('partage','Partage des ressources','Partage des ressources','#79b6ff','Conflits d’usage et allocation de capacités ou de ressources entre bénéficiaires.'),
('foncier','Artificialisation des sols et foncier agricole','Sols et foncier','#e7a573','Emprise, artificialisation, terres agricoles et contraintes d’exploitation.'),
('eau','Consommation d’eau','Eau','#5ac8ed','Prélèvements, besoins hydriques et disponibilité de l’eau.'),
('biodiversite','Biodiversité et paysage','Biodiversité / paysage','#8bdc9a','Milieux naturels, espèces, haies, arbres et qualités paysagères.'),
('souverainete','Souveraineté économique et numérique','Souveraineté','#bba5ff','Dépendance, origine des capitaux et justification par la souveraineté.'),
('concertation','Transparence démocratique et qualité de la concertation','Concertation','#e4c4ef','Accès aux données, qualité de l’évaluation, participation, temporalité et procédure.'),
('retombees','Répartition territoriale des bénéfices et des nuisances','Retombées locales','#fa9b8b','Emplois, bénéfices locaux, coûts territoriaux, préjudices et indemnisation.'),
('alternatives','Choix technologiques et alternatives','Alternatives','#64ded2','Variantes de tracé, d’implantation et de solutions techniques.'),
('climat','Climat et émissions','Climat','#b7d786','Cohérence climatique, émissions et recours aux énergies fossiles.'),
('nuisances','Nuisances, santé et risques perçus','Nuisances / santé','#efafc3','Bruit, chaleur, pollution et risques évoqués ; aucun impact n’est présumé avéré.'),
('utilite','Utilité des usages et sobriété numérique','Utilité / sobriété','#9eafea','Finalité, utilité et pertinence des usages numériques et de l’IA.'),
]
tax=[dict(id=i,label=l,short=s,color=c,description=d) for i,l,s,c,d in themes]
valid={t['id'] for t in tax}
pids={p['id'] for p in meta['projects']}
records=[]; seen=set()
for line in (base/'scripts/argument-selection.tsv').read_text().splitlines():
    if not line.strip() or line.startswith('#'):continue
    pid,cid,th,kind,summary=line.split('|')
    assert pid in pids and (pid,cid) not in seen and set(th.split(','))<=valid
    seen.add((pid,cid))
    c=next(x for x in raw[pid,'claims'] if x['id']==cid)
    assert c['value'] in {'opposed','neutral'},(pid,cid,c['value'])
    evidence={e['id']:e for e in raw[pid,'evidence']}
    sources={s['id']:s for s in raw[pid,'sources']}
    refs={}
    for eid in c.get('evidence_ids',[]):
        e=evidence.get(eid,{})
        for sid in set(e.get('source_ids',[]) or [])|{e.get('source_id')}:
            s=sources.get(sid,{})
            url=s.get('url') or ''
            if urlparse(url).scheme not in {'http','https'} or not urlparse(url).netloc or s.get('status')=='url_to_verify':continue
            # Deliberately only structured, full dates here. A dated source is
            # a documentary checkpoint, not when the criticism began.
            date=s.get('date')
            try:
                assert re.fullmatch(r'\d{4}-\d{2}-\d{2}',date or '')
                assert '1990-01-01'<=datetime.date.fromisoformat(date).isoformat()<=meta['version']
            except (AssertionError,ValueError,TypeError):date=None
            refs[url]=dict(url=url,title=s.get('title') or 'Source du corpus',publisher=s.get('publisher') or '',date=date,status=s.get('status') or 'non renseigné')
    assert refs,(pid,cid)
    ss=sorted(refs.values(),key=lambda x:(x['date'] or '9999',x['url']))
    dates=[s['date'] for s in ss if s['date']]
    records.append(dict(id=pid+':'+cid,project=pid,claimId=cid,themes=th.split(','),kind=kind,summary=summary,date=min(dates) if dates else None,sources=ss))
notes={
'cartographies_Bordeaux':'Motifs explicites dans les fiches, mais sans URL probante retenue ; qualification suspendue.',
'cartographies_Escaudain':'Critiques sectorielles repérées, sans motif spécifiquement attribuable au campus.',
'cartographies_montereau':'Critiques du secteur ou d’un autre projet, sans motif spécifique retenu pour Montereau.',
'cartographies_dunkerque_loon_plage':'Mobilisations et critiques sectorielles documentées, mais motif précis propre au site non qualifié avec les preuves retenues.'
}
coverage={p:dict(status='qualifié' if any(r['project']==p for r in records) else 'non qualifié',note=notes.get(p,'')) for p in sorted(pids)}
out=dict(version=meta['version'],taxonomy=tax,records=records,coverage=coverage)
js=json.dumps(out,ensure_ascii=False,separators=(',',':'))
(base/'data/arguments.json').write_text(json.dumps(out,ensure_ascii=False,indent=2)+'\n')
(base/'data/arguments.js').write_text('window.RTE_ARGUMENTS='+js+';\n')
print(len(records),'motifs;',sum(x['status']=='qualifié' for x in coverage.values()),'dossiers;',len({(r['project'],t) for r in records for t in r['themes']}),'couples dossier–thème;',sum(bool(r['date']) for r in records),'datés')
