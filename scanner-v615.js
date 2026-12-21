/* V6.1.5: local text capture. No OCR image or text is sent to a server. */
'use strict';
const TextScanner = (() => {
  const base = new URL('./ocr/', document.baseURI.startsWith('http') || document.baseURI.startsWith('file:') ? document.baseURI : 'https://planner.invalid/');
  const targets = [['task','Aufgabe / Termin'],['note','Notizbuch'],['fault','Störung'],['shift','Schichtbuch'],['handover','Schichtübergabe'],['action','Maßnahme'],['kvp','KVP (Entwurf)'],['knowledge','Anlagenwissen (Entwurf)']];
  const MAX = 10000, MAX_IMAGE = 20*1024*1024;
  let active = null, loading = null;
  const el = (tag, text, cls) => {const e=document.createElement(tag); if(text!=null)e.textContent=text;if(cls)e.className=cls;return e;};
  const btn = (label, fn, cls) => {const b=el('button',label,cls);b.type='button';b.addEventListener('click',fn);return b;};
  const clean = v => String(v??'').replace(/\r\n?/g,'\n').trim();
  const split = (v, max=180) => ({title:clean(v).split('\n').find(x=>x.trim())?.trim().slice(0,max)||'',body:clean(v)});
  const append = (old,v,replace=false) => replace||!old? v : old+'\n'+v;
  function writeField(field, value){field.value=value;field.dispatchEvent(new Event('input',{bubbles:true}));field.dispatchEvent(new Event('change',{bubbles:true}));}
  function eligible(form){return [...form.querySelectorAll('textarea,input[type="text"]')].filter(f=>!f.disabled&&!f.readOnly&&!f.dataset.num&&!['numeric','decimal'].includes(f.inputMode)&&f.id!=='taskSubs'&&f.id!=='taskTopic'&&f.dataset.label?.startsWith('Einzelmesswerte')!==true);}
  function label(f){return f.dataset.label || f.closest('.field')?.querySelector('label,span')?.textContent?.trim() || (f.id==='taskTitle'?'Titel':f.id==='taskNotes'?'Notizen':f.id)||'Textfeld';}
  function transfer(kind,text){
    const {title,body}=split(text,kind==='note'?120:180);
    if(kind==='task'){openEditor(null,'',title);writeField(document.getElementById('taskNotes'),body);editorPage('detail');return;}
    if(kind==='note'){hubTab='notes';setView('hub');const f=document.querySelector('#extra form.hubcard');if(!f)throw Error('Notizformular nicht verfügbar.');writeField(f.querySelector('input[type="text"]'),title);writeField(f.querySelector('textarea'),body);f.scrollIntoView({block:'nearest'});return;}
    if(['fault','shift','handover','action'].includes(kind)){openWorkEditor(kind,null,{title,description:body});return;}
    if(['kvp','knowledge'].includes(kind)){openProductionEditor(kind,null,null,null,{title,problem:body});return;}
    throw Error('Unbekanntes Ziel.');
  }
  function loadEngine(){
    if(globalThis.Tesseract?.createWorker)return Promise.resolve(globalThis.Tesseract);
    if(loading)return loading;
    loading=new Promise((resolve,reject)=>{
      const s=el('script');s.src=new URL('tesseract.min.js',base).href;s.async=true;
      const timeout=setTimeout(()=>fail(),15000);
      function fail(){clearTimeout(timeout);s.remove();reject(Error('Lokales OCR-Paket fehlt oder ist nicht erreichbar. Live Text verwenden oder OCR-Paket installieren.'));}
      s.onerror=fail;s.onload=()=>{clearTimeout(timeout);if(globalThis.Tesseract?.createWorker)resolve(globalThis.Tesseract);else fail();};document.head.append(s);
    }).finally(()=>{loading=null;});return loading;
  }
  async function prepare(file){
    if(!file || file.size>MAX_IMAGE || file.size===0)throw Error('Bild muss zwischen 1 Byte und 20 MB groß sein.');
    if(file.type&&!file.type.startsWith('image/'))throw Error('Bitte eine Bilddatei auswählen.');
    const url=URL.createObjectURL(file);let im;
    try{im=new Image();im.src=url;await im.decode();const w=im.naturalWidth,h=im.naturalHeight;if(!w||!h)throw Error('Bild nicht lesbar.');
      const scale=Math.min(1,2400/Math.max(w,h)), canvas=el('canvas');canvas.width=Math.max(1,Math.round(w*scale));canvas.height=Math.max(1,Math.round(h*scale));
      const ctx=canvas.getContext('2d',{alpha:false});ctx.fillStyle='white';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(im,0,0,canvas.width,canvas.height);return canvas;
    }finally{URL.revokeObjectURL(url);}
  }
  function open(form=null){
    if(active)return;
    if(!form&&document.querySelector('dialog[open]'))return;
    if(!dbReady||dbBusy||storageBlocked)return toast('Bitte warten bzw. Datenbankstatus prüfen.');
    const fields=form?eligible(form):[];
    if(form&&!fields.length)return toast('Kein beschreibbares Textfeld vorhanden.');
    const origin=document.activeElement, d=el('dialog',null,'text-scan-dialog');d.id='textScanDialog';d.setAttribute('aria-labelledby','textScanHeading');
    const top=el('div',null,'bar'), heading=el('h2','Textscanner');heading.id='textScanHeading';top.append(heading,btn('✕',()=>d.close()));d.append(top);
    const intro=el('p','iPhone: ins Textfeld tippen und im Bearbeitungsmenü „Text scannen“ wählen, sofern angeboten. Alternativ Kamera öffnen, Live Text markieren, kopieren und hier einfügen.','muted');
    const ta=el('textarea');ta.id='scanText';ta.rows=6;ta.placeholder='Erkannten Text hier einfügen oder bearbeiten …';ta.setAttribute('aria-label','Erkannter Text');
    const actions=el('div',null,'scan-actions');
    actions.append(btn('Textfeld aktivieren',()=>ta.focus()),btn('Einfügen',async()=>{try{const v=await navigator.clipboard.readText();if(active!==d)return;ta.value=append(ta.value,v);update();}catch{if(active===d){status.textContent='Textfeld antippen und im iPhone-Menü „Einsetzen“ wählen.';ta.focus();}}}));
    d.append(intro,ta,actions);
    const photo=el('details',null,'scan-photo'), summary=el('summary','Foto automatisch erkennen (OCR)');photo.append(summary,el('p','Optionales lokales OCR-Paket erforderlich. Deutsch / Englisch. Keine Bildübertragung.','muted'));
    const language=el('select');language.setAttribute('aria-label','OCR-Sprache');for(const [v,t] of [['deu','Deutsch'],['eng','Englisch'],['deu+eng','Deutsch + Englisch']])language.append(new Option(t,v));
    const camera=el('input');camera.type='file';camera.accept='image/*';camera.setAttribute('capture','environment');camera.hidden=true;camera.id='scanCamera';
    const gallery=el('input');gallery.type='file';gallery.accept='image/*';gallery.hidden=true;gallery.id='scanGallery';
    const choices=el('div',null,'scan-actions'), cameraBtn=btn('📷 Foto aufnehmen',()=>camera.click()), galleryBtn=btn('Bild auswählen',()=>gallery.click());choices.append(cameraBtn,galleryBtn);
    const preview=el('div',null,'scan-preview');const recognize=btn('Text erkennen',()=>run(), 'primary');recognize.disabled=true;
    const progress=el('p','','muted');progress.setAttribute('role','status');photo.append(language,choices,camera,gallery,preview,recognize,progress);d.append(photo);
    const dest=el('select');dest.id='scanTarget';dest.setAttribute('aria-label','Ziel der Textübernahme');
    if(form){fields.forEach((f,i)=>dest.append(new Option(label(f),String(i))));const index=fields.indexOf(origin);dest.value=String(index>=0?index:Math.max(0,fields.findIndex(f=>f.tagName==='TEXTAREA')));}else targets.forEach(([v,t])=>dest.append(new Option(t,v)));
    const destLabel=el('label','Übernehmen in','scan-label');destLabel.append(dest);d.append(destLabel);
    const mode=el('select');mode.setAttribute('aria-label','Übernahmemodus');mode.append(new Option('Text anhängen','append'),new Option('Feld ersetzen','replace'));if(form)d.append(mode);
    const status=el('p','','muted');status.setAttribute('role','status');d.append(status);
    const footer=el('div',null,'footer'), accept=btn(form?'Text übernehmen':'Entwurf öffnen',apply,'primary');footer.append(btn('Abbrechen',()=>d.close()),accept);d.append(footer);
    let canvas=null,worker=null,runId=0,busy=false;
    function update(){const n=clean(ta.value).length;const f=form?fields[Number(dest.value)]:null;const cap=form?(f?.maxLength>0?f.maxLength:MAX):(['task','note'].includes(dest.value)?MAX:5000);const next=form?append(f?.value||'',clean(ta.value),mode.value==='replace'):clean(ta.value);accept.disabled=busy||!n||next.length>cap;status.textContent=next.length>cap?`Text zu lang für das Ziel (${next.length}/${cap}). Bitte kürzen oder anderes Ziel auswählen.`:`${n} Zeichen · vor Übernahme prüfen, insbesondere Zahlen und Fehlercodes.`;}
    function apply(){update();if(accept.disabled)return;const value=clean(ta.value);if(form){const field=fields[Number(dest.value)];if(!field?.isConnected||field.disabled||field.readOnly){status.textContent='Zielfeld nicht mehr verfügbar.';return;}if(mode.value==='replace'&&field.value&&!confirm('Vorhandenen Feldinhalt ersetzen?'))return;writeField(field,append(field.value,value,mode.value==='replace'));d.close();return;}
      const kind=dest.value;if(kind==='note'&&typeof hubTab!=='undefined'&&hubTab==='notes'){const n=document.querySelector('#extra form.hubcard');if(n&&[...n.querySelectorAll('input[type=text],textarea')].some(x=>x.value.trim())&&!confirm('Der offene Notizentwurf wird durch den neuen Entwurf ersetzt. Fortfahren?'))return;}d.addEventListener('close',()=>{try{transfer(kind,value);}catch(e){toast('Text konnte nicht übernommen werden: '+e.message);open();if(active){active.querySelector('textarea').value=value;active.querySelector('textarea').dispatchEvent(new Event('input'));}}},{once:true});d.close();
    }
    function setBusy(v){busy=v;cameraBtn.disabled=galleryBtn.disabled=language.disabled=v;recognize.disabled=v||!canvas;update();}
    async function pick(e){const file=e.target.files?.[0];e.target.value='';if(!file)return;const id=++runId;canvas=null;preview.replaceChildren();setBusy(true);try{const c=await prepare(file);if(active!==d||id!==runId)return;canvas=c;preview.append(c);progress.textContent='Bild bereit. „Text erkennen“ starten.';}catch(err){if(active===d)progress.textContent='Bild konnte nicht geöffnet werden. JPEG/PNG versuchen: '+err.message;}finally{if(active===d&&id===runId)setBusy(false);}}
    async function run(){if(!canvas||busy)return;const id=++runId;setBusy(true);progress.textContent='Lokale Texterkennung wird geladen …';let w=null,timer=null,timedOut=false;
      try{const engine=await loadEngine();if(active!==d||id!==runId)return;const options={workerPath:new URL('worker.min.js',base).href,corePath:new URL('core/',base).href,langPath:new URL('lang/',base).href,logger:m=>{if(active===d&&id===runId&&!timedOut)progress.textContent=({'recognizing text':'Text wird erkannt','loading tesseract core':'OCR-Modul wird geladen','loading language traineddata':'Sprachdaten werden geladen','initializing api':'OCR wird vorbereitet'})[m.status]||'OCR wird vorbereitet …';if(active===d&&id===runId&&!timedOut&&m.status==='recognizing text'&&Number.isFinite(m.progress))progress.textContent+=' · '+Math.round(m.progress*100)+' %';}};
        const job=(async()=>{w=await engine.createWorker(language.value,1,options);if(active!==d||id!==runId||timedOut){await w.terminate();throw Error('Abgebrochen');}worker=w;return w.recognize(canvas);})();
        const result=await Promise.race([job,new Promise((_,reject)=>{timer=setTimeout(()=>{timedOut=true;reject(Error('Zeitüberschreitung. Kleineres Bild oder Live Text verwenden.'));},120000);})]);
        if(active!==d||id!==runId)return;const value=clean(result?.data?.text);if(!value){progress.textContent='Kein Text erkannt. Bild schärfer aufnehmen oder Live Text verwenden.';return;}
        ta.value=append(ta.value,value);progress.textContent='Text erkannt. Bitte vollständig kontrollieren.';
      }catch(err){if(active===d&&id===runId)progress.textContent='OCR nicht verfügbar: '+(err.message||err)+' – Live Text / Einfügen bleibt möglich.';}finally{clearTimeout(timer);if(w){try{await w.terminate();}catch{}}if(worker===w)worker=null;if(active===d&&id===runId)setBusy(false);}}
    camera.onchange=gallery.onchange=pick;ta.oninput=dest.onchange=mode.onchange=update;
    d.addEventListener('close',()=>{runId++;if(worker){worker.terminate().catch(()=>{});worker=null;}if(canvas){canvas.width=canvas.height=1;canvas=null;}active=null;d.remove();if(form&&origin?.isConnected)origin.focus({preventScroll:true});},{once:true});
    active=d;document.body.append(d);d.showModal();update();
  }
  function attach(form,anchor){if(!form||form.querySelector('.scan-field-button'))return;const b=btn('▣ Text scannen',()=>open(form),'scan-field-button');(anchor||form.firstElementChild)?.after(b);}
  function bind(){const header=document.getElementById('textScanBtn');if(header)header.onclick=()=>open();const form=document.getElementById('taskForm');if(form)attach(form,form.firstElementChild);}
  return Object.freeze({open,attach,bind,split,append,eligible,prepare});
})();
TextScanner.bind();
