import {today} from './model.js';

export function offsetDay(date,offset){
 const d=new Date(date+'T12:00:00Z');
 d.setUTCDate(d.getUTCDate()+offset);
 return d.toISOString().slice(0,10);
}

export function progress(items,date=today()){
 const days=new Map(),seen=new Set();
 const settings=items.find(x=>x.kind==='settings'&&!x.deleted);
 function day(key){
  if(!days.has(key)){
   // Older releases only recorded sessions. Their original baseline was four.
   days.set(key,{date:key,mode:key===date?settings?.defaultGoalMode||'pomodoros':'pomodoros',
    target:key===date?settings?.defaultGoalTarget||4:4,seconds:0,count:0});
  }
  return days.get(key);
 }
 const current=day(date);
 for(const e of items){
  if(e.deleted||!e.date||e.date>date)continue;
  if(e.kind==='dailyGoal'){
   Object.assign(day(e.date),{mode:e.mode,target:e.target,achievedAt:e.achievedAt,configured:true});
  }else if(e.kind==='session'&&e.type==='focus'&&!seen.has(e.id)){
   seen.add(e.id);
   const d=day(e.date);
   d.seconds+=e.durationSeconds;
   if(e.status==='completed')d.count++;
  }
 }
 const earned=new Set();
 for(const d of days.values()){
  d.value=d.mode==='minutes'?d.seconds/60:d.count;
  d.met=!!d.achievedAt||d.value>=d.target;
  if(d.met)earned.add(d.date);
 }
 let streak=0,best=0,run=0,last;
 for(const key of [...earned].sort()){
  run=last&&offsetDay(last,1)===key?run+1:1;
  best=Math.max(best,run);
  last=key;
 }
 if(last===date||last===offsetDay(date,-1))streak=run;
 return {current,streak,best,earned};
}

export function goalEdit(current,mode,target,now=new Date()){
 const reached=mode==='minutes'?current.seconds>=target*60:current.count>=target;
 const patch={date:current.date,mode,target};
 if(current.met||reached)patch.achievedAt=current.achievedAt||now.toISOString();
 return patch;
}

// A default captured offline must never replace an explicit goal from another device.
export function goalSnapshot(items,session,uuid){
 if(session?.patch.type!=='focus')return null;
 const date=session.patch.date;
 const {current}=progress(items,date);
 if(current.configured)return null;
 return {id:'goal_'+date,kind:'dailyGoal',action:'patch',opId:uuid(),ifAbsent:true,
  patch:{date,mode:current.mode,target:current.target}};
}

// The active session is local. Credit only elapsed focus, never paused or break time.
export function activeMinutes(current,active,elapsedMs){
 if(current.mode!=='minutes'||active?.type!=='focus')return current;
 const seconds=current.seconds+Math.floor(elapsedMs/1000);
 return {...current,seconds,value:seconds/60,met:current.met||seconds>=current.target*60};
}
