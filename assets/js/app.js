(function(){
'use strict';
const data=window.RTE_META, Force=window.RTEForce;
const $=id=>document.getElementById(id);
const graph=Force.makeGraph(data), sim=new Force.Simulation(graph);
const timeline=window.RTEChronology.build(data,graph,window.RTE_TIMELINE,window.RTE_PERIODS,window.RTE_ARGUMENTS.records);
let chronology={enabled:false,index:0,playing:false,speed:1,lastTick:null,newest:new Set(),delta:'',flashUntil:0};
let timelineSnapshot=timeline.snapshot(null);
const timelineDate=()=>chronology.enabled&&chronology.index<timeline.steps.length?(chronology.at||timeline.steps[chronology.index]):null;
let timelineHeight=0;
const measureTimeline=()=>{timelineHeight=chronology.enabled?Math.max(108,$('timeline-panel').offsetHeight+7):0};
const timelinePad=()=>timelineHeight;
function timelineAllows(e){return !chronology.enabled||timelineSnapshot.edges.has(e.id)}
function projectAllows(p){return !chronology.enabled||timelineSnapshot.nodes.has(p.id)}
const palette={rte:'#72e5e3', engineering:'#76b8ff', dc:'#65d9c2', organization:'#d0e0ec', opposition:'#ff927c',recours:'#c6a4ff',reserve:'#78b9ff',contexte:'#8d9eae',relation:'#70e1b4',analytic:'#8190a3'};
const names={opposition:'Opposition / mobilisation',recours:'Contestation juridique',reserve:'Réserve / critique',contexte:'Mention contextuelle'};

const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const normalize=s=>String(s??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
const urlSafe=s=>{try{const u=new URL(s);return ['http:','https:'].includes(u.protocol)?u.href:''}catch{return ''}};
const fmtDate=s=>{if(!s)return 'Date non renseignée';const m=String(s).match(/^(\d{4})-(\d{2})-(\d{2})$/);return m?m[3]+'.'+m[2]+'.'+m[1]:String(s)};
const byId=graph.byId;
const argumentsData=window.RTE_ARGUMENTS;
const themes=argumentsData.taxonomy.map((t,order)=>({...t,id:'theme:'+t.id,themeId:t.id,type:'theme',order,r:12,x:NaN,y:NaN,vx:0,vy:0}));
const themesById=new Map(themes.map(t=>[t.themeId,t]));
const themeEdges=[];
for(const t of themes){
  byId.set(t.id,t);
  for(const p of data.projects){
    const records=argumentsData.records.filter(r=>r.project===p.id&&r.themes.includes(t.themeId));
    if(records.length)themeEdges.push({id:'theme-edge:'+p.id+':'+t.themeId,source:p.id,target:t.id,project:p.id,kind:'theme',label:t.label,a:byId.get(p.id),b:t,records});
  }
}
function datedRecords(rs){const date=timelineDate();return rs.filter(r=>!date||r.date&&r.date<=date)}
function visibleThemeEdges(ps=activeProjectIds(),filter=true){
  return themeEdges.filter(e=>ps.has(e.project)&&(!filter||!state.theme||e.b.themeId===state.theme)&&datedRecords(e.records).length);
}
function motifCount(pid){return new Set(visibleThemeEdges(new Set([pid])).map(e=>e.b.themeId)).size}
function themeMark(t){return '<span class="theme-mark" style="--theme:'+t.color+'"></span>'}

let state={scope:'all',bond:'all',theme:null,family:'all',project:null,kinds:new Set(Object.keys(names)),relations:true,rte:true,analytic:true,layout:'network',labelMode:'key',motion:!matchMedia('(prefers-reduced-motion: reduce)').matches,selected:null,hover:null,activeNodes:graph.nodes,activeEdges:graph.edges};
let width=1,height=1,dpr=1,camera={x:0,y:0,k:1},cameraGoal=null,fitPending=0,frameCount=0,time=0;
const canvas=$('network'), context=canvas.getContext('2d'), plot=$('plot');
// Les deux axes sont indépendants. Une position peut préciser plusieurs objets.
const scopes={
  all:['Tous les objets',''],
  infrastructure:['Infrastructure RTE','Opposition à un ouvrage ou à son tracé, sans présumer un rejet du principe de la liaison.'],
  industrial:['Projet industriel · RTE','Contestation du projet industriel. Raccordement RTE annoncé, étudié ou contractualisé selon le dossier.'],
  technical:['Choix technique','Variante, tracé, mode de pose ou choix du site explicitement contesté.'],
  national:['Politique énergétique nationale','Aucune critique explicite d’une politique énergétique nationale relevée dans les positions retenues.'],
  moratoire:['Moratoire national · data centers','Demande sectorielle nationale, distincte d’une critique de la politique énergétique.'],
  unconfirmed:['Raccordement incertain','Projet industriel contesté, sans raccordement à RTE suffisamment établi.'],
  reserve:['Réserve ou question','Avis ou réserve ciblée sans refus global établi.'],
  context:['Contexte seul','Mention, soutien ou expression individuelle sans position autonome établie sur le projet.']
};
const bonds={
  all:['Tous les liens','#70e1b4'],
  recours:['Recours commun','#d3b1ff'],
  action_juridique:['Annonce de recours','#c192f5',[7,4]],
  appui_juridique:['Appui juridique','#b1a5ff',[2,3]],
  cosignature:['Cosignature','#ffd078'],
  appel:['Appel commun','#eabd82',[5,3]],
  reunion:['Réunion commune','#81cbff',[2,3]],
  organisation:['Coorganisation','#63e2ac'],
  mobilisation:['Mobilisation commune','#74d6ba',[6,3]],
  appui:['Soutien déclaré','#88b8fb'],
  campagne:['Portage de campagne','#edafcc'],
  structure:['Rattachement au réseau','#faac95'],
  affiliation:['Affiliation formelle','#f492ad'],
  rattachement:['Statut à préciser','#aabac9',[2,5]]
};
const restricted=()=>state.scope!=='all'||state.bond!=='all';
const slot=(p,id)=>p+'|'+id;
function qualify(ps,scope=state.scope,bond=state.bond,kinds=state.kinds){
  let positions=graph.edges.filter(e=>e.scopes&&ps.has(e.project)&&kinds.has(e.kind)&&timelineAllows(e)&&(scope==='all'||e.scopes.includes(scope)));
  const eligible=new Set(positions.map(e=>slot(e.project,e.target)));
  const relations=graph.edges.filter(e=>e.bond&&timelineAllows(e)&&(bond==='all'||e.bond===bond)&&
    eligible.has(slot(e.project,e.source))&&eligible.has(slot(e.project,e.target)));
  if(bond!=='all'){
    const members=new Set(relations.flatMap(e=>[slot(e.project,e.source),slot(e.project,e.target)]));
    positions=positions.filter(e=>members.has(slot(e.project,e.target)));
  }
  return {positions,relations};
}
function describe(e){
  return e.bond?bonds[e.bond][0]:e.scopes?e.scopes.map(s=>scopes[s][0]).join(' · '):'';
}
function renderQualification(){
  $('link-filters').hidden=state.layout==='themes';
  if(state.layout==='themes')return;
  const ps=activeProjectIds();
  for(const [key,options] of [['scope',scopes],['bond',bonds]]){
    const select=$(key+'-filter');
    select.innerHTML=Object.entries(options).map(([v,[label]])=>{
      const n=key==='scope'?qualify(ps,v).positions.length:qualify(ps,state.scope,v).relations.length;
      return '<option value="'+v+'">'+n+' · '+esc(label)+'</option>';
    }).join('');
    select.value=state[key];select.title=options[state[key]][0];
    select.classList.toggle('filtered',state[key]!=='all');
  }
  const both=state.scope!=='all'&&state.bond!=='all';
  $('qualification-hint').textContent=[scopes[state.scope][1],state.bond==='affiliation'?'Aucune adhésion formelle établie entre les structures retenues.':both?'Les deux organisations doivent satisfaire le filtre dans le même dossier.':state.bond!=='all'?bonds[state.bond][0]+' · seuls les participants sont affichés.':''].filter(Boolean).join(' ')||'Les compteurs indiquent les positions puis les liens entre organisations.';
  $('review-links').textContent='Voir les liens ('+state.activeEdges.filter(e=>e.bond||e.scopes).length+') ↗';
}
function bondLegend(links){
  return '<h3>Entre organisations · '+links.length+'</h3>'+Object.entries(bonds).map(([id,[label,color,dash]])=>{
    const n=links.filter(e=>e.bond===id).length;
    return !n?'':'<button class="legend-row link-choice" data-bond="'+id+'" aria-pressed="'+(state.bond===id)+'"><span class="link-key" style="--tone:'+color+';border-top-style:'+(dash?'dashed':'solid')+'"></span>'+esc(label)+'<span class="number">'+n+'</span></button>';
  }).join('')+'<button class="control matrix-btn" data-review>Parcourir les justificatifs ↗</button>';
}
function changeLens(key,value){
  state[key]=value;
  if(key==='bond')state.relations=true;
  state.selected=null;applyFilters();
}
function reviewLinks(){
  if(chronology.playing)pauseTimeline();
  const links=state.activeEdges.filter(e=>e.scopes||e.bond);
  $('modal').classList.remove('matrix-modal');
  $('modal-title').textContent='Liens visibles · '+links.length;
  $('modal-content').innerHTML='<p>'+esc(scopes[state.scope][0])+' · '+esc(bonds[state.bond][0])+(timelineDate()?' · '+fmtDate(timelineDate()):'')+'</p>'+
    (links.length?['Entre organisations','Positions sur les dossiers'].map((title,i)=>{
      const list=links.filter(e=>i?e.scopes:e.bond).sort((a,b)=>byId.get(a.project).label.localeCompare(byId.get(b.project).label,'fr')||a.a.label.localeCompare(b.a.label,'fr'));
      return list.length?'<h3>'+title+' · '+list.length+'</h3>'+list.map(e=>linkDetail(e,{label:e.a.label+' ↔ '+e.b.label})).join(''):'';
    }).join(''):'<p>'+esc($('empty-state').textContent)+'</p>');
  $('modal').showModal();$('modal-content').scrollTop=0;
}
function edgeSources(e){
  const date=timelineDate(),ref=timeline.edgeRef(e);
  if(!date)return e.sources;
  return e.sources.filter(s=>s.url===ref?.url||s.date&&s.date<=date);
}
function qualificationDetail(e){
  const role=graph.edges.find(r=>r.kind==='rte'&&r.project===e.project);
  const scopeText=(e.scopes||[]).map(id=>'<span class="pill">'+esc(scopes[id][0])+'</span>').join('');
  const context=role&&timelineAllows(role)?'<div class="note"><strong>RTE · </strong>'+esc(role.note)+'</div>':'';
  return scopeText+context+(e.trace?'<code class="trace">'+esc(e.project)+'<br>'+e.trace.map(esc).join('<br>')+'</code>':'');
}
// Deux faits entre les mêmes organisations doivent rester sélectionnables.
const pairs=new Map();
for(const e of graph.edges.filter(e=>e.bond)){
  const key=[e.source,e.target].sort().join('|');
  if(!pairs.has(key))pairs.set(key,[]);
  pairs.get(key).push(e);
}
for(const group of pairs.values())if(group.length>1)group.forEach((e,i)=>e.bend=(i?1:-1)*(e.source<e.target?1:-1));

function nodeColor(n){return n.type==='theme'?n.color:n.type==='rte'?palette.rte:n.type==='project'?(n.family==='Ingénierie'?palette.engineering:palette.dc):palette.organization}
function edgeColor(e){return e.bond?bonds[e.bond][1]:e.kind==='theme'?e.b.color:e.kind==='rte'?(e.analytic?palette.analytic:palette.rte):(palette[e.kind]||palette.contexte)}
function dot(c){return '<span class="dot" style="--dot:'+c+'"></span>'}
function activeProjectIds(){return new Set(data.projects.filter(p=>(state.family==='all'||p.family===state.family)&&(!state.project||p.id===state.project)&&projectAllows(p)).map(p=>p.id))}
function countRelated(id){return state.activeEdges.filter(e=>e.source===id||e.target===id).length}
function renderProjects(){
  const list=data.projects.slice().sort((a,b)=>a.family.localeCompare(b.family,'fr')||a.label.localeCompare(b.label,'fr')).filter(p=>state.family==='all'||p.family===state.family);
  $('project-list').innerHTML=list.map(p=>'<button class="project-row '+(state.project===p.id?'selected':'')+(!projectAllows(p)?' timeline-future':'')+'" data-project="'+esc(p.id)+'" aria-pressed="'+(state.project===p.id)+'">'+dot(p.family==='Ingénierie'?palette.engineering:palette.dc)+'<span>'+esc(p.label)+'</span><span class="project-count">'+(projectAllows(p)?(state.layout==='themes'?(motifCount(p.id)||'—'):qualify(new Set([p.id])).positions.length):(timeline.projectRef(p.id)?.date.slice(0,4)||'—'))+'</span></button>').join('');
  document.querySelectorAll('[data-family]').forEach(b=>{b.classList.toggle('selected',b.dataset.family===state.family);b.setAttribute('aria-pressed',String(b.dataset.family===state.family))});
}
function renderFilters(){
  renderQualification();
  const thematic=state.layout==='themes';
  $('network').setAttribute('aria-label',thematic?'Constellation des dossiers et motifs de revendication. Les formulaires et la matrice permettent également de consulter les sources.':'Réseau documentaire des dossiers et organisations. Les fiches sont accessibles via l’index.');
  $('search').setAttribute('placeholder',thematic?'Rechercher un dossier ou un thème…':'Rechercher un dossier ou une organisation…');
  $('theme-section').hidden=!thematic;$('position-section').hidden=thematic;$('relations-row').hidden=thematic;
  if(thematic){
    const es=visibleThemeEdges(activeProjectIds(),false);
    $('theme-filters').innerHTML='<button class="theme-filter '+(!state.theme?'selected':'')+'" data-theme-filter="all" aria-pressed="'+(!state.theme)+'"><span class="theme-label">Tous les thèmes</span><span class="number">'+new Set(es.map(e=>e.project)).size+'</span></button>'+themes.map(t=>'<button class="theme-filter '+(state.theme===t.themeId?'selected':'')+'" data-theme-filter="'+t.themeId+'" aria-pressed="'+(state.theme===t.themeId)+'">'+themeMark(t)+'<span class="theme-label">'+esc(t.label)+'</span><span class="number">'+es.filter(e=>e.b===t).length+'</span></button>').join('');
  }
  const pool=qualify(activeProjectIds(),state.scope,state.bond,new Set(Object.keys(names))).positions;
  const countKinds=Object.fromEntries(Object.keys(names).map(k=>[k,pool.filter(e=>e.kind===k).length]));
  $('position-filters').innerHTML=Object.entries(names).map(([k,v])=>'<label class="filter-row"><input type="checkbox" data-kind="'+k+'" '+(state.kinds.has(k)?'checked':'')+'>'+dot(palette[k])+'<span>'+v+'</span><span class="count">'+countKinds[k]+'</span></label>').join('');
  $('show-relations').checked=state.relations;$('show-rte').checked=state.rte;$('show-analytic').checked=state.analytic;
}
function applyFilters({fit=true}={}){
  const ps=activeProjectIds();
  let activeNodes,activeEdges;
  if(state.layout==='themes'){
    const es=visibleThemeEdges(ps),matched=new Set(es.map(e=>e.project)),ts=new Set(es.map(e=>e.target));
    activeNodes=[...graph.nodes.filter(n=>n.id==='RTE'||ps.has(n.id)&&(!state.theme||matched.has(n.id))),...themes.filter(t=>ts.has(t.id))];
    const ids=new Set(activeNodes.map(n=>n.id));
    activeEdges=[...graph.edges.filter(e=>e.kind==='rte'&&ids.has(e.target)&&timelineAllows(e)&&state.rte&&(!e.analytic||state.analytic)),...es];
  }else{
    const {positions,relations}=qualify(ps);
    const projects=restricted()?new Set(positions.map(e=>e.project)):ps;
    const orgs=new Set(positions.map(e=>e.target));
    activeNodes=graph.nodes.filter(n=>n.id==='RTE'||projects.has(n.id)||orgs.has(n.id));
    const rte=graph.edges.filter(e=>e.kind==='rte'&&projects.has(e.project)&&state.rte&&timelineAllows(e)&&(!e.analytic||state.analytic));
    activeEdges=[...rte,...positions,...(state.relations?relations:[])];
  }
  const ids=new Set(activeNodes.map(n=>n.id));
  const old=new Set(state.activeNodes.map(n=>n.id));
  state.activeNodes=activeNodes;state.activeEdges=activeEdges;
  sim.setVisible(activeNodes,activeEdges);
  for(const n of activeNodes)if(!old.has(n.id)&&n.type!=='rte'){const t=sim.target.get(n.id);if(t){n.x=t.x;n.y=t.y;n.vx=n.vy=0;}}
  if(state.selected&&!(state.selected.type==='edge'?activeEdges.includes(state.selected.item):ids.has(state.selected.item.id)))state.selected=null;
  state.hover=null; $('tooltip').hidden=true;
  if(!state.motion)sim.tick(120);
  if(fit){fitPending=state.motion?48:0;fitView(true);}
  renderProjects();renderFilters();renderDetails();renderStatus();
}
function renderStatus(){
  const p=state.activeNodes.filter(n=>n.type==='project').length, o=state.activeNodes.filter(n=>n.type==='organization').length;
  $('view-title').textContent=state.project?byId.get(state.project).label:state.family==='all'?'Vue nationale':state.family;
  const thematic=state.layout==='themes',t=state.activeNodes.filter(n=>n.type==='theme').length;
  $('visible-count').textContent=thematic?p+' dossiers · '+t+' thèmes · '+state.activeEdges.filter(e=>e.kind==='theme').length+' liens thématiques':p+' dossiers · '+o+' organisations · '+state.activeEdges.length+' liens';
  if(thematic)$('view-title').textContent=(state.project?byId.get(state.project).label:state.family==='all'?'Revendications · vue nationale':state.family+' · revendications');
  $('empty-state').hidden=o>0||p>0;
  $('empty-state').textContent=thematic?'Aucun motif qualifié avec ces filtres.':chronology.enabled?'Aucun dossier visible à cette date avec les filtres actuels.':'Aucune position correspondant aux filtres.';
  if(!thematic&&state.scope==='national')$('empty-state').textContent='Aucune critique explicite de la politique énergétique nationale relevée. Les demandes de moratoire sur les data centers ont leur propre filtre.';
  else if(!thematic&&state.bond==='affiliation')$('empty-state').textContent='Aucune affiliation formelle établie. Le filtre « Statut à préciser » regroupe les rattachements ambigus.';
  else if(!thematic&&restricted()&&!p)$('empty-state').textContent='Aucun lien documenté pour cette combinaison de filtres'+(timelineDate()?' à cette date':'')+'.';
  $('clear-focus').hidden=!state.selected;
  $('motion-status').textContent=state.motion?'Simulation active':'Simulation en pause';
  $('live-dot').classList.toggle('paused',!state.motion);
  $('motion').setAttribute('aria-pressed',String(state.motion));$('motion').textContent=state.motion?'Ⅱ':'▶';renderTimeline();
}
function referenceMarkup(ref,label='Repère documentaire',displayDate=null){
  if(!ref)return '<div class="timeline-ref"><strong>'+esc(label)+'</strong>Date non renseignée dans le corpus.</div>';
  return '<div class="timeline-ref"><strong>'+esc(label)+' : '+esc(fmtDate(displayDate||ref.date))+'</strong>'+esc(ref.basis)+(displayDate&&displayDate!==ref.date?' · source antérieure ('+esc(fmtDate(ref.date))+') ; affichage à partir du projet':'')+'<a href="'+esc(urlSafe(ref.url))+'" target="_blank" rel="noopener noreferrer">'+esc(ref.title)+' ↗</a></div>';
}
const historyView=window.RTETime.init({
  graph,data,events:window.RTE_PERIODS,timeline,tax:argumentsData.taxonomy,esc,fmtDate,
  go:(date,project)=>{
    if(state.layout==='themes')setLayout('network');
    chronology.enabled=true;chronology.playing=false;$('timeline-panel').hidden=false;
    state.scope=state.bond=state.family='all';state.kinds=new Set(Object.keys(names));
    state.relations=state.rte=state.analytic=true;state.selected=null;state.project=project||null;
    const i=timeline.steps.findLastIndex(d=>d<=date);
    setTimelineStep(Math.max(0,i),{initial:true,at:date});
    measureTimeline();fitView(true);
    $('workspace').classList.remove('filters-open','details-open');
  }
});
function openPeriods(tab='compare',id=state.project){
  pauseTimeline();
  historyView.open(tab,id,timelineDate());
}
$('compare-launch').onclick=()=>openPeriods();
$('step-summary').onclick=()=>openPeriods('phases',historyView.stepEvents(timelineDate())[0]?.project||'');
function renderTimeline(){
  const n=timeline.steps.length, date=timelineDate(),full=chronology.index===n;
  $('timeline-panel').hidden=!chronology.enabled;
  $('timeline-toggle').setAttribute('aria-expanded',String(chronology.enabled));
  if(!chronology.enabled)return;
  $('timeline-range').max=String(n);$('timeline-range').value=String(chronology.index);
  $('timeline-range').setAttribute('aria-valuetext',full?'Corpus complet, non datés inclus':fmtDate(date));
  $('timeline-date').textContent=full?'Corpus complet · hors chronologie':fmtDate(date);
  $('timeline-min').textContent=fmtDate(timeline.steps[0]);$('timeline-max').textContent=fmtDate(timeline.steps[n-1]);
  $('timeline-event').textContent=state.layout==='themes'&&!full?'Motifs à source datée au repère sélectionné':full?'Éléments non datés inclus':(chronology.delta||'Repère '+(chronology.index+1)+' / '+n);
  const summary=historyView.summary(date);
  $('step-summary').hidden=!summary;$('step-summary').textContent=summary;
  measureTimeline();
  $('timeline-prev').disabled=chronology.index===0&&date===timeline.steps[0];$('timeline-next').disabled=full;
  $('timeline-full').classList.toggle('selected',full);
  $('timeline-play').textContent=chronology.playing?'Ⅱ':'▶';
  $('timeline-play').setAttribute('aria-label',chronology.playing?'Suspendre la lecture':'Lire la chronologie');
}
function pauseTimeline(){chronology.playing=false;chronology.lastTick=null;renderTimeline()}
function setTimelineStep(i,{initial=false,at=null}={}){
  chronology.at=at;
  const n=timeline.steps.length;
  const previous=new Set(initial?[]:state.activeNodes.map(x=>x.id)),previousEdges=new Set(initial?[]:state.activeEdges.map(x=>x.id));
  const old=chronology.index;
  chronology.index=Math.max(0,Math.min(n,Math.round(Number(i)||0)));
  timelineSnapshot=timeline.snapshot(timelineDate());
  applyFilters();
  if(chronology.index<n&&(initial||chronology.index>old)){
    const added=state.activeNodes.filter(x=>x.id!=='RTE'&&!previous.has(x.id));
    chronology.newest=new Set(added.map(x=>x.id));chronology.flashUntil=Date.now()+1400;
    const p=added.filter(x=>x.type==='project').length, o=added.filter(x=>x.type==='organization').length, e=state.activeEdges.filter(x=>!previousEdges.has(x.id)).length;
    chronology.delta=[p?'+'+p+' dossier'+(p>1?'s':''):'',o?'+'+o+' organisation'+(o>1?'s':''):'',e?'+'+e+' lien'+(e>1?'s':''):''].filter(Boolean).join(' · ');
  }else{chronology.newest=new Set();chronology.delta='';}
  if(chronology.index>=n)pauseTimeline();
  renderTimeline();
}
function toggleTimeline(on=!chronology.enabled){
  chronology.enabled=on;chronology.playing=false;chronology.lastTick=null;chronology.newest=new Set();chronology.delta='';
  $('timeline-panel').hidden=!on;measureTimeline();
  if(on)setTimelineStep(0,{initial:true});
  else{timelineSnapshot=timeline.snapshot(null);applyFilters();}
  renderTimeline();
}
function playTimeline(){
  if(chronology.playing){pauseTimeline();return;}
  if(chronology.index>=timeline.steps.length-1)setTimelineStep(0,{initial:true});
  chronology.playing=true;chronology.lastTick=null;renderTimeline();
}
function stat(label,val){return '<div class="stat"><strong>'+val+'</strong><span>'+label+'</span></div>'}
function sourceLinks(sources){
  const seen=new Set(), ss=(sources||[]).filter(s=>urlSafe(s.url)&&!seen.has(s.url)&&seen.add(s.url)); 
  return ss.length?'<details class="source-block"><summary>'+ss.length+' source'+(ss.length>1?'s':'')+' du corpus</summary>'+ss.map(s=>'<a class="source-item" target="_blank" rel="noopener noreferrer" href="'+esc(urlSafe(s.url))+'"><strong>'+esc(s.title||s.url)+'</strong><span>'+esc([s.publisher,s.date?fmtDate(s.date):''].filter(Boolean).join(' · ')||'Référence du dépôt')+' ↗</span></a>').join('')+'</details>':'<p class="event-meta">Aucune URL probante associée dans le corpus.</p>';
}
function linkDetail(e,other){
  const color=edgeColor(e), project=byId.get(e.project);
  return '<button class="related" data-edge="'+esc(e.id)+'">'+dot(color)+'<span class="related-text">'+esc(other?other.label:e.label)+'<small>'+esc(other?[e.bond?project?.label:null,describe(e),e.note||e.label].filter(Boolean).join(' · '):(project?.label||''))+'</small></span><span class="arrow">›</span></button>';
}
function nodeButton(n,sub=''){return '<button class="related" data-node="'+esc(n.id)+'">'+dot(nodeColor(n))+'<span class="related-text">'+esc(n.label)+(sub?'<small>'+esc(sub)+'</small>':'')+'</span><span class="arrow">›</span></button>'}
function themeRecordCards(records,theme=null){
  return datedRecords(records).map(r=>'<article class="argument"><div class="event-meta">'+esc(r.kind)+' · '+esc(r.date?fmtDate(r.date):'Sans date précise')+'</div><p>'+esc(r.summary)+'</p><div class="argument-tags">'+r.themes.map(id=>'<span class="argument-tag">'+esc(themesById.get(id).short)+'</span>').join('')+'</div>'+sourceLinks(r.sources.filter(s=>!timelineDate()||s.date&&s.date<=timelineDate()))+'</article>').join('');
}
function themeLinks(pid){
  const es=visibleThemeEdges(new Set([pid]),false);
  return es.length?es.map(e=>'<button class="related" data-theme-edge="'+esc(e.id)+'">'+themeMark(e.b)+'<span class="related-text">'+esc(e.b.label)+'<small>'+datedRecords(e.records).length+' formulation(s) dans le corpus</small></span><span class="arrow">›</span></button>').join(''):'<p>'+esc(timelineDate()?'Aucun motif doté d’une source datée visible à ce repère.':argumentsData.coverage[pid]?.note||'Motif non qualifié dans le corpus.')+'</p>';
}
function themesOverview(){
  const ps=state.activeNodes.filter(n=>n.type==='project'),es=state.activeEdges.filter(e=>e.kind==='theme');
  const matched=new Set(es.map(e=>e.project));
  return '<div class="eyebrow">Lecture thématique</div><h2>Pourquoi<br>contester ?</h2><p>Explorer les demandes, réserves et critiques documentées par dossier, au-delà du réseau d’organisations.</p><div class="stats">'+stat('Dossiers qualifiés',matched.size)+stat('Thèmes visibles',new Set(es.map(e=>e.target)).size)+stat('Dossier–thème',es.length)+'</div><button class="control matrix-btn" data-matrix>Comparer les dossiers ↗</button><h3>Taxonomie des motifs</h3>'+themes.map(t=>'<button class="related" data-theme-node="'+esc(t.themeId)+'">'+themeMark(t)+'<span class="related-text">'+esc(t.label)+'</span><span class="number">'+es.filter(e=>e.b===t).length+'</span></button>').join('')+
    '<div class="rule"></div><h3>Couverture documentaire</h3><p>'+matched.size+' dossier(s) avec motif qualifié sur '+ps.length+' visible(s). '+(timelineDate()?'Les motifs sans date structurée sont exclus de ce repère.':'Les dossiers sans motif qualifié ne sont pas assimilés à des dossiers sans contestation.')+'</p>'+ps.filter(p=>!matched.has(p.id)).map(p=>nodeButton(p,'Non qualifié à ce repère')).join('')+'<div class="note">Une arête colorée relie un dossier à un motif attesté dans ses fiches sources. Un disque bordé de pointillés indique un dossier sans motif qualifié visible. Deux dossiers partageant un thème ne prouvent ni une coordination ni une opposition directe à RTE. Les volumes reflètent la documentation, non l’intensité.</div><button class="control" data-method>Voir la méthode et les limites ↗</button>';
}
function renderThemeNode(n){
  const es=state.activeEdges.filter(e=>e.kind==='theme'&&e.b===n);
  return '<button class="back-btn" data-overview>← Vue d’ensemble</button><div class="eyebrow">Thème transversal</div><h2>'+esc(n.label)+'</h2><p>'+esc(n.description)+'</p><div class="stats">'+stat('Dossiers',es.length)+stat('Formulations',es.reduce((z,e)=>z+datedRecords(e.records).length,0))+'</div><h3>Dossiers concernés</h3>'+es.map(e=>linkDetail(e,e.a)).join('')+'<div class="note">Convergence de motifs documentés, pas de relation entre acteurs ni de score de risque.</div>';
}
function renderThemeEdge(e){
  const rs=datedRecords(e.records);
  return '<button class="back-btn" data-overview>← Vue d’ensemble</button><div class="eyebrow">Dossier / revendication</div><h2>'+esc(e.b.label)+'</h2>'+nodeButton(e.a,'Dossier')+'<p>'+esc(e.b.description)+'</p><h3>Motifs documentés</h3>'+themeRecordCards(rs,e.b.themeId)+'<div class="note">Synthèses des fiches sources : il s’agit de positions rapportées, pas de constats techniques établis. La date est celle d’une source associée, pas le début de la revendication.</div>';
}
function renderOverview(){
  if(state.layout==='themes')return themesOverview();
  const active=state.activeNodes;const ps=active.filter(n=>n.type==='project'),os=active.filter(n=>n.type==='organization');
  const positions=state.activeEdges.filter(e=>names[e.kind]), relations=state.activeEdges.filter(e=>e.kind==='relation');
  const counts=Object.fromEntries(Object.keys(names).map(k=>[k,positions.filter(e=>e.kind===k).length]));
  const mult=active.filter(n=>n.type==='organization'&&new Set(positions.filter(e=>e.target===n.id).map(e=>e.project)).size>1).length;
  const full=!restricted()&&state.relations&&state.family==='all'&&!state.project&&state.kinds.size===4&&(!chronology.enabled||timelineDate()==null);
  return '<div class="eyebrow">Vue d’ensemble · '+fmtDate(data.version)+'</div><h2>Controverses<br>territoriales.</h2><p>Une lecture relationnelle des grands projets électriques et des raccordements de data centers, à partir des cartographies existantes.</p>'+
    (chronology.enabled?'<div class="timeline-ref"><strong>'+(timelineDate()?'État du corpus au '+esc(fmtDate(timelineDate())):'Corpus complet, non datés inclus')+'</strong>La date est un premier repère documentaire, non la création du projet ou du groupe. Les étapes sont les dates où le réseau s’enrichit.</div>':'')+
    '<div class="stats">'+stat('Dossiers',ps.length)+stat('Organisations',os.length)+stat('Liens visibles',state.activeEdges.length)+'</div>'+
    (restricted()?'<div class="note">'+esc(scopes[state.scope][0])+' · '+esc(bonds[state.bond][0])+'</div>':'')+
    (state.relations?bondLegend(relations):'')+
    '<h3>Positions par dossier</h3><div class="mini-chart">'+Object.entries(counts).map(([k,v])=>'<span style="background:'+palette[k]+';flex:'+v+'"></span>').join('')+'</div>'+
    Object.entries(names).map(([k,v])=>'<div class="legend-row">'+dot(palette[k])+'<span class="legend-label">'+v+'</span><span class="number">'+counts[k]+'</span></div>').join('')+
    '<div class="rule"></div><h3>Lire la constellation</h3>'+
    '<div class="legend-row">'+dot(palette.rte)+'RTE · point de référence</div><div class="legend-row">'+dot(palette.engineering)+'Projet d’ingénierie</div><div class="legend-row">'+dot(palette.dc)+'Projet de data center</div><div class="legend-row">'+dot(palette.organization)+'Organisation / collectif</div>'+
    '<div class="legend-row"><span class="line-key rte"></span> Rôle RTE documenté</div><div class="legend-row"><span class="line-key analytic"></span> Rattachement analytique</div><div class="legend-row">Traits entre organisations · légende ci-dessus</div>'+
    '<div class="rule"></div><h3>Convergences documentées</h3><p><strong>'+mult+'</strong> fiches présentes dans plusieurs dossiers et <strong>'+relations.length+'</strong> relations interorganisationnelles visibles'+(full?' dans le corpus consolidé':' pour les filtres actuels')+'.</p>'+
    '<div class="note">La proximité graphique résulte de la simulation, et non d’un score de défiance, d’influence ou de risque. Une position sur un projet ne signifie pas une opposition directe à RTE.</div>'+
    '<p>Clique sur un point ou un lien pour parcourir les relations et les sources. Le focus d’une organisation fait ressortir ses liens vers RTE via les dossiers documentés, sans ajouter de relation directe.</p><button class="control" data-method>Voir la méthode et les limites ↗</button>';
}
function renderNode(n){
  if(n.type==='theme')return renderThemeNode(n);
  const edges=state.activeEdges.filter(e=>e.source===n.id||e.target===n.id);
  const title='<button class="back-btn" data-overview>← Vue d’ensemble</button><div class="eyebrow">'+(n.type==='rte'?'Référence centrale':n.type==='project'?'Dossier · '+esc(n.family):'Fiche organisation')+'</div><h2>'+esc(n.label)+'</h2>';
  let content=title;
  if(n.type==='rte'){
    const factual=edges.filter(e=>!e.analytic), analytical=edges.filter(e=>e.analytic);
    content+='<p>Réseau de Transport d’Électricité. Les arêtes relient RTE aux dossiers du corpus, en distinguant son rôle documenté d’un simple périmètre d’analyse.</p><div class="stats">'+stat('Dossiers liés',edges.length)+stat('Rôle documenté',factual.length)+stat('Périmètre seul',analytical.length)+'</div><h3>Dossiers liés</h3>'+edges.map(e=>linkDetail(e,e.b)).join('');
  }else if(n.type==='project'){
    const ps=edges.filter(e=>names[e.kind]), re=edges.filter(e=>e.kind==='rte');
    content+=referenceMarkup(timeline.projectRef(n.id),'Première référence au projet')+historyView.panel(n,timelineDate());
    if(state.layout==='themes')return content+'<p>'+esc(n.family)+' · '+esc(n.rteRole)+'</p><div class="detail-actions"><button class="control" data-isolate="'+esc(n.id)+'">'+(state.project===n.id?'Tous les dossiers':'Isoler ce dossier')+'</button><a class="control" href="'+esc(urlSafe(n.pages))+'" target="_blank" rel="noopener noreferrer">Cartographie source ↗</a></div><h3>Motifs et revendications</h3>'+themeLinks(n.id)+'<div class="note">Les formulations sont agrégées au dossier, sans attribution automatique à une organisation.</div>';

    content+='<span class="pill">'+esc(n.family)+'</span><span class="pill">'+esc(n.rteRole)+'</span><p>'+esc(n.notes||'Dossier issu du corpus des cartographies territoriales.')+'</p><div class="detail-actions"><button class="control" data-isolate="'+esc(n.id)+'">'+(state.project===n.id?'Tous les dossiers':'Isoler ce dossier')+'</button><a class="control" href="'+esc(urlSafe(n.pages))+'" target="_blank" rel="noopener noreferrer">Cartographie source ↗</a></div>'+
      '<div class="stats">'+stat('Fiches liées',new Set(ps.map(e=>e.target)).size)+stat('Positions',ps.length)+stat('Lien RTE',re.length)+'</div><h3>Rôle de RTE</h3>'+(re.length?re.map(e=>'<div class="event-meta">'+esc(e.note||e.label)+'</div>'+sourceLinks(edgeSources(e))).join(''):'<p>Non visible avec les filtres actuels.</p>')+
      (state.relations?bondLegend(state.activeEdges.filter(e=>e.project===n.id&&e.bond)):'')+'<h3>Motifs et revendications du dossier</h3>'+themeLinks(n.id)+'<h3>Positions et mentions</h3>'+ps.map(e=>linkDetail(e,e.b)).join('');
  }else{
    const ps=edges.filter(e=>names[e.kind]), re=edges.filter(e=>e.kind==='relation');
    content+=historyView.panel(n,timelineDate());
    const known=window.RTE_PERIODS.some(e=>e.kind==='creation'&&e.orgs.includes(n.id)&&e.date<=(timelineDate()||data.version));
    const hist=known?'Constitution documentée · voir repères':'Création non datée à ce repère';
    const orgDate=timeline.orgRef(n.id);content+=referenceMarkup(orgDate?.source,'Première apparition dans la chronologie',orgDate?.date);
    content+='<span class="pill">'+esc(hist)+'</span><p>'+esc(known?'La date de la pièce et celle de la constitution peuvent différer.':n.history==='creation_doc'?'Aucune date de création vérifiée à ce repère.':n.history_note)+'</p><p>Première date de source : '+esc(fmtDate(n.first_source_date))+'.</p><div class="stats">'+stat('Dossiers',new Set(ps.map(e=>e.project)).size)+stat('Positions',ps.length)+stat('Relations',re.length)+'</div>'+
      '<h3>Positions et mentions par dossier</h3>'+(ps.length?ps.map(e=>linkDetail(e,e.a)).join(''):'<p>Aucune visible.</p>')+
      '<h3>Relations publiques documentées</h3>'+(re.length?re.map(e=>linkDetail(e,e.a.id===n.id?e.b:e.a)).join(''):'<p>Aucune relation visible dans les filtres actuels.</p>')+
      '<div class="note">Les relations et positions décrivent des faits rapportés dans des dossiers précis ; elles ne qualifient pas une relation générale avec RTE.</div>';
    if(known&&n.history_sources?.length)content+='<h3>Historicité</h3>'+sourceLinks(n.history_sources);
  }
  return content;
}
function renderEdge(e){
  if(e.kind==='theme')return renderThemeEdge(e);
  const p=byId.get(e.project),a=e.a,b=e.b;
  return '<button class="back-btn" data-overview>← Vue d’ensemble</button><div class="eyebrow">Relation · '+esc(e.kind==='rte'?'RTE / projet':e.kind==='relation'?describe(e):'Position sur un dossier')+'</div><h2>'+esc(e.label)+'</h2><p>'+dot(edgeColor(e))+' '+esc(p?.label||'')+'</p>'+
    referenceMarkup(timeline.edgeRef(e),'Date de la première preuve retenue')+
    '<h3>Entités reliées</h3>'+nodeButton(a)+nodeButton(b)+'<div class="rule"></div><h3>Justification dans le corpus</h3>'+
    (e.analytic?'<div class="note">Ce rattachement délimite le périmètre de la cartographie. Il ne prouve pas une implication opérationnelle de RTE.</div>':'<p>Qualification reprise des données consolidées du dossier. Les sources sont celles des cartographies initiales.</p>')+
    qualificationDetail(e)+sourceLinks(edgeSources(e))+(p?'<div class="detail-actions"><a class="control" target="_blank" rel="noopener noreferrer" href="'+esc(urlSafe(p.pages))+'">Consulter la cartographie ↗</a></div>':'')+
    '<div class="note">Le lien ne signifie ni coordination permanente ni qualification de danger ; il désigne uniquement le fait documenté.</div>';
}
function renderDetails(){
  const s=state.selected;
  $('details').innerHTML=s?(s.type==='edge'?renderEdge(s.item):renderNode(s.item)):renderOverview();
  $('details').scrollTop=0;
}
function showPanel(){const w=$('workspace');w.classList.remove('details-hidden');w.classList.add('details-open');w.classList.remove('filters-open');$('toggle-details').setAttribute('aria-expanded','true')}
function select(item,type='node',open=true){
  state.selected=item?{type,item}:null;state.hover=null;$('tooltip').hidden=true;
  if(item&&open)showPanel();renderDetails();renderStatus();
}
function resetFilters(){state.scope=state.bond='all';state.theme=null;state.family='all';state.project=null;state.kinds=new Set(Object.keys(names));state.relations=state.rte=state.analytic=true;state.selected=null;applyFilters();}
function selectProject(id){if(chronology.enabled&&!timelineSnapshot.nodes.has(id)){pauseTimeline();setTimelineStep(timeline.firstAppearance(id));}state.project=state.project===id?null:id;state.selected=state.project?{type:'node',item:byId.get(id)}:null;applyFilters();if(state.project)showPanel();}
function selectFromIndex(id){
  const n=byId.get(id);if(!n)return;
  if(n.type==='theme'){selectTheme(n.themeId);return;}
  if(n.type==='organization'&&state.layout==='themes')setLayout('network');
  if(chronology.enabled&&!timelineSnapshot.nodes.has(id)){pauseTimeline();setTimelineStep(timeline.firstAppearance(id));}
  if(!state.activeNodes.includes(n)){resetFilters();}

  select(n);const p=screen(n);if(p.x<30||p.x>width-30||p.y<65||p.y>height-60){cameraGoal={x:n.x,y:n.y,k:Math.max(camera.k,.8)};}
  if($('modal').open)$('modal').close();$('search-results').hidden=true;$('search').value='';
}
function setLayout(mode){
  const prev=state.layout;state.layout=mode;
  if(mode==='themes')state.scope=state.bond='all';
  document.querySelectorAll('[data-layout]').forEach(q=>{q.classList.toggle('selected',q.dataset.layout===mode);q.setAttribute('aria-pressed',String(q.dataset.layout===mode))});
  sim.setMode(mode);
  if(prev==='themes'||mode==='themes'){state.theme=null;state.selected=null;applyFilters();}
  if(!state.motion){sim.tick(180);fitView(true)}else{fitPending=60;fitView(true)}
}
function selectTheme(id){
  if(state.layout!=='themes')setLayout('themes');
  state.theme=id==='all'?null:id;state.selected=null;applyFilters();
  if(state.theme){const t=themesById.get(state.theme);if(state.activeNodes.includes(t))select(t);}
}
function openThemeEdge(id){
  const e=themeEdges.find(x=>x.id===id);if(!e)return;
  if(state.layout!=='themes')setLayout('themes');
  if(!state.activeEdges.includes(e)){
    state.project=null;state.family='all';state.theme=null;applyFilters();
  }
  if(state.activeEdges.includes(e))select(e,'edge');
  if($('modal').open)$('modal').close();
}
function renderMatrix(){
  const ps=data.projects.filter(p=>activeProjectIds().has(p.id)).slice().sort((a,b)=>a.family.localeCompare(b.family)||a.label.localeCompare(b.label,'fr'));
  const es=visibleThemeEdges(new Set(ps.map(p=>p.id)),false);
  $('modal-title').textContent='Matrice des revendications';
  $('modal-content').innerHTML='<p>Chaque case colorée indique au moins un motif documenté dans le dossier. Clique pour consulter les formulations et les sources. Un tiret signifie non qualifié, pas absence de contestation.</p><div class="matrix-scroll"><table class="theme-matrix"><thead><tr><th>Dossier</th>'+themes.map(t=>'<th title="'+esc(t.label)+'">'+themeMark(t)+' '+esc(t.short)+'</th>').join('')+'</tr></thead><tbody>'+ps.map(p=>'<tr><th scope="row">'+esc(p.label)+'</th>'+themes.map(t=>{const e=es.find(x=>x.project===p.id&&x.b===t);return e?'<td><button data-theme-edge="'+esc(e.id)+'" style="--theme:'+t.color+'" aria-label="'+esc(p.label+' — '+t.label)+'" title="Consulter les formulations">●</button></td>':'<td class="unqualified">—</td>'}).join('')+'</tr>').join('')+'</tbody></table></div><p class="event-meta">Périmètre : famille et dossier sélectionnés'+(timelineDate()?' · au '+esc(fmtDate(timelineDate())):' · corpus complet')+'. Toutes les catégories sont affichées, y compris si un filtre thématique est actif.</p>';
  $('modal').classList.add('matrix-modal');$('modal').showModal();
}
function renderMethod(){
  $('modal').classList.remove('matrix-modal');
  $('modal-title').textContent='Méthodologie et limites';
  $('modal-content').innerHTML='<p><strong>Corpus : '+esc(data.version)+'</strong> · '+data.projects.length+' dossiers. Les données proviennent des dépôts GitHub de cartographie existants.</p>'+
    Object.entries({Périmètre:data.method.coverage,Unités:data.method.unit,Positions:data.method.position,Relations:data.method.network,Recoupements:data.method.territory,Historicité:data.method.history,'Landes de Gascogne':data.method.landes,Confidentialité:data.method.privacy}).map(([k,v])=>'<h3>'+esc(k)+'</h3><p>'+esc(v)+'</p>').join('')+
    '<h3>Objet et forme du lien</h3><p>Le premier filtre compte des positions par dossier. Une opposition à un ouvrage peut aussi viser une variante technique. Les catégories se recoupent. Pour les sites industriels, le rôle de RTE peut se limiter à un raccordement étudié ou annoncé. Les cas incertains sont isolés. Les demandes de moratoire national sur les centres de données restent distinctes de la politique énergétique nationale.</p>'+
    '<p>Le second filtre compte des faits entre deux structures. Cosigner un texte, soutenir un requérant et agir dans une même procédure sont trois faits distincts. Aucune adhésion formelle ne découle du seul nom d’une antenne. Les liens ambigus restent sous « Statut à préciser ». En croisant les filtres, les deux parties doivent répondre au premier critère dans le même dossier. Un zéro signale une absence de preuve retenue.</p>'+
    '<h3>Lecture graphique et dates</h3><p>La position des points résulte de la simulation. Les traits montrent des faits, sans mesure d’influence. Béthune, Bordeaux et Bessé-sur-Braye sont rattachés au périmètre analytique. Le dossier OpCore apporte du contexte sectoriel et ne constitue pas un site supplémentaire.</p>'+
    '<p>Les repères correspondent aux premières sources datables de chaque fiche ou lien, selon le champ date, une URL éditoriale ou un titre explicite. Ils ne datent ni la création des structures ni chaque détail de la synthèse. Les filtres appliquent la qualification consolidée à ces repères. Les éléments sans date restent disponibles dans le corpus complet. Un lien attend la visibilité de ses deux extrémités dans le même dossier.</p>';
  $('modal-content').innerHTML+='<h3>Comparaison et récence</h3><p>Le journal croise les dates publiées par les institutions et les porteurs avec une sélection de prises de position datées. Un arrêté, une déclaration d’utilité publique ou une annonce ne valent pas début des travaux. La date d’une pièce rapportant une intervention peut être ultérieure au fait. Les créations imprécises ne reçoivent aucune date artificielle. Les écarts mesurent des ajouts documentaires, sans déduire une causalité ou une fin de mobilisation. Le journal thématique est annoté pièce par pièce. La vue Revendications reprend les fiches consolidées, dont certaines synthétisent plusieurs sources.</p>';
  $('modal-content').innerHTML+='<h3>Revendications : méthode de qualification</h3><p>Relecture des fiches de positions et de leurs éléments probants dans les 21 dossiers. Les thèmes sont attribués à des formulations explicites, reformulées sans extrapolation, puis agrégés au dossier. Plusieurs thèmes peuvent s’appliquer à une même formulation. Les affirmations sectorielles sans ancrage spécifique, les sources sans URL et les URLs à vérifier sont exclues. Une réserve, une question ou une demande d’expertise n’est pas assimilée à un refus du projet. Les repères temporels sont les dates complètes renseignées des sources associées ; les formulations non datées figurent dans le corpus complet. Les sources sont celles du corpus initial ; elles n’ont pas été revérifiées indépendamment. Les regroupements ne prouvent aucune coordination entre organisations.</p>';
  $('modal').showModal();
}
function renderCatalog(){
  $('modal').classList.remove('matrix-modal');
  $('modal-title').textContent='Index des dossiers et organisations';
  $('modal-content').innerHTML='<input id="catalog-search" type="search" aria-label="Filtrer l’index" placeholder="Filtrer les fiches…"><div id="catalog-list"></div>';
  const list=()=>{const q=normalize($('catalog-search').value);$('catalog-list').innerHTML=graph.nodes.filter(n=>normalize(n.label).includes(q)).sort((a,b)=>a.type.localeCompare(b.type)||a.label.localeCompare(b.label,'fr')).map(n=>'<button class="catalog-row" data-node="'+esc(n.id)+'">'+dot(nodeColor(n))+'<span>'+esc(n.label)+'</span><span class="result-kind">'+(n.type==='organization'?'Organisation':n.type==='project'?'Dossier':n.type==='theme'?'Thème':'Référence')+'</span></button>').join('')||'<p>Aucun résultat.</p>'};
  $('catalog-search').addEventListener('input',list);list();$('modal').showModal();$('catalog-search').focus();
}
function search(){const q=normalize($('search').value.trim());const list=$('search-results');if(!q){list.hidden=true;return;}const matches=(state.layout==='themes'?[...graph.nodes.filter(n=>n.type!=='organization'),...themes]:graph.nodes).filter(n=>normalize(n.label).includes(q)).sort((a,b)=>Number(!normalize(a.label).startsWith(q))-Number(!normalize(b.label).startsWith(q))||a.label.localeCompare(b.label,'fr')).slice(0,12);list.innerHTML=matches.map(n=>'<button data-node="'+esc(n.id)+'">'+dot(nodeColor(n))+'<span>'+esc(n.label)+'</span><span class="result-kind">'+(n.type==='organization'?'Organisation':n.type==='project'?'Dossier':n.type==='theme'?'Thème':'Référence')+'</span></button>').join('')||'<div style="padding:10px;color:#a5b7c8">Aucun résultat</div>';list.hidden=false;}
/* Rendu du réseau : géométrie des courbes et des points. */
const rgba=(hex,a)=>{const h=hex.slice(1);return 'rgba('+parseInt(h.slice(0,2),16)+','+parseInt(h.slice(2,4),16)+','+parseInt(h.slice(4,6),16)+','+a+')'};
function screen(n){return{x:width/2+(n.x-camera.x)*camera.k,y:(height-timelinePad())/2+(n.y-camera.y)*camera.k}}
function world(x,y){return{x:(x-width/2)/camera.k+camera.x,y:(y-(height-timelinePad())/2)/camera.k+camera.y}}
function nodeRadius(n){return n.type==='theme'?Math.max(7,Math.min(16,n.r*camera.k)):state.layout==='themes'&&n.type==='project'?8:n.type==='rte'?Math.max(14,Math.min(31,n.r*camera.k)):n.type==='project'?Math.max(5.5,Math.min(19,n.r*camera.k)):Math.max(3,Math.min(13,n.r*camera.k));}
function fitView(smooth=false){
  if(width<2||height<2)return;
  const nodes=state.activeNodes;
  const maxX=Math.max(95,...nodes.map(n=>Math.abs(n.x)+n.r+30));
  const maxY=Math.max(95,...nodes.map(n=>Math.abs(n.y)+n.r+30));
  const k=Math.max(.15,Math.min(1.7,(width-52)/(maxX*2),(height-116-timelinePad())/(maxY*2)));
  if(smooth)cameraGoal={x:0,y:0,k};else{camera={x:0,y:0,k};cameraGoal=null;}
}
function zoomAt(mult,x=width/2,y=height/2){
  cameraGoal=null;const before=world(x,y);camera.k=Math.max(.13,Math.min(4.5,camera.k*mult));camera.x=before.x-(x-width/2)/camera.k;camera.y=before.y-(y-(height-timelinePad())/2)/camera.k;fitPending=0;
}
function curve(e){
  const p=screen(e.a),q=screen(e.b);const dx=q.x-p.x,dy=q.y-p.y,len=Math.max(1,Math.hypot(dx,dy));
  const sign=e.bend||(Force.hash(e.id+'bend')>.5?1:-1);const amplitude=(e.kind==='relation'?.21:e.kind==='rte'?.09:.115)*Math.min(len,300)*sign;
  return {p,q,c:{x:(p.x+q.x)/2-dy/len*amplitude,y:(p.y+q.y)/2+dx/len*amplitude}};
}
function onCurve(c,t){const u=1-t;return{x:u*u*c.p.x+2*u*t*c.c.x+t*t*c.q.x,y:u*u*c.p.y+2*u*t*c.c.y+t*t*c.q.y}}
function drawCurve(e,focus,active){
  const c=curve(e),color=edgeColor(e);context.beginPath();context.moveTo(c.p.x,c.p.y);context.quadraticCurveTo(c.c.x,c.c.y,c.q.x,c.q.y);
  const alpha=focus?(active?.86:.045):(e.kind==='theme'?.32:e.kind==='rte'?.52:e.kind==='relation'?.76:.32);
  context.strokeStyle=rgba(color,alpha);context.lineWidth=focus&&active?1.65:e.kind==='rte'?1.05:e.kind==='relation'?1.45:.75;
  context.setLineDash(e.bond?(bonds[e.bond][2]||[]):e.analytic?[5,4]:e.kind==='contexte'?[2,4]:[]);
  if(focus&&active){context.shadowColor=rgba(color,.65);context.shadowBlur=6}
  context.stroke();context.shadowBlur=0;context.setLineDash([]);
  if(state.motion&&!e.analytic&&(focus&&active||(!focus&&e.kind==='rte'&&Number(e.id.slice(1))%3===0))){
    const t=(time*.00019+Force.hash(e.id))%1,q=onCurve(c,t);
    context.fillStyle=rgba(color,focus?.72:.55);context.beginPath();context.arc(q.x,q.y,focus?1.8:1.25,0,Math.PI*2);context.fill();
  }
}
function drawNode(n,focus,active,primary){
  const p=screen(n),r=nodeRadius(n),color=nodeColor(n),a=focus?(active?1:.13):1;
  context.globalAlpha=a;context.shadowBlur=state.layout==='themes'?(primary?10:n.type==='rte'?12:3):primary?23:n.type==='rte'?22:n.type==='project'?13:5;context.shadowColor=color;
  if(n.type==='rte'){
    context.beginPath();context.arc(p.x,p.y,r+6+Math.sin(time*.0016)*1.5,0,Math.PI*2);context.strokeStyle=rgba(color,.38);context.lineWidth=1;context.stroke();
    context.fillStyle='#153f47';context.beginPath();context.arc(p.x,p.y,r,0,Math.PI*2);context.fill();context.strokeStyle=color;context.lineWidth=1.5;context.stroke();
    context.shadowBlur=0;context.font='700 '+Math.max(10,Math.min(17,r*.74))+'px system-ui';context.textAlign='center';context.textBaseline='middle';context.fillStyle='#e7ffff';context.fillText('RTE',p.x,p.y);
  }else if(n.type==='theme'){
    context.beginPath();context.moveTo(p.x,p.y-r);context.lineTo(p.x+r,p.y);context.lineTo(p.x,p.y+r);context.lineTo(p.x-r,p.y);context.closePath();context.fillStyle=rgba(color,.25);context.fill();context.strokeStyle=color;context.lineWidth=1.5;context.stroke();
    context.beginPath();context.arc(p.x,p.y,Math.max(2,r*.24),0,Math.PI*2);context.fillStyle=color;context.fill();
  }else if(n.type==='project'){
    // Un projet se distingue par un disque bordé et un noyau opaque.
    context.beginPath();context.arc(p.x,p.y,r,0,Math.PI*2);context.fillStyle=rgba(color,.15);context.fill();context.strokeStyle=color;context.lineWidth=1.3;if(state.layout==='themes'&&!state.activeEdges.some(e=>e.kind==='theme'&&e.project===n.id))context.setLineDash([2,3]);context.stroke();context.setLineDash([]);
    context.beginPath();context.arc(p.x,p.y,Math.max(2.6,r*.47),0,Math.PI*2);context.fillStyle=color;context.fill();
  }else{
    const kinds=state.activeEdges.filter(e=>e.target===n.id&&names[e.kind]).map(e=>e.kind);
    const uniq=[...new Set(kinds)];
    context.beginPath();context.arc(p.x,p.y,r,0,Math.PI*2);context.fillStyle='#0a1520';context.fill();
    context.strokeStyle=color;context.lineWidth=1.1;context.stroke();
    if(uniq.length===1){context.beginPath();context.arc(p.x,p.y,Math.max(1.15,r*.48),0,Math.PI*2);context.fillStyle=palette[uniq[0]];context.fill();}
    else if(uniq.length>1){uniq.forEach((k,i)=>{context.beginPath();context.arc(p.x,p.y,Math.max(1.2,r*.57),i*Math.PI*2/uniq.length,(i+1)*Math.PI*2/uniq.length);context.strokeStyle=palette[k];context.lineWidth=1.25;context.stroke()});}
    if(n.projectIds.length>1){context.beginPath();context.arc(p.x,p.y,r+3.1,0,Math.PI*2);context.strokeStyle=rgba(color,.6);context.lineWidth=.8;context.stroke();}
  }
  if(chronology.enabled&&chronology.newest.has(n.id)&&Date.now()<chronology.flashUntil){const pulse=1-(chronology.flashUntil-Date.now())/1400;context.shadowBlur=0;context.beginPath();context.arc(p.x,p.y,r+5+pulse*10,0,Math.PI*2);context.strokeStyle=rgba(color,Math.max(0,.85*(1-pulse)));context.lineWidth=1.6;context.stroke();}
  if(primary&&n.type!=='rte'){context.shadowBlur=0;context.beginPath();context.arc(p.x,p.y,r+7,0,Math.PI*2);context.strokeStyle='#e6feff';context.lineWidth=1.25;context.stroke();}
  context.globalAlpha=1;context.shadowBlur=0;
}
function getFocus(){
  const selection=state.hover||state.selected;
  if(!selection)return {activeNodes:new Set(),activeEdges:new Set(),primary:new Set(),focus:false};
  const item=selection.item,an=new Set(),ae=new Set(),primary=new Set();
  const add=e=>{an.add(e.source);an.add(e.target);ae.add(e.id)};
  const rtePath=project=>{for(const e of state.activeEdges)if(e.kind==='rte'&&e.target===project)add(e)};
  if(selection.type==='edge'){
    add(item);primary.add(item.a.id);primary.add(item.b.id);
    if(item.kind!=='rte'){
      rtePath(item.project);
      if(item.kind==='relation')for(const e of state.activeEdges)if(names[e.kind]&&e.project===item.project&&(e.target===item.source||e.target===item.target))add(e);
    }
  }else{
    an.add(item.id);primary.add(item.id);
    for(const e of state.activeEdges)if(e.source===item.id||e.target===item.id){
      add(e);
      if(item.type==='organization'&&names[e.kind]||item.type==='theme'&&e.kind==='theme')rtePath(e.project);
    }
    if(item.type==='project')for(const e of state.activeEdges)if(e.kind==='relation'&&e.project===item.id&&an.has(e.source)&&an.has(e.target))add(e);
  }
  return {activeNodes:an,activeEdges:ae,primary,focus:true};
}
function labelNodes(f){
  const candidates=state.activeNodes.filter(n=>n.type!=='rte'&&(f.focus?f.activeNodes.has(n.id):state.labelMode==='all'||state.labelMode==='key'&&(n.type==='project'||n.type==='theme'||n.projectIds?.length>1||(chronology.enabled&&chronology.newest.has(n.id)&&Date.now()<chronology.flashUntil))));
  candidates.sort((a,b)=>Number(f.primary.has(b.id))-Number(f.primary.has(a.id))||Number(b.type==='project')-Number(a.type==='project')||a.label.localeCompare(b.label));
  const boxes=state.activeNodes.filter(n=>n.type==='rte'||n.type==='project'||n.type==='theme').map(n=>{
    const p=screen(n),r=nodeRadius(n)+(n.type==='rte'?8:2);
    return{x:p.x-r,y:p.y-r,w:2*r,h:2*r};
  });
  for(const n of candidates){
    const p=screen(n),r=nodeRadius(n),primary=f.primary.has(n.id);
    // Les étiquettes se décalent selon les places disponibles.
    const short=n.type==='theme'&&!primary?n.short:n.label.length>35&&!primary&&camera.k<1?n.label.slice(0,32)+'…':n.label;
    const size=primary?12:n.type==='project'||n.type==='theme'?11:10;
    context.font=(primary?'700 ':n.type==='project'?'600 ':'400 ')+size+'px system-ui';
    const w=context.measureText(short).width+8,h=size+6;
    const opts=[{x:p.x+r+6,y:p.y-h/2},{x:p.x-w-r-6,y:p.y-h/2},{x:p.x-w/2,y:p.y+r+5},{x:p.x-w/2,y:p.y-r-h-5},{x:p.x+r+6,y:p.y-r-h-3},{x:p.x-w-r-6,y:p.y+r+3},{x:p.x+r+6,y:p.y+r+3},{x:p.x-w-r-6,y:p.y-r-h-3}];
    const valid=o=>o.x>4&&o.y>56&&o.x+w<width-4&&o.y+h<height-55-timelinePad()&&!boxes.some(b=>o.x<b.x+b.w&&o.x+w>b.x&&o.y<b.y+b.h&&o.y+h>b.y);
    let b=opts.find(valid);if(!b&&primary)b=opts.find(o=>o.x>4&&o.x+w<width-4&&o.y>56&&o.y+h<height-55-timelinePad())||opts[0];if(!b)continue;
    boxes.push({...b,w,h});
    context.fillStyle=rgba('#08121e',primary?.94:.80);context.fillRect(b.x,b.y,w,h);
    context.textBaseline='middle';context.textAlign='left';context.fillStyle=primary?'#f0ffff':n.type==='project'||n.type==='theme'?nodeColor(n):'#c1d5e0';context.fillText(short,b.x+4,b.y+h/2);
  }
}
function draw(){
  context.setTransform(dpr,0,0,dpr,0,0);context.clearRect(0,0,width,height);
  const f=getFocus();
  if(state.layout==='orbit'){
    let rings=[...new Set([...sim.target.values()].map(q=>Math.round(Math.hypot(q.x,q.y)/55)*55))].filter(r=>r>=110).sort((a,b)=>a-b);
    const center=screen({x:0,y:0});for(const r of rings){context.beginPath();context.arc(center.x,center.y,r*camera.k,0,Math.PI*2);context.strokeStyle='#517a901a';context.lineWidth=1;context.setLineDash([2,8]);context.stroke();context.setLineDash([]);}
  }
  for(const e of state.activeEdges)if(!f.activeEdges.has(e.id))drawCurve(e,f.focus,false);
  for(const e of state.activeEdges)if(f.activeEdges.has(e.id))drawCurve(e,true,true);
  for(const n of state.activeNodes)if(!f.activeNodes.has(n.id))drawNode(n,f.focus,false,false);
  for(const n of state.activeNodes)if(f.activeNodes.has(n.id))drawNode(n,true,true,f.primary.has(n.id));
  labelNodes(f);
  $('zoom-label').textContent=Math.round(camera.k*100)+' %';
}
function hit(x,y){
  let best=null,dd=Infinity;
  for(const n of state.activeNodes){const p=screen(n),d=Math.hypot(x-p.x,y-p.y);if(d<=Math.max(nodeRadius(n)+4,8)&&d<dd){best={type:'node',item:n};dd=d}}
  if(best)return best;
  // Les arêtes sont également sélectionnables, dans une tolérance de 4px.
  for(const e of state.activeEdges){
    const c=curve(e);let prev=c.p;
    for(let i=1;i<=16;i++){const q=onCurve(c,i/16),vx=q.x-prev.x,vy=q.y-prev.y,l=vx*vx+vy*vy,t=l?Math.max(0,Math.min(1,((x-prev.x)*vx+(y-prev.y)*vy)/l)):0;const d=Math.hypot(x-prev.x-t*vx,y-prev.y-t*vy);if(d<4&&d<dd){dd=d;best={type:'edge',item:e}}prev=q}
  }return best;
}
function showTooltip(h,x,y){
  const t=$('tooltip');if(!h){t.hidden=true;return;}
  const n=h.item;
  t.innerHTML=h.type==='node'?'<strong>'+esc(n.label)+'</strong><span>'+esc(n.type==='rte'?'Point central · RTE':n.type==='project'?n.family:n.type==='theme'?'Motif documenté':'Organisation / collectif')+' · '+countRelated(n.id)+' liens visibles</span>':'<strong>'+esc([describe(n),n.note||n.label].filter(Boolean).join(' · '))+'</strong><span>'+esc(n.a.label)+' ↔ '+esc(n.b.label)+'</span>';
  t.hidden=false;t.style.left=Math.max(5,Math.min(width-t.offsetWidth-5,x+15))+'px';t.style.top=Math.max(5,Math.min(height-t.offsetHeight-5,y+15))+'px';
}
function resize(){
  measureTimeline();
  const b=plot.getBoundingClientRect();width=Math.max(1,b.width);height=Math.max(1,b.height);dpr=Math.max(1,Math.min(2,devicePixelRatio||1));canvas.width=Math.round(width*dpr);canvas.height=Math.round(height*dpr);fitView(false);
}
new ResizeObserver(resize).observe(plot);
let pointer=null;
const loc=e=>{const b=canvas.getBoundingClientRect();return{x:e.clientX-b.left,y:e.clientY-b.top}};
canvas.addEventListener('pointerdown',e=>{
  if(e.button!==0)return;const p=loc(e),h=hit(p.x,p.y);
  pointer={id:e.pointerId,x:p.x,y:p.y,px:p.x,py:p.y,hit:h,moved:false,dragNode:h?.type==='node'&&h.item.id!=='RTE'?h.item:null};
  canvas.setPointerCapture(e.pointerId);cameraGoal=null;fitPending=0;
});
canvas.addEventListener('pointermove',e=>{
  const p=loc(e);
  if(pointer&&pointer.id===e.pointerId){
    if(!pointer.moved&&Math.hypot(p.x-pointer.x,p.y-pointer.y)>4){pointer.moved=true;canvas.classList.add('dragging');state.hover=null;$('tooltip').hidden=true;}
    if(pointer.moved){if(pointer.dragNode){const q=world(p.x,p.y),n=pointer.dragNode;n.fx=q.x;n.fy=q.y;n.x=q.x;n.y=q.y;sim.heat(.75);if(!state.motion)sim.tick(2);}else{camera.x-=(p.x-pointer.px)/camera.k;camera.y-=(p.y-pointer.py)/camera.k;}}
    pointer.px=p.x;pointer.py=p.y;
  }else{const h=hit(p.x,p.y);state.hover=h;canvas.style.cursor=h?'pointer':'grab';showTooltip(h,p.x,p.y);}
});
function endPointer(e,cancel=false){
  if(!pointer||pointer.id!==e.pointerId)return;const drag=pointer;
  if(drag.dragNode&&drag.moved){drag.dragNode.fx=null;drag.dragNode.fy=null;sim.heat(.7);}
  pointer=null;canvas.classList.remove('dragging');
  if(!cancel&&!drag.moved)select(drag.hit?.item||null,drag.hit?.type||'node');
}
canvas.addEventListener('pointerup',e=>endPointer(e));canvas.addEventListener('pointercancel',e=>endPointer(e,true));canvas.addEventListener('pointerleave',()=>{if(!pointer){state.hover=null;$('tooltip').hidden=true;}});
canvas.addEventListener('wheel',e=>{e.preventDefault();const p=loc(e);zoomAt(Math.exp(-e.deltaY*.0012),p.x,p.y);},{passive:false});
canvas.addEventListener('dblclick',e=>{const p=loc(e);zoomAt(1.3,p.x,p.y)});
function animate(ts){
  if(chronology.enabled&&chronology.playing){
    if(chronology.lastTick==null)chronology.lastTick=ts;
    else if(ts-chronology.lastTick>=1050/chronology.speed){
      chronology.lastTick=ts;
      if(chronology.index<timeline.steps.length-1)setTimelineStep(chronology.index+1);
      else pauseTimeline();
    }
  }
  if(state.motion){sim.phase=ts*.00055;sim.tick();time=ts;}else if(pointer?.dragNode&&pointer.moved){sim.tick(1);}
  if(fitPending>0&&--fitPending===0)fitView(true);
  if(cameraGoal){const g=cameraGoal;camera.x+=(g.x-camera.x)*.13;camera.y+=(g.y-camera.y)*.13;camera.k+=(g.k-camera.k)*.13;if(Math.abs(g.k-camera.k)<.001&&Math.hypot(g.x-camera.x,g.y-camera.y)<.2){camera={...g};cameraGoal=null}}
  draw();frameCount++;requestAnimationFrame(animate);
}
/* Chronologie et navigation accessible via l’index. */
$('timeline-toggle').onclick=()=>toggleTimeline();
$('timeline-close').onclick=()=>toggleTimeline(false);
$('timeline-prev').onclick=()=>{pauseTimeline();setTimelineStep(chronology.index-(chronology.at&&chronology.at>timeline.steps[chronology.index]?0:1))};
$('timeline-next').onclick=()=>{pauseTimeline();setTimelineStep(chronology.index+1)};
$('timeline-range').oninput=e=>{pauseTimeline();setTimelineStep(e.target.value)};
$('timeline-play').onclick=playTimeline;
$('timeline-full').onclick=()=>{pauseTimeline();setTimelineStep(timeline.steps.length)};
$('timeline-speed').onchange=e=>{chronology.speed=Number(e.target.value)||1;chronology.lastTick=null};
$('project-list').addEventListener('click',e=>{const b=e.target.closest('[data-project]');if(b)selectProject(b.dataset.project)});
document.querySelectorAll('[data-family]').forEach(b=>b.onclick=()=>{state.family=b.dataset.family;state.project=null;state.selected=null;applyFilters()});
$('position-filters').addEventListener('change',e=>{const k=e.target.dataset.kind;if(!k)return;e.target.checked?state.kinds.add(k):state.kinds.delete(k);applyFilters()});
for(const [id,k] of [['show-relations','relations'],['show-rte','rte'],['show-analytic','analytic']])$(id).onchange=e=>{state[k]=e.target.checked;if(k==='relations'&&!state[k])state.bond='all';applyFilters({fit:k==='relations'})};
$('reset-filters').onclick=resetFilters;
$('scope-filter').onchange=e=>changeLens('scope',e.target.value);
$('bond-filter').onchange=e=>changeLens('bond',e.target.value);
$('review-links').onclick=reviewLinks;
document.querySelectorAll('[data-layout]').forEach(b=>b.onclick=()=>setLayout(b.dataset.layout));
$('theme-matrix').onclick=renderMatrix;
$('theme-filters').addEventListener('click',e=>{const b=e.target.closest('[data-theme-filter]');if(b)selectTheme(b.dataset.themeFilter)});
$('motion').onclick=()=>{state.motion=!state.motion;if(state.motion)sim.heat(.3);renderStatus()};
$('label-mode').onclick=()=>{state.labelMode={key:'all',all:'off',off:'key'}[state.labelMode];$('label-mode').textContent='Noms : '+({key:'repères',all:'tous',off:'masqués'}[state.labelMode]);};
$('fit').onclick=()=>fitView(true);$('zoom-in').onclick=()=>zoomAt(1.25);$('zoom-out').onclick=()=>zoomAt(.8);
$('fullscreen').onclick=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await plot.requestFullscreen()}catch{}};
$('clear-focus').onclick=()=>select(null);
$('toggle-details').onclick=()=>{const w=$('workspace'),mobile=matchMedia('(max-width:820px)').matches;let show;if(mobile){show=!w.classList.contains('details-open');w.classList.toggle('details-open',show);w.classList.remove('filters-open')}else{show=w.classList.contains('details-hidden');w.classList.toggle('details-hidden',!show)}$('toggle-details').setAttribute('aria-expanded',String(show))};
$('toggle-filters').onclick=()=>{$('workspace').classList.toggle('filters-open');$('workspace').classList.remove('details-open')};
$('open-method').onclick=renderMethod;$('open-catalog').onclick=renderCatalog;$('close-modal').onclick=()=>$('modal').close();
$('search').addEventListener('input',search);$('search').addEventListener('focus',search);$('search').addEventListener('keydown',e=>{if(e.key==='Enter'){const b=$('search-results').querySelector('[data-node]');if(b){e.preventDefault();selectFromIndex(b.dataset.node)}}if(e.key==='Escape')$('search-results').hidden=true;});
document.addEventListener('click',e=>{
  const node=e.target.closest('[data-node]'),edge=e.target.closest('[data-edge]'),iso=e.target.closest('[data-isolate]');
  const period=e.target.closest('[data-period-project]');
  if(period){openPeriods('phases',period.dataset.periodProject);return;}
  const bond=e.target.closest('[data-bond]');
  if(bond)changeLens('bond',bond.dataset.bond===state.bond?'all':bond.dataset.bond);
  if(e.target.closest('[data-review]'))reviewLinks();
  if(node)selectFromIndex(node.dataset.node);
  if(edge){const item=[...graph.edges,...themeEdges].find(x=>x.id===edge.dataset.edge);if(item){if($('modal').open)$('modal').close();select(item,'edge')}}
  const themeEdge=e.target.closest('[data-theme-edge]'),themeNode=e.target.closest('[data-theme-node]');
  if(themeEdge)openThemeEdge(themeEdge.dataset.themeEdge);
  if(themeNode)selectTheme(themeNode.dataset.themeNode);
  if(e.target.closest('[data-matrix]'))renderMatrix();
  if(iso)selectProject(iso.dataset.isolate);
  if(e.target.closest('[data-overview]'))select(null);
  if(e.target.closest('[data-method]'))renderMethod();
  if(!e.target.closest('.search-wrap'))$('search-results').hidden=true;
});
document.addEventListener('keydown',e=>{if(e.key==='/'&&!['INPUT','TEXTAREA'].includes(document.activeElement.tagName)&&!$('modal').open&&!$('period-dialog').open){e.preventDefault();$('search').focus()}if(e.key==='Escape'&&!$('modal').open&&!$('period-dialog').open){select(null);$('workspace').classList.remove('filters-open');if(matchMedia('(max-width:820px)').matches)$('workspace').classList.remove('details-open')}});
$('date-label').textContent=fmtDate(data.version);
function openRequestedView(){
  if(window.location?.hash==='#temps')openPeriods();
  if(window.location?.hash==='#liens'){
    if(state.layout==='themes')setLayout('network');
    if(matchMedia('(max-width:820px)').matches)$('workspace').classList.add('filters-open');
    $('scope-filter').focus();
  }
  if(window.location?.hash==='#revendications'&&state.layout!=='themes')setLayout('themes');
}
openRequestedView();
window.addEventListener?.('hashchange',openRequestedView);
sim.tick(155);resize();renderProjects();renderFilters();renderDetails();renderStatus();requestAnimationFrame(animate);
})();
