import {timerUI} from './timer-ui.js';
import {duration,totals} from './pomodoro.js';
let pomodoro;
function showTimer(){
 selected=null;view='pomodoro';$('sidebar').classList.remove('open');render();
}
import {defaults,taskOperations,groupSteps,installEditor} from './task-editor.js';
import {apply,today,automaticDay,watchDay,visible,mergeDelta,nextDelay} from './model.js';
import {keyFromLink,validKey} from './link.js';
const $=id=>document.getElementById(id), uuid=()=>crypto.randomUUID();
let state={entities:[],ops:[],cursor:0},view='day',selected=null,busy=false,last='Local',db,saveChain=Promise.resolve(),timer,delay=30000,ready=false;
const request=r=>new Promise((ok,bad)=>{r.onsuccess=()=>ok(r.result);r.onerror=()=>bad(r.error)});
async function open(){const r=indexedDB.open('todo-personal',1);r.onupgradeneeded=()=>r.result.createObjectStore('state');db=await request(r);state=await request(db.transaction('state').objectStore('state').get('main'))||state;delete state.token;}
function save(){const snapshot=structuredClone(state);saveChain=saveChain.catch(()=>{}).then(()=>new Promise((ok,bad)=>{const tx=db.transaction('state','readwrite');tx.objectStore('state').put(snapshot,'main');tx.oncomplete=ok;tx.onabort=tx.onerror=()=>bad(tx.error);}));return saveChain;}
function element(tag,txt,cls){const e=document.createElement(tag);if(txt!==undefined)e.textContent=txt;if(cls)e.className=cls;return e;}
function button(txt,fn,cls,aria){const e=element('button',txt,cls);e.type='button';if(aria)e.setAttribute('aria-label',aria);e.onclick=fn;return e;}
let noticeTimer;
function status(s){
 clearTimeout(noticeTimer);
 $('sync-notice').hidden=true;
 $('config-status').classList.remove('success');
 last=s;$('status').textContent=s;$('config-status').textContent=s;}
