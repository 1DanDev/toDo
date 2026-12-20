import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFile} from 'node:fs/promises';

const source=await readFile(new URL('../public/sw.js',import.meta.url),'utf8');
const origin='https://todo.example.test';

function harness(cached){
 const listeners={},calls=[];
 const cache={match:async path=>cached.get(path),put:async (path,response)=>cached.set(path,response)};
 const context={URL,self:{location:{origin},addEventListener:(type,handler)=>{listeners[type]=handler},clients:{claim:async()=>{}}},caches:{open:async()=>cache,keys:async()=>[],delete:async()=>cached.clear()},fetch:async request=>{calls.push(request);throw Error('network unavailable');}};
 vm.runInNewContext(source,context);
 function request(path,mode='navigate',method='GET'){
  let result;
  listeners.fetch({request:{url:origin+path,mode,method},respondWith:p=>{result=p}});
  return result;
 }
 return {request,calls};
}
test('cached app opens without any network request',async()=>{
 const expected=new Response('app shell');
 const h=harness(new Map([['/',expected]]));
 assert.equal(await h.request('/'),expected);
 assert.equal(await h.request('/?start=1'),expected);
 assert.equal(await h.request('/index.html'),expected);
 assert.deepEqual(h.calls,[]);
});
test('cached app assets do not wait for the network',async()=>{
 const expected=new Response('app script');
 const h=harness(new Map([['/app.js',expected]]));
 assert.equal(await h.request('/app.js?v=031','same-origin'),expected);
 assert.deepEqual(h.calls,[]);
});
test('API requests are never handled or cached by the service worker',()=>{
 const h=harness(new Map());
 assert.equal(h.request('/api/sync','cors','POST'),undefined);
 assert.equal(h.request('/api/sync','same-origin','GET'),undefined);
});
test('a missing cached page falls back to the network',async()=>{
 const h=harness(new Map());
 await assert.rejects(h.request('/'),/network unavailable/);
 assert.equal(h.calls.length,1);
});
