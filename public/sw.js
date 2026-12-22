const CACHE='todo-shell-v12';
const FILES=['/','/style.css','/app.js','/model.js','/pomodoro.js','/goals.js','/timer-ui.js','/task-editor.js','/link.js','/manifest.webmanifest','/icon.svg','/icon-192.png','/icon-512.png'];
// A complete new shell is installed before we replace the old one. Do not cache login redirects.
self.addEventListener('install',event=>event.waitUntil((async()=>{
 const cache=await caches.open(CACHE);
 try{
  await Promise.all(FILES.map(async path=>{
   const response=await fetch(path,{cache:'reload',redirect:'error'});
   if(!response.ok||response.redirected)throw new Error('No se pudo guardar '+path);
   await cache.put(path,response);
  }));
 }catch(error){await caches.delete(CACHE);throw error;}
})()));
self.addEventListener('activate',event=>event.waitUntil((async()=>{
 await Promise.all((await caches.keys()).filter(k=>k.startsWith('todo-shell-')&&k!==CACHE).map(k=>caches.delete(k)));
 await self.clients.claim();
})()));
self.addEventListener('fetch',event=>{
 const request=event.request,url=new URL(request.url);
 if(request.method!=='GET'||url.origin!==self.location.origin||url.pathname.startsWith('/api/'))return;
 if(request.mode==='navigate'&&['/','/index.html'].includes(url.pathname)){
  event.respondWith(caches.open(CACHE).then(async cache=>(await cache.match('/'))||fetch(request)));
  return;
 }
 if(FILES.includes(url.pathname)){
  event.respondWith(caches.open(CACHE).then(async cache=>(await cache.match(url.pathname))||fetch(request)));
 }
});