function model(){return apply(state.entities,state.ops).filter(e=>!e.deleted);}
function mutate(kind,id,patch,action='patch'){state.ops.push({opId:uuid(),id,kind,action,patch});save().catch(()=>status('Error al guardar'));render();sync();}
function queueChanges(ops){
 state.ops.push(...ops);
 const write=save();
 return write.catch(error=>{
  const ids=new Set(ops.map(o=>o.opId));
  state.ops=state.ops.filter(o=>!ids.has(o.opId));
  throw error;
 });
}
async function createTask(ops){
 if(!ready||!ops.length)throw Error('Tarea no válida');
 await queueChanges(ops);
 selected=null;
 if(!visible({kind:'task',...ops[0].patch},view))view='all';
 render();sync();
}
function removeTask(id){
 const steps=groupSteps(model()).get(id)||[];
 const ops=[...steps,{id,kind:'task'}].map(item=>({id:item.id,kind:item.kind,action:'delete',opId:uuid()}));
 queueChanges(ops).then(()=>{selected=null;render();sync();}).catch(()=>status('Error al eliminar'));
}
function renderSteps(panel,taskId){
 const steps=groupSteps(model()).get(taskId)||[];
 const section=element('section');
 section.append(element('h3','Subtareas'));
 for(const step of steps){
  const row=element('div',undefined,'step-row'),check=element('input'),name=element('input');
  check.type='checkbox';check.checked=!!step.done;
  check.setAttribute('aria-label','Completar '+step.title);
  check.onchange=()=>mutate('subtask',step.id,{done:check.checked});
  name.value=step.title;name.maxLength=500;name.setAttribute('aria-label','Título de subtarea');
  name.onchange=()=>{
   name.value=name.value.trim()||step.title;
   if(name.value!==step.title)mutate('subtask',step.id,{title:name.value});
  };
  name.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing)name.blur();};
  row.append(check,name,button('×',()=>{
   mutate('subtask',step.id,{},'delete');renderDetail(true);
  },'','Eliminar subtarea'));
  section.append(row);
 }
 const form=element('form',undefined,'step-row'),input=element('input');
 input.maxLength=500;input.required=true;input.placeholder='Nueva subtarea';
 input.setAttribute('aria-label','Nueva subtarea');
 const add=element('button','＋');add.type='submit';add.setAttribute('aria-label','Agregar subtarea');
 form.append(input,add);
 form.onsubmit=e=>{
  e.preventDefault();
  const title=input.value.trim();
  if(!title)return;
  const current=groupSteps(model()).get(taskId)||[];
  const position=(current.at(-1)?.position??-1)+1;
  mutate('subtask',uuid(),{taskId,title,position,done:false});
  renderDetail(true);panel.querySelector('.step-row input[placeholder]').focus();
 };
 section.append(form);panel.append(section);
}
function render(){const day=today(),all=model(),groups=groupSteps(all),times=totals(all),lists=all.filter(e=>e.kind==='list');if(!['day','important','planned','all','pomodoro'].includes(view)&&!lists.some(l=>l.id===view))view='all';const nav=$('nav');nav.replaceChildren();const views=[['day','☀  Mi día'],['important','☆  Importante'],['planned','▣  Planeado'],['all','☑  Tareas'],['pomodoro','◷  Pomodoro']];function addNav(id,label){const n=button(label,()=>{view=id;selected=null;render();$('sidebar').classList.remove('open');},view===id?'active':'');nav.append(n);}views.forEach(v=>addNav(...v));nav.append(element('hr'));lists.forEach(l=>addNav(l.id,'☰  '+(l.title||'Sin nombre')));$('heading').textContent=views.find(v=>v[0]===view)?.[1].replace(/^\S+\s+/, '')||lists.find(l=>l.id===view)?.title||'Tareas';$('date').textContent=new Intl.DateTimeFormat('es-MX',{dateStyle:'full'}).format(new Date());const tasks=$('tasks');tasks.replaceChildren();
 const timing=view==='pomodoro';
 $('pomodoro').hidden=!timing;
 $('new-task').hidden=tasks.hidden=timing;
 pomodoro?.update(all);
 if(timing){renderDetail();return;}
 const filtered=all.filter(t=>visible(t,view,day)).sort((a,b)=>(b.created||'').localeCompare(a.created||''));function row(t){const r=element('div',undefined,'task'+(t.done?' done':''));r.append(button(t.done?'✓':'○',()=>mutate('task',t.id,{done:!t.done}),'check',t.done?'Marcar pendiente':'Completar tarea'));const b=button(t.title||'Sin título',()=>{selected=t.id;renderDetail(true);},'body');const steps=groups.get(t.id);
const metadata=['◷ '+duration(times.get(t.id)),steps?.length?steps.filter(s=>s.done).length+'/'+steps.length+' subtareas':'',t.scheduledDate?'Programada: '+t.scheduledDate:'',t.due?'Vence: '+t.due:'',lists.find(l=>l.id===t.listId)?.title].filter(Boolean);if(metadata.length)b.append(element('small',metadata.join(' · ')));r.append(b,button(t.important?'★':'☆',()=>mutate('task',t.id,{important:!t.important}),'star','Cambiar importancia'));tasks.append(r);}filtered.filter(t=>!t.done).forEach(row);const completed=filtered.filter(t=>t.done);if(completed.length){const h=element('h3','Completadas ('+completed.length+')');tasks.append(h);completed.forEach(row);}if(!filtered.length)tasks.append(element('p','No hay tareas en esta vista.'));renderDetail();}
function updateDayControl(panel,t){
 const control=panel.querySelector('.day-control');
 if(!control)return;
 const automatic=automaticDay(t)===today();
 if(automatic){
  control.replaceChildren(element('small',t.scheduledDate?'En Mi día por la fecha programada':'En Mi día por el vencimiento'));
 }else{
  control.replaceChildren(button(t.day===today()?'Quitar de Mi día':'Agregar a Mi día',()=>{
   const current=model().find(item=>item.id===t.id);
   if(current)mutate('task',t.id,{day:current.day===today()?null:today()});
  }));
 }
}
function renderDetail(force=false){const p=$('detail'),t=model().find(t=>t.id===selected&&t.kind==='task');if(!t){p.hidden=true;p.replaceChildren();p.dataset.task='';return;}p.hidden=false;if(!force&&p.dataset.task===t.id&&p.contains(document.activeElement)&&['INPUT','TEXTAREA','SELECT'].includes(document.activeElement.tagName)){updateDayControl(p,t);return;}p.dataset.task=t.id;p.replaceChildren(button('Cerrar ×',()=>{selected=null;renderDetail(true);}),element('h2','Detalles'));function field(label,key,tag='input',type='text'){const wrap=element('label',label),i=element(tag);if(tag==='input')i.type=type;i.value=t[key]??'';if(key==='title')i.maxLength=500;if(key==='notes')i.maxLength=10000;i.onchange=()=>mutate('task',t.id,{[key]:type==='date'?i.value||null:i.value});wrap.append(i);p.append(wrap);}p.append(button('◷ Pomodoro · '+duration(totals(model()).get(t.id)),()=>pomodoro.select(t.id),'focus-task'));
 field('Título','title');field('Fecha programada','scheduledDate','input','date');field('Fecha de vencimiento','due','input','date');field('Notas','notes','textarea');const l=element('label','Lista'),s=element('select');s.append(new Option('Sin lista',''));for(const list of model().filter(x=>x.kind==='list'))s.append(new Option(list.title,list.id));s.value=t.listId||'';s.onchange=()=>mutate('task',t.id,{listId:s.value||null});l.append(s);p.append(l,element('div',undefined,'day-control'));renderSteps(p,t.id);updateDayControl(p,t);p.append(button('Eliminar tarea',()=>{if(confirm('¿Eliminar esta tarea?')){removeTask(t.id);}},'danger'));}
