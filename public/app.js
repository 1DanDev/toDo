import {apply,today,visible,mergeDelta,nextDelay} from './model.js';
const $=id=>document.getElementById(id), uuid=()=>crypto.randomUUID();
let state={entities:[],ops:[],token:'',cursor:0},view='day',selected=null,busy=false,last='Local',db,saveChain=Promise.resolve(),timer,delay=30000;
const request=r=>new Promise((ok,bad)=>{r.onsuccess=()=>ok(r.result);r.onerror=()=>bad(r.error)});
async function open(){const r=indexedDB.open('todo-personal',1);r.onupgradeneeded=()=>r.result.createObjectStore('state');db=await request(r);state=await request(db.transaction('state').objectStore('state').get('main'))||state;}
function save(){const snapshot=structuredClone(state);saveChain=saveChain.catch(()=>{}).then(()=>new Promise((ok,bad)=>{const tx=db.transaction('state','readwrite');tx.objectStore('state').put(snapshot,'main');tx.oncomplete=ok;tx.onabort=tx.onerror=()=>bad(tx.error);}));return saveChain;}
function element(tag,txt,cls){const e=document.createElement(tag);if(txt!==undefined)e.textContent=txt;if(cls)e.className=cls;return e;}
function button(txt,fn,cls,aria){const e=element('button',txt,cls);e.type='button';if(aria)e.setAttribute('aria-label',aria);e.onclick=fn;return e;}
function status(s){last=s;$('status').textContent=s;$('config-status').textContent=s;}
function model(){return apply(state.entities,state.ops).filter(e=>!e.deleted);}
function mutate(kind,id,patch,action='patch'){state.ops.push({opId:uuid(),id,kind,action,patch});save().catch(()=>status('Error al guardar'));render();sync();}
function render(){const all=model(),lists=all.filter(e=>e.kind==='list');if(!['day','important','planned','all'].includes(view)&&!lists.some(l=>l.id===view))view='all';const nav=$('nav');nav.replaceChildren();const views=[['day','☀  Mi día'],['important','☆  Importante'],['planned','▣  Planeado'],['all','☑  Tareas']];function addNav(id,label){const n=button(label,()=>{view=id;selected=null;render();$('sidebar').classList.remove('open');},view===id?'active':'');nav.append(n);}views.forEach(v=>addNav(...v));nav.append(element('hr'));lists.forEach(l=>addNav(l.id,'☰  '+(l.title||'Sin nombre')));$('heading').textContent=views.find(v=>v[0]===view)?.[1].replace(/^\S+\s+/, '')||lists.find(l=>l.id===view)?.title||'Tareas';$('date').textContent=new Intl.DateTimeFormat('es-MX',{dateStyle:'full'}).format(new Date());const tasks=$('tasks');tasks.replaceChildren();const filtered=all.filter(t=>visible(t,view)).sort((a,b)=>(b.created||'').localeCompare(a.created||''));function row(t){const r=element('div',undefined,'task'+(t.done?' done':''));r.append(button(t.done?'✓':'○',()=>mutate('task',t.id,{done:!t.done}),'check',t.done?'Marcar pendiente':'Completar tarea'));const b=button(t.title||'Sin título',()=>{selected=t.id;renderDetail(true);},'body');const metadata=[t.due?'Vence: '+t.due:'',lists.find(l=>l.id===t.listId)?.title].filter(Boolean);if(metadata.length)b.append(element('small',metadata.join(' · ')));r.append(b,button(t.important?'★':'☆',()=>mutate('task',t.id,{important:!t.important}),'star','Cambiar importancia'));tasks.append(r);}filtered.filter(t=>!t.done).forEach(row);const completed=filtered.filter(t=>t.done);if(completed.length){const h=element('h3','Completadas ('+completed.length+')');tasks.append(h);completed.forEach(row);}if(!filtered.length)tasks.append(element('p','No hay tareas en esta vista.'));renderDetail();}
function renderDetail(force=false){const p=$('detail'),t=model().find(t=>t.id===selected&&t.kind==='task');if(!t){p.hidden=true;p.replaceChildren();p.dataset.task='';return;}p.hidden=false;if(!force&&p.dataset.task===t.id&&p.contains(document.activeElement)&&['INPUT','TEXTAREA','SELECT'].includes(document.activeElement.tagName))return;p.dataset.task=t.id;p.replaceChildren(button('Cerrar ×',()=>{selected=null;renderDetail(true);}),element('h2','Detalles'));function field(label,key,tag='input',type='text'){const wrap=element('label',label),i=element(tag);if(tag==='input')i.type=type;i.value=t[key]??'';if(key==='title')i.maxLength=500;if(key==='notes')i.maxLength=10000;i.onchange=()=>mutate('task',t.id,{[key]:type==='date'?i.value||null:i.value});wrap.append(i);p.append(wrap);}field('Título','title');field('Fecha de vencimiento','due','input','date');field('Notas','notes','textarea');const l=element('label','Lista'),s=element('select');s.append(new Option('Sin lista',''));for(const list of model().filter(x=>x.kind==='list'))s.append(new Option(list.title,list.id));s.value=t.listId||'';s.onchange=()=>mutate('task',t.id,{listId:s.value||null});l.append(s);p.append(l,button(t.day===today()?'Quitar de Mi día':'Agregar a Mi día',()=>mutate('task',t.id,{day:t.day===today()?null:today()})),button('Eliminar tarea',()=>{if(confirm('¿Eliminar esta tarea?')){selected=null;mutate('task',t.id,{},'delete');}},'danger'));}
function schedule(){clearTimeout(timer);if(!document.hidden&&state.token&&navigator.onLine)timer=setTimeout(()=>sync(),delay);}
async function sync(){
 if(busy)return;
 clearTimeout(timer);
 if(!state.token||!navigator.onLine){status(navigator.onLine?'Local · sin sincronizar':'Sin conexión');return;}
 busy=true;const token=state.token;let changed=false,more=false;status('Sincronizando…');
 try{do{
  const ops=state.ops.slice(0,20);
  await saveChain;
  const r=await fetch('/api/sync',{method:'POST',headers:{'Content-Type':'application/json','Authorization':'Bearer '+token},body:JSON.stringify({ops,cursor:state.cursor??0})});
  if(!r.ok)throw new Error(r.status===401?'Clave inválida':'Error de sincronización');
  const data=await r.json();if(token!==state.token)break;
  if(!Number.isSafeInteger(data.cursor)||data.cursor<(state.cursor??0)||!Array.isArray(data.entities)||!Array.isArray(data.ack))throw new Error('Respuesta de sincronización inválida');
  const ack=new Set(data.ack);state.ops=state.ops.filter(o=>!ack.has(o.opId));
  state.entities=mergeDelta(state.entities,data.entities);state.cursor=data.cursor;
  more=!!data.more;changed=changed||ops.length>0||data.entities.length>0;
  await save();if(changed)render();
 }while((state.ops.length||more)&&token===state.token);
 if(token===state.token)status('Sincronizado');
 delay=nextDelay(delay,changed);
 }catch(e){delay=nextDelay(delay,false);status(navigator.onLine?e.message:'Sin conexión');}
 finally{busy=false;if(token!==state.token)sync();else schedule();}
}
$('new-task').onsubmit=e=>{e.preventDefault();const i=$('task-title'),title=i.value.trim();if(!title)return;mutate('task',uuid(),{title,done:false,important:view==='important',day:view==='day'?today():null,listId:['day','important','planned','all'].includes(view)?null:view,due:view==='planned'?today():null,created:new Date().toISOString(),notes:''});i.value='';i.focus();};
$('new-list').onsubmit=e=>{e.preventDefault();const i=$('list-title'),title=i.value.trim();if(!title)return;const id=uuid();view=id;selected=null;mutate('list',id,{title});i.value='';$('sidebar').classList.remove('open');};
$('menu').onclick=()=>$('sidebar').classList.toggle('open');$('settings').onclick=()=>{$('token').value=state.token;$('config-status').textContent=last;$('config').showModal();};$('save-token').onclick=e=>{e.preventDefault();const token=$('token').value.trim();if(token&&token.length<32){$('config-status').textContent='Usa una clave de al menos 32 caracteres';return;}state.token=token;save().then(sync).catch(()=>status('Error al guardar'));$('config').close();};$('export').onclick=()=>{const blob=new Blob([JSON.stringify({version:1,exported:new Date().toISOString(),entities:model()},null,2)],{type:'application/json'});const url=URL.createObjectURL(blob),a=element('a');a.href=url;a.download='todo-respaldo.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);};
window.addEventListener('online',()=>{delay=30000;sync();});window.addEventListener('offline',()=>{clearTimeout(timer);status('Sin conexión');});document.addEventListener('visibilitychange',()=>{if(!document.hidden){delay=30000;sync();}else clearTimeout(timer);});
try{await open();render();sync();if('serviceWorker'in navigator)navigator.serviceWorker.register('/sw.js').catch(()=>status('Sin caché offline'));}catch(e){status('No se pudo abrir el almacenamiento');console.error(e);}
