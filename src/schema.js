const id = v => typeof v === 'string' && /^[a-zA-Z0-9_-]{1,80}$/.test(v);
const bool = v => typeof v === 'boolean';
const text = max => v => typeof v === 'string' && v.length <= max;
const integer = (min,max) => v => Number.isSafeInteger(v) && v>=min && v<=max;
const optional = check => v => v===null || check(v);
const date = v => typeof v==='string' && /^\d{4}-\d{2}-\d{2}$/.test(v)
  && Number.isFinite(Date.parse(v)) && new Date(v).toISOString().slice(0,10)===v;
const instant = v => typeof v==='string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{3})?Z$/.test(v)
  && date(v.slice(0,10)) && Number.isFinite(Date.parse(v));
const mode = v => ['pomodoros','minutes'].includes(v);
const minutes = integer(1,1440);
const zone = v => {
  if(!text(80)(v))return false;
  try{new Intl.DateTimeFormat('es',{timeZone:v});return true;}catch{return false;}
};

const fields = {
 list:{title:text(200)},
 task:{title:text(500),notes:text(10000),done:bool,important:bool,listId:optional(id),
       due:optional(date),day:optional(date),scheduledDate:optional(date),created:text(40)},
 subtask:{taskId:id,title:text(500),done:bool,position:integer(0,1000000)},
 session:{taskId:optional(id),date,startedAt:instant,endedAt:instant,
          durationSeconds:integer(1,86400),plannedSeconds:integer(1,86400),
          type:v=>['focus','shortBreak','longBreak'].includes(v),
          status:v=>['completed','interrupted'].includes(v)},
 dailyGoal:{date,mode,target:integer(1,1440),achievedAt:optional(instant)},
 settings:{focusMinutes:minutes,shortBreakMinutes:minutes,longBreakMinutes:minutes,
           sessionsBeforeLongBreak:integer(1,100),defaultGoalMode:mode,
           defaultGoalTarget:integer(1,1440),soundEnabled:bool,autoStartBreak:bool,timeZone:zone}
};

export function validOp(o){
 if(!o || !id(o.opId)||!id(o.id)||typeof o.kind!=='string'||!Object.hasOwn(fields,o.kind))return false;
 if(o.kind==='settings' && o.id!=='pomodoro_settings')return false;
 if(o.kind==='dailyGoal' && (!o.id.startsWith('goal_')||!date(o.id.slice(5))))return false;
 if(o.action==='delete')return true;
 const p=o.patch, schema=fields[o.kind];
 if(o.action!=='patch'||!p||typeof p!=='object'||Array.isArray(p))return false;
 const keys=Object.keys(p);
 if(!keys.length||!keys.every(k=>Object.hasOwn(schema,k)&&schema[k](p[k])))return false;
 if(o.kind==='dailyGoal'){
  return o.id==='goal_'+p.date && mode(p.mode) && fields.dailyGoal.target(p.target);
 }
 if(o.kind==='session'){
  // Sessions are snapshots. Store only elapsed focus time, excluding pauses.
  return Object.keys(schema).every(k=>Object.hasOwn(p,k))
    && Date.parse(p.endedAt)-Date.parse(p.startedAt)>=p.durationSeconds*1000
    && p.durationSeconds<=p.plannedSeconds
    && (p.status!=='completed'||p.durationSeconds===p.plannedSeconds)
    && (p.type==='focus'||p.taskId===null);
 }
 return o.kind!=='subtask'||p.taskId!==o.id;
}