function schedule(){clearTimeout(timer);if(ready&&validKey(state.linkKey)&&!document.hidden&&navigator.onLine)timer=setTimeout(()=>sync(),delay);}
async function linkDevice(value){
 const key=keyFromLink(value,location.origin);
 if(!ready||!key)return false;
 state.linkKey=key;
 pendingConfirmation='link';
 await save();
 delay=30000;
 return true;
}
let pendingConfirmation='';
async function linkFromAddress(){
 if(await linkDevice(location.href)){
  history.replaceState(null,'',location.pathname+location.search);
  return true;
 }
 return false;
}
async function fetchSync(ops){
 const controller=new AbortController();
 const timeout=setTimeout(()=>controller.abort(),8000);
 try{
  const response=await fetch('/api/sync',{method:'POST',credentials:'omit',redirect:'manual',signal:controller.signal,headers:{'Content-Type':'application/json','Authorization':'Bearer '+state.linkKey},body:JSON.stringify({ops,cursor:state.cursor??0})});
  if(response.type==='opaqueredirect')throw new Error('Acceso de Cloudflare activo');
  if(response.status===401||response.status===403)throw new Error('Enlace no válido · modo local');
  if(!response.ok){const error=await response.json().catch(()=>null);throw new Error(error?.error||'Sin sincronizar · modo local');}
  if(!(response.headers.get('Content-Type')||'').includes('application/json'))throw new Error('Sin sincronizar · modo local');
  return await response.json();
 }catch(error){
  if(controller.signal.aborted||error instanceof TypeError)throw new Error('Sin sincronizar · modo local');
  throw error;
 }finally{clearTimeout(timeout);}
}
function confirmSync(){
 if(!pendingConfirmation)return;
 const message=pendingConfirmation==='link'?'✓ Dispositivo vinculado y tareas sincronizadas':'✓ Tareas sincronizadas correctamente';
 pendingConfirmation='';
 const notice=$('config').open?$('config-status'):$('sync-notice');
 notice.classList.add('success');
 notice.hidden=false;
 notice.textContent=message;
 if(notice.id==='sync-notice')noticeTimer=setTimeout(()=>{notice.hidden=true;},5000);
}
async function sync(){
 if(!ready||busy)return;
 clearTimeout(timer);
 if(!navigator.onLine){status('Sin conexión · modo local');return;}
 if(!validKey(state.linkKey)){status('Local · sin vincular');return;}
 const activeKey=state.linkKey;
 busy=true;let changed=false,more=false;status('Sincronizando…');
 try{do{
  const ops=state.ops.slice(0,20);
  await saveChain;
  const data=await fetchSync(ops);
  if(activeKey!==state.linkKey)return;
  if(!Number.isSafeInteger(data.cursor)||data.cursor<(state.cursor??0)||!Array.isArray(data.entities)||!Array.isArray(data.ack))throw new Error('Respuesta de sincronización inválida');
  const ack=new Set(data.ack);state.ops=state.ops.filter(o=>!ack.has(o.opId));
  state.entities=mergeDelta(state.entities,data.entities);state.cursor=data.cursor;
  more=!!data.more;changed=changed||ops.length>0||data.entities.length>0;
  await save();if(changed)render();
 }while(state.ops.length||more);
 if(activeKey!==state.linkKey)return;
 status('Sincronizado');
 confirmSync();
 delay=nextDelay(delay,changed);
 }catch(e){delay=nextDelay(delay,false);status(navigator.onLine?e.message:'Sin conexión · modo local');}
 finally{busy=false;if(activeKey!==state.linkKey)sync();else schedule();}
}
$('new-task').onsubmit=async e=>{
 e.preventDefault();
 const input=$('task-title'),title=input.value.trim();
 if(!ready||!title||input.disabled)return;
 input.disabled=true;
 try{
  await createTask(taskOperations({...defaults(view),title},[],uuid));
  input.value='';
 }catch{status('Error al guardar');}
 finally{input.disabled=false;input.focus();}
};
const openEditor=installEditor({$,button,element,uuid,create:createTask,lists:()=>model().filter(x=>x.kind==='list')});
$('expand-task').onclick=()=>{if(ready)openEditor(view);};
$('new-list').onsubmit=e=>{e.preventDefault();if(!ready)return;const i=$('list-title'),title=i.value.trim();if(!title)return;const id=uuid();view=id;selected=null;mutate('list',id,{title});i.value='';$('sidebar').classList.remove('open');};
$('menu').onclick=()=>$('sidebar').classList.toggle('open');$('settings').onclick=()=>{$('config-status').classList.remove('success');$('config-status').textContent=last;$('config').showModal();};$('sync-now').onclick=()=>{if(!pendingConfirmation&&validKey(state.linkKey))pendingConfirmation='manual';delay=30000;sync();};$('close-config').onclick=()=>$('config').close();
$('link-form').onsubmit=async event=>{
 event.preventDefault();
 try{
 if(!await linkDevice($('link-value').value.trim())){status('Enlace privado no válido');return;}
 $('link-value').value='';sync();
 }catch{status('No se pudo vincular el dispositivo');}};
