import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
import {keyFromLink} from '../public/link.js';

test('link form prevents navigation, saves the key and starts sync without creating a task',async()=>{
 const source=await readFile(new URL('../public/app.js',import.meta.url),'utf8');
 const html=await readFile(new URL('../public/index.html',import.meta.url),'utf8');
 assert.doesNotMatch(html,/renew-session|method="dialog"/);
 assert.match(html,/<form id="link-form">.*id="link-save" type="submit".*?<\/form>/);
 const origin='https://todo.example.test',key='a'.repeat(64);
 const fields={'link-form':{},'link-value':{value:origin+'/#access='+key}};
 const calls=[],state={ops:[]};
 const context={ready:true,state,location:{origin},keyFromLink,$:id=>fields[id],
 save:async()=>calls.push('save'),sync:()=>calls.push('sync'),status:message=>calls.push(message)};
 vm.runInNewContext(source.slice(source.indexOf('async function linkDevice'),source.indexOf('async function linkFromAddress'))+
 source.slice(source.indexOf("$('link-form').onsubmit"),source.indexOf("$('config').addEventListener")),context);
 const submit=()=>fields['link-form'].onsubmit({preventDefault:()=>calls.push('prevent')});
 await submit();
 assert.deepEqual(calls,['prevent','save','sync']);
 assert.equal(state.linkKey,key);
 assert.equal(fields['link-value'].value,'');
 await submit();
 assert.deepEqual(calls.slice(3),['prevent','Enlace privado no válido']);
 assert.equal(state.ops.length,0);
});

test('only completed sync confirms linking, once, after the last page',async()=>{
 const source=await readFile(new URL('../public/app.js',import.meta.url),'utf8');
 const messages=[],fields={config:{open:true},'config-status':{classList:{add(){}},set textContent(value){messages.push(value)}}};
 let fail=true,pages=0;
 const context={pendingConfirmation:'link',ready:true,busy:false,delay:30000,timer:null,clearTimeout,
 state:{linkKey:'a'.repeat(64),ops:[],entities:[],cursor:0},navigator:{onLine:true},validKey:()=>true,
 $:id=>fields[id],saveChain:Promise.resolve(),save:async()=>{},schedule(){},status(){},render(){},
 nextDelay:()=>30000,mergeDelta:()=>[],fetchSync:async()=>{
 if(fail)throw Error('401');
 pages++;
 if(pages===2)assert.equal(messages.length,0);
 return {cursor:pages,entities:[],ack:[],more:pages===1};
 }};
 vm.runInNewContext(source.slice(source.indexOf('function confirmSync'),source.indexOf("$('new-task').onsubmit")),context);
 await context.sync();
 assert.equal(messages.length,0);
 fail=false;
 await context.sync();
 assert.equal(pages,2);
 assert.match(messages[0],/Dispositivo vinculado/);
 await context.sync();
 assert.equal(messages.length,1);
 context.pendingConfirmation='manual';
 await context.sync();
 assert.match(messages[1],/Tareas sincronizadas correctamente/);
});
