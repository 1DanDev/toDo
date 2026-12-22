import test from 'node:test';
import assert from 'node:assert/strict';
import {start,elapsed,togglePause,finish,record,totals,duration,clock} from '../public/pomodoro.js';
import {validOp} from '../src/schema.js';
import {apply} from '../public/model.js';
import {timerUI} from '../public/timer-ui.js';
import {readFileSync} from 'node:fs';

const now=new Date(2026,11,22,12).getTime();
const fresh=()=>start('focus',25,'thesis','session1',now);
test('pause survives a reload, excludes paused time, and restores exact finish',()=>{
 const paused=structuredClone(togglePause(fresh(),now+300250));
 assert.equal(elapsed(paused,now+900000),300250);
 const resumed=togglePause(paused,now+900250);
 const op=finish(resumed,now+6000000);
 assert.ok(validOp(op));
 assert.equal(op.patch.durationSeconds,1500);
 assert.equal(Date.parse(op.patch.endedAt),now+2100000);
 assert.equal(clock(1500),'25:00');
});
test('reopening after midnight credits actual end day and queues a stable ID just once',()=>{
 const state={pomodoro:{active:fresh()},ops:[],entities:[]};
 const op=record(state,now+86400000);
 assert.equal(op.patch.date,'2026-12-22');
 assert.equal(state.pomodoro.mode,'shortBreak');
 record(state,now+86400000);
 state.pomodoro.active=fresh();
 record(state,now+86400000);
 assert.equal(state.ops.length,1);
 assert.equal(state.pomodoro.count,1);
 assert.equal(finish(fresh(),now+1500000).opId,op.opId);
});
test('partial focus adds seconds but no cycle, breaks and unassigned sessions add no task time',()=>{
 const state={pomodoro:{active:fresh(),count:3},ops:[],entities:[]};
 const partial=record(state,now+720900);
 assert.ok(validOp(partial));
 assert.equal(partial.patch.status,'interrupted');
 assert.equal(state.pomodoro.count,3);
 state.pomodoro.active=start('focus',25,'thesis','second',now);
 record(state,now+1500000);
 assert.equal(state.pomodoro.mode,'longBreak');
 state.pomodoro.active=start('longBreak',15,'thesis','third',now);
 const rest=record(state,now+900000);
 assert.equal(rest.patch.taskId,null);
 assert.ok(validOp(rest));
 assert.equal(state.pomodoro.mode,'focus');
 state.pomodoro.active=start('focus',25,null,'fourth',now);
 record(state,now+1500000);
 const times=totals(apply([],state.ops));
 assert.equal(times.size,1);
 assert.equal(duration(times.get('thesis')),'37 min');
 assert.equal(finish(fresh(),now+50),null);
});
test('timer controls work offline with a simulated document, without per-second writes',async t=>{
 const html=readFileSync(new URL('../public/index.html',import.meta.url),'utf8');
 const element=()=>({focus(){},children:[],dataset:{},style:{setProperty(){}},setAttribute(){},
  append(...nodes){this.children.push(...nodes)},replaceChildren(...nodes){this.children=nodes},
  elements:{namedItem:()=>({})}});
 const fields=new Map([...html.matchAll(/ id="([^"]+)"/g)].map(m=>[m[1],element()]));
 const $=id=>fields.get(id);
 const state={entities:[{kind:'task',id:'t',title:'Tesis'}],ops:[]};
 const model=()=>apply(state.entities,state.ops);
 let time=now,writes=0,syncs=0;
 t.mock.method(Date,'now',()=>time);
 for(const name of ['document','window','Option']){
  const old=globalThis[name];
  globalThis[name]=name==='Option'?class {}:{addEventListener(){}};
  t.after(()=>{if(old===undefined)delete globalThis[name];else globalThis[name]=old;});
 }
 const ui=timerUI({$,state,element,button:element,model,render:()=>ui.update(model()),
  save:async()=>{writes++},sync:()=>syncs++,show:()=>ui.update(model()),uuid:()=>crypto.randomUUID(),queueChanges:async ops=>state.ops.push(...ops)});
 ui.select('t');
 await $('pomo-toggle').onclick();
 time+=21000;
 ui.tick();
 assert.equal($('pomo-clock').textContent,'24:39');
 assert.equal(writes,1);
 assert.equal(syncs,0);
 await $('pomo-toggle').onclick();
 time+=3000;
 await $('pomo-stop').onclick();
 assert.equal(state.ops[0].patch.taskId,'t');
 assert.equal(state.ops[0].patch.durationSeconds,21);
 assert.equal(syncs,1);
 assert.match($('pomo-message').textContent,/Tiempo guardado/);
 $('goal-form').hidden=true;
 $('goal-edit').onclick();
 $('goal-target').value=1;
 $('goal-mode').value='minutes';
 $('goal-default').checked=true;
 await $('goal-form').onsubmit({preventDefault(){}});
 assert.equal($('goal-form').hidden,true);
 assert.equal($('goal-week').children.length,7);
 assert.equal(model().find(e=>e.kind==='settings').defaultGoalTarget,1);
 await $('pomo-toggle').onclick();
 time+=39000;
 ui.tick();
 await new Promise(resolve=>setImmediate(resolve));
 assert.equal($('goal-streak').textContent,'1 día');
 assert.equal($('goal-progress').value,100);
 await $('pomo-stop').onclick();
 assert.equal($('goal-streak').textContent,'1 día');
 assert.ok(state.ops.every(validOp));
});
