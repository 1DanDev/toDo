import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import worker,{validOp} from '../src/worker.js';
import {apply,mergeDelta} from '../public/model.js';

const sql=name=>readFileSync(new URL('../migrations/'+name+'.sql',import.meta.url),'utf8');
const patch=(kind,id,data,opId=id)=>({kind,id,opId,action:'patch',patch:data});
const date='2026-12-22';
const session={taskId:'t',date,startedAt:date+'T18:00:00Z',endedAt:date+'T18:25:00Z',
 durationSeconds:1500,plannedSeconds:1500,type:'focus',status:'completed'};
const goal={date,mode:'pomodoros',target:4,achievedAt:session.endedAt};
function setup(t){
 const db=new DatabaseSync(':memory:');
 t.after(()=>db.close());
 db.exec(sql('0001_initial')+sql('0002_incremental'));
 db.exec(`INSERT INTO entities VALUES ('t','task','{"title":"Tesis"}',0,7),
 ('l','list','{"title":"MMI"}',0,9),('gone','task','{}',1,13);
 INSERT INTO applied VALUES ('old');`);
 db.exec(sql('0003_productivity'));
 const key='b'.repeat(64);
 const env={TODO_LINK_KEY:key,DB:{
  prepare:q=>({bind:(...args)=>()=>db.prepare(q.replace(/\?\d+/g,'?')).all(...args)}),
  batch:statements=>statements.map(run=>({results:run()}))
 }};
 async function sync(ops=[],cursor=0){
  const req=new Request('https://example.test/api/sync',{method:'POST',headers:{
   Authorization:'Bearer '+key,'Content-Type':'application/json'},body:JSON.stringify({ops,cursor})});
  const response=await worker.fetch(req,env);
  assert.equal(response.status,200);
  return response.json();
 }
 return {db,sync};
}

test('migration retains sparse revisions, deleted records, unique index and replay protection',async t=>{
 const {db,sync}=setup(t);
 const page=await sync([patch('task','t',{title:'old'},'old')]);
 assert.equal(page.cursor,13);
 assert.equal(page.entities[0].title,'Tesis');
 assert.equal(page.entities[1].title,'MMI');
 assert.equal(page.entities[2].deleted,true);
 assert.throws(()=>db.exec("INSERT INTO entities VALUES ('bad','task','{}',0,7)"),/UNIQUE/);
 assert.throws(()=>db.exec("INSERT INTO entities VALUES ('bad','unknown','{}',0,14)"),/CHECK/);
 assert.equal((await sync([patch('task','t',{done:true})],13)).cursor,14);
});

test('two clients converge on all new kinds, including retry of an offline session',async t=>{
 const {sync}=setup(t);
 const before=await sync();
 const ops=[patch('task','t',{scheduledDate:date}),patch('subtask','s',{taskId:'t',title:'Leer',done:false,position:0}),
 patch('session','p',session),patch('dailyGoal','goal_'+date,goal),
 patch('settings','pomodoro_settings',{focusMinutes:25,timeZone:'America/Mexico_City'})];
 const first=await sync(ops,before.cursor);
 assert.deepEqual(first.ack,ops.map(o=>o.opId));
 assert.deepEqual(mergeDelta(before.entities,first.entities),apply(before.entities,ops));
 assert.deepEqual((await sync(ops,first.cursor)).entities,[]);
 const edits=[patch('session','p',{...session,taskId:null},'retry'),
 patch('dailyGoal','goal_'+date,{...goal,target:5,achievedAt:null},'edit'),
 patch('subtask','s',{done:true},'complete')];
 const after=await sync(edits,first.cursor);
 const all=mergeDelta(first.entities,after.entities);
 assert.deepEqual(all,apply(first.entities,edits));
 assert.equal(all.find(e=>e.kind==='dailyGoal').achievedAt,goal.achievedAt);
 assert.equal(all.filter(e=>e.kind==='session').length,1);
 assert.equal(all.find(e=>e.kind==='session').taskId,'t');
});

test('validator rejects malformed productivity data',()=>{
 for(const op of [patch('task','t',{scheduledDate:'2026-02-30'}),patch('subtask','s',{taskId:'s'}),
 patch('dailyGoal','goal_'+date,{...goal,target:0}),patch('settings','pomodoro_settings',{timeZone:'unknown'}),
 patch('session','p',{...session,durationSeconds:2000}),patch('session','p',{...session,endedAt:session.startedAt}),
 patch('session','p',{...session,type:'shortBreak'}),patch('session','p',{durationSeconds:1})])
 assert.equal(validOp(op),false);
 assert.ok(validOp(patch('session','p',{...session,durationSeconds:45,status:'interrupted'})));
 assert.ok(validOp(patch('task','t',{scheduledDate:null})));
});

test('a late fallback cannot overwrite a daily goal explicitly chosen elsewhere',async t=>{
 const {sync}=setup(t);
 const id='goal_'+date;
 const fallback={...patch('dailyGoal',id,{date,mode:'pomodoros',target:4},'fallback'),ifAbsent:true};
 await sync([fallback]);
 await sync([patch('dailyGoal',id,{date,mode:'minutes',target:25},'choice')]);
 const page=await sync([{...fallback,opId:'late'}]);
 const selected=page.entities.find(e=>e.id===id);
 assert.equal(selected.mode,'minutes');
 assert.equal(selected.target,25);
});
