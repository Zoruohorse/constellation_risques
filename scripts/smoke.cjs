const fs=require('fs'),vm=require('vm'),path=require('path'),assert=require('assert/strict');
const base=path.resolve(__dirname,'..');
const Force=require('../assets/js/physics.js'),data=require('../data/meta.json');
const Chronology=require('../assets/js/chronology.js'),timelineData=require('../data/timeline.json');
const g=Force.makeGraph(data);assert.equal(g.nodes.length,145);assert.equal(g.edges.length,225);
assert.equal(g.edges.filter(e=>e.analytic).length,3);
assert.equal(g.edges.filter(e=>e.kind==='relation').length,68);
const model={window:{}};
for(const name of ['data/periods.js','assets/js/time.js'])vm.runInNewContext(fs.readFileSync(path.join(base,name),'utf8'),model);
const {RTETime,RTE_PERIODS}=model.window;
const chronology=Chronology.build(data,g,timelineData,RTE_PERIODS,require('../data/arguments.json').records);
const argumentsData=require('../data/arguments.json');
assert.equal(argumentsData.taxonomy.length,12);
assert.equal(Object.keys(argumentsData.coverage).length,21);
assert(argumentsData.records.every(r=>g.byId.has(r.project)&&r.sources.length&&r.themes.every(t=>argumentsData.taxonomy.some(x=>x.id===t))));
assert.equal(new Set(argumentsData.records.map(r=>r.id)).size,argumentsData.records.length);
assert.equal(Object.values(timelineData.projects).filter(Boolean).length,20);
assert.equal(Object.keys(timelineData.organizations).length,91);
assert.equal(Object.values(timelineData.edges).filter(Boolean).length,154);
assert.equal(chronology.steps[0],'2017-10-14');
assert(chronology.steps.length>0);
let prior=chronology.snapshot('0000-00-00');
for(const date of chronology.steps){
  const next=chronology.snapshot(date);
  assert([...prior.nodes].every(n=>next.nodes.has(n)),'node monotonic '+date);
  assert([...prior.edges].every(e=>next.edges.has(e)),'edge monotonic '+date);
  for(const e of g.edges.filter(e=>next.edges.has(e.id))){
    assert(next.nodes.has(e.source)&&next.nodes.has(e.target),'endpoints visible');
    assert(chronology.edgeRef(e).date<=date,'no future edge');
  }
  prior=next;
}
assert.equal(prior.nodes.size,112); // 1 + 20 + 91
assert(!prior.nodes.has('cartographies_Bordeaux'));
assert.equal(chronology.snapshot(null).nodes.size,145);
assert.equal(chronology.snapshot(null).edges.size,225);
console.log('Chronology:',chronology.steps.length,'steps, final dated:',prior.nodes.size,'nodes,',prior.edges.size,'links');
const simulation=new Force.Simulation(g);
for(const mode of ['network','orbit','clusters']){
  simulation.setMode(mode);simulation.tick(300);
  assert(g.nodes.every(n=>Number.isFinite(n.x)&&Number.isFinite(n.y)&&Math.abs(n.x)<2000&&Math.abs(n.y)<2000),mode);
  assert.equal(g.byId.get('RTE').x,0);assert.equal(g.byId.get('RTE').y,0);
  console.log(mode, 'extent', Math.round(Math.max(...g.nodes.map(n=>Math.abs(n.x)))),Math.round(Math.max(...g.nodes.map(n=>Math.abs(n.y)))));
}
let actualCanvas=null;
try{actualCanvas=require('@napi-rs/canvas').createCanvas(880,820)}catch{}
const stub={measureText:s=>({width:s.length*6})};const ctx=actualCanvas?actualCanvas.getContext('2d'):new Proxy(stub,{get:(o,k)=>k in o?o[k]:()=>{},set:(o,k,v)=>(o[k]=v,true)});
class Element{
  constructor(id){this.id=id;this.innerHTML='';this.textContent='';this.style={};this.events={};this.hidden=false;this.dataset={};this.value='';this.tagName='DIV';this.open=false;this.offsetWidth=150;this.offsetHeight=50;this.classes=new Set();this.classList={add:(x)=>this.classes.add(x),remove:x=>this.classes.delete(x),toggle:(x,v)=>{if(v===undefined)v=!this.classes.has(x);v?this.classes.add(x):this.classes.delete(x);return v},contains:x=>this.classes.has(x)};}
  addEventListener(k,f){this.events[k]=f}setAttribute(){}getContext(){return ctx}getBoundingClientRect(){return{width:880,height:820,left:0,top:0}}setPointerCapture(){}querySelector(){return null}closest(){return null}showModal(){this.open=true}close(){this.open=false}focus(){}requestFullscreen(){} 
}
const els=new Map(),get=id=>els.get(id)||els.set(id,new Element(id)).get(id);
const families=['all','Ingénierie','Data centers'].map(f=>{let e=new Element(f);e.dataset.family=f;return e});
const layouts=['network','orbit','clusters','themes'].map(f=>{let e=new Element(f);e.dataset.layout=f;return e});
let frame;
const doc={getElementById:get,querySelectorAll:s=>s==='[data-family]'?families:s==='[data-layout]'?layouts:[],activeElement:new Element('body'),events:{},addEventListener(k,f){this.events[k]=f}};
model.document=doc;model.window.RTE_ARGUMENTS=argumentsData;
const context={window:{RTETime,RTE_PERIODS,RTE_META:data,RTEForce:Force,RTEChronology:Chronology,RTE_TIMELINE:timelineData,RTE_ARGUMENTS:argumentsData},document:doc,console,URL,matchMedia:()=>({matches:false}),devicePixelRatio:1,ResizeObserver:class{observe(){}},requestAnimationFrame:f=>{frame=f}};
vm.createContext(context);vm.runInContext(fs.readFileSync(path.join(base,'assets/js/app.js'),'utf8'),context);
assert.equal(get('visible-count').textContent,'21 dossiers · 123 organisations · 225 liens');
assert(get('details').innerHTML.includes('Convergences documentées'));
frame(1000);
if(actualCanvas&&process.env.RTE_PREVIEW){fs.writeFileSync(process.env.RTE_PREVIEW,actualCanvas.toBuffer('image/png'));}
families[1].onclick();assert(get('visible-count').textContent.startsWith('6 dossiers'));
families[2].onclick();assert(get('visible-count').textContent.startsWith('15 dossiers'));
families[0].onclick();get('project-list').events.click({target:{closest:()=>({dataset:{project:'cartographies_Fos'}})}});assert(get('visible-count').textContent.startsWith('1 dossiers · 32 organisations'),get('visible-count').textContent);
get('reset-filters').onclick();assert.equal(get('visible-count').textContent,'21 dossiers · 123 organisations · 225 liens');
get('show-relations').onchange({target:{checked:false}});assert(get('visible-count').textContent.endsWith('157 liens'));
get('show-analytic').onchange({target:{checked:false}});assert(get('visible-count').textContent.endsWith('154 liens'));
get('reset-filters').onclick();get('search').value='Soulèvements';get('search').events.input();assert(get('search-results').innerHTML.includes('Soulèvements'));
doc.events.click({target:{closest:s=>s==='[data-node]'?{dataset:{node:'RTE'}}:null}});assert(get('details').innerHTML.includes('Réseau de Transport'));
get('clear-focus').onclick();get('open-method').onclick();assert(get('modal-content').innerHTML.includes('Landes de Gascogne'));
get('close-modal').onclick();get('open-catalog').onclick();assert(get('catalog-list').innerHTML.includes('RTE'));
get('close-modal').onclick();get('motion').onclick();for(const l of layouts){l.onclick();frame(2000)}
layouts[0].onclick();
console.log('Smoke tests OK (simulation et DOM simulé ; rendu Canvas si module disponible).');

