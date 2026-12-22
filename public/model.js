export function apply(entities,ops){
 const map=new Map(entities.map(e=>[e.id,{...e}]));
 for(const o of ops){
  const existing=map.get(o.id);
  const prev=existing||{id:o.id,kind:o.kind,deleted:false};
  if(prev.deleted||prev.kind!==o.kind)continue;
  if(o.action==='delete'){map.set(o.id,{...prev,deleted:true});continue;}
  if(existing&&o.kind==='session')continue;
  const patch={...o.patch};
  if(o.kind==='dailyGoal'&&patch.achievedAt===null)delete patch.achievedAt;
  map.set(o.id,{...prev,...patch});
 }
 return [...map.values()];
}
export const today=()=>{const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');};
export function visible(t,view,day=today()){if(t.deleted||t.kind!=='task')return false;switch(view){case 'day':return t.day===day;case 'important':return !!t.important;case 'planned':return !!t.due;case 'all':return true;default:return t.listId===view;}}

export function mergeDelta(entities,delta){const map=new Map(entities.map(e=>[e.id,e]));for(const e of delta)map.set(e.id,e);return [...map.values()];}
export function nextDelay(idle,changed){return changed?30000:Math.min(300000,Math.max(30000,idle*2));}
