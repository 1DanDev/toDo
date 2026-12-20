import {validKey} from '../public/link.js';

export function authorized(req,env){
 const configured=env.TODO_LINK_KEY;
 const provided=req.headers.get('Authorization')?.match(/^Bearer ([a-f0-9]{64})$/)?.[1];
 if(!validKey(configured)||!validKey(provided))return false;
 let difference=0;
 for(let i=0;i<configured.length;i++)difference|=configured.charCodeAt(i)^provided.charCodeAt(i);
 return difference===0;
}
