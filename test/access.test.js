import test from 'node:test';
import assert from 'node:assert/strict';
import {authorized} from '../src/access.js';
import {keyFromLink,validKey} from '../public/link.js';
import worker from '../src/worker.js';

const key='a'.repeat(64), origin='https://todo.example.test';
const request=(headers={})=>new Request(origin+'/api/sync',{method:'POST',headers:{'Content-Type':'application/json',...headers},body:JSON.stringify({ops:[],cursor:0})});

test('private link accepts only an exact same-origin URL with a 256-bit key in its fragment',()=>{
 assert.equal(keyFromLink(origin+'/#access='+key,origin),key);
 assert.equal(keyFromLink(origin+'/?access='+key,origin),null);
 assert.equal(keyFromLink('https://other.test/#access='+key,origin),null);
 assert.equal(keyFromLink(origin+'/api/sync#access='+key,origin),null);
 assert.equal(keyFromLink(origin+'/#access=password',origin),null);
 assert.equal(validKey('weak'),false);
});
test('configured key is required and the authorization header must match it exactly',()=>{
 const env={TODO_LINK_KEY:key};
 assert.equal(authorized(request({Authorization:'Bearer '+key}),env),true);
 assert.equal(authorized(request(),env),false);
 assert.equal(authorized(request({Authorization:'Bearer '+'b'.repeat(64)}),env),false);
 assert.equal(authorized(request({Authorization:'Bearer '+key}),{}),false);
 assert.equal(authorized(request({Authorization:'Bearer weak'}),{TODO_LINK_KEY:'weak'}),false);
});
test('missing or invalid private link cannot reach D1',async()=>{
 let calls=0;
 const DB={async batch(){calls++;},prepare(){calls++;throw Error('unauthorized');}};
 const env={TODO_LINK_KEY:key,DB};
 assert.equal((await worker.fetch(request(),env)).status,401);
 assert.equal((await worker.fetch(request({Authorization:'Bearer '+'b'.repeat(64)}),env)).status,401);
 assert.equal((await worker.fetch(request({Authorization:'Bearer '+key}),{DB})).status,503);
 assert.equal((await worker.fetch(request({Authorization:'Bearer weak'}),{DB,TODO_LINK_KEY:'weak'})).status,503);
 assert.equal(calls,0);
});
test('a linked device can sync; cross-origin requests cannot',async()=>{
 let calls=0;
 const env={TODO_LINK_KEY:key,DB:{prepare(){return {bind(){return {}}}},async batch(){calls++;return [{results:[]}];}}};
 const headers={Authorization:'Bearer '+key};
 assert.equal((await worker.fetch(request({...headers,Origin:'https://other.test'}),env)).status,403);
 assert.equal(calls,0);
 const response=await worker.fetch(request(headers),env);
 assert.equal(response.status,200);
 assert.equal(response.headers.get('Cache-Control'),'no-store');
 assert.deepEqual(await response.json(),{ack:[],cursor:0,more:false,entities:[]});
 assert.equal(calls,1);
});
