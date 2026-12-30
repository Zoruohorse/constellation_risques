/* Documentary chronology. No date is inferred from repository update timestamps. */
(function(root,factory){if(typeof module==='object'&&module.exports)module.exports=factory();else root.RTEChronology=factory();})(typeof globalThis!=='undefined'?globalThis:this,function(){
  'use strict';
  function key(e){return JSON.stringify([e.source,e.target,e.kind,e.project,e.label]);}
  function build(data,graph,records){
    const edgeRef=e=>records.edges[key(e)]||null;
    const projectRef=id=>records.projects[id]||null;
    const orgRef=id=>records.organizations[id]||null;
    function snapshot(date){
      if(date==null)return{nodes:new Set(graph.nodes.map(n=>n.id)),edges:new Set(graph.edges.map(e=>e.id))};
      const ps=new Set(data.projects.filter(p=>projectRef(p.id)?.date<=date).map(p=>p.id));
      const eligible=e=>ps.has(e.project)&&edgeRef(e)?.date<=date;
      const pe=graph.edges.filter(e=>!['rte','relation'].includes(e.kind)&&eligible(e));
      const nodes=new Set(['RTE',...ps,...pe.map(e=>e.target)]);
      const edges=new Set(graph.edges.filter(e=>eligible(e)&&nodes.has(e.source)&&nodes.has(e.target)).map(e=>e.id));
      return{nodes,edges};
    }
    const candidates=[...new Set([...Object.values(records.projects),...Object.values(records.edges)].filter(Boolean).map(r=>r.date))].sort();
    let prev=snapshot('0000-00-00');
    const steps=[];
    for(const d of candidates){const s=snapshot(d);if(s.nodes.size!==prev.nodes.size||s.edges.size!==prev.edges.size){steps.push(d);prev=s;}}
    const snapshots=steps.map(snapshot);
    const firstAppearance=id=>{
      if(id==='RTE')return 0;
      const i=snapshots.findIndex(s=>s.nodes.has(id));
      return i<0?steps.length:i;
    };
    return{steps,snapshot,edgeRef,projectRef,orgRef,firstAppearance};
  }
  return{build,key};
});
