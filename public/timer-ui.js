import {offsetDay,progress,goalEdit,goalSnapshot,activeMinutes} from './goals.js';
import {today} from './model.js';
import {modes,defaults,start,elapsed,togglePause,record,duration,clock} from './pomodoro.js';

export function timerUI({$,state,save,sync,model,render,button,element,uuid,show,mutate,queueChanges}){
 const p=state.pomodoro??={mode:'focus',count:0,taskId:null,active:null};
 const settings=$('pomo-settings'),picker=$('pomo-task'),message=$('pomo-message');
 const mini=$('pomo-mini'),toggle=$('pomo-toggle'),stop=$('pomo-stop');
 let prefs=defaults,timeout,writing=false,dirty=false;
 const prefsFor=items=>({...defaults,...items.find(e=>e.kind==='settings'&&e.id==='pomodoro_settings')});
 const goalForm=$('goal-form'),edit=$('goal-edit'),target=$('goal-target'),unit=$('goal-mode');
 const goalStatus=$('goal-status');
 let editingDate=null,savingGoal=false;
 function closeGoal(){
  editingDate=null;
  goalForm.hidden=true;edit.setAttribute('aria-expanded','false');
 }
 let baseline,crediting=false;
 function paintGoal(current){
  const minutes=current.mode==='minutes';
  $('goal-value').textContent=minutes?duration(current.seconds)+' de '+current.target+' min':
   current.count+' de '+current.target+(current.target===1?' pomodoro':' pomodoros');
  $('goal-progress').value=Math.min(100,100*current.value/current.target);
  goalStatus.className=current.met?'met':'';
  goalStatus.textContent=current.met?
   (current.value>=current.target?'✓ Meta cumplida hoy':'✓ Racha asegurada · objetivo ampliado'):
   (minutes?'Faltan '+duration(current.target*60-current.seconds):
    current.target-current.count===1?'Falta 1 pomodoro':'Faltan '+(current.target-current.count)+' pomodoros');
 }
 function liveProgress(){
  if(!baseline||!p.active||baseline.mode!=='minutes'||p.active.type!=='focus')return;
  if(p.active.creditDate&&p.active.creditDate!==baseline.date)return;
  const ms=elapsed(p.active);
  if(ms>=p.active.plannedSeconds*1000||baseline.date!==today())return;
  const live=activeMinutes(baseline,p.active,ms);
  if(!$('pomodoro').hidden)paintGoal(live);
  if(!live.met||baseline.met||crediting||writing||savingGoal)return;
  crediting=true;
  const op={kind:'dailyGoal',id:'goal_'+live.date,opId:uuid(),action:'patch',
   patch:goalEdit(live,live.mode,live.target)};
  if(!baseline.configured)op.ifAbsent=true;
  const active=p.active;
  active.creditDate=live.date;
  queueChanges([op]).then(()=>{
   message.textContent='¡Meta de hoy cumplida!';
   render();sync();
  }).catch(()=>{delete active.creditDate;goalStatus.textContent='No se pudo guardar la meta.';})
   .finally(()=>{crediting=false;});
 }
 function displayGoals(items){
  const {current,streak,best,earned}=progress(items);
  if(editingDate&&editingDate!==current.date)closeGoal();
  const days=n=>n+(n===1?' día':' días');
  $('goal-streak').textContent=days(streak);
  $('goal-best').textContent=days(best);
  paintGoal(p.active&&(!p.active.creditDate||p.active.creditDate===current.date)?activeMinutes(current,p.active,elapsed(p.active)):current);
  const week=$('goal-week');
  week.replaceChildren();
  const label=new Intl.DateTimeFormat('es-MX',{weekday:'long',day:'numeric',month:'long',timeZone:'UTC'});
  for(let i=-6;i<=0;i++){
   const key=offsetDay(current.date,i),date=new Date(key+'T12:00:00Z');
   const hit=earned.has(key),cell=element('span','DLMMJVS'[date.getUTCDay()]);
   const description=label.format(date)+(hit?', meta cumplida':i===0?', en curso':', sin meta cumplida');
   cell.title=description;cell.setAttribute('aria-label',description);
   cell.append(element('b',hit?'✓':String(date.getUTCDate()),hit?'earned':''));
   week.append(cell);
  }
 }
 edit.onclick=()=>{
  if(!goalForm.hidden){closeGoal();return;}
  const {current}=progress(model());
  editingDate=current.date;
  target.value=current.target;unit.value=current.mode;
  $('goal-default').checked=false;
  goalForm.hidden=false;edit.setAttribute('aria-expanded','true');target.focus();
 };
 $('goal-cancel').onclick=closeGoal;
 goalForm.onsubmit=async e=>{
  e.preventDefault();
  if(savingGoal)return;
  const {current}=progress(model());
  if(current.date!==editingDate){closeGoal();displayGoals(model());return;}
  const mode=unit.value,value=Number(target.value);
  if(!Number.isInteger(value)||value<1||value>1440)return;
  const effective={...current};
  if(p.active&&mode==='minutes'&&(!p.active.creditDate||p.active.creditDate===current.date)){
   effective.seconds=activeMinutes({...current,mode},p.active,elapsed(p.active)).seconds;
  }
  const ops=[{kind:'dailyGoal',id:'goal_'+current.date,opId:uuid(),action:'patch',
   patch:goalEdit(effective,mode,value)}];
  if($('goal-default').checked)ops.push({kind:'settings',id:'pomodoro_settings',opId:uuid(),
   action:'patch',patch:{defaultGoalMode:mode,defaultGoalTarget:value}});
  const credited=p.active&&mode==='minutes'&&effective.seconds>=value*60&&current.seconds<value*60&&!current.met?p.active:null;
  if(credited)credited.creditDate=current.date;
  savingGoal=true;
  try{
   await queueChanges(ops);
   closeGoal();render();liveProgress();sync();
  }catch{if(credited)delete credited.creditDate;goalStatus.textContent='No se pudo guardar la meta. Inténtalo de nuevo.';}
  finally{savingGoal=false;}
 };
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
  baseline=progress(items).current;
  const active=p.active;
  paint();
  if($('pomodoro').hidden)return;
  displayGoals(items);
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
  let op,snapshot,justEarned=false;
  if(p.active&&elapsed(p.active,now)>=p.active.plannedSeconds*1000)action='finish';
  if(action==='finish'){
   const date=today();
   const alreadyMet=progress(model(),date).current.met;
   op=record(state,now,prefs.sessionsBeforeLongBreak);
   snapshot=goalSnapshot(model(),op,uuid);
   if(snapshot)state.ops.push(snapshot);
   justEarned=!alreadyMet&&progress(model(),date).current.met;
  }else if(p.active)p.active=togglePause(p.active,now);
  else p.active=start(p.mode,prefs[p.mode+'Minutes'],p.taskId,uuid(),now);
  message.textContent='';
  update(model());
  try{
   await save();
  }catch{
   if(op)state.ops=state.ops.filter(o=>o.opId!==op.opId&&o.opId!==snapshot?.opId);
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
   if(justEarned)message.textContent+=' · ¡Meta de hoy cumplida!';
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
  liveProgress();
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
