import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {defaults,groupSteps,taskOperations,installEditor} from '../public/task-editor.js';
import {apply,today} from '../public/model.js';
import {validOp} from '../src/schema.js';

const uuid=()=>crypto.randomUUID();
test('quick entry inherits the current list or smart view',()=>{
 assert.equal(defaults('day').day,today());
 assert.equal(defaults('planned').scheduledDate,today());
 assert.equal(defaults('important').important,true);
 assert.equal(defaults('work').listId,'work');
 assert.deepEqual(taskOperations({title:' '},[],uuid),[]);
});

test('offline draft and steps survive a round trip in one snapshot, with progress and deletion',async()=>{
 const source=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
 const fields={...defaults('work'),title:' Tesis ',notes:'Revisar',important:true,
  scheduledDate:'2026-12-25',due:'2026-12-28'};
 const ops=taskOperations(fields,[{title:' Leer ',done:true},{title:' '},{title:'Editar',done:false}],uuid);
 assert.equal(ops.length,3);
 assert.ok(ops.every(validOp));
 const writes=[],state={entities:[],ops:[]};
 const context={state,save:async()=>writes.push(structuredClone(state)),Set};
 vm.runInNewContext(source.slice(source.indexOf('function queueChanges'),source.indexOf('async function createTask')),context);
 await context.queueChanges(ops);
 assert.equal(writes.length,1);
 const [task,...steps]=apply([],writes[0].ops);
 assert.equal(task.notes,'Revisar');
 assert.equal(task.listId,'work');
 assert.equal(task.title,'Tesis');
 assert.deepEqual(groupSteps(steps.reverse()).get(task.id).map(s=>s.title),['Leer','Editar']);
 assert.equal(steps.filter(s=>s.done).length,1);
 assert.equal(groupSteps(apply(steps,[{kind:'subtask',id:steps[0].id,action:'delete'}])).get(task.id).length,1);
 context.save=async()=>{throw Error('storage full')};
 await assert.rejects(context.queueChanges(taskOperations(fields,[],uuid)));
 assert.equal(state.ops.length,3);
});

test('cancel leaves quick title untouched and submits nothing, then create saves once',async t=>{
 const html=readFileSync(new URL('../public/index.html',import.meta.url),'utf8');
 const element=()=>({value:'',checked:false,children:[],append(...nodes){this.children.push(...nodes)},
  replaceChildren(...nodes){this.children=nodes},setAttribute(){},focus(){},reset(){},setCustomValidity(){},
  showModal(){this.open=true},close(){this.open=false}});
 const controls=new Map([...html.matchAll(/ id="([^"]+)"/g)].map(m=>[m[1],element()]));
 const $=id=>controls.get(id);
 const previous=globalThis.Option;
 globalThis.Option=class {};
 t.after(()=>{if(previous)globalThis.Option=previous;else delete globalThis.Option;});
 const saved=[];
 const open=installEditor({$,uuid,element,button:element,lists:()=>[],create:async ops=>saved.push(ops)});
 $('task-title').value='Leer';
 open('day');
 assert.equal($('draft-title').value,'Leer');
 $('draft-add').onclick();
 $('draft-cancel').onclick();
 assert.equal(saved.length,0);
 assert.equal($('task-title').value,'Leer');
 open('day');
 assert.equal($('draft-steps').children.length,0);
 $('draft-scheduled').value='2030-04-01';
 $('draft-scheduled').onchange({target:$('draft-scheduled')});
 assert.equal($('draft-day').checked,false);
 $('draft-add').onclick();
 $('draft-steps').children[0].children[1].value='Capítulo 1';
 const submit=()=>$('create-form').onsubmit({preventDefault(){}});
 await Promise.all([submit(),submit()]);
 assert.equal(saved.length,1);
 assert.equal(saved[0].length,2);
 assert.ok(saved[0].every(validOp));
 assert.equal($('editor').open,false);
});
