/* Simulation 2D : ressorts, répulsion, collision et attracteurs de disposition. */
(function(root,factory){if(typeof module==='object'&&module.exports)module.exports=factory();else root.RTEForce=factory();})(typeof globalThis!=='undefined'?globalThis:this,function(){
  'use strict';
  const TAU=2*Math.PI;
  const hash=s=>{let h=2166136261;for(let i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,16777619);}return (h>>>0)/4294967296;};
  const angle=s=>hash(s)*TAU;
  const polar=(r,a)=>({x:r*Math.cos(a),y:r*Math.sin(a)});
  function makeGraph(data){
    const projects=data.projects.slice().sort((a,b)=>a.family.localeCompare(b.family,'fr')||a.label.localeCompare(b.label,'fr'));
    const orgs=data.organizations;
    const nodes=[{id:'RTE',label:'RTE',type:'rte',r:27,x:0,y:0,vx:0,vy:0,fx:0,fy:0}];
    const projectPositions=new Map(projects.map(p=>[p.id,data.positions.filter(e=>e.source===p.id)]));
    for(const p of projects) nodes.push({...p,type:'project',r:10+Math.min(5,Math.sqrt(projectPositions.get(p.id).length)),vx:0,vy:0});
    for(const o of orgs){
      const ps=[...new Set(data.positions.filter(p=>p.target===o.id).map(p=>p.source))];
      nodes.push({...o,type:'organization',projectIds:ps,r:5.2+Math.min(3.2,(ps.length-1)*1.6),vx:0,vy:0});
    }
    const byId=new Map(nodes.map(n=>[n.id,n]));
    const all=[...data.rte_links,...data.positions,...data.relations];
    const edges=all.map((e,i)=>({...e,id:'e'+i,a:byId.get(e.source),b:byId.get(e.target),analytic:e.kind==='rte'&&e.label==='Périmètre analytique'}));
    if(edges.some(e=>!e.a||!e.b))throw Error('Lien sans extrémité');
    return {nodes,edges,byId,projects};
  }
  function targets(graph,mode,activeNodes=graph.nodes){
    const active=new Set(activeNodes.map(n=>n.id));
    const ps=graph.projects.filter(p=>active.has(p.id));
    const families=['Ingénierie','Data centers'];
    const map=new Map([['RTE',{x:0,y:0}]]);
    const n=ps.length;
    if(mode==='themes'){
      const sorted=ps.slice().sort((a,b)=>a.family.localeCompare(b.family)||a.label.localeCompare(b.label,'fr'));
      sorted.forEach((p,i)=>map.set(p.id,polar(n===1?145:Math.max(145,n*12),-Math.PI/2+TAU*i/Math.max(1,n))));
      const ts=activeNodes.filter(n=>n.type==='theme').sort((a,b)=>a.order-b.order);
      const outer=Math.max(300,n*12+140);
      ts.forEach((t,i)=>map.set(t.id,polar(outer,-Math.PI/2+TAU*(i+.35)/Math.max(1,ts.length))));
      return map;
    }
    for(const [fi,f] of families.entries()){
      const list=ps.filter(p=>p.family===f), other=ps.length-list.length;
      const start=other? (fi===0?Math.PI/2:-Math.PI/2): -Math.PI/2;
      const span=other?Math.PI:TAU;
      list.forEach((p,i)=>{
        const a=start+span*(i+.5)/Math.max(1,list.length);
        const ring=mode==='clusters'?Math.max(255,Math.min(435,165+n*11)):mode==='orbit'?Math.max(190,Math.min(315,150+n*8)):Math.max(155,Math.min(290,126+n*7));
        const r=mode==='network'?ring+(hash(p.id)-.5)*110:ring;
        map.set(p.id,{...polar(r,a),a});
      });
    }
    const groups=new Map();
    for(const o of activeNodes.filter(n=>n.type==='organization')){
      const ids=o.projectIds.filter(id=>map.has(id));
      if(!ids.length)continue;
      const group=ids[0]; if(!groups.has(group))groups.set(group,[]);groups.get(group).push(o);
    }
    for(const [gid,list] of groups){
      const p=map.get(gid),base=p.a||0;
      list.sort((a,b)=>hash(a.id)-hash(b.id));
      for(const [i,o] of list.entries()){
        const ids=o.projectIds.filter(id=>map.has(id)), centers=ids.map(id=>map.get(id));
        if(ids.length>1){
          const c=centers.reduce((acc,q)=>({x:acc.x+q.x/centers.length,y:acc.y+q.y/centers.length}),{x:0,y:0});
          const d=polar(55+hash(o.id+'r')*45,angle(o.id));
          map.set(o.id,{x:c.x+d.x,y:c.y+d.y});continue;
        }
        let a,r;
        if(mode==='orbit'){
          const near=ps.length>1?Math.min(.7,TAU/ps.length*.8):2.9;
          a=base+(i/(Math.max(1,list.length-1))-.5)*near;
          r=Math.hypot(p.x,p.y)+115+Math.floor(i/7)*45+(hash(o.id)-.5)*36;
          map.set(o.id,polar(r,a));
        }else if(mode==='clusters'){
          a=base+(i*2.39996323);
          r=42+20*Math.sqrt(i+1);
          const d=polar(r,a);map.set(o.id,{x:p.x+d.x,y:p.y+d.y});
        }else{
          a=base+(hash(o.id)-.5)*Math.PI*1.35;
          r=66+hash(o.id+'r')*90;
          const d=polar(r,a);map.set(o.id,{x:p.x+d.x,y:p.y+d.y});
        }
      }
    }
    return map;
  }
  class Simulation{
    constructor(graph){this.graph=graph;this.nodes=graph.nodes;this.edges=graph.edges;this.mode='network';this.alpha=1;this.phase=null;this.setVisible(this.nodes,this.edges,true)}
    setVisible(nodes,edges,initial=false){
      this.nodes=nodes;this.edges=edges;this.target=targets(this.graph,this.mode,nodes);
      for(const n of nodes){const t=this.target.get(n.id)||{x:0,y:0};
        if(initial||!Number.isFinite(n.x)||!Number.isFinite(n.y)){n.x=t.x;n.y=t.y;n.vx=0;n.vy=0;}
      }
      this.alpha=1;
    }
    setMode(mode){this.mode=mode;this.target=targets(this.graph,mode,this.nodes);this.alpha=1;}
    heat(v=.4){this.alpha=Math.max(this.alpha,v)}
    tick(iterations=1){
      for(let t=0;t<iterations;t++){
        const a=this.alpha,ns=this.nodes,mode=this.mode;
        const forceScale=.36+.64*a;
        for(let i=0;i<ns.length;i++){
          const n=ns[i];n.ax=0;n.ay=0;
          const goal=this.target.get(n.id)||{x:0,y:0},k=mode==='themes'?.15:n.type==='project'?(mode==='network'?.025:.075):(mode==='network'?.012:mode==='clusters'?.047:.065);
          // Respiration légère des attracteurs, indépendante des relations.
          const phase=this.phase, amp=phase==null||n.type==='rte'?0:mode==='themes'?4:n.type==='project'?7:12;
          const offset=n._phase??(n._phase=angle(n.id));
          const gx=goal.x+amp*Math.sin((phase||0)+offset),gy=goal.y+amp*Math.cos((phase||0)*.79+offset);
          n.ax+=(gx-n.x)*k*forceScale;n.ay+=(gy-n.y)*k*forceScale;
        }
        for(let i=0;i<ns.length;i++)for(let j=i+1;j<ns.length;j++){
          const u=ns[i],v=ns[j];let dx=v.x-u.x,dy=v.y-u.y,d2=dx*dx+dy*dy;
          if(d2<.001){dx=.01*Math.cos(angle(u.id+v.id));dy=.01*Math.sin(angle(u.id+v.id));d2=dx*dx+dy*dy;}
          const d=Math.sqrt(d2),min=u.r+v.r+(u.type==='project'||v.type==='project'?18:10);
          const strength=(u.type==='rte'||v.type==='rte'?12500:u.type==='project'||v.type==='project'?7200:2600);
          const f=Math.min(14,strength/(d2+100))+(d<min?(min-d)*.25:0);
          const fx=dx/d*f*forceScale,fy=dy/d*f*forceScale;u.ax-=fx;u.ay-=fy;v.ax+=fx;v.ay+=fy;
        }
        for(const e of this.edges){
          const u=e.a,v=e.b,dx=v.x-u.x,dy=v.y-u.y,d=Math.max(.1,Math.hypot(dx,dy));
          const desired=e.kind==='theme'?230:e.kind==='rte'?(mode==='clusters'?365:mode==='orbit'?275:240):e.kind==='relation'?120:mode==='orbit'?143:95;
          const stiffness=e.kind==='theme'?.008:mode==='themes'?.008:e.kind==='rte'?(e.analytic?.010:.026):e.kind==='relation'?(mode==='network'?.018:.007):.038;
          const f=(d-desired)*stiffness*forceScale;const fx=dx/d*f,fy=dy/d*f;
          u.ax+=fx;u.ay+=fy;v.ax-=fx;v.ay-=fy;
        }
        for(const n of ns){
          if(n.fx!=null){n.x=n.fx;n.y=n.fy;n.vx=n.vy=0;continue}
          n.vx=(n.vx+n.ax)*.77;n.vy=(n.vy+n.ay)*.77;const v=Math.hypot(n.vx,n.vy);if(v>18){n.vx*=18/v;n.vy*=18/v;}n.x+=n.vx;n.y+=n.vy;
        }
        this.alpha=Math.max(.012,this.alpha*.97);
      }
    }
  }
  return {makeGraph,targets,Simulation,hash};
});
