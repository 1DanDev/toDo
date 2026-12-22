import test from 'node:test';
import assert from 'node:assert/strict';
import {progress,goalEdit,goalSnapshot,offsetDay} from '../public/goals.js';
import {validOp} from '../src/schema.js';
import {apply} from '../public/model.js';

const date='2027-01-01';
const goal=(day,mode='pomodoros',target=1)=>({kind:'dailyGoal',date:day,id:'goal_'+day,mode,target});
const work=(day,id=day,seconds=1500)=>({id,kind:'session',type:'focus',date:day,durationSeconds:seconds,
 status:seconds===1500?'completed':'interrupted'});
const hit=day=>[goal(day),work(day)];

test('counts partial minutes to the second, ignores pauses, breaks, duplicates and deletions',()=>{
 const data=[goal(date,'minutes',30),work(date),work(date),work(date,'partial',299),
  {...work(date,'break'),type:'longBreak'},{...work(date,'gone'),deleted:true}];
 assert.equal(progress(data,date).streak,0);
 data.push(work(date,'last',1));
 const p=progress(data,date);
 assert.equal(p.current.seconds,1800);
 assert.equal(p.current.count,1);
 assert.equal(p.streak,1);
 data[0]=goal(date,'pomodoros',2);
 assert.equal(progress(data,date).streak,0);
});
test('yesterday survives until midnight, a late offline session repairs a gap and best streak',()=>{
 const data=[...hit('2026-12-29'),...hit('2026-12-30'),goal('2026-12-31'),...hit(date)];
 assert.equal(progress(data,date).streak,1);
 assert.equal(progress(data,date).best,2);
 data.push(work('2026-12-31'));
 assert.equal(progress(data,date).streak,4);
 assert.equal(progress(data,'2027-01-02').streak,4);
 assert.equal(progress(data,'2027-01-03').streak,0);
 assert.equal(progress(data,'2027-01-03').best,4);
 assert.equal(offsetDay('2028-03-01',-1),'2028-02-29');
});
test('changing a target never revokes an earned day and lowering it can award immediately',()=>{
 const current=progress(hit(date),date).current;
 const raised=goalEdit(current,'minutes',90);
 assert.ok(raised.achievedAt);
 assert.equal(progress([{...goal(date),...raised},work(date)],date).streak,1);
 assert.ok(goalEdit(progress([work(date)],date).current,'minutes',25).achievedAt);
});
test('default is captured once and offline snapshot respects explicit selection',()=>{
 const prefs={kind:'settings',defaultGoalMode:'minutes',defaultGoalTarget:15};
 const op=goalSnapshot([prefs],{patch:work(date)},()=> 'op');
 assert.ok(validOp(op));
 assert.equal(op.patch.target,15);
 const data=apply([prefs,work(date)],[op]);
 prefs.defaultGoalTarget=90;
 assert.equal(progress(data,'2027-01-02').streak,1);
 assert.equal(goalSnapshot(data,{patch:work(date)},()=> 'again'),null);
 assert.equal(apply([goal(date)],[op])[0].mode,'pomodoros');
 assert.equal(progress([],date).current.target,4);
});

test('a running minute goal reaches its threshold before the end of the timer',async()=>{
 const {activeMinutes}=await import('../public/goals.js');
 const current=progress([goal(date,'minutes',10),work(date,'partial',300)],date).current;
 const focus={type:'focus'};
 assert.equal(activeMinutes(current,focus,299999).met,false);
 assert.equal(activeMinutes(current,focus,300000).met,true);
 assert.equal(activeMinutes(current,{type:'shortBreak'},300000).met,false);
 assert.equal(current.seconds,300);
});

test('a live award before midnight prevents crediting the same session twice',async()=>{
 const {start,finish}=await import('../public/pomodoro.js');
 const now=new Date(2026,11,31,23,50).getTime();
 const active=start('focus',25,null,'a',now);
 active.creditDate='2026-12-31';
 const op=finish(structuredClone(active),now+1500000);
 assert.equal(op.patch.date,'2026-12-31');
 assert.ok(validOp(op));
});
