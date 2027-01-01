// 電波がないときも前回の内容を表示するための仕組み。__V__ は public.py が更新ごとの番号に置きかえる
const V='b8e02b9f',MAIN='kagemasu-'+V,IMG='kagemasu-img';
const SHELL=['./','style.css?v='+V,'app.js?v='+V,...['chars','site','season','war','daily','live','perf'].map(f=>`data/${f}.json?v=${V}`)];
addEventListener('install',e=>e.waitUntil(caches.open(MAIN).then(c=>c.addAll(SHELL.map(u=>new Request(u,{cache:'reload'})))).then(()=>skipWaiting())));
addEventListener('activate',e=>e.waitUntil(caches.keys().then(l=>Promise.all(l.filter(k=>k.startsWith('kagemasu-')&&k!==MAIN&&k!==IMG).map(k=>caches.delete(k)))).then(()=>clients.claim())));
const image=async e=>{const c=await caches.open(IMG),old=await c.match(e.request),net=fetch(e.request).then(r=>{if(r.ok)return c.put(e.request,r.clone()).then(()=>r);return r});
  if(old){e.waitUntil(net.catch(()=>{}));return old}return net};
addEventListener('fetch',e=>{const q=e.request,u=new URL(q.url);if(q.method!=='GET'||u.origin!==location.origin||q.cache==='no-store')return;
  // ページは毎回新しいものを取りに行き、つながらないときだけ保存した内容を出す
  if(q.mode==='navigate')e.respondWith(fetch(q).catch(async()=>await caches.match('./',{cacheName:MAIN})||Response.error()));
  else if(u.pathname.includes('/img/'))e.respondWith(image(e));
  else if(u.searchParams.has('v'))e.respondWith(caches.match(q).then(r=>r||fetch(q)))});
