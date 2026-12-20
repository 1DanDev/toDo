export const validKey = value => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
export function keyFromLink(value,origin){
 try{
  const url=new URL(value);
  if(url.origin!==origin||url.username||url.password||!['/','/index.html'].includes(url.pathname))return null;
  const key=new URLSearchParams(url.hash.slice(1)).get('access');
  return validKey(key)?key:null;
 }catch{return null;}
}
