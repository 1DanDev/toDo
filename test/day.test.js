import test from 'node:test';
import assert from 'node:assert/strict';
import {today,visible,watchDay,apply} from '../public/model.js';

const task={kind:'task',id:'one',scheduledDate:'2026-12-23',due:'2026-12-28'};
test('planned date takes priority, manual selection remains independent',()=>{
 assert.ok(visible(task,'planned'));
 assert.ok(visible({...task,due:null},'planned'));
 assert.ok(!visible(task,'day','2026-12-22'));
 assert.ok(visible(task,'day','2026-12-23'));
 assert.ok(!visible(task,'day','2026-12-28'));
 assert.ok(visible({...task,day:'2026-12-22'},'day','2026-12-22'));
 assert.ok(!visible({...task,deleted:true},'day','2026-12-23'));
 assert.ok(!visible({...task,kind:'session'},'day','2026-12-23'));
});
test('legacy deadline and clearing an offline schedule both fall back to due date',()=>{
 const {scheduledDate,...legacy}=task;
 assert.ok(visible(legacy,'day',task.due));
 const [updated]=apply([task],[{kind:'task',id:task.id,action:'patch',patch:{scheduledDate:null}}]);
 assert.ok(visible(updated,'day',task.due));
 assert.ok(!visible(updated,'day',scheduledDate));
});
test('local midnight refreshes once offline and resuming after sleep catches up',()=>{
 let now=new Date(2026,11,22,23,59,59,900),pending,delay;
 const days=[];
 const resume=watchDay(()=>days.push([today(now),visible(task,'day',today(now))]),
  ()=>now,(fn,ms)=>{pending=fn;delay=ms;return 1;},()=>{pending=null;});
 assert.equal(delay,100);
 now=new Date(2026,11,23);
 pending();
 resume();
 assert.deepEqual(days,[['2026-12-23',true]]);
 now=new Date(2027,0,1,9);
 resume();
 assert.deepEqual(days.at(-1),['2027-01-01',false]);
 assert.equal(delay,15*3600000);
});
