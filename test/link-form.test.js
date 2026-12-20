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
