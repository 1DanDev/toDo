import {today} from './model.js';

export const modes={focus:'Concentración',shortBreak:'Descanso corto',longBreak:'Descanso largo'};
export const defaults={focusMinutes:25,shortBreakMinutes:5,longBreakMinutes:15,sessionsBeforeLongBreak:4};

export function start(type,minutes,taskId,id,now=Date.now()){
 return {type,id,taskId:type==='focus'?taskId||null:null,plannedSeconds:minutes*60,
  started:now,runningSince:now,elapsed:0};
}
export function elapsed(active,now=Date.now()){
 const delta=active.runningSince===null?0:Math.max(0,now-active.runningSince);
 return Math.min(active.plannedSeconds*1000,active.elapsed+delta);
}
export function togglePause(active,now=Date.now()){
 return active.runningSince===null?{...active,runningSince:now}:
  {...active,elapsed:elapsed(active,now),runningSince:null};
}
export function finish(active,now=Date.now()){
 const durationSeconds=Math.floor(elapsed(active,now)/1000);
 if(!durationSeconds)return null;
 const {type,taskId,plannedSeconds,id}=active;
 const completed=durationSeconds===plannedSeconds;
 const end=completed&&active.runningSince!==null?
  active.runningSince+plannedSeconds*1000-active.elapsed:now;
 const ended=new Date(Math.max(end,active.started+durationSeconds*1000));
 return {kind:'session',id,opId:'finish_'+id,action:'patch',patch:{
  type,taskId,plannedSeconds,durationSeconds,status:completed?'completed':'interrupted',
  startedAt:new Date(active.started).toISOString(),endedAt:ended.toISOString(),date:active.creditDate||today(ended)
 }};
}
export function record(state,now=Date.now(),interval=4){
 const p=state.pomodoro;
 if(!p?.active)return;
 const op=finish(p.active,now);
 p.active=null;
 if(!op)return;
 if(state.ops.some(o=>o.id===op.id)||state.entities.some(e=>e.id===op.id))return;
 state.ops.push(op);
 if(op.patch.status==='completed'){
  if(op.patch.type==='focus'){
   p.count=(p.count||0)+1;
   p.mode=p.count%interval===0?'longBreak':'shortBreak';
  }else p.mode='focus';
 }
 return op;
}
export function totals(items){
 const sums=new Map();
 for(const s of items){
  if(s.kind!=='session'||s.deleted||s.type!=='focus'||!s.taskId)continue;
  sums.set(s.taskId,(sums.get(s.taskId)||0)+s.durationSeconds);
 }
 return sums;
}
export function duration(seconds=0){
 const h=Math.floor(seconds/3600),m=Math.floor(seconds/60)%60,s=seconds%60;
 return [h&&h+' h',m&&m+' min',s&&s+' s'].filter(Boolean).join(' ')||'0 min';
}
export function clock(seconds){
 return String(Math.floor(seconds/60)).padStart(2,'0')+':'+String(seconds%60).padStart(2,'0');
}