get('timeline-toggle').onclick();
assert.equal(get('timeline-date').textContent,'14.10.2017');
assert(get('visible-count').textContent.startsWith('1 dossiers'));
assert.equal(get('timeline-panel').hidden,false);
get('timeline-next').onclick();assert.notEqual(get('timeline-date').textContent,'14.10.2017');
get('timeline-prev').onclick();assert.equal(get('timeline-date').textContent,'14.10.2017');
get('timeline-play').onclick();frame(4000);frame(5300);
assert.notEqual(get('timeline-date').textContent,'14.10.2017');
get('timeline-play').onclick();
get('timeline-range').oninput({target:{value:String(chronology.steps.length-1)}});
assert(get('visible-count').textContent.startsWith('20 dossiers · 91 organisations'));
get('timeline-full').onclick();assert.equal(get('visible-count').textContent,'21 dossiers · 123 organisations · 225 liens');
assert(get('timeline-date').textContent.includes('hors chronologie'));
get('timeline-close').onclick();assert.equal(get('timeline-panel').hidden,true);
assert.equal(get('visible-count').textContent,'21 dossiers · 123 organisations · 225 liens');
console.log('Chronology UI tests passed.');

layouts[3].onclick();
assert.equal(get('visible-count').textContent,'21 dossiers · 12 thèmes · 73 liens thématiques');
assert.equal(get('position-section').hidden,true);
assert.equal(get('theme-section').hidden,false);
assert(get('details').innerHTML.includes('Pourquoi'));
assert(get('theme-filters').innerHTML.includes('Consommation électrique'));
if(actualCanvas&&process.env.RTE_THEME_PREVIEW){frame(6000);fs.writeFileSync(process.env.RTE_THEME_PREVIEW,actualCanvas.toBuffer('image/png'));}
get('theme-matrix').onclick();
assert(get('modal-content').innerHTML.includes('theme-matrix'));
assert(get('modal-content').innerHTML.includes('Châteauroux'));
const first=argumentsData.records[0]; const edgeid='theme-edge:'+first.project+':'+first.themes[0];
doc.events.click({target:{closest:s=>s==='[data-theme-edge]'?{dataset:{themeEdge:edgeid}}:null}});
assert(get('details').innerHTML.includes(first.summary));
assert.equal(get('modal').open,false);
get('theme-filters').events.click({target:{closest:()=>({dataset:{themeFilter:'eau'}})}});
assert(get('visible-count').textContent.includes('1 thèmes'));
assert(get('details').innerHTML.includes('Consommation d’eau'));
get('reset-filters').onclick();
assert.equal(get('visible-count').textContent,'21 dossiers · 12 thèmes · 73 liens thématiques');
get('timeline-toggle').onclick();
assert(get('visible-count').textContent.startsWith('1 dossiers'));
assert(!get('details').innerHTML.includes('101'));
get('timeline-full').onclick();
assert.equal(get('visible-count').textContent,'21 dossiers · 12 thèmes · 73 liens thématiques');
get('timeline-close').onclick();
layouts[0].onclick();assert.equal(get('visible-count').textContent,'21 dossiers · 123 organisations · 225 liens');
assert.equal(get('theme-section').hidden,true);
console.log('Thematic UI tests passed.');