$('config').addEventListener('close',()=>{$('link-value').value='';});$('export').onclick=()=>{const blob=new Blob([JSON.stringify({version:1,exported:new Date().toISOString(),entities:model()},null,2)],{type:'application/json'});const url=URL.createObjectURL(blob),a=element('a');a.href=url;a.download='todo-respaldo.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);};
window.addEventListener('online',()=>{delay=30000;sync();});window.addEventListener('offline',()=>{clearTimeout(timer);status('Sin conexión · modo local');});document.addEventListener('visibilitychange',()=>{if(!document.hidden){delay=30000;sync();}else clearTimeout(timer);});
window.addEventListener('hashchange',async()=>{try{if(await linkFromAddress())sync();}catch{status('No se pudo vincular el dispositivo');}});
try{
 await open();ready=true;
 pomodoro=timerUI({$,state,save,sync,model,render,button,element,uuid,show:showTimer,mutate,queueChanges});
 render();
 const refreshDay=watchDay(render);
 window.addEventListener('pageshow',refreshDay);
 window.addEventListener('focus',refreshDay);
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)refreshDay();});
 // The task list is visible before any attempt to contact the server.
 await linkFromAddress();await save();
 pomodoro.tick();
 sync();
 if('serviceWorker'in navigator)navigator.serviceWorker.register('/sw.js').catch(()=>console.warn('No se pudo preparar la caché offline'));
}catch(e){status('No se pudo abrir el almacenamiento');console.error(e);}
