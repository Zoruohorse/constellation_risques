const fs=require('fs'),vm=require('vm'),path=require('path'),assert=require('assert/strict');
const base=path.resolve(__dirname,'..');
const Force=require('../assets/js/physics.js'),data=require('../data/meta.json');
const g=Force.makeGraph(data);assert.equal(g.nodes.length,132);assert.equal(g.edges.length,188);
assert.equal(g.edges.filter(e=>e.analytic).length,2);
assert.equal(g.edges.filter(e=>e.kind==='relation').length,44);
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
const layouts=['network','orbit','clusters'].map(f=>{let e=new Element(f);e.dataset.layout=f;return e});
let frame;
const doc={getElementById:get,querySelectorAll:s=>s==='[data-family]'?families:layouts,activeElement:new Element('body'),events:{},addEventListener(k,f){this.events[k]=f}};
const context={window:{RTE_META:data,RTEForce:Force},document:doc,console,URL,matchMedia:()=>({matches:false}),devicePixelRatio:1,ResizeObserver:class{observe(){}},requestAnimationFrame:f=>{frame=f}};
vm.createContext(context);vm.runInContext(fs.readFileSync(path.join(base,'assets/js/app.js'),'utf8'),context);
assert.equal(get('visible-count').textContent,'19 dossiers · 112 organisations · 188 liens');
assert(get('details').innerHTML.includes('Convergences documentées'));
frame(1000);
if(actualCanvas&&process.env.RTE_PREVIEW){fs.writeFileSync(process.env.RTE_PREVIEW,actualCanvas.toBuffer('image/png'));}
families[1].onclick();assert(get('visible-count').textContent.startsWith('6 dossiers'));
families[2].onclick();assert(get('visible-count').textContent.startsWith('13 dossiers'));
families[0].onclick();get('project-list').events.click({target:{closest:()=>({dataset:{project:'cartographies_Fos'}})}});assert(get('visible-count').textContent.startsWith('1 dossiers · 32 organisations'),get('visible-count').textContent);
get('reset-filters').onclick();assert.equal(get('visible-count').textContent,'19 dossiers · 112 organisations · 188 liens');
get('show-relations').onchange({target:{checked:false}});assert(get('visible-count').textContent.endsWith('144 liens'));
get('show-analytic').onchange({target:{checked:false}});assert(get('visible-count').textContent.endsWith('142 liens'));
get('reset-filters').onclick();get('search').value='Soulèvements';get('search').events.input();assert(get('search-results').innerHTML.includes('Soulèvements'));
doc.events.click({target:{closest:s=>s==='[data-node]'?{dataset:{node:'RTE'}}:null}});assert(get('details').innerHTML.includes('Réseau de Transport'));
get('clear-focus').onclick();get('open-method').onclick();assert(get('modal-content').innerHTML.includes('Landes de Gascogne'));
get('close-modal').onclick();get('open-catalog').onclick();assert(get('catalog-list').innerHTML.includes('RTE'));
get('close-modal').onclick();get('motion').onclick();for(const l of layouts){l.onclick();frame(2000)}
console.log('Smoke tests OK (simulation et DOM simulé ; rendu Canvas si module disponible).');