const deepLinkContext={...context,window:{...context.window,location:{hash:'#revendications'}}};
vm.createContext(deepLinkContext);
vm.runInContext(fs.readFileSync(path.join(base,'assets/js/app.js'),'utf8'),deepLinkContext);
assert(layouts[3].classList.contains('selected'));
assert.equal(get('visible-count').textContent,'21 dossiers · 12 thèmes · 73 liens thématiques');
get('theme-matrix').onclick();
assert.equal((get('modal-content').innerHTML.match(/data-theme-edge=/g)||[]).length,73);
console.log('Direct link and 73 matrix cells verified.');

// Les faits entre deux organisations doivent rester attachés au même dossier.
const proof=e=>e.sources.length&&e.sources.every(s=>/^https?:\/\//.test(s.url)&&s.status!=='url_to_verify')&&e.trace.length;
assert(data.positions.every(e=>proof(e)&&e.scopes.length));
assert(data.relations.every(e=>proof(e)&&e.bond&&[e.source,e.target].every(id=>data.positions.some(p=>p.project===e.project&&p.target===id))));
const testLinks={...context,window:{...context.window,location:{hash:'#liens'}}};
vm.createContext(testLinks);
vm.runInContext(fs.readFileSync(path.join(base,'assets/js/app.js'),'utf8'),testLinks);
const lens=(key,value)=>get(key+'-filter').onchange({target:{value}});
const review=()=>{get('review-links').onclick();const content=get('modal-content').innerHTML;get('close-modal').onclick();return content};
assert(!get('link-filters').hidden);
for(const [scope,count] of Object.entries({infrastructure:46,industrial:40,technical:32,national:0,moratoire:2,unconfirmed:5,reserve:18,context:25})){
  lens('scope',scope);
  assert(get('scope-filter').innerHTML.includes('value="'+scope+'">'+count+' · '));
  assert.equal(get('empty-state').hidden,!!count);
}
lens('scope','all');
for(const bond of new Set(data.relations.map(e=>e.bond))){
  lens('bond',bond);
  const items=review();
  assert(items.includes('Entre organisations · '+data.relations.filter(e=>e.bond===bond).length+'<'),bond);
}
lens('bond','affiliation');assert(get('empty-state').textContent.includes('adhésion')||get('empty-state').textContent.includes('affiliation'));
lens('bond','recours');lens('scope','infrastructure');
assert(review().includes('Entre organisations · 12<'));
lens('scope','industrial');assert(review().includes('Entre organisations · 2<'));
lens('scope','technical');assert.equal(get('empty-state').hidden,false);
lens('scope','all');lens('bond','structure');
assert(review().includes('MNLE'));
get('review-links').onclick();
const edgeId=get('modal-content').innerHTML.match(/data-edge="([^"]+)"/)[1];
doc.events.click({target:{closest:s=>s==='[data-edge]'?{dataset:{edge:edgeId}}:null}});
assert(!get('modal').open&&get('details').innerHTML.includes('relation_0095'));
get('show-relations').onchange({target:{checked:false}});
assert.equal(get('bond-filter').value,'all');
lens('bond','appui');assert(get('show-relations').checked);
assert(review().includes('GNSA'));
get('timeline-toggle').onclick();
get('timeline-range').oninput({target:{value:String(chronology.steps.length-1)}});
assert(!review().includes('GNSA'));
lens('bond','recours');assert(review().includes('GNSA'));
get('timeline-close').onclick();get('reset-filters').onclick();
assert.equal(get('visible-count').textContent,'21 dossiers · 123 organisations · 225 liens');
console.log('Filtres, croisements, preuves, chronologie et double lien vérifiés.');
const period=get('period-dialog'),display=get('period-output');
const choose=dataset=>period.events.click({target:{closest:()=>({dataset})}});
get('compare-launch').onclick();
assert(period.open&&display.innerHTML.includes('Activité entre A et B'));
assert.equal(get('date-a').value,'2026-09-30');
const setDate=(key,value)=>{get(key).value=value;get(key).onchange()};
setDate('date-a','2027-01-01');assert(display.innerHTML.includes('Choisir A'));
setDate('date-a','2026-11-01');
choose({pane:'phases'});choose({dossier:'cartographies_Fos',switch:'phases'});
setDate('date-b','2026-12-01');assert(!display.innerHTML.includes('23.12.2026'));assert(display.innerHTML.includes('11.12.2026'));
setDate('date-b','2026-12-31');assert(display.innerHTML.includes('23.12.2026'));
choose({pane:'latest'});assert(display.innerHTML.includes('04.12.2026'));
choose({activity:'old'});assert(!display.innerHTML.includes('04.12.2026'));
setDate('period-project','cartographies_Bordeaux');assert(display.innerHTML.includes('Aucune position'));
get('period-reset').onclick();choose({pane:'motifs'});assert(display.innerHTML.includes('Évolution par dossier'));
choose({topic:'concertation'});assert(display.innerHTML.includes('premières expressions par dossier'));
choose({pane:'compare'});choose({map:'a'});assert.equal(get('timeline-date').textContent,'30.09.2026');assert(!period.open);
assert.equal(RTETime.recent('2026-12-31','2026-10-02',90),true);
assert.equal(RTETime.recent('2026-12-31','2026-10-01',90),false);
assert.equal(RTETime.recent('2026-12-30','2026-12-31',90),false);
for(const ev of RTE_PERIODS){
 assert(g.byId.get(ev.project)?.type==='project'&&ev.url.startsWith('http')&&ev.date<=data.version);
 assert(chronology.steps.includes(ev.date));
 assert(!ev.end||ev.end>=ev.date);
 for(const id of ev.orgs||[])assert(data.positions.some(p=>p.target===id&&p.project===ev.project));
 for(const th of ev.themes||[])assert(argumentsData.taxonomy.some(t=>t.id===th));
}
const testMap=RTETime.themeMap([{project:'a',themes:['eau']},{project:'a',themes:['eau']},{project:'b',themes:['eau']}]);
assert.equal(testMap.get('eau').size,2);
console.log('Comparaison, dates libres, absence de données, déduplication et prorogation validées.');
const projectDates=RTE_PERIODS.filter(e=>!['creation','report','direct'].includes(e.kind));
assert.equal(projectDates.length,43);
assert.equal(new Set(projectDates.map(e=>e.project)).size,20);
assert.equal(chronology.steps.length,140);
assert.equal(RTETime.themeMap(RTE_PERIODS.filter(e=>e.date<='2026-09-30')).get('concertation').size,4);
assert.equal(RTETime.themeMap(RTE_PERIODS).get('concertation').size,10);
get('timeline-close').onclick();
get('compare-launch').onclick();
for(const p of data.projects) {
 setDate('period-project',p.id);
 for(const pane of ['compare','phases','latest','motifs']){
   choose({pane});
   assert(display.innerHTML.length>25&&!display.innerHTML.includes('undefined'),'Rendu '+pane+' '+p.id);
 }
}
console.log('Quatre vues contrôlées sur chacun des 21 dossiers.');
