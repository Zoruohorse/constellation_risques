/* Frise et comparaison de deux états documentaires. Dates ISO, jours UTC. */
(function(root){
  'use strict';
  const kinds={announce:'Annonce',consult:'Concertation',inquiry:'Enquête ou participation',permit:'Décision administrative',decision:'Procédure',works:'Travaux',creation:'Constitution',direct:'Expression publiée',report:'Expression rapportée'};
  const voice=e=>e.kind==='direct'||e.kind==='report';
  const milestone=e=>!voice(e)&&e.kind!=='creation';
  const endAt=(e,date)=>e.extension&&date>=e.extension?e.extendedEnd:e.end;
  const age=(date,ref)=>Math.round((Date.parse(date)-Date.parse(ref))/86400000);
  const recent=(d,ref,n)=>age(d,ref)>=0&&age(d,ref)<=n;
  const uniq=a=>[...new Set(a)];
  const desc=(a,b)=>b.date.localeCompare(a.date);
  const themeMap=events=>{
    const map=new Map();
    for(const e of events)for(const t of e.themes||[]){
      if(!map.has(t))map.set(t,new Map());
      if(!map.get(t).has(e.project))map.get(t).set(e.project,e);
    }
    return map;
  };
  function init({data,graph,timeline,tax,events,esc,fmtDate:fmt,go}){
    const $=id=>document.getElementById(id),label=id=>graph.byId.get(id)?.label||id;
    const dialog=$('period-dialog'),out=$('period-output');
    const all=data.projects.slice().sort((x,y)=>x.label.localeCompare(y.label,'fr'));
    const title=id=>tax.find(t=>t.id===id)?.short||id;
    const anchor=(e,txt)=>'<a target="_blank" rel="noopener noreferrer" href="'+esc(e.url)+'" title="'+esc(e.title||e.text)+'">'+esc(txt||e.publisher)+' ↗</a>';
    const dayBefore=(d,n)=>new Date(Date.parse(d)-n*86400000).toISOString().slice(0,10);
    const chip=id=>'<span class="time-chip">'+esc(title(id))+'</span>';
    let pane='compare',project='',a,b,span=90,activity='all',subtheme='';
    const within=e=>e.date>a&&e.date<=b;
    const scope=e=>!project||e.project===project;
    const before=(date)=>events.filter(e=>scope(e)&&e.date<=date);
    const projs=()=>all.filter(p=>!project||p.id===project);
    const badge=e=>'<span class="time-type '+e.kind+'">'+kinds[e.kind]+'</span>';
    const hint=s=>'<p class="time-hint">'+s+'</p>';
    const no=s=>'<p class="no-events">'+s+'</p>';
    const jump=(p,tab='phases')=>'<button class="time-link" data-dossier="'+esc(p)+'" data-switch="'+tab+'">'+esc(label(p))+' ↗</button>';
    const first=id=>timeline.projectRef(id)?.date;
    const meta=e=>[...(e.orgs||[])].map(label).join(' · ');
    const group=(head,html,open=false)=>'<details class="time-group" '+(open?'open':'')+'><summary>'+head+'</summary>'+html+'</details>';
    const phaseAt=(id,dt)=>{
      const past=events.filter(e=>milestone(e)&&e.project===id&&e.date<=dt);
      const current=past.findLast(e=>endAt(e,dt)>=dt);
      if(current)return 'Pendant la phase · '+kinds[current.kind].toLowerCase();
      const last=past.at(-1);
      return last?'Dernier jalon · '+kinds[last.kind].toLowerCase()+' du '+fmt(last.date):'Aucun jalon antérieur retenu';
    };
    function card(e,cut=b){
      const end=endAt(e,cut);
      return '<article class="event-card '+e.kind+'"><div class="event-stamp">'+fmt(e.date)+(end?' → '+fmt(end):'')+'</div><div>'+badge(e)+' '+(!project?jump(e.project):'')+
        (e.orgs?.length?'<div class="event-names">'+esc(meta(e))+'</div>':'')+'<p>'+esc(e.text)+'</p>'+
        (e.themes||[]).map(chip).join('')+'<div class="time-source">'+(voice(e)?esc(phaseAt(e.project,e.date))+' · ':'')+(e.kind==='creation'?'Date du document · ':'')+(e.via?'Référence du dépôt · ':'')+anchor(e)+'</div></div></article>';
    }
    function snapshot(date){
      const snap=timeline.snapshot(date);
      const edges=graph.edges.filter(e=>scope(e)&&snap.edges.has(e.id));
      return [projs().filter(p=>snap.nodes.has(p.id)).map(p=>p.id),uniq(edges.filter(e=>e.scopes).map(e=>e.target)),edges.filter(e=>e.bond).map(e=>e.id),edges.filter(e=>e.scopes).map(e=>e.id)];
    }
    function graphChanges(i,list){
      return list.map(id=>{
        const edge=i>=2&&graph.edges.find(e=>e.id===id);
        const thisEdge=i===1&&project&&graph.edges.find(e=>e.project===project&&e.target===id&&e.scopes);
        const ref=edge?timeline.edgeRef(edge):i?thisEdge?timeline.edgeRef(thisEdge):timeline.orgRef(id)?.source:timeline.projectRef(id);
        const text=edge?label(edge.project)+' · '+(i===2?edge.a.label+' ↔ ':'')+edge.b.label:label(id);
        return '<div class="change-line"><span>'+esc(text)+'</span>'+(ref?anchor(ref,fmt(ref.date)):'')+'</div>';
      }).join('');
    }
    function compare(){
      const left=snapshot(a),right=snapshot(b),delta=right.map((ids,i)=>ids.filter(id=>!left[i].includes(id)));
      const headings=['Dossiers','Organisations','Liens entre organisations','Positions ou mentions'];
      const added=before(b).filter(within),speech=added.filter(voice),official=added.filter(milestone);
      return '<div class="time-metrics">'+headings.map((name,i)=>'<div><small>'+name+'</small><strong>'+left[i].length+' <i>→</i> '+right[i].length+'</strong><b>+'+delta[i].length+'</b></div>').join('')+'</div>'+
        '<div class="time-actions"><button class="control" data-map="a">Carte A · '+fmt(a)+'</button><button class="control" data-map="b">Carte B · '+fmt(b)+'</button></div>'+
        hint('Instantanés cumulatifs, hors éléments sans date. Les ajouts après A et jusqu’à B correspondent aux premières preuves datées. Le périmètre est celui du sélecteur Dossier, indépendant des filtres de la carte. Ouvrir A ou B réinitialise ces filtres.')+
        delta.map((ids,i)=>ids.length?group('+'+ids.length+' · '+headings[i],graphChanges(i,ids)): '').join('')+
        '<h3>Activité entre A et B</h3>'+hint(official.length+' jalons · '+speech.length+' expressions ou mobilisations · '+added.filter(e=>e.kind==='creation').length+' documents sur la constitution de groupes. Une même procédure peut relier plusieurs organisations.')+
        rails(added)+group('Journal des faits · '+added.length,added.sort(desc).map(e=>card(e)).join('')||no('Aucun fait dans cet intervalle.'));
    }
    function rails(added){
      const rows=projs().map(p=>({p,es:added.filter(e=>e.project===p.id),ranges:events.filter(e=>e.project===p.id&&e.date<=b&&endAt(e,b)>a)})).filter(r=>r.es.length||r.ranges.length).sort((x,y)=>y.es.length-x.es.length);
      const x=d=>Math.min(100,Math.max(0,age(d,a)/age(b,a)*100));
      return rows.length?'<div class="time-key"><span>━ Période documentée</span><span>◆ Jalon</span><span>● Expression</span><span>■ Document de création</span></div><div class="time-rails"><div class="time-row"><span></span><div class="axis"><span>'+fmt(a)+'</span><span>'+fmt(b)+'</span></div><div>Faits</div></div>'+
        rows.map(({p,es,ranges})=>'<div class="time-row">'+jump(p.id)+'<div class="rail">'+ranges.map(e=>'<span class="phase-band '+e.kind+'" style="left:'+x(e.date)+'%;width:'+(x(endAt(e,b))-x(e.date))+'%" title="'+esc(e.text)+'"></span>').join('')+
          es.map(e=>'<span class="mark '+(voice(e)?'expression':e.kind==='creation'?'created':'official')+'" style="left:'+x(e.date)+'%" title="'+esc(fmt(e.date)+' · '+e.text)+'"></span>').join('')+'</div><b>'+es.length+'</b></div>').join('')+'</div>'+hint('Clique sur un dossier pour retrouver ses sources. Les marqueurs proches peuvent se superposer. La bande représente la durée connue à B.') : no('Aucun jalon ou fait daté pour cet intervalle.');
    }
    function phases(){
      const es=before(b);
      return hint('Situation à B. La frise couvre la période de A à B. Les fiches en dessous remontent au premier repère connu. Les dates de constitution restent distinctes des premières mentions. La proximité temporelle ne démontre aucun lien causal.')+
        rails(es.filter(within))+projs().map(p=>{
          const history=es.filter(e=>e.project===p.id),creations=history.filter(e=>e.kind==='creation');
          const series=history.filter(e=>e.kind!=='creation').sort(desc);
          const info=first(p.id)&&first(p.id)<=b?'<div class="time-source">Premier repère du dossier · '+anchor(timeline.projectRef(p.id),fmt(first(p.id)))+'</div>':'';
          return group(esc(p.label)+' · '+history.filter(milestone).length+' jalons · '+history.filter(voice).length+' expressions',info+
            (!history.some(milestone)?hint('Aucun jalon de projet retenu à cette date.'):'')+
            '<h4>Constitution des groupes</h4>'+(creations.map(e=>card(e)).join('')||hint('Aucune date ou borne de constitution renseignée.'))+
            '<h4>Historique jusqu’à B</h4>'+series.map(e=>card(e)).join(''),!!project);
        }).join('');
    }
    function latest(){
      const items=before(b).filter(voice).sort(desc);
      const positions=graph.edges.filter(e=>e.scopes&&scope(e)&&timeline.edgeRef(e)?.date<=b);
      const rows=positions.map(e=>({e,last:items.find(v=>v.project===e.project&&v.orgs?.includes(e.target))}));
      const status=r=>!r.last?'none':recent(b,r.last.date,span)?'recent':'old';
      const opts={all:'Toutes',recent:'Récentes',old:'Plus anciennes',none:'Sans expression datée'};
      const visible=rows.filter(r=>activity==='all'||status(r)===activity).sort((x,y)=>(y.last?.date||'').localeCompare(x.last?.date||''));
      return hint('Dernière expression ou participation retenue dans le journal par organisation et dossier à B. Plusieurs structures peuvent être citées dans une même pièce sans partager toutes les positions. Le journal est une sélection et ne recense pas toutes les interventions. La date désigne la pièce retenue. Un article peut rapporter des propos antérieurs. Aucun silence ni désengagement n’est déduit.')+
        '<div class="time-actions">'+Object.entries(opts).map(([v,n])=>'<button class="control" data-activity="'+v+'" aria-pressed="'+(v===activity)+'">'+n+' · '+rows.filter(r=>v==='all'||status(r)===v).length+'</button>').join('')+'</div>'+
        hint('Récence calculée du '+fmt(dayBefore(b,span))+' au '+fmt(b)+' inclus. Seules les positions datables à B entrent dans le décompte.')+
        (visible.map(({e,last})=>'<article class="last-row"><div><b>'+esc(label(e.target))+'</b><br>'+jump(e.project)+'</div><div>'+(last?'<strong class="stamp '+status({last})+'">'+fmt(last.date)+' · '+age(b,last.date)+' j</strong> '+badge(last)+'<p>'+esc(last.text)+'</p>'+anchor(last):'Sans expression datée distincte')+'</div></article>').join('')||no('Aucune position correspondant à la sélection.'));
    }
    function motifs(){
      const es=before(b).filter(voice),A=themeMap(es.filter(e=>e.date<=a)),B=themeMap(es);
      const full=themeMap(events.filter(e=>scope(e)&&voice(e)));
      const fullCounts=new Map(tax.map(t=>[t.id,new Set(root.RTE_ARGUMENTS.records.filter(r=>scope(r)&&r.themes.includes(t.id)).map(r=>r.project))]));
      const sorted=tax.slice().sort((x,y)=>(B.get(y.id)?.size||0)-(B.get(x.id)?.size||0));
      const rows=sorted.map(t=>{
        const old=A.get(t.id)?.size||0,now=B.get(t.id)?.size||0;
        const total=new Set([...fullCounts.get(t.id),...(full.get(t.id)?.keys()||[])]).size;
        const width=n=>100*n/Math.max(1,...sorted.map(t=>B.get(t.id)?.size||0));
        return '<button class="motif-row" data-topic="'+t.id+'" aria-pressed="'+(subtheme===t.id)+'"><span>'+esc(t.short)+'</span><span class="time-bars" style="--tone:'+t.color+'"><i style="width:'+width(old)+'%"></i><b style="width:'+width(now)+'%"></b></span><span>'+old+'</span><span>'+now+'</span><strong>+'+(now-old)+'</strong><span>'+total+'</span></button>';
      }).join('');
      const cross=sorted.map(t=>{
        const dossiers=[...(B.get(t.id)?.keys()||[])];
        const families=uniq(dossiers.map(id=>graph.byId.get(id).family));
        return families.length>1?esc(t.short)+' ('+dossiers.length+')':'';
      }).filter(Boolean);
      const note=!project&&cross.length?hint('<strong>Thèmes communs aux ouvrages de réseau et aux centres de données à B</strong><br>'+cross.join(' · ')):'';
      const listing=subtheme?group(esc(title(subtheme))+' · premières expressions par dossier à B',Array.from(B.get(subtheme)?.values()||[]).map(e=>card(e)).join('')||no('Aucun repère retenu à B.'),true):'';
      // Ne comparer une organisation à elle-même que pour deux expressions
      // publiées, thématisées et rattachées au même dossier.
      const direct=es.filter(e=>e.kind==='direct'&&e.orgs?.length===1&&e.themes?.length);
      const pairs=uniq(direct.map(e=>e.project+'|'+e.orgs[0])).map(k=>{
        const same=direct.filter(e=>e.project+'|'+e.orgs[0]===k);
        const old=same.filter(e=>e.date<=a).at(-1),now=same.filter(within).at(-1);
        if(!old||!now||subtheme&&![...old.themes,...now.themes].includes(subtheme))return '';
        const plus=now.themes.filter(t=>!old.themes.includes(t));
        return group(esc(label(now.orgs[0]))+' · '+esc(label(now.project))+' · '+(plus.length?'Thèmes supplémentaires':'Thèmes déjà présents'),card(old,a)+card(now));
      }).join('');
      const changes=projs().map(p=>{
        const here=es.filter(e=>e.project===p.id&&e.themes?.length);
        if(subtheme&&!here.some(e=>e.themes.includes(subtheme)&&within(e)))return '';
        const prev=here.filter(e=>e.date<=a),curr=here.filter(within);
        if(!curr.length)return '';
        const ids=list=>uniq(list.flatMap(e=>e.themes));
        const past=ids(prev),next=ids(curr),fresh=next.filter(t=>!past.includes(t)),again=next.filter(t=>past.includes(t));
        const line=(name,ids)=>ids.length?'<div class="motif-change"><span>'+name+'</span>'+ids.map(chip).join('')+'</div>':'';
        return group(esc(p.label)+' · '+(prev.length?fresh.length+' nouveau(x) motif(s)':'première expression thématisée'),line('Jusqu’à A',past)+line('Nouveaux entre A et B',fresh)+line('Réitérés',again)+
          (prev.length?'<h4>Dernière expression avant ou à A</h4>'+card(prev.at(-1),a):'')+'<h4>Du lendemain de A à B</h4>'+curr.map(e=>card(e)).join(''),!!project);
      }).join('');
      return hint('Nombre de dossiers distincts par thème. A et B cumulent les expressions datées et qualifiées dans le journal. La colonne « Total » inclut aussi les fiches de revendications du corpus complet, même sans date. Plusieurs motifs peuvent apparaître dans un même dossier.')+
        '<div class="motif-row head"><span>Thème</span><span>A puis B</span><span>A</span><span>B</span><span>Écart</span><span>Total</span></div>'+rows+
        hint('Clique sur une ligne pour voir les dossiers et les pièces. Une récurrence entre territoires indique une diffusion documentaire. Elle ne démontre ni coordination nationale, ni évolution de la position d’une même organisation.')+
        note+listing+'<h3>Deux expressions de la même organisation</h3>'+
        hint('Comparaison de la dernière pièce publiée de chaque côté de A, dans le même dossier et avec une attribution unique. Une évolution du vocabulaire collectif ne suffit pas à démontrer un revirement.')+
        (pairs||no('Pas de paire de publications datées et attribuables dans cette sélection.'))+'<h3>Évolution par dossier</h3>'+(subtheme?'<button class="control" data-topic="">Tous les thèmes ×</button>':'')+
        hint('Un motif est nouveau lorsque sa première expression datée dans le dossier intervient après A. Un thème non repris peut rester d’actualité.')+(changes||no('Aucune expression thématisée dans cet intervalle.'));
    }
    function render(){
      a=$('date-a').value;b=$('date-b').value;project=$('period-project').value;span=Number($('time-window').value);
      for(const btn of dialogButtons())btn.setAttribute('aria-pressed',String(btn.dataset.pane===pane));
      if(!a||!b||a>=b||a<timeline.steps[0]||b>data.version){
        out.innerHTML=no('Choisir A avant B, entre le '+fmt(timeline.steps[0])+' et le '+fmt(data.version)+'.');return;
      }
      out.innerHTML=({compare,phases,latest,motifs})[pane]();
    }
    function dialogButtons(){return document.querySelectorAll('[data-pane]')}
    function defaults(dt){
      const last=dt===timeline.steps[0]?dayBefore(dt,-1):dt||data.version;
      $('date-b').value=last;
      $('date-a').value=dayBefore(last,92)<timeline.steps[0]?timeline.steps[0]:dayBefore(last,92);
      $('time-window').value='90';activity='all';subtheme='';
    }
    function open(tab='compare',projectId='',date=null){
      pane=tab;defaults(date);$('period-project').value=projectId||'';render();
      if(!dialog.open)dialog.showModal();dialog.scrollTop=0;out.scrollTop=0;
    }
    $('period-project').innerHTML='<option value="">Tous les dossiers</option>'+all.map(p=>'<option value="'+esc(p.id)+'">'+esc(p.label)+'</option>').join('');
    for(const id of ['date-a','date-b','period-project','time-window']){
      if(id.startsWith('date')){$(id).min=timeline.steps[0];$(id).max=data.version}
      $(id).onchange=()=>{subtheme='';activity='all';render();out.scrollTop=0};
    }
    $('period-reset').onclick=()=>open(pane);
    $('period-close').onclick=()=>dialog.close();
    dialog.addEventListener('click',ev=>{
      const btn=ev.target.closest('button');
      if(!btn)return;
      const d=btn.dataset;
      if(d.map){dialog.close();go(d.map==='a'?a:b,project);return}
      if(d.pane||d.dossier){pane=d.pane||d.switch;if(d.dossier)$('period-project').value=d.dossier;activity='all';subtheme='';render();out.scrollTop=0;return;}
      if(d.activity){activity=d.activity;render()}
      if(d.topic!==undefined){subtheme=d.topic===subtheme?'':d.topic;render();if(subtheme)out.querySelector('details')?.scrollIntoView({block:'nearest'});}
    });
    function stepEvents(dt){
      return !dt?[]:events.filter(e=>e.date===dt||endAt(e,dt)===dt).sort((a,b)=>Number(milestone(b))-Number(milestone(a)));
    }
    function summary(dt){
      if(!dt)return '';
      const hit=stepEvents(dt);
      const e=hit[0];
      return e?label(e.project)+' · '+(e.date!==dt?'Fin · ':'')+kinds[e.kind]+(hit.length>1?' · +'+(hit.length-1):'')+' ↗':'';
    }
    function panel(n,date){
      const dt=date||data.version;
      const history=events.filter(e=>e.date<=dt&&(n.type==='project'?e.project===n.id:e.orgs?.includes(n.id)));
      const last=history.filter(voice).at(-1),stage=history.filter(milestone).at(-1),creation=history.filter(e=>e.kind==='creation');
      return '<section class="time-note"><h3>Repères temporels</h3>'+
        (stage?'<small>'+esc(kinds[stage.kind])+' · '+fmt(stage.date)+(endAt(stage,dt)?' → '+fmt(endAt(stage,dt)):'')+'</small><p>'+esc(stage.text)+' '+anchor(stage)+'</p>':'')+
        (last?'<small>Dernière expression retenue · '+fmt(last.date)+' · '+age(dt,last.date)+' j</small><p>'+esc(label(last.project))+' · '+esc(last.text)+' '+anchor(last)+'</p>':hint('Aucune expression datée retenue à ce repère.'))+
        creation.map(e=>'<p>'+esc(meta(e))+' · '+esc(e.text)+' '+anchor(e)+'</p>').join('')+
        (n.type==='project'||last?'<button class="control" data-period-project="'+esc(n.type==='project'?n.id:last.project)+'">Voir les jalons et les sources ↗</button>':'')+'</section>';
    }
    return {open,summary,panel,stepEvents};
  }
  root.RTETime={init,themeMap,endAt,recent};
})(window);
