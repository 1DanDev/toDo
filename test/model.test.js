import test from 'node:test';import assert from 'node:assert/strict';import {apply,visible,mergeDelta,nextDelay} from '../public/model.js';import {validOp} from '../src/worker.js';
test('pending operations overlay remote snapshot without replacing unrelated fields',()=>{const r=apply([{id:'a',kind:'task',title:'A',notes:'remote'}],[{id:'a',kind:'task',action:'patch',patch:{done:true}}]);assert.deepEqual(r,[{id:'a',kind:'task',title:'A',notes:'remote',done:true}]);});
test('deleted entity cannot be resurrected',()=>{assert.equal(apply([{id:'a',kind:'task',deleted:true}],[{id:'a',kind:'task',action:'patch',patch:{title:'B'}}])[0].deleted,true);});
test('smart views use local day and importance',()=>{const t={kind:'task',day:'2026-12-08',important:true,due:null};assert.equal(visible(t,'day','2026-12-08'),true);assert.equal(visible(t,'day','2026-12-09'),false);assert.equal(visible(t,'important'),true);assert.equal(visible(t,'planned'),false);});
test('server rejects invalid operation fields',()=>{const o={opId:'b',id:'a',kind:'task',action:'patch',patch:{done:true}};assert.equal(validOp(o),true);assert.equal(validOp({...o,patch:{id:'bad'}}),false);assert.equal(validOp({...o,patch:{done:'yes'}}),false);});

test('incremental sync preserves unchanged records and replaces changed records',()=>{assert.deepEqual(mergeDelta([{id:'a',title:'A'},{id:'b',title:'B',due:'2026-12-08'}],[{id:'b',title:'B'}]),[{id:'a',title:'A'},{id:'b',title:'B'}]);});
test('incremental sync retains deletion markers',()=>{assert.deepEqual(mergeDelta([{id:'a',title:'A'}],[{id:'a',deleted:true}]),[{id:'a',deleted:true}]);});
test('idle polling backs off up to five minutes and resets after changes',()=>{assert.equal(nextDelay(30000,false),60000);assert.equal(nextDelay(240000,false),300000);assert.equal(nextDelay(300000,true),30000);});


test('requests without verified Access assertion cannot reach D1',async()=>{
 const {default:worker}=await import('../src/worker.js');
 let calls=0;const env={ACCESS_ISSUER:'https://example.test',ACCESS_AUD:'test-aud',DB:{async batch(){calls++;}}};
 const req=headers=>new Request('https://example.test/api/sync',{method:'POST',headers:{'Content-Type':'application/json',...headers},body:JSON.stringify({ops:[],cursor:0})});
 assert.equal((await worker.fetch(req({}),env)).status,401);
 assert.equal((await worker.fetch(req({'Authorization':'Bearer old-key'}),env)).status,401);
 assert.equal((await worker.fetch(req({}),{})).status,503);
 assert.equal(calls,0);
});
