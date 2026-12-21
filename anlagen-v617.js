/* ETV source records integrated into Anlage → Station → Meldungen. No external transfer. */
'use strict';
const ETVArchive = (() => {
  const FORMAT='ETV108-Stoerungsassistent-Standalone', PREFIX='etv108:', coll=new Intl.Collator('de',{numeric:true,sensitivity:'base'});
  const str=v=>typeof v==='string'?v:'', idOk=v=>Number.isSafeInteger(v)&&v>0;
  const text=(v,n)=>str(v).slice(0,n), short=v=>str(v).trim().split(/\r?\n/).find(s=>s.trim())?.trim().slice(0,180)||'Ohne Titel';
  const line=v=>str(v).trim().toLowerCase()==='panelline2'?'PL2':str(v).trim();
  const labels={ELECTRICAL:'Elektrik / Steuerung',MECHANICAL:'Mechanik',PNEUMATIC:'Pneumatik',QUALITY:'Qualität',UNKNOWN:'Unklar'};
  const dateOf=(type,row)=>type==='log'?row.log_date:str(row.created_at).slice(0,10);
  function envelope(type,row,feedback=[],revisions=[]){
    if(!['log','ticket'].includes(type)||!row||!idOk(row.id)||!validDay(dateOf(type,row))||!str(type==='log'?row.entry:row.problem).trim())throw Error('Ungültiger ETV-Eintrag.');
    if(!Array.isArray(feedback)||!Array.isArray(revisions)||feedback.some(x=>!x||!idOk(x.id))||revisions.some(x=>!x||!idOk(x.id)))throw Error('Ungültige ETV-Historie.');
    return {type,row,feedback,revisions};
  }
  function canonical(e){
    const {type,row}=envelope(e.type,e.row,e.feedback,e.revisions), log=type==='log';
    const problem=str(log?row.entry:row.problem), originalLine=str(log?row.machine:row.asset_name||row.asset_key);
    const key=PREFIX+type+':'+row.id;
    return {id:key,kind:'etvarchive',title:short(log?problem:row.title||problem),date:dateOf(type,row),line:text(line(originalLine),100),station:text(log?row.process_cell_name:'',100),shift:text(row.shift,40),owner:'',due:'',source:'',sourceKind:'fault',status:'done',updated:0,
      site:text(row.site,180),sourceType:log?text(row.category,180)||'Logbucheintrag':'Ticket',sourceStatus:text(row.status,180)||'Nicht angegeben',effectStatus:text(row.solution_effectiveness,180)||'Nicht angegeben',category:labels[row.failure_code]||text(row.failure_code,180)||'Unklar',problem:text(problem,5000),cause:text(row.root_cause,5000),action:text(row.action_taken,5000),alarm:text(row.alarm_text,5000),evidence:text(row.verification_note,5000),reference:text(log?[row.process_cell_code,row.import_context||row.import_source].filter(Boolean).join(' · '):'ETV-Ticket '+row.id,5000),minutes:typeof row.downtime_minutes==='number'&&Number.isFinite(row.downtime_minutes)&&row.downtime_minutes>0?row.downtime_minutes:null,etvOriginal:stableJSON(e)};
  }
  function clean(x){
    if(typeof x.etvOriginal!=='string'||x.etvOriginal.length>100000)throw Error('ETV-Originaldaten ungültig.');
    let e;try{e=JSON.parse(x.etvOriginal);}catch{throw Error('ETV-Originaldaten unlesbar.');}
    const r=canonical(envelope(e.type,e.row,e.feedback,e.revisions));
    if(x.id!==r.id)throw Error('ETV-Quell-ID stimmt nicht überein.');
    if(x.assignment!==undefined){
      const a=x.assignment;
      if(!a||typeof a.line!=='string'||!a.line.trim()||a.line.length>100||typeof a.station!=='string'||a.station.length>100)throw Error('Ungültige Anlagenzuordnung.');
      r.assignment={line:line(a.line),station:a.station.trim()};r.line=r.assignment.line;r.station=r.assignment.station;
    }
    return r;
  }
  function prepare(raw){
    if(!raw||raw.format!==FORMAT||raw.version!==1||!Array.isArray(raw.logs)||!Array.isArray(raw.tickets))throw Error('Bitte eine ETV108-Störungsassistent-JSON-Sicherung auswählen, keine Aufgabenplaner-Sicherung.');
    if(raw.logs.length+raw.tickets.length>15000)throw Error('Maximal 15.000 Einträge je Import.');
    const fb=raw.feedback??[], rev=raw.revisions??[];
    if(!Array.isArray(fb)||!Array.isArray(rev)||fb.some(x=>!x||!idOk(x.id))||rev.some(x=>!x||!idOk(x.id)))throw Error('Ungültige Feedback-/Revisionsliste.');
    const rows=[], ids=new Set();
    for(const [type,items] of [['log',raw.logs],['ticket',raw.tickets]])for(const row of items){
      const e=envelope(type,row,type==='log'?fb.filter(x=>x.target_log_id===row.id||x.source_log_id===row.id):[],type==='log'?rev.filter(x=>x.log_id===row.id):[]);
      const r=canonical(e);if(ids.has(r.id))throw Error('Doppelte Quell-ID: '+r.id);ids.add(r.id);rows.push(clean(r));
    }
    if(!rows.length)throw Error('Keine importierbaren Einträge.');
    return rows;
  }
  function plan(rows,existing=productionRecords){const map=new Map(existing.map(r=>[r.id,r])), add=[], conflicts=[];let same=0;for(const r of rows){const old=map.get(r.id);if(!old)add.push(r);else if(old.kind==='etvarchive'&&old.etvOriginal===r.etvOriginal)same++;else conflicts.push(r.id);}return {add,same,conflicts};}
  async function commit(rows){assertFreshStorage();const p=plan(rows);if(!p.add.length)return p;
    if(!archivePrevious(persistedBaseline,'Vor ETV-Meldungsimport',true))throw Error('Rückfallsicherung konnte nicht erstellt werden.');
    await commitProduction([...productionRecords,...p.add]);return p;
  }
  const records=()=>productionRecords.filter(r=>r.kind==='etvarchive');
  const searchText=r=>[r.title,r.line,r.station,r.site,r.category,r.sourceType,r.sourceStatus,r.effectStatus,r.problem,r.cause,r.action,r.alarm,r.evidence,r.reference,r.etvOriginal].join(' ').toLocaleLowerCase('de');
  function filter(rows,f={}){const terms=str(f.query).toLocaleLowerCase('de').trim().split(/\s+/).filter(Boolean);return rows.filter(r=>(!f.line||r.line===f.line)&&(!f.station||r.station===f.station)&&(!f.type||r.sourceType===f.type)&&(!f.category||r.category===f.category)&&(!f.status||r.sourceStatus===f.status)&&(!f.effect||r.effectStatus===f.effect)&&(!f.year||r.date.startsWith(f.year+'-'))&&terms.every(t=>searchText(r).includes(t))).sort((a,b)=>(f.sort==='anlage'?coll.compare(a.line,b.line)||coll.compare(a.station,b.station):0)||b.date.localeCompare(a.date)||coll.compare(a.id,b.id));}
  const field=(label,control)=>hubField(label,control);
  const values=(rows,k)=>[...new Set(rows.map(r=>r[k]).filter(Boolean))].sort(coll.compare);
  function opts(rows,k,all){return [['',all],...values(rows,k).map(v=>[v,v])];}
  function detail(r){if(!r||document.querySelector('dialog[open]'))return;const d=node('dialog',undefined,'etv-archive-dialog');d.id='etvArchiveDetail';d.setAttribute('aria-label','ETV-Meldung');const bar=node('div',undefined,'bar');bar.append(node('h2','ETV-Meldung'),button('Schließen',()=>d.close()));d.append(bar,node('h3',r.title),node('p',[r.line,r.station,fmt(r.date),r.site].filter(Boolean).join(' · '),'muted'),node('p',`${r.sourceType} · Quellstatus: ${r.sourceStatus} · Wirksamkeit laut Quelle: ${r.effectStatus}`,'muted'));
    const meta=node('div',undefined,'etv-section');meta.append(node('p','Übernommene ETV-Meldung. Der Quellstatus bleibt erhalten. Frühere Maßnahmen nur nach Prüfung aktueller Vorgaben verwenden.','muted'));d.append(meta);
    const original=JSON.parse(r.etvOriginal), source=original.row;
    for(const [label,value] of [['Fehlerbild / Meldung',source.entry||source.problem],['Alarmtext',source.alarm_text],['Dokumentierte Ursache',source.root_cause],['Dokumentierte Maßnahme',source.action_taken],['Wirksamkeitsnachweis',source.verification_note],['Quelle / Zuordnung',r.reference],['Stillstand',r.minutes===null?'Keine positive Zeitangabe (0 bzw. nicht erfasst)':r.minutes+' min'],['Originalanlage',source.machine||source.asset_name||source.asset_key],['Prozesszelle / Originalcode',source.process_cell_code],['Historischer Kontext',source.import_context]]){if(!value)continue;const s=node('section',undefined,'etv-section');s.append(node('strong',label),node('p',value));d.append(s);}
    const more=node('details',undefined,'etv-section');more.append(node('summary','Originaldatensatz, Revisionen & Feedback'),node('pre',JSON.stringify(original,null,2),'etv-raw'));d.append(more);
    const assignment=node('details',undefined,'etv-section');assignment.append(node('summary','Anlage / Station korrigieren'));const al=makeInput('text',r.line,100),as=makeInput('text',r.station,100),msg=node('p','','late');assignment.append(hubField('Anlage',al),hubField('Station',as),node('p','Die ursprüngliche ETV-Zuordnung bleibt in den Originaldaten erhalten.','muted'),button('Zuordnung speichern',async()=>{try{await assign(r.id,al.value,as.value);d.close();renderExtra();toast('Zuordnung gespeichert.');}catch(e){msg.textContent=e.message;}}),msg);d.append(assignment);
    const actions=node('div',undefined,'etv-detail-actions');actions.append(button('Als Aufgabe vorbereiten',()=>{d.close();setTimeout(()=>{openEditor(null,'',('Prüfen: '+r.title).slice(0,180));$('taskNotes').value=[`ETV-Meldung ${r.id} · ${r.date} · ${r.line} · ${r.station}`,r.problem,r.cause?'Historische Ursache: '+r.cause:'',r.action?'Historische Maßnahme: '+r.action:'','Vor Umsetzung aktuelle Vorgaben prüfen.'].filter(Boolean).join('\n\n').slice(0,10000);editorPage('detail');},0);},'primary'),button('Schließen',()=>d.close()));d.append(actions);d.addEventListener('close',()=>d.remove(),{once:true});document.body.append(d);d.showModal();}
  function importControl(panel){const head=node('details',undefined,'etv-section');head.append(node('summary','ETV-Meldungen übernehmen'),node('p','Private ETV-JSON-Sicherung auswählen. Die Meldungen werden automatisch ihrer Anlage und Station zugeordnet. Bereits vorhandene Fälle bleiben erhalten.','muted'));
    const input=node('input');input.type='file';input.accept='.json,application/json';input.id='etvArchiveFile';input.hidden=true;head.append(button('ETV-Sicherung importieren',()=>input.click(),'primary'),input);const notice=node('div',undefined,'etv-import-preview');notice.setAttribute('role','status');head.append(notice);panel.append(head);
    let pending=null,token=0;input.onchange=async()=>{const file=input.files?.[0],run=++token;input.value='';pending=null;notice.replaceChildren();if(!file)return;try{if(file.size>25*1024*1024)throw Error('Datei ist größer als 25 MB.');const parsed=prepare(JSON.parse(await file.text()));if(run!==token||!panel.isConnected)return;pending=parsed;const p=plan(parsed);notice.append(node('p',`${parsed.length} Quellfälle · ${p.add.length} neu · ${p.same} bereits vorhanden · ${p.conflicts.length} abweichende Quell-IDs.`, 'muted'));if(p.conflicts.length)notice.append(node('p','Abweichende vorhandene Fälle bleiben unverändert: '+p.conflicts.join(', '),'muted'));if(p.add.length){const confirm=button(`${p.add.length} Fälle lokal übernehmen`,async()=>{if(!pending)return;confirm.disabled=true;try{const result=await commit(pending);pending=null;toast(result.add.length+' ETV-Fälle importiert.');renderExtra();}catch(e){notice.append(node('p','Import fehlgeschlagen: '+e.message,'late'));confirm.disabled=false;}},'primary');notice.append(confirm,button('Abbrechen',()=>{pending=null;notice.replaceChildren();}));}}catch(e){if(run===token)notice.append(node('p',e.message,'late'));}};
  }
  async function assign(id,anlage,station){
    const old=records().find(r=>r.id===id);if(!old)throw Error('Meldung nicht gefunden.');
    const next=clean({...old,assignment:{line:anlage.trim(),station:station.trim()}});
    assertFreshStorage();if(!archivePrevious(persistedBaseline,'Vor Änderung der Anlagenzuordnung',true))throw Error('Rückfallsicherung fehlgeschlagen.');
    await commitProduction(productionRecords.map(r=>r.id===id?next:r));return next;
  }
  const NO_LINE='Ohne Anlagenzuordnung',NO_STATION='Station nicht zugeordnet';
  const lineKey=r=>r.line?.trim()||NO_LINE, stationKey=r=>r.station?.trim()||NO_STATION;
  const typeOf=r=>r.kind==='etvarchive'?r.sourceType:'Störung';
  const isETV=r=>r.kind==='etvarchive';
  function messages(){return [...workRecords.filter(r=>r.kind==='fault'),...records()];}
  function selectMessages(rows,f={}){
    const terms=str(f.query).toLocaleLowerCase('de').trim().split(/\s+/).filter(Boolean);
    return rows.filter(r=>(!f.line||lineKey(r)===f.line)&&(!f.station||stationKey(r)===f.station)&&(!f.type||typeOf(r)===f.type)&&(!f.status||f.status==='all'||(!isETV(r)&&(f.status==='active'?r.status!=='done':r.status===f.status))||(isETV(r)&&((f.status==='done'&&r.sourceStatus==='Erledigt')||(f.status==='documented'&&r.sourceStatus==='Dokumentiert'))))&&terms.every(t=>(isETV(r)?searchText(r):[r.title,r.line,r.station,r.description,r.cause,r.action,r.category].join(' ').toLocaleLowerCase('de')).includes(t))).sort((a,b)=>coll.compare(lineKey(a),lineKey(b))||coll.compare(stationKey(a),stationKey(b))||b.date.localeCompare(a.date)||coll.compare(a.id,b.id));
  }
  function groups(rows,key){const m=new Map();for(const r of rows){const k=key(r);if(!m.has(k))m.set(k,[]);m.get(k).push(r);}return [...m].sort((a,b)=>coll.compare(a[0],b[0]));}
  function countText(rows){return [ ['Störungen','Störung'],['Service','Wartung / Service'],['Tickets','Ticket'] ].map(([label,t])=>[label,rows.filter(r=>typeOf(r)===t).length]).filter(x=>x[1]).map(([l,n])=>n+' '+l).join(' · ')||'Keine Meldungen';}
  function renderMessages(panel,{fixedLine='',initialLine='',initialStatus='all',showImport=true}={}){
    let selected=fixedLine||initialLine,station='',page=0;const rows=messages();
    const q=makeInput('search','',180);q.placeholder='Fehlerbild, Bauteil, Ursache, Maßnahme …';q.setAttribute('aria-label','Meldungen suchen');
    const filterBox=node('div',undefined,'etv-filter-grid'),type=prodSelect([['','Alle Meldungsarten'],['Störung','Störungen'],['Wartung / Service','Wartung / Service'],['Ticket','Tickets']],'');
    const status=prodSelect([['all','Alle Status'],['active','Offen / in Arbeit'],['open','Offen'],['progress','In Arbeit'],['done','Erledigt'],['documented','Dokumentiert (ETV)']],'all');status.value=['active','open','progress','done','documented'].includes(initialStatus)?initialStatus:'all';
    filterBox.append(hubField('Meldungsart',type),hubField('Status',status));panel.append(q,filterBox);
    const host=node('div',undefined,'anlagen-meldungen');panel.append(host);
    function draw(){
      host.replaceChildren();const all=selectMessages(rows,{query:q.value,type:type.value,status:status.value});
      if(!selected){host.append(node('h3','Anlage auswählen'));const tile=node('div',undefined,'anlagen-grid');const known=new Set([...prodLines(),...all.map(lineKey)]);for(const l of [...known].sort(coll.compare)){const group=all.filter(r=>lineKey(r)===l);const b=button('',()=>{selected=l;productionFilter.line=l;station='';page=0;draw();},'anlagen-choice');b.append(node('strong',l),node('span',String(group.length),'anlagen-number'),node('small',countText(group),'muted'));tile.append(b);}host.append(tile);return;}
      if(!fixedLine)host.append(button('‹ Alle Anlagen',()=>{selected='';productionFilter.line='';station='';page=0;draw();},'back-link'));
      const lineRows=all.filter(r=>lineKey(r)===selected);host.append(node('h3',selected),node('p',lineRows.length+' Meldungen · '+countText(lineRows),'muted'));
      const actions=node('div',undefined,'list-actions');actions.append(button('+ Störung',()=>openWorkEditor('fault',null,{line:selected===NO_LINE?'':selected,station:station===NO_STATION?'':station}),'primary'),button('⎙ Meldungen der Anlage',()=>PrintCenter.open('worklist',{kind:'fault',line:selected===NO_LINE?'':selected,status:'all',days:'all',search:''})));host.append(actions);
      if(!station){host.append(node('h3','Station auswählen'));const g=node('div',undefined,'anlagen-stations');for(const [st,items] of groups(lineRows,stationKey)){const b=button('',()=>{station=st;page=0;draw();},'anlagen-station');b.append(node('span',st),node('strong',String(items.length)));g.append(b);}host.append(g);if(!lineRows.length)host.append(node('p','Keine passenden Meldungen.','empty'));return;}
      host.append(button('‹ Alle Stationen',()=>{station='';page=0;draw();},'back-link'),node('h3',station));const result=lineRows.filter(r=>stationKey(r)===station);const pages=Math.max(1,Math.ceil(result.length/PAGE));page=Math.min(page,pages-1);host.append(node('p',result.length+' Meldungen · neueste zuerst','muted'));
      for(const r of result.slice(page*PAGE,(page+1)*PAGE)){const c=node('article',undefined,'work-card etv-card');const bar=node('div',undefined,'bar');bar.append(node('small',fmt(r.date)+(r.time?' · '+r.time:''),'muted'),node('span',isETV(r)?r.sourceStatus:statuses[r.status],'tag'));c.append(bar,button(r.title,()=>isETV(r)?detail(r):openWorkEditor('fault',r),'task-title-link'),node('small',[typeOf(r),r.category,isETV(r)?'ETV':''].filter(Boolean).join(' · '),'muted'));if(r.cause)c.append(node('p','Ursache: '+r.cause.slice(0,200)+(r.cause.length>200?' …':'')));if(r.action)c.append(node('p','Maßnahme: '+r.action.slice(0,220)+(r.action.length>220?' …':'')));if(isETV(r)&&r.effectStatus!=='Nicht angegeben')c.append(node('small','Wirksamkeit laut ETV: '+r.effectStatus,'muted'));if(r.minutes!==null&&r.minutes!==undefined)c.append(node('small',r.minutes+' min · dokumentiert','muted'));host.append(c);}
      if(!result.length)host.append(node('p','Keine passenden Meldungen.','empty'));if(pages>1){const pg=node('div',undefined,'pager');pagerInto(pg,pages,page,i=>{page=i;draw();});host.append(pg);}
    }
    const redraw=()=>{page=0;draw();};q.oninput=PlannerPerf.debounce(redraw);type.onchange=redraw;status.onchange=()=>{if(!fixedLine)workStatus=status.value;redraw();};draw();if(showImport)importControl(panel);
  }
  return {clean,prepare,plan,commit,records,searchText,filter,detail,assign,messages,selectMessages,groups,lineKey,stationKey,typeOf,renderMessages};
})();
