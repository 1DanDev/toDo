export function apply(entities,ops){
 const map=new Map(entities.map(e=>[e.id,{...e}]));
 for(const o of ops){
  const existing=map.get(o.id);
  const prev=existing||{id:o.id,kind:o.kind,deleted:false};
  if(prev.deleted||prev.kind!==o.kind)continue;
  if(o.action==='delete'){map.set(o.id,{...prev,deleted:true});continue;}
  if(existing&&(o.kind==='session'||(o.kind==='dailyGoal'&&o.ifAbsent===true)))continue;
  const patch={...o.patch};
  if(o.kind==='dailyGoal'&&patch.achievedAt===null)delete patch.achievedAt;
  map.set(o.id,{...prev,...patch});
 }
 return [...map.values()];
}
export function today(d=new Date()){
 return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
}

export function automaticDay(task){
 return task.scheduledDate || task.due || null;
}

export function visible(t,view,day=today()){
 if(t.deleted||t.kind!=='task')return false;
 switch(view){
  case 'day':return t.day===day || automaticDay(t)===day;
  case 'important':return !!t.important;
  case 'planned':return !!automaticDay(t);
  case 'all':return true;
  default:return t.listId===view;
 }
}

// Schedule by local calendar boundaries, including days shorter or longer than 24h.
export function watchDay(onChange,clock=()=>new Date(),schedule=setTimeout,cancel=clearTimeout){
 let previous=today(clock()),timer;
 function check(){
  cancel(timer);
  const now=clock(),current=today(now);
  const midnight=new Date(now.getFullYear(),now.getMonth(),now.getDate()+1);
  timer=schedule(check,midnight-now);
  if(previous!==current){
   previous=current;
   onChange();
  }
 }
 check();
 return check;
}

export function mergeDelta(entities,delta){const map=new Map(entities.map(e=>[e.id,e]));for(const e of delta)map.set(e.id,e);return [...map.values()];}
export function nextDelay(idle,changed){return changed?30000:Math.min(300000,Math.max(30000,idle*2));}
