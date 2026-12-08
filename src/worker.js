const json = (data,status=200) => Response.json(data,{status,headers:{'Cache-Control':'no-store'}});
const validId = s => typeof s==='string' && /^[a-zA-Z0-9_-]{1,80}$/.test(s);
export function validOp(o){
 if(!o || !validId(o.opId)||!validId(o.id)||!['task','list'].includes(o.kind)||!['patch','delete'].includes(o.action)) return false;
 if(o.action==='delete') return true;
 const p=o.patch; if(!p||typeof p!=='object'||Array.isArray(p))return false;
 const checks=o.kind==='list'?{title:v=>typeof v==='string'&&v.length<=200}:{title:v=>typeof v==='string'&&v.length<=500,notes:v=>typeof v==='string'&&v.length<=10000,done:v=>typeof v==='boolean',important:v=>typeof v==='boolean',listId:v=>v===null||validId(v),due:v=>v===null||typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v),day:v=>v===null||typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v),created:v=>typeof v==='string'&&v.length<=40};
 return Object.keys(p).every(k=>Object.hasOwn(checks,k)&&checks[k](p[k]));
}
async function authorized(req,env){
 if(typeof env.SYNC_TOKEN!=='string'||!env.SYNC_TOKEN.trim())return false;
 const given=req.headers.get('Authorization')||'';
 const enc=new TextEncoder();const [a,b]=await Promise.all([crypto.subtle.digest('SHA-256',enc.encode(given)),crypto.subtle.digest('SHA-256',enc.encode('Bearer '+env.SYNC_TOKEN))]);
 const aa=new Uint8Array(a),bb=new Uint8Array(b);let d=0;for(let i=0;i<aa.length;i++)d|=aa[i]^bb[i];return d===0;
}
export default {async fetch(req,env){
 const u=new URL(req.url);if(!u.pathname.startsWith('/api/'))return env.ASSETS.fetch(req);
 if(u.pathname!=='/api/sync'||req.method!=='POST')return json({error:'No encontrado'},404);
 if(typeof env.SYNC_TOKEN!=='string'||!env.SYNC_TOKEN.trim())return json({error:'Clave de sincronización no configurada'},503);
 if(!await authorized(req,env))return json({error:'Clave de sincronización inválida o no configurada'},401);
 let body;try{body=await req.json()}catch{return json({error:'JSON inválido'},400)}
 if(!Array.isArray(body?.ops)||body.ops.length>20||!body.ops.every(validOp))return json({error:'Operaciones inválidas'},400);
 const cursor=body.cursor??0;
 if(!Number.isSafeInteger(cursor)||cursor<0)return json({error:'Cursor inválido'},400);
 const statements=[];
 for(const o of body.ops){
  if(o.action==='patch'){
   statements.push(env.DB.prepare("INSERT INTO entities(id,kind,data,deleted,revision) SELECT ?1,?2,json(?3),0,(SELECT COALESCE(MAX(revision),0)+1 FROM entities) WHERE NOT EXISTS(SELECT 1 FROM applied WHERE id=?4) ON CONFLICT(id) DO UPDATE SET data=json_patch(entities.data,excluded.data), revision=excluded.revision WHERE entities.deleted=0 AND entities.kind=excluded.kind").bind(o.id,o.kind,JSON.stringify(o.patch),o.opId));
  }else{
   statements.push(env.DB.prepare("INSERT INTO entities(id,kind,data,deleted,revision) SELECT ?1,?2,'{}',1,(SELECT COALESCE(MAX(revision),0)+1 FROM entities) WHERE NOT EXISTS(SELECT 1 FROM applied WHERE id=?3) ON CONFLICT(id) DO UPDATE SET deleted=1, revision=excluded.revision WHERE entities.kind=excluded.kind AND entities.deleted=0").bind(o.id,o.kind,o.opId));
  }
  statements.push(env.DB.prepare('INSERT OR IGNORE INTO applied(id) VALUES (?)').bind(o.opId));
 }
 statements.push(env.DB.prepare('SELECT id,kind,data,deleted,revision FROM entities WHERE revision>? ORDER BY revision LIMIT 200').bind(cursor));
 let results;try{results=await env.DB.batch(statements);}catch(e){console.error('D1 sync failed',e);return json({error:'No se pudo consultar la base de datos'},503);}
 const rows=results.at(-1).results;
 return json({ack:body.ops.map(o=>o.opId),cursor:rows.at(-1)?.revision??cursor,more:rows.length===200,entities:rows.map(r=>({id:r.id,kind:r.kind,deleted:!!r.deleted,...JSON.parse(r.data)}))});
}};
