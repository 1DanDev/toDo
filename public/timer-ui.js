import {today} from './model.js';
import {modes,defaults,start,elapsed,togglePause,record,duration,clock} from './pomodoro.js';

export function timerUI({$,state,save,sync,model,render,button,element,uuid,show,mutate}){
 const p=state.pomodoro??={mode:'focus',count:0,taskId:null,active:null};
 const settings=$('pomo-settings'),picker=$('pomo-task'),message=$('pomo-message');
 const mini=$('pomo-mini'),toggle=$('pomo-toggle'),stop=$('pomo-stop');
 let prefs=defaults,timeout,writing=false,dirty=false;
 const prefsFor=items=>({...defaults,...items.find(e=>e.kind==='settings'&&e.id==='pomodoro_settings')});
 function paint(){
  const active=p.active;
  const total=active?.plannedSeconds??prefs[p.mode+'Minutes']*60;
  const remaining=total-(active?Math.floor(elapsed(active)/1000):0);
  $('pomo-clock').textContent=clock(remaining);
  $('pomo-ring').style.setProperty('--progress',(100*(total-remaining)/total)+'%');
  mini.hidden=!active||!$('pomodoro').hidden;
  mini.textContent=(active?.runningSince===null?'Ⅱ ':'')+clock(remaining);
  mini.setAttribute('aria-label','Pomodoro '+clock(remaining));
 }
 function update(items){
  prefs=prefsFor(items);
  const active=p.active;
  paint();
  if($('pomodoro').hidden)return;
  $('pomo-result').hidden=true;
  toggle.disabled=stop.disabled=writing;
  toggle.textContent=!active?'Iniciar':active.runningSince===null?'Reanudar':'Pausar';
  stop.hidden=!active;
  for(const b of $('pomo-modes').children){
   b.disabled=!!active||writing;
   b.setAttribute('aria-pressed',String(b.dataset.mode===p.mode));
  }
  $('pomo-label').hidden=p.mode!=='focus';
  const tasks=items.filter(e=>e.kind==='task');
  const names=new Map(tasks.map(t=>[t.id,t.title]));
  picker.disabled=!!active||writing;
  if(!active&&!names.has(p.taskId))p.taskId=null;
  picker.replaceChildren(new Option('Sin tarea',''));
  for(const task of tasks)picker.append(new Option(task.title+(task.done?' (completada)':''),task.id));
  if(active?.taskId&&!names.has(active.taskId))picker.append(new Option('Tarea eliminada',active.taskId));
  picker.value=p.taskId||'';
  if(!dirty)for(const key of Object.keys(defaults))settings.elements.namedItem(key).value=prefs[key];
  const date=today();
  const sessions=items.filter(e=>e.kind==='session'&&e.type==='focus'&&e.date===date)
   .sort((a,b)=>b.endedAt.localeCompare(a.endedAt));
  const seconds=sessions.reduce((sum,s)=>sum+s.durationSeconds,0);
  const count=sessions.filter(s=>s.status==='completed').length;
  $('pomo-total').textContent=duration(seconds)+' · '+count+(count===1?' pomodoro':' pomodoros');
  const history=$('pomo-history');
  history.replaceChildren();
  for(const s of sessions){
   const row=element('p');
   const title=s.taskId?names.get(s.taskId)||'Tarea eliminada':'Sin tarea';
   row.append(element('span',title+(s.status==='interrupted'?' · Parcial':'')),element('small',duration(s.durationSeconds)));
   history.append(row);
  }
 }
 async function change(action){
  if(writing)return;
  writing=true;clearTimeout(timeout);
  const before=structuredClone(p);
  const now=Date.now();
  let op;
  if(p.active&&elapsed(p.active,now)>=p.active.plannedSeconds*1000)action='finish';
  if(action==='finish'){
   op=record(state,now,prefs.sessionsBeforeLongBreak);
  }else if(p.active)p.active=togglePause(p.active,now);
  else p.active=start(p.mode,prefs[p.mode+'Minutes'],p.taskId,uuid(),now);
  message.textContent='';
  update(model());
  try{
   await save();
  }catch{
   if(op)state.ops=state.ops.filter(o=>o.opId!==op.opId);
   Object.assign(p,before);
   writing=false;
   message.textContent='No se pudo guardar el reloj. Vuelve a intentarlo.';
   update(model());return;
  }
  writing=false;
  if(action==='finish'){
   message.textContent=!op?'Sesión sin tiempo registrado.':
    op.patch.type!=='focus'?'Descanso finalizado.':
    (op.patch.status==='completed'?'Pomodoro completado · ':'Tiempo guardado · ')+duration(op.patch.durationSeconds);
   if($('pomodoro').hidden){
    $('pomo-result').textContent=message.textContent+' · Ver Pomodoro';
    $('pomo-result').hidden=false;
   }
   render();
   if(op)sync();
  }else update(model());
  tick();
 }
 function tick(){
  clearTimeout(timeout);
  if(writing)return;
  paint();
  if(!p.active||p.active.runningSince===null)return;
  const ms=elapsed(p.active);
  if(ms>=p.active.plannedSeconds*1000){change('finish');return;}
  timeout=setTimeout(tick,1000-ms%1000);
 }
 for(const [mode,label] of Object.entries(modes)){
  const b=button(label,()=>{if(!p.active&&!writing){p.mode=mode;message.textContent='';update(model());}});
  b.dataset.mode=mode;$('pomo-modes').append(b);
 }
 picker.onchange=()=>{p.taskId=picker.value||null;};
 toggle.onclick=()=>change('toggle');
 stop.onclick=()=>change('finish');
 mini.onclick=show;
 $('pomo-result').onclick=show;
 settings.oninput=()=>{dirty=true;};
 settings.onsubmit=e=>{
  e.preventDefault();
  const fields=Object.fromEntries(Object.keys(defaults).map(k=>[k,settings.elements.namedItem(k).valueAsNumber]));
  dirty=false;
  mutate('settings','pomodoro_settings',fields);
  message.textContent=p.active?'Los ajustes se aplicarán en la próxima sesión.':'Ajustes actualizados.';
 };
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)tick();});
 window.addEventListener('pageshow',tick);
 return {update,tick,select(taskId){
  if(!p.active&&!writing){p.taskId=taskId;p.mode='focus';message.textContent='';}
  else if(p.active?.taskId!==taskId)message.textContent='Finaliza la sesión actual para cambiar de tarea.';
  show();
 }};
}
