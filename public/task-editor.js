import {today} from './model.js';

export function defaults(view,day=today()){
 return {important:view==='important',day:view==='day'?day:null,
  listId:['day','important','planned','all'].includes(view)?null:view,
  scheduledDate:view==='planned'?day:null,due:null,notes:'',done:false};
}

export function taskOperations(fields,steps,uuid){
 const title=fields.title.trim();
 if(!title)return [];
 const taskId=uuid();
 const ops=[{id:taskId,opId:uuid(),kind:'task',action:'patch',
  patch:{...fields,title,created:new Date().toISOString()}}];
 for(const step of steps){
  const title=step.title.trim();
  if(title)ops.push({id:uuid(),opId:uuid(),kind:'subtask',action:'patch',
   patch:{taskId,title,done:step.done,position:ops.length-1}});
 }
 return ops;
}

export function groupSteps(items){
 const groups=new Map();
 for(const item of items){
  if(item.kind!=='subtask'||item.deleted)continue;
  if(!groups.has(item.taskId))groups.set(item.taskId,[]);
  groups.get(item.taskId).push(item);
 }
 for(const steps of groups.values())steps.sort((a,b)=>a.position-b.position||a.id.localeCompare(b.id));
 return groups;
}

export function installEditor({$,button,element,uuid,create,lists}){
 const dialog=$('editor'),form=$('create-form'),rows=$('draft-steps');
 const title=$('draft-title'),list=$('draft-list'),day=$('draft-day');
 let saving=false,manualDay=false;
 function addStep(){
  const row=element('div',undefined,'step-row'),check=element('input'),name=element('input');
  check.type='checkbox';check.setAttribute('aria-label','Subtarea completada');
  name.maxLength=500;name.placeholder='Nueva subtarea';name.setAttribute('aria-label','Título de subtarea');
  name.onkeydown=e=>{
   if(e.key==='Enter'&&!e.isComposing){e.preventDefault();if(name.value.trim())addStep();}
  };
  row.append(check,name,button('×',()=>row.remove(),'','Eliminar subtarea'));
  rows.append(row);name.focus();
 }
 $('draft-add').onclick=addStep;
 $('draft-cancel').onclick=()=>dialog.close();
 dialog.oncancel=e=>{if(saving)e.preventDefault();};
 day.onchange=()=>{manualDay=true;};
 $('draft-scheduled').onchange=e=>{
  if(!manualDay&&e.target.value&&e.target.value!==today())day.checked=false;
 };
 title.oninput=()=>title.setCustomValidity('');
 form.onsubmit=async e=>{
  e.preventDefault();
  if(saving)return;
  if(!title.value.trim()){title.setCustomValidity('Escribe un título');title.reportValidity();return;}
  const steps=Array.from(rows.children,row=>({done:row.children[0].checked,title:row.children[1].value}));
  const fields={title:title.value,notes:$('draft-notes').value,done:$('draft-done').checked,
   important:$('draft-important').checked,day:day.checked?today():null,listId:list.value||null,
   scheduledDate:$('draft-scheduled').value||null,due:$('draft-due').value||null};
  if(fields.listId&&!lists().some(l=>l.id===fields.listId)){
   $('draft-error').textContent='La lista ya no existe. Selecciona otra.';return;
  }
  saving=true;$('draft-fields').disabled=true;
  try{
   await create(taskOperations(fields,steps,uuid));
   $('task-title').value='';dialog.close();
  }catch{$('draft-error').textContent='No se pudo guardar. Inténtalo de nuevo.';}
  finally{saving=false;$('draft-fields').disabled=false;}
 };
 return view=>{
  const initial=defaults(view);
  form.reset();rows.replaceChildren();manualDay=false;
  $('draft-error').textContent='';title.setCustomValidity('');
  title.value=$('task-title').value;
  list.replaceChildren(new Option('Sin lista',''));
  for(const item of lists())list.append(new Option(item.title,item.id));
  list.value=initial.listId||'';
  day.checked=!!initial.day;
  $('draft-important').checked=initial.important;
  $('draft-scheduled').value=initial.scheduledDate||'';
  dialog.showModal();dialog.scrollTop=0;title.focus();
 };
}
