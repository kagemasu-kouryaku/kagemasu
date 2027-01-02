{
// データは data/chars.json(図鑑) と data/site.json(イベント・ボス・お知らせ・更新履歴)。
// 公開用。public.py が個人用のサイトから作る
// 検索用。全角半角、大文字小文字、ひらがなカタカナ、アクセント記号の違いを無視する
const norm=t=>String(t??'').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').normalize('NFKC').toLowerCase().replace(/[ァ-ヶ]/g,c=>String.fromCharCode(c.charCodeAt(0)-96));
const $=s=>document.querySelector(s), main=$('#main'), dlg=$('#dlg');
const E=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
// 文章の色付け。数値=n、上がる効果=up、下がる効果=dn、状態異常=st、固有の効果=ko、時間=tm、属性=at
const AIL='出血|毒|挑発|気絶|業火|暗闇|スロウ|封印|魅了|睡眠|凍結|麻痺';
const HL=new RegExp(`(?<q>「[^」]+」)|(?<tm>\\((?:(?:再発動)?\\d+秒|永続|最大\\d+秒間?)\\)|(?<![\\d〜＋])\\d+秒間)|(?<n>\\d[\\d,.・]*(?:[〜%・]*[\\d,.]+)*(?:%|万|倍|枚|個))|(?<up>(?<!ピック)アップ(?!デート)|(?<!SP)上昇|回復|カット|シールド)|(?<dn>ダウン|解除)|(?<at>[赤緑黄青](?=属性|\\d人|の味方|と[赤緑黄青]の))|(?<st>${AIL})`,'g');
// 秒数は札にして「15秒間」「再発動まで10秒」と書く。sk は図鑑の性能用で、効果ごとに行を分ける
const tmx=v=>{const x=v.replace(/[()]/g,'');return x.startsWith('再発動')?'再発動まで'+x.slice(3):/秒$/.test(x)?x+'間':x};
const sk=(t,old)=>{const l=[];let d=0,j=0;for(let i=0;i<t.length;i++){if(t[i]==='(')d++;else if(t[i]===')'&&!--d&&/\((?:\d+秒|永続|最大\d+秒間?)\)$/.test(t.slice(0,i+1))&&/[、。 ]/.test(t[i+1]||'')){l.push(t.slice(j,i+1));j=i+2}}if(j<t.length)l.push(t.slice(j));return l.length<2?hl(t,old):l.map(x=>`<span class="ef">${hl(x.trim(),old)}</span>`).join('')};
const hl=(t,old)=>{let o='',i=0;for(const m of String(t??'').matchAll(HL)){const [k,v]=Object.entries(m.groups).find(x=>x[1]!=null);o+=E(t.slice(i,m.index));i=m.index+v.length;
  o+=k==='q'?`<b class="${new RegExp(`^「(${AIL})」$`).test(v)?'st':'ko'}">${E(v)}</b>`:k==='at'?`<b class="at ${v}">${v}</b>`:`<b class="${k}${k==='tm'&&v.includes('再発動')?' cd':''}${(k==='n'||k==='tm')&&old&&!old.has(v)?' df':''}">${E(k==='tm'?tmx(v):v)}</b>`}return (o+E(String(t??'').slice(i))).replace(/((?:<b class="(?:up|dn)">[^<]*<\/b>|付与|たび)?)(<b class="tm[^>]*>[^<]*<\/b>)([)、。]*)/g,'<span class="nb">$1$2$3</span>')};
const nums=l=>new Set(l.flatMap(t=>[...t.matchAll(HL)].map(m=>m.groups.n||m.groups.tm).filter(Boolean)));
// ロールの印。ゲーム内と同じく剣、盾、十字
const RI={アタッカー:'M12 0l2.500 4v10H19v3h-5.500v6h-3v-6H5v-3h4.500V4z',タンク:'M12 2l8 3v7c0 5-4 8-8 10-4-2-8-5-8-10V5z',サポーター:'M9 3h6v6h6v6h-6v6H9v-6H3V9h6z'};
const role=x=>RI[x]?`<svg class="ri" viewBox="0 0 24 24" width="15" height="15" aria-hidden="true"><path d="${RI[x]}"/></svg>${x}`:E(x);
const NOTE='数値は一部誤りがある可能性があります。';
const SHEET={赤:'red',緑:'green',黄:'yellow',青:'blue'};
const F=[['skill','スキル'],['tokugi','特技'],['tool','魔道具'],['memo','メモ']];
let C=[],S={},byId={},db=null,owner=true,dbState='wait';
const add={chars:{},bosses:{},rankings:{}};
const flt={q:'',attr:new Set,role:new Set,type:new Set,newest:false};
// 順位の資料。season=季節イベ、war=殲滅戦。rows の列: 回, 順位, ギルド番号, 名前, 討伐pt, (殲滅戦のみ)1〜3日目のpt
const X={season:null,war:null},no={season:0,war:0},KN={season:'季節イベ',war:'殲滅戦'};
let loaded=false,gq='',full=false,showDay=false;
const K=()=>view()==='senmetsu'?'war':view()==='tools'?gs.kind:'season';
const rounds=k=>k==='war'?S.wars:S.rounds;
// 50位までしか資料がない回がある。90000台の番号は、過去の回との対応が不明なギルド
const cut=(k,n)=>rounds(k).find(r=>r.no===n)?.cut||100,out=(k,n)=>cut(k,n)<100?`${cut(k,n)}位以内になし`:'圏外',nolink=id=>id>=90000;
const roundText=(k,x)=>k==='war'?x.when:`${x.date.replaceAll('-','/')} ${x.event}`;
const man=v=>v==null?'記録なし':Math.round(v/1e4).toLocaleString('ja-JP')+'万';
const days=r=>r.length>5?[5,6,7].map(i=>`<span style="white-space:nowrap">${i-4}日目 ${man(r[i])}</span>`).join(' '):'';

const face=(c,tag='span')=>{
  if(c.img==null) return `<${tag} class="face noimg" aria-hidden="true">${E(c.name[0])}</${tag}>`;
  const x=c.img%8,y=Math.floor(c.img/8);
  return `<${tag} class="face" role="img" aria-label="${E(c.name)}" style="background-image:url(img/${SHEET[c.attr]}.webp);background-position:${x/7*100}% ${y/6*100}%"></${tag}>`;
};
const card=(c,sub)=>`<a class="c ${c.attr||''}" ${c.id?`href="#${c.id}"`:''}>${face(c)}<b>${E(c.name)}</b><span>${E(c.title)}</span>${c.attr||c.role?`<br><span class="meta">${c.attr?`<b class="at ${c.attr}">${c.attr}</b>`:''}${role(c.role)}</span>`:''}${sub?`<br><span>${E(sub)}</span>`:''}</a>`;
const jst=(s,t=true)=>new Intl.DateTimeFormat('ja-JP',{timeZone:'Asia/Tokyo',month:'numeric',day:'numeric',...(t?{hour:'numeric',minute:'2-digit'}:{})}).format(new Date(s));
const state=e=>{const n=Date.now();return e.start&&n<+new Date(e.start)?'予定':n>+new Date(e.end)?'終了':'開催中'};
const left=e=>{const s=state(e);if(s==='終了')return'終了';if(s==='開催中'&&!e.end)return'開催中';const h=(new Date(s==='予定'?e.start:e.end)-Date.now())/36e5;return (s==='予定'?'開始まで':'残り')+(h>=48?Math.floor(h/24)+'日':h>=1?Math.floor(h)+'時間':'1時間未満')};
const lc=e=>{const s=state(e);return s==='予定'?'soon':s==='終了'?'end':new Date(e.end)-Date.now()<3*864e5?'left hurry':'left'};
const span=e=>`${e.start?jst(e.start):E(e.startText)}〜${e.end?jst(e.end):E(e.endText)}`;
// 項目の横に置く画像。img は公式の告知画像を縮小したもの(img/bn/)。ないときは、キャラの顔か線画と文字で組み立てる
// pic: img=画像、t=文字(|で2行)、f=キャラ、i=線画、c=色
const PIC={coin:'M12 3a9 9 0 100 18 9 9 0 000-18zM12 7l1.5 3.4 3.5.4-2.600 2.400.7 3.600L12 15l-3.100 1.800.7-3.600L7 10.800l3.500-.4z',bag:'M5 9h14l1 12H4zM8 9c0-7 8-7 8 0M9 14l3 3 3-3',up:'M12 3l7 7h-4v5H9v-5H5zM6 19h12',pen:'M5 3h10l4 4v14H5zM8 9h7M8 13h7M8 17h4',gem:'M7 4h10l4 6-9 11L3 10zM3 10h18M9 10l3 11 3-11-3-6z',sword:'M20 3l-1 5L9 18l-3-3L16 5zM4 13l7 7M3 21l4-4',ticket:'M3 7h18v3a2 2 0 000 4v3H3v-3a2 2 0 000-4zM15 7v10',star:'M12 2l2.500 7.500L22 12l-7.500 2.500L12 22l-2.500-7.500L2 12l7.500-2.500z',flag:'M6 22V3M6 4h13l-3 4 3 4H6',crown:'M4 18L3 7l5 4 4-7 4 7 5-4-1 11zM4 21h16',play:'M3 5h18v14H3zM10 9l5 3-5 3z',tool:'M14 7a4 4 0 015-4l-2 3 1 2 3-1a4 4 0 01-5 4L8 20a2 2 0 01-3-3z'};
const art=p=>p.f?p.f.map(i=>face(byId[i])).join(''):`<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${PIC[p.i]}"/></svg>`;
const banner=p=>!p?'':p.img?`<img class="bn pic" src="img/${E(p.img)}" alt="" loading="lazy">`:`<div class="bn t-${p.c}" aria-hidden="true"><span class="bt">${p.t.split('|').map((x,i)=>i?`<b class="${[...x].length>6?'long':[...x].length>4?'mid':''}">${E(x)}</b>`:`<small>${E(x)}</small>`).join('')}</span><span class="ba2">${art(p)}</span></div>`;
const thumb=p=>!p?'':p.img?`<img class="th" src="img/${E(p.img)}" alt="" loading="lazy">`:`<span class="th t-${p.c}" aria-hidden="true">${art({...p,f:p.f?.slice(0,1)})}</span>`;
const item=e=>`<article class="ev" id="e-${S.items.indexOf(e)}">${banner(e.pic)}<div class="hd"><h3>${E(e.title)}</h3><div class="when">${span(e)}<span class="lim ${lc(e)}">${left(e)}</span></div></div><div class="tx"><p>${hl(e.body)}</p><p class="why"><span class="pr ${e.prio}">優先度 ${e.prio}</span>${E(e.why)}</p>${e.chars||e.x||e.url?`<p class="go">${(e.chars||[]).map(i=>`<a href="#${i}">${E(byId[i].name)}の性能</a>`).join('')}${e.url||e.x?`<a href="${E(e.url||'https://x.com/ShadowgardenMoG/status/'+e.x)}" target="_blank" rel="noopener">公式の告知</a>`:''}</p>`:''}</div></article>`;
// 優先度の高い順、同じなら終わりが近い順
const sorted=l=>[...l].sort((a,b)=>(PR[a.prio]??0)-(PR[b.prio]??0)||new Date(a.end||'2099')-new Date(b.end||'2099'));
const list=(l,none)=>l.length?l.map(item).join(''):`<p class="dim">${none}</p>`;
const canEdit=()=>db&&owner;

// ---- サイト全体の検索 ----
const finder=ph=>`<div class="finder"><input data-sq type="search" placeholder="${ph}" aria-label="サイト全体を検索" autocomplete="off"><div class="sres" aria-live="polite"></div></div>`;
const search=(el,q)=>{const w=norm(q).split(/\s+/).filter(Boolean);if(!w.length){el.innerHTML='';return}
  const ok=(...t)=>{const h=norm(t.join(' '));return w.every(x=>h.includes(x))};
  const c=C.filter(c=>ok(c.name,c.title,c.attr,c.role));
  const ev=[...S.items.filter(e=>ok(e.title,e.type)).map(e=>({t:e.title,d:`${e.type}、${left(e)}`,a:`data-jump="events:e-${S.items.indexOf(e)}"`})),
    ...(ok('公式の課金サイト ストア 幻魔石 購入')?[{t:'公式の課金サイト',d:'幻魔石をおまけ付きで買える',a:'data-jump="events:shop"'}]:[]),
    ...shopNow().filter(s=>ok(s.title,'ミツゴシ商会 ショップ',...(s.items||s.rows).map(x=>x[0]))).map(s=>({t:s.title,d:`ミツゴシ商会、${left(s)}`,a:`data-jump="events:s-${S.shop.indexOf(s)}"`})),
    ...S.bosses.filter(b=>(b.kind!=='殲滅戦'||warLive(b))&&ok(b.event,b.kind,'ボス')).map(b=>({t:b.event,d:`ボス情報、${left(b)}`,a:`data-jump="${b.kind==='殲滅戦'?'senmetsu':'events'}:b-${b.id}"`})),
    ...S.rounds.filter(x=>ok(x.event,'第'+x.no+'回','季節イベ')).map(x=>({t:x.event,d:`季節イベ第${x.no}回の順位、${x.date.replaceAll('-','/')}`,a:`data-round="season:${x.no}"`})),
    ...S.wars.filter(x=>ok('殲滅戦 魔界殲滅戦争 第'+x.no+'回')).map(x=>({t:`第${x.no}回 魔界殲滅戦争`,d:`順位、${x.when}`,a:`data-round="war:${x.no}"`}))];
  const gm=new Map;for(const k in X)for(const g of X[k]?.G.values()||[]){const h=g.names.find(n=>ok(n.name));if(h){const o=gm.get(g.id);o?o.k.push(k):gm.set(g.id,{id:g.id,k:[k],name:g.names[0].name,old:h.name})}}
  const gl=[...gm.values()],more=(l,n)=>l.length>n?`<p class="dim">ほか${l.length-n}件。言葉を足すと絞り込めます。</p>`:'';
  el.innerHTML=(c.length?`<h3>キャラ</h3><div class="new">${c.slice(0,6).map(x=>card(x)).join('')}</div>${c.length>6?`<button data-zukan="${E(q)}">図鑑で${c.length}体すべて見る</button>`:''}`:'')
   +(ev.length?`<h3>イベント</h3>${ev.slice(0,6).map(x=>`<button class="hitrow" ${x.a}><span>${E(x.t)}<span class="dim">${E(x.d)}</span></span></button>`).join('')}${more(ev,6)}`:'')
   +(gl.length?`<h3>ギルド</h3>${gl.slice(0,6).map(g=>`<button class="hitrow" data-guild="${g.id}" data-k="${g.k[0]}"><span>${E(g.name)}<span class="dim">${g.old!==g.name?`旧名「${E(g.old)}」、`:''}${g.k.map(k=>KN[k]).join('と')}の記録あり</span></span></button>`).join('')}${more(gl,6)}`:'')
   ||`<p class="dim">見つかりませんでした。${loaded?'':'ギルドの順位はまだ読み込み中です。'}</p>`};
const goTo=h=>{if(dlg.open)dlg.close();if(view()===h)go();else location.hash=h};
let jump='';

const tops=()=>{const el=$('#tops');if(!el)return;el.innerHTML=['season','war'].map(k=>{const x=X[k],n=rounds(k)[0];if(!x)return `<div><h3>${KN[k]}</h3><p class="dim">${loaded?'順位を読み込めませんでした。':'順位を読み込んでいます。'}</p></div>`;
  const t=x.rows.filter(r=>r[0]===n.no&&r[1]<=3);
  return `<div><h3>${KN[k]} 第${n.no}回</h3><p class="dim">${E(roundText(k,n))}</p><ol class="board mini">${t.map(r=>`<li>${rk(r[1])}<button class="lk" data-guild="${r[2]}" data-k="${k}">${E(r[3])}</button><div class="pt">${r[4].toLocaleString('ja-JP')}</div></li>`).join('')}</ol><a class="btn" href="#${k==='war'?'senmetsu':'season'}">過去の順位も見る</a></div>`}).join('')};
const row=e=>`<li><button class="hitrow" data-jump="events:e-${S.items.indexOf(e)}">${thumb(e.pic)}<span>${E(e.title)}<span class="dim">${span(e)}</span></span><b class="lim ${lc(e)}">${left(e)}</b></button></li>`;
// トップの一番上。左に季節イベ、右に殲滅戦。開催中のものを優先し、なければ次の予定を出す
const nextOf=l=>l.filter(e=>state(e)!=='終了').sort((a,b)=>new Date(a.start)-new Date(b.start))[0];
const mainEv=()=>[['季節イベ',nextOf(S.hps),x=>`events:b-${S.bosses.find(b=>b.event===x.event)?.id}`,x=>x.event],['殲滅戦',nextOf(S.warDates),()=>'senmetsu:',x=>`第${x.no}回 魔界殲滅戦争`]];
// お試しバトルは、開催直前の日曜0:00から(金曜開始なら5日前)
const trial=x=>{const t=+new Date(x.start)+9*36e5,d=Math.floor(t/864e5),n=(d+4)%7||7;return (d-n)*864e5-9*36e5};
const duo=()=>mainEv().map(([k,x,to,name])=>{if(!x)return `<div class="mc"><span class="mk">${k}</span><p class="dim">次の開催はまだ発表されていません。</p></div>`;
  const on=state(x)==='開催中',m=left(x).match(/^(開始まで|残り)(\d*)(.+)$/);
  return `<button class="mc ${on?'on':''}" data-jump="${to(x)}"><span class="mk">${k}<b>${on?'開催中':'開催予定'}</b></span>${banner(x.img?{img:x.img}:{t:'ギルド対抗戦|魔界殲滅戦争',i:'sword',c:'red'})}<span class="mn">${E(name(x))}</span><span class="mt">${on?'残り':'開始まで'}<b>${m[2]}</b>${m[3]}</span><span class="md">${day(x.start)}〜${day(+new Date(x.end)-1)}${k==='殲滅戦'&&!on?`<br><span class="tr">${Date.now()<trial(x)?`お試しは${day(trial(x))} 0:00から`:'お試し期間中'}</span>`:''}</span></button>`}).join('');
setInterval(()=>{const el=$('#duo');if(el)el.innerHTML=duo()},60000);
// トップに出す数。恒常のガチャは後ろに回す
const TOPN=3,PR={高:0,中:1,低:2},always=e=>/プレミアムガチャ|恒常/.test(e.title);
const pickTop=l=>[...l].sort((a,b)=>(state(a)==='予定')-(state(b)==='予定')||always(a)-always(b)||PR[a.prio]-PR[b.prio]||new Date(a.end||'2099')-new Date(b.end||'2099')).slice(0,TOPN);
const topList=(t,l,to,none)=>`<div><div class="hl"><h2>${t}</h2><button class="more" data-jump="${to}">一覧はこちら</button></div>${l.length?`<ul class="rows">${pickTop(l).map(row).join('')}</ul>`:`<p class="dim">${none}</p>`}</div>`;
// トップに並べるキャラ。トップを開くたびに選び直す
let wall=null;const pickWall=()=>{const a=C.filter(c=>c.img!=null);for(let i=0;i<12&&i<a.length;i++){const j=i+Math.floor(Math.random()*(a.length-i));[a[i],a[j]]=[a[j],a[i]]}return a.slice(0,12)};
const newsLi=n=>`<li class="nw">${thumb(n.pic)}<div><time>${E(n.date)}</time>${n.url?`<a href="${E(n.url)}">${E(n.title)}</a>`:E(n.title)}</div></li>`;
const home=()=>{
  // 一番上に出している季節イベと殲滅戦は、下の一覧から外す
  const up=mainEv().map(([,x,,name])=>x&&name(x)),live=S.items.filter(e=>state(e)==='開催中'&&!up.includes(e.title)),isG=e=>e.type==='ガチャ';
  wall??=pickWall();
  return `<section class="hero"><div class="wall">${wall.map(c=>`<a href="#${c.id}" title="${E(c.name)} ${E(c.title)}">${face(c)}</a>`).join('')}</div><div class="txt"><h1>カゲマス攻略サイト</h1><p>情報は${E(S.asof)}時点、時刻は日本時間です。</p></div><div id="duo">${duo()}</div></section>
  <section class="band field" id="dtop" hidden></section>
  <section class="band"><div class="two tl2">${topList('開催中のイベント',live.filter(e=>!isG(e)),'events:','開催中のイベントは登録されていません。')}${topList('開催中のガチャ',live.filter(isG),'events:gacha','開催中のガチャは登録されていません。')}</div><div class="shl"><div class="hl"><h2>ミツゴシ商会</h2><button class="more" data-jump="events:shop">一覧はこちら</button></div>${storeMini()}${shopNow().length?`<ul class="chips">${shopNow().map(s=>`<li><button data-jump="events:s-${S.shop.indexOf(s)}">${E(s.title)}<span>${left(s)}</span></button></li>`).join('')}</ul>`:''}</div></section>
  <section class="band field"><h2>最新キャラ</h2><div class="new">${S.newChars.map(n=>card(n.id?byId[n.id]:n,(n.soon?'近日登場。':'')+n.when)).join('')}</div><div class="links"><a class="btn" href="#chars">キャラ図鑑 ${C.length}体</a></div></section>
  <section class="band"><div><h2>最新のギルド順位</h2><div id="tops"></div></div></section>
  <section class="band deep"><div class="two"><div><h2>最新のお知らせ</h2><ul class="news">${S.news.slice(0,6).map(newsLi).join('')}</ul>${S.news.length>6?`<details><summary>以前のお知らせ</summary><ul class="news">${S.news.slice(6).map(newsLi).join('')}</ul></details>`:''}</div>
  <div><h2>サイトの更新履歴</h2><ul class="news">${S.log.slice(0,3).map(l=>`<li><time>${E(l.date)}</time>${E(l.text)}</li>`).join('')}</ul>${S.log.length>3?`<details><summary>以前の更新</summary><ul class="news">${S.log.slice(3).map(l=>`<li><time>${E(l.date)}</time>${E(l.text)}</li>`).join('')}</ul></details>`:''}</div></div></section>`;
};

const PF={};let pfDone=false;const perfText=c=>{const p=PF[c.id];return p?(p.text??=[p.group.join(' '),...Object.values(p.names),...p.rows.flat(2)].join(' ')):''};
const hit=()=>{const w=norm(flt.q).split(/\s+/).filter(Boolean);
  return C.filter(c=>{if(flt.attr.size&&!flt.attr.has(c.attr)||flt.role.size&&!flt.role.has(c.role)||flt.type.size&&!flt.type.has(c.type))return false;
    const a=add.chars[c.id]||{},t=norm([c.name,c.title,c.attr,c.role,c.point,c.use,a.skill,a.tokugi,a.tool,a.memo,perfText(c)].join(' '));return w.every(x=>t.includes(x))}).sort(flt.newest?(a,b)=>(b.date||'').localeCompare(a.date||''):()=>0)};
const grid=()=>{const r=hit();$('#count').textContent=`${r.length}体`;$('#grid').innerHTML=r.length?r.map(c=>card(c,flt.newest?(c.date?c.date.replaceAll('-','/'):'実装日は要確認'):'')).join(''):'<p class="dim">条件に合うキャラがいません。</p>'};
const chars=()=>`<section class="band"><div><h1>キャラ図鑑</h1><div class="zu"><div class="filters"><input id="q" type="search" placeholder="名前・種族・スキルの言葉で検索(例: 獣人 毒)" aria-label="検索" value="${E(flt.q)}"><div class="stick"><div>${['赤','緑','黄','青'].map(a=>`<button data-f="attr" data-v="${a}" class="fa ${a}" aria-pressed="${flt.attr.has(a)}">${a}</button>`).join('')}<button id="clear">解除</button></div>
 <div>${['アタッカー','タンク','サポーター'].map(a=>`<button data-f="role" data-v="${a}" aria-pressed="${flt.role.has(a)}">${role(a)}</button>`).join('')}</div></div><details id="more" ${$('#more')?.open||flt.type.size||flt.newest||innerWidth>=1000?'open':''}><summary>排出タイプ・並べ替え</summary><div>${['恒常','フェス','イベント','コラボ','低レア','配布'].map(a=>`<button data-f="type" data-v="${a}" aria-pressed="${flt.type.has(a)}">${a}</button>`).join('')}<i></i><button id="newest" aria-pressed="${flt.newest}">実装日が新しい順</button></div></details></div><div>
 <p class="dim" id="count" aria-live="polite" style="margin-bottom:14px"></p><div class="grid" id="grid"></div></div></div></div></section>`;

// 性能。data/perf.json は {id:{order,group,rows:[項目,補足,覚醒前[],覚醒後[]|null],intro}}。totsu は選んだ凸数(-1は覚醒前後を並べる)
let totsu=-1;
const KC=k=>/奥義/.test(k)?'k1':/特技/.test(k)?'k2':/特殊/.test(k)?'k3':/魔道具/.test(k)?'k4':'k0';
// 行動の順番。1と2は特技、Nは通常攻撃。続く通常攻撃は1つにまとめる
const acts=(s,p)=>`<ol class="act">${s.match(/N+|\d/g).map(x=>x[0]==='N'?`<li class="an">通常${x.length>1?`<b>×${x.length}</b>`:''}</li>`:`<li class="a${x}"><b><i>特技</i>${x}</b>${E(p.names['特技'+x])}</li>`).join('')}</ol>`;
const actRow=(a,b,p)=>`<dl class="acts">${a?`<dt>最初</dt><dd>${acts(a,p)}</dd>`:''}<dt class="lp"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M13.500 8a5.500 5.500 0 1 1-1.700-4M12 1v3.300H8.700" fill="none" stroke="currentColor" stroke-width="1.800" stroke-linecap="round" stroke-linejoin="round"/></svg>ループ</dt><dd>${acts(b,p)}</dd></dl>`;
const action=p=>{const a=p.act;return a?`<section class="actb"><h3>行動の順番</h3>${actRow(a.a,a.b,p)}${a.alt?`<details class="actalt"><summary>別の情報では順番が違います</summary>${actRow(...a.alt,p)}</details>`:''}</section>`:''};
const perf=p=>{const at=k=>p.order.indexOf(k)+1,li=(l,o)=>`<ul>${l.map(t=>`<li>${sk(t,o)}</li>`).join('')}</ul>`,G=[];
  for(const [k,s,x,y] of p.rows){const n=y?at(k):0,on=n&&totsu>=n;if(G.at(-1)?.k!==k)G.push({k,n:at(k)||(k==='専用魔道具'||k==='魔道具2'?at('魔道具枠'):0),h:''});
    G.at(-1).h+=`${s?`<p class="sub">${E(s)}</p>`:''}${!y?li(x):totsu<0||!n?`<div class="ba"><div><span class="tag">覚醒前</span>${li(x)}</div><div><span class="tag on">覚醒後${n?`(${n}凸)`:'(何凸かは未確認)'}</span>${li(y,nums(x))}</div></div>`:`<span class="tag ${on?'on':''}">${on?`覚醒済み(${n}凸)`:`${n}凸で覚醒`}</span>${li(on?y:x,on?nums(x):null)}`}`}
  return `<h2 class="ph">性能</h2>${p.intro?`<p>${E(p.intro)}</p>`:''}
  <div class="filters tot" role="group" aria-label="凸数">${[[-1,'前後を比べる'],...[0,1,2,3,4,5].map(n=>[n,n?n+'凸':'無凸'])].map(([n,t])=>`<button data-totsu="${n}" aria-pressed="${totsu===n}">${t}</button>`).join('')}</div>
  <ol class="ord">${p.order.map((k,i)=>`<li class="${KC(k)} ${totsu<0||totsu>i?'on':''}"><b>${i+1}凸</b> ${E(k)}</li>`).join('')}</ol>
  <p class="legend"><b class="n">数値</b><b class="n df">覚醒で変わる数値</b><b class="up">アップ・回復・軽減</b><b class="dn">ダウン・解除</b><b class="st">状態異常</b><b class="ko">「固有の効果など」</b><span><b class="tm">15秒間</b> 効果が続く時間</span><span><b class="tm cd">再発動まで10秒</b> 次に発動できるまでの時間</span></p>
  <div class="perf">${G.map(g=>`<section class="${KC(g.k)}"><h3>${E(g.k)}${p.names[g.k]?`<span class="nm">${E(p.names[g.k])}</span>`:''}</h3>${g.h}</section>`).join('')}</div>
  ${(t=>{const l=Object.entries(S.effects).filter(([k])=>t.includes('「'+k));return l.length?`<h3 style="margin:24px 0 8px">効果の説明</h3><dl class="eff">${l.map(([k,v])=>`<div><dt class="${new RegExp(`^(${AIL})$`).test(k)?'st':'ko'}">${E(k)}</dt><dd>${E(v)}</dd></div>`).join('')}</dl>`:''})(p.rows.flat(3).join(' '))}
  <p class="dim" style="margin-top:14px">スキルLv10、魔道具Lv5のときの数値です。${NOTE}</p>${action(p)}`};
const detail=c=>{const a=add.chars[c.id]||{};
  const row=([k,l])=>a[k]?`<dt>${l}</dt><dd>${E(a[k])}</dd>`:'',P=PF[c.id];
  return `<section class="band"><div><p><a href="#chars">キャラ図鑑へ戻る</a></p><div class="detail ${c.attr}" style="margin-top:18px"><div>${face(c,'div')}</div><div><h1>${E(c.name)}</h1><p style="font-size:19px">${E(c.title)}</p>
  <p style="margin-top:10px"><span class="at ${c.attr}">${c.attr}属性</span> <span class="rl">${role(c.role)}</span></p>
  <p class="dim" style="margin-top:6px">${E(c.type)} ・ 初期レア度${E(c.rarity)} ・ ${c.date?E(c.date.replaceAll('-','/'))+(new Date(c.date+'T00:00:00+09:00')>Date.now()?' 実装予定':' 実装'):'実装日は要確認'}${c.out?' ・ '+E(c.out.replaceAll('-','/'))+'から恒常落ち':''}${c.ssplus?' ・ SS+魔道具あり':c.ssnext?' ・ SS+魔道具は実装予定':''}</p>${P?`<p class="dim" style="margin-top:6px">${P.group.map(E).join('、')} ・ ポジション ${P.at}</p>`:''}
  <dl>${c.point?`<dt>性能の要点</dt><dd>${hl(c.point)}</dd><dt>使い道</dt><dd>${E(c.use)}</dd>`:''}${F.map(row).join('')}</dl>${P?perf(P):`<p class="dim" style="margin-top:18px">${pfDone?'性能を読み込めませんでした。':'性能を読み込んでいます。'}</p>`}
  ${canEdit()?`<div class="links"><button data-edit="chars" data-id="${c.id}">メモを入力</button></div>`:''}</div></div></div></section>`};

// 殲滅戦のボス情報は、発表から開催の終わりまでだけ出す。閉じた状態は回ごとに覚える
const warLive=b=>b.kind==='殲滅戦'&&state(b)!=='終了';
const SH='kagemasu-boss-shut';let shut='';try{shut=localStorage.getItem(SH)||''}catch{}
document.addEventListener('toggle',e=>{const i=e.target.dataset?.boss;if(!i)return;shut=e.target.open?'':i;try{localStorage.setItem(SH,shut)}catch{}},true);
const warBoss=()=>S.bosses.filter(warLive).map(b=>`<details class="fold" data-boss="${b.id}" ${shut===b.id?'':'open'}><summary>ボス情報</summary>${boss(b)}</details>`).join('');
// ボス情報。groups は [見出し,[[good|bad,いつ,効果]]]、traits は「条件: 効果」の文の一覧。rates は凸数ごとのボーナス
const nm=h=>h.replace(/[ァ-ヶー・一-龠]+\[[^\]<]+\]/g,'<b class="nm">$&</b>');
const trait=t=>{const i=t.indexOf(': ');return `<li>${i>0?`<b class="cond">${hl(t.slice(0,i))}</b>${nm(hl(t.slice(i+2)))}`:nm(hl(t))}</li>`};
const boss=b=>{const a=add.bosses[b.id]||{},v=k=>a[k]||b[k],hp=v('hp'),at=v('attr'),live=state(b)==='開催中';
  const st=[at&&['属性',`<b class="at ${E(at)}">${E(at)}</b>`],b.adv&&['推奨属性',`<b class="at ${b.adv}">${b.adv}</b>`],b.power&&['推奨戦力',`<b>${E(b.power)}</b>`],v('score')&&['スコアの目安',`<b>${E(v('score'))}</b>`]].filter(Boolean);
  return `<article class="boss" id="b-${b.id}"><div class="bhead ${b.adv||''}"><p class="bev"><span class="tag ${live?'on':''}">${state(b)}</span>${v('boss')?E(b.event):''}</p>${b.img?`<img src="img/${E(b.img)}" alt="${E(v('boss'))}" width="350" height="272">`:''}<div class="btxt ${b.img?'':'w'}"><h3>${E(v('boss')||b.event)}</h3><p class="dim">${E(b.kind)} ・ ${span(b)}${state(b)==='終了'?'':` ・ <b class="lf">${left(b)}</b>`}</p>${st.length?`<ul class="bst">${st.map(([l,x])=>`<li><span>${l}</span>${x}</li>`).join('')}</ul>`:''}</div>
  ${hp?`<div class="bhp"><span>HP${b.hpOf?`<small>${E(b.hpOf)}</small>`:''}</span><b>${typeof hp==='number'?jp(hp):E(hp)}</b></div>`:''}</div>
  ${(b.groups||[]).map(([t,l])=>`<h4>${E(t)}</h4><ul class="gim">${l.map(([k,w,x])=>`<li class="${k}"><span class="kd">${k==='good'?'有利':'注意'}</span><p><b class="cond">${E(w)}</b>${nm(hl(x))}</p></li>`).join('')}</ul>`).join('')}
  ${b.traits.length?`<ul class="traits">${b.traits.map(trait).join('')}</ul>`:''}
  ${b.bonus.length?`<h4>スコアボーナスの対象</h4><div class="bon">${b.bonus.map(([i,p])=>card(byId[i],'').replace(/<\/a>$/,`<em>+${E(p)}</em></a>`)).join('')}</div>`:''}
  ${b.rates?`<details class="rt"><summary>凸数ごとのボーナス</summary><div class="scroll"><table><thead><tr><th></th>${b.rates[0][2].map((_,i)=>`<th>${i?i+'凸':'無凸'}</th>`).join('')}</tr></thead><tbody>${b.rates.map(([w,k,l])=>`<tr class="${k==='スコア'?'s':''}"><th>${E(w)}<small>${E(k)}</small></th>${l.map(x=>`<td>${x}%</td>`).join('')}</tr>`).join('')}</tbody></table></div></details>`:''}
  ${a.memo?`<p style="white-space:pre-wrap">${E(a.memo)}</p>`:''}${b.note?`<p class="dim bnote">${E(b.note)}</p>`:''}
  ${b.kind==='季節イベ'&&live||b.sum?`<div class="links">${b.kind==='季節イベ'&&live?'<a class="btn" href="#tools">最大スコアに必要なダメージを計算</a>':''}${b.sum?`<button class="more" data-sum="${b.id}">まとめ画像を見る</button>`:''}</div>`:''}
  ${canEdit()?`<div class="links"><button data-edit="bosses" data-id="${b.id}">ボス情報を入力</button></div>`:''}</article>`};
// 公式の課金サイト(本人の希望 2026-12-29)。ミツゴシ商会の欄に置く。sale は表示が消える日時つきの一言
const STORE={url:'https://store.shadow-garden-mog.jp/',sale:'正月限定でバーガーが3倍のバリューパックは1/31 23:59まで。',until:'2027-01-31T23:59:59+09:00'};
const storeBox=()=>`<a class="store" href="${STORE.url}" target="_blank" rel="noopener"><img src="img/bn/store.webp" alt="" width="720" height="575" loading="lazy"><span class="sx"><small>公式ストア</small><b>幻魔石をおまけ付きで買える課金サイト</b><span class="dim">ゲームで連携したアカウントでログインします。DMM GAMES版では使えません。</span>${Date.now()<+new Date(STORE.until)?`<span class="sale">${STORE.sale}</span>`:''}<span class="sb">課金サイトを開く</span></span></a>`;
// トップ用の小さい版(本人の希望 2026-12-29)
const storeMini=()=>`<a class="stm" href="${STORE.url}" target="_blank" rel="noopener"><img src="img/bn/store.webp" alt="" width="720" height="575" loading="lazy"><span><b>公式の課金サイト</b><span class="dim">幻魔石がおまけ付き</span></span><span class="sb">開く</span></a>`;
// ミツゴシ商会。items は [品名,個数]、cols と rows は比較表、extra は [見出し,[[品名,個数]]]
const goods=l=>`<ul class="goods">${l.map(([n,q])=>`<li><span>${E(n)}</span><b>${E(q)}</b></li>`).join('')}</ul>`;
const shopCard=s=>`<article class="shop" id="s-${S.shop.indexOf(s)}">${banner(s.pic)}<h3>${E(s.title)}</h3><div class="when">${span(s)}<span class="lim ${lc(s)}">${left(s)}</span></div>${s.limit?`<p class="buy">購入 <b>${E(s.limit)}</b>まで</p>`:''}
  ${s.cols?`<table class="cmp"><thead><tr><th></th>${s.cols.map(c=>`<th>${E(c)}</th>`).join('')}</tr></thead><tbody>${s.rows.map(([n,...q])=>`<tr><th>${E(n)}</th>${q.map(x=>`<td>${E(x)}</td>`).join('')}</tr>`).join('')}</tbody></table>`:goods(s.items)}
  ${s.extra?`<details><summary>${E(s.extra[0])}</summary>${goods(s.extra[1])}</details>`:''}${s.text?`<p>${hl(s.text)}</p>`:''}<p class="fit"><span>向いている人</span>${E(s.who)}</p>${s.url?`<p class="go"><a href="${E(s.url)}" target="_blank" rel="noopener">公式の告知</a></p>`:''}</article>`;
const shopNow=()=>sorted(S.shop.filter(s=>state(s)!=='終了'));
const events=()=>{const on=S.items.filter(e=>state(e)!=='終了'),ev=sorted(on.filter(e=>e.type!=='ガチャ')),ga=sorted(on.filter(e=>e.type==='ガチャ'));
  const bs=S.bosses.filter(b=>b.kind!=='殲滅戦'),now=bs.filter(b=>state(b)!=='終了'),past=bs.filter(b=>state(b)==='終了');
  return `<section class="band"><div><h1>イベント情報</h1><p class="dim" style="margin:8px 0 14px">優先度は目安です。</p><div class="links evj" style="margin:0 0 28px"><button data-to="gacha">ガチャ</button><button data-to="shop">ミツゴシ商会</button><button data-to="bossinfo">ボスとスコア</button></div><div class="two"><div><h2>イベントとキャンペーン</h2>${list(ev,'登録されていません。')}</div><div id="gacha"><h2>ガチャ</h2>${list(ga,'登録されていません。')}</div></div></div></section>
  <section class="band field" id="shop"><div><h2>ミツゴシ商会</h2>${storeBox()}${shopNow().length?`<p class="dim">値段が書かれていない商品は、ゲーム内で確認してください。</p><div class="shops">${shopNow().map(shopCard).join('')}</div>`:'<p class="dim">期間限定の商品は登録されていません。</p>'}</div></section>
  <section class="band deep"><div id="bossinfo"><h2>ボスとスコア</h2>${now.length?now.map(boss).join(''):'<p class="dim">開催中か予定のボス情報はありません。</p>'}${past.length?`<details id="past" ${$('#past')?.open?'open':''}><summary>終了したボス情報 ${past.length}件</summary>${past.map(boss).join('')}</details>`:''}<div class="links"><a class="btn" href="#tools">最大スコア計算</a><a class="btn" href="#senmetsu">魔界殲滅戦争のページ</a></div></div></section>`};
// ---- 便利ツール: 季節イベの最大スコア計算 ----
// 必要ダメージ=HP×((目標スコア÷(1+ボーナス)-20,000)÷280,000)。最大スコアは600,000
const MAX=600000,num=v=>v.trim()===''?NaN:Number(v.normalize('NFKC').replace(/[,\s%]/g,'')),jp=n=>n.toLocaleString('ja-JP');
const oku=n=>{const m=Math.round(n/1e4),o=Math.floor(m/1e4),r=m%1e4;return (o?o+'億':'')+(r||!o?jp(r)+'万':'')};
const sc={no:null,hp:'',goal:jp(MAX),bonus:'50',dmg:'',tab:null,open:{tool:true,list:true,own:false,atk:false,sim:false,gev:false,guild:false}};
const LT='kagemasu-tool';try{const v=JSON.parse(localStorage.getItem(LT));if(v){sc.bonus=v.bonus??'50';Object.assign(sc.open,v.open)}}catch{}
const keepSc=()=>{try{localStorage.setItem(LT,JSON.stringify({bonus:sc.bonus,open:sc.open}))}catch{}};
const need=(b,g)=>Math.max(0,(g/(1+b/100)-20000)/280000);
const pickHp=n=>{sc.no=n;const h=S.hps.find(x=>x.no===n).hp;sc.hp=h?jp(h):''};
const tools=()=>{if(sc.no==null)pickHp((S.hps.find(x=>x.hp&&state(x)!=='終了')||S.hps.find(x=>x.hp)||S.hps[0]).no);
  const x=S.hps.find(h=>h.no===sc.no),wait=S.hps.filter(h=>!h.hp&&state(h)!=='終了'&&h!==x);
  return `<section class="band"><div class="tools"><h1>便利ツール</h1><p class="dim" style="margin:8px 0 20px">見出しを押すと開いたり閉じたりします。</p>
  <div class="links tjump"><button data-goto="tool">最大スコア計算</button><button data-goto="own">手持ちチェック表</button><button data-goto="atk">ダメージ計算</button><button data-goto="sim">ガチャシミュレーター</button><button data-goto="gev">ガチャの期待値</button><button data-goto="guild">ギルド分析</button></div>
  <details class="tool" data-keep="tool" ${sc.open.tool?'open':''}><summary><b>季節イベの最大スコア計算</b><span class="dim">最大スコア${jp(MAX)}に必要なダメージ</span></summary>
  <div class="tl"><div>
   <div class="schead">${x.img?`<img src="img/${E(x.img)}" alt="" width="400" height="163">`:''}<label>イベント<select id="hpno">${S.hps.map(h=>`<option value="${h.no}" ${h===x?'selected':''}>${E(h.event)}${h.hp?'':'(HP未確認)'}</option>`).join('')}</select></label></div>
   <p class="schp">${x.hp?`ボスのHP <b>${jp(x.hp)}</b>`:'<b class="no">ボスのHPはまだ分かっていません</b>'}<span class="dim">${day(x.start)}〜${day(x.end)}</span></p>
   ${wait.length?`<p class="dim">${wait.map(h=>E(h.event)).join('、')}のHPは、分かりしだい追加します。</p>`:''}
   <div class="bo"><label for="bonus">自分のスコアボーナス</label><div class="step"><button data-step="-5" aria-label="5%下げる">−5</button><button data-step="-1" aria-label="1%下げる">−1</button><span class="pc"><input id="bonus" inputmode="decimal" value="${E(sc.bonus)}"><i>%</i></span><button data-step="1" aria-label="1%上げる">+1</button><button data-step="5" aria-label="5%上げる">+5</button></div><input id="slide" type="range" min="0" max="100" step="1" aria-label="スコアボーナス"></div>
   <details class="sub" ${x.hp?'':'open'}><summary>HPや目標スコアを変える</summary><div class="calc"><label>ボスのHP<input id="hp" inputmode="numeric" value="${E(sc.hp)}"></label><label>目標スコア<input id="goal" inputmode="numeric" value="${E(sc.goal)}"></label></div></details>
  </div><div>
   <div id="out" class="res" aria-live="polite"></div>
   <label class="mydmg">自分の与ダメージから、今のスコアを見る<input id="dmg" inputmode="numeric" placeholder="例: 200,000,000" value="${E(sc.dmg)}"></label><div id="mine"></div>
  </div></div>
  <details class="sub" data-keep="list" ${sc.open.list?'open':''}><summary>ボーナス別の早見表(0〜99%)</summary><div id="sct"></div></details>
  <p class="dim" style="margin-top:14px">スコア=(20,000+280,000×与ダメージ÷HP)×(1+ボーナス)。${NOTE}</p></details>${ownTool()}${dmgTool()}${simTool()}${evTool()}${guildTool()}</div></section>`};
const calc=()=>{const hp=num(sc.hp),g=num(sc.goal),b=num(sc.bonus),d=num(sc.dmg),o=$('#out'),t=$('#sct');if(!o)return;
  const okB=b>=0,okH=hp>0&&g>0;if(okB)$('#slide').value=b;
  if(!okH||!okB){o.innerHTML=`<p class="dim">${!okB?'スコアボーナス':hp>0?'目標スコア':'ボスのHP'}を入れると、必要なダメージが出ます。</p>`;$('#mine').innerHTML=''}
  else{const n=hp*need(b,g);
   o.innerHTML=`<p class="dim">${g===MAX?'最大スコア':`スコア${jp(g)}`}に必要なダメージ</p><p class="out">${jp(Math.ceil(n-1e-6))}</p><p><b>約${oku(n)}</b><span class="dim">HPの${(need(b,g)*100).toFixed(1)}%</span></p>
    <ul>${[5,10,20].map(k=>{const m=hp*need(b+k,g);return `<li><span>あと+${k}%で</span><b>${oku(m)}</b><span class="mv up">${oku(n-m)}減</span></li>`}).join('')}</ul>`;
   const full=(20000+280000*d/hp)*(1+b/100);
   $('#mine').innerHTML=d>=0?`<p>スコア <b>${jp(Math.min(MAX,Math.floor(full+1e-6)))}</b>。${d>=n-1e-6?`${g===MAX?'最大スコア':'目標'}に届いています。`:`${g===MAX?'最大スコア':'目標'}まで、あと<b>${oku(n-d)}</b>ダメージです。`}</p>`:''}
  if(!okH){t.innerHTML='<p class="dim">ボスのHPと目標スコアを入れると表が出ます。</p>';return}
  const tab=sc.tab??(okB?Math.min(4,Math.floor(b/20)):0);
  t.innerHTML=`<div class="sctabs" role="group" aria-label="表に出すボーナス">${[0,1,2,3,4].map(i=>`<button class="g${i}" data-sct="${i}" aria-pressed="${i===tab}">${i*20}〜${i*20+19}</button>`).join('')}</div><div class="sct">${[0,1,2,3,4].map(i=>`<table class="g${i} ${i===tab?'on':''}"><thead><tr class="gh"><th colspan="3">${i*20}〜${i*20+19}%</th></tr><tr><th>ボーナス</th><th>必要ダメージ</th><th>HP比</th></tr></thead><tbody>${Array.from({length:20},(_,k)=>i*20+k).map(k=>`<tr class="${okB&&Math.floor(b)===k?'me':''}"><th>${k}%</th><td>${jp(Math.ceil(hp*need(k,g)-1e-6))}</td><td>${(need(k,g)*100).toFixed(2)}%</td></tr>`).join('')}</tbody></table>`).join('')}</div>`};
const setB=v=>{sc.bonus=String(v);sc.tab=null;keepSc();calc()};
addEventListener('toggle',e=>{const k=e.target.dataset?.keep;if(k){sc.open[k]=e.target.open;keepSc()}},true);

// ---- 便利ツール: 手持ちチェック表 ----
// 点数は [0凸,1凸,…,完凸]。未所持は0点。変わったら OWND の日付と一緒に直す
const OWND='2026/12/25',OWN={
赤:{c006:['アキシャ',3,3.4,3.8,4,4.1,5],c186:['シャドロラ',3,3.2,3.4,4.2,4.3,5],c122:['魔人クレア',3.2,3.4,3.6,3.8,4.3,5],c189:['イプイタ',2.5,2.8,3.3,3.5,3.7,4],c175:['Fユキメ',2.5,2.7,3,3.4,3.6,4],c106:['水着イータ',1,1.2,1.4,2.6,2.8,3],c183:['魔人フレイヤ',1.5,1.7,2.2,2.5,2.8,3],c141:['アイドルローズ',1.2,1.2,2.2,2.2,2.5,2.5],c129:['アイドルアレク',1,1.3,1.5,1.8,2.3,2.5],c082:['中華イプ',.5,.7,1,1.4,1.6,2],c179:['魔人オリヴィエ',.5,.8,1.5,1.7,1.8,2],c166:['外典ウィク',.8,1,1.2,1.6,1.7,2],c178:['オリヴィエ',.5,1,1.2,1.4,1.6,2],c156:['赤ベア子',.5,.5,.5,.5,.5,1],c158:['アンネローゼ',.5,1,1,1,1,1]},
緑:{c187:['ゼルタ',3.5,3.7,4.4,4.6,4.8,5],c027:['バニファ',2.5,2.8,3.1,3.5,3.7,4.5],c012:['魔人シャドウ',2.3,2.6,3.1,3.4,3.7,4],c093:['魔人ゼータ',2.2,2.5,2.7,3.2,3.4,4],c102:['悪夢イータ',2.5,2.9,3.3,3.5,3.7,4],c111:['正月イータ',2,2.2,2.4,2.6,2.9,3.5],c097:['アイドルゼータ',2,2.2,2.4,2.8,3,3.5],c014:['最優アルファ',1.8,2.1,2.5,2.7,2.8,3],c090:['正月ゼータ',1.5,1.7,1.9,2.3,2.6,3],c182:['フレイヤ',1.2,1.4,1.6,2.1,2.3,2.5],c109:['外典イータ',1.2,1.4,1.7,2.1,2.3,2.5],c043:['アイドルベータ',1.3,1.5,1.7,2.1,2.3,2.5],c167:['正月ウィク',1,1.2,1.5,1.9,2.2,2.5],c079:['魔人イプ',1,1.2,1.4,1.6,1.8,2.5],c011:['正月シャドウ',1.4,1.5,1.9,2.1,2.3,2.5],c010:['緑シャドウ',1.3,1.5,1.7,2.1,2.2,2.5]},
黄:{c188:['シャドファ',3,3.2,3.5,4.2,4.3,5],c042:['白ベータ',2.5,2.8,3.1,3.4,3.5,4],c026:['外典アルファ',2,2.2,2.5,3,3.2,3.5],c165:['魔人ウィク',2,2.3,2.6,2.9,3.1,3.5],c078:['クリイプ',1.5,1.7,1.9,3,3.2,3.5],c096:['白ゼータ',2.3,2.4,2.6,3,3.2,3.5],c025:['魔人アルファ',1.5,1.7,2.1,2.5,2.8,3],c028:['パジャファ',1.8,2,2.2,2.7,2.8,3],c044:['メイドベータ',1.5,1.7,1.9,2.6,2.8,3],c052:['魔人ガンマ',1,1.2,1.6,1.9,2.1,2.5],c094:['外典ゼータ',1,1.2,1.4,1.6,1.8,2.5],c101:['Fイータ',1,1.4,1.7,2,2.2,2.5],c132:['メイドアレクシア',.9,1,1.2,1.6,1.8,2],c140:['Fローズ',1,1.1,1.5,1.6,1.8,2],c104:['ハロイータ',1,1,1,1,1,1]},
青:{c185:['イプべ',3.5,3.7,4.2,4.4,4.6,5],c181:['魔人リリ',3.2,3.5,3.9,4.2,4.5,5],c108:['魔人イータ',2.5,3,3.3,3.8,4.1,4.5],c153:['制服アウロラ',1.5,1.7,2,2.3,2.4,3],c041:['制服ベータ',1.8,2,2.3,2.6,2.8,3],c054:['制服ガンマ',1.5,1.7,1.9,2.3,2.7,3],c105:['制服イータ',1,1.2,1.5,2.3,2.5,3],c063:['制服デルタ',2.5,2.8,2.9,3.2,3.5,4],c066:['メイドデルタ',2.5,2.6,2.8,3.1,3.2,3.5],c069:['緻密イプ',1.5,1.7,2.4,2.6,2.8,3],c091:['水着ゼータ',1.5,1.8,2.1,2.3,2.5,3],c143:['魔人ローズ',1,1.3,1.8,2,2.2,2.5],c045:['Fガンマ',.7,1,1.3,1.4,1.5,2],c001:['青シャドウ',.9,1.2,1.4,1.6,1.8,2]}};
const LO='kagemasu-own',ow={tab:'赤',v:{},arm:false};
try{const v=JSON.parse(localStorage.getItem(LO));if(v){if(OWN[v.tab])ow.tab=v.tab;for(const g of Object.values(OWN))for(const id in g){const n=v.v?.[id];if(Number.isInteger(n)&&n>=0&&n<=5)ow.v[id]=n}}}catch{}
const keepO=()=>{try{localStorage.setItem(LO,JSON.stringify({tab:ow.tab,v:ow.v}))}catch{}};
// 青の制服のセットボーナス(各+1)
const SEIF=['c153','c041','c054','c105','c063'],
 setBo=(id,v)=>{const h=x=>v[x]!=null;if(!h(id))return 0;
  if(id==='c041'||id==='c153')return +['c041','c153','c063','c054'].every(h);
  if(id==='c054')return +(h('c063')&&SEIF.filter(h).length>=3);
  return id==='c105'?+h('c063'):0};
const owPt=(k,id,v)=>v[id]==null?0:OWN[k][id][v[id]+1]+setBo(id,v);
const owSum=(k,v)=>Math.round(Object.keys(OWN[k]).reduce((a,id)=>a+owPt(k,id,v),0)*10)/10;
const FULLV=Object.fromEntries(Object.values(OWN).flatMap(g=>Object.keys(g).map(id=>[id,5])));
const ownTool=()=>`<details class="tool" data-keep="own" ${sc.open.own?'open':''}><summary><b>手持ちチェック表</b><span class="dim">凸数を選ぶと、色ごとの戦力が出る</span></summary><div id="own"></div>
  <p class="dim" style="margin-top:14px">点数は${OWND}時点の目安です。未所持は0点、平均戦力は4色の割合の平均です。入力した内容は、この端末のブラウザにだけ保存されます。${NOTE}</p></details>`;
const drawO=()=>{const o=$('#own');if(!o)return;const ks=Object.keys(OWN),k=ow.tab,
  R=Object.fromEntries(ks.map(q=>{const s=owSum(q,ow.v),f=owSum(q,FULLV);return [q,{s,f,p:s/f*100}]})),g=Object.entries(OWN[k]),has=g.filter(([id])=>ow.v[id]!=null).length;
  o.style.setProperty('--ot',(document.querySelector('header')?.offsetHeight||0)+'px');
  o.innerHTML=`<div class="owt"><p><span class="dim">平均戦力</span> <b class="n">${(ks.reduce((a,q)=>a+R[q].p,0)/4).toFixed(2)}%</b></p>
   <div class="owk" role="group" aria-label="色">${ks.map(q=>`<button class="${q}" data-ot="${q}" aria-pressed="${q===k}"><b>${q}</b><span>${R[q].p.toFixed(1)}%</span><i><u style="width:${R[q].p}%"></u></i><small>${R[q].s} / ${R[q].f}</small></button>`).join('')}</div></div>
  <p class="owh"><b>${k}</b> ${g.length}体中${has}体を所持</p>
  <div class="owl ${k}">${g.map(([id,a])=>{const c=byId[id],n=ow.v[id],b=setBo(id,ow.v);return `<div class="owr${n==null?' non':''}"><a href="#${id}" tabindex="-1">${face(c)}</a><div><p><b>${a[0]}</b><span class="owp"><b>${Math.round(owPt(k,id,ow.v)*10)/10}</b>点${b?'<em>セット+1</em>':''}</span></p><small class="dim">${E(c.title)}</small></div>
    <div class="owb" role="group" aria-label="${a[0]}の凸数">${['未所持',0,1,2,3,4,5].map((t,i)=>`<button data-oc="${id}" data-on="${i-1}" aria-pressed="${(n??-1)===i-1}"${i?` aria-label="${i===6?'完凸':t+'凸'}"`:''}>${i===6?'完':t}</button>`).join('')}</div></div>`}).join('')}</div>
  ${k==='青'?'<p class="dim">制服のキャラは、そろえるとセットボーナスが付きます。アウロラとベータは、デルタとガンマも含めた4体がそろうと各+1点。ガンマは、デルタを含む制服3体以上で+1点。イータは、デルタがいると+1点です。</p>':''}
  <div class="links"><button data-oreset="1">${ow.arm?'もう一度押すと、4色とも未所持に戻ります':'全部未所持に戻す'}</button></div>`};

// ---- 便利ツール: ダメージ計算 ----
// (攻撃力×攻撃バフ×属性-敵防御力×防御バフ)×与ダメ×被ダメ×スキル倍率×クリティカル×乱数。同じ枠のバフは足し算
// クリティカル=(100+クリ攻撃倍率-クリ防御倍率)%で、100%は下回らない。ブシン祭は攻撃力が半分
const LD='kagemasu-dmg',ATT=[['1.5','有利'],['1','等倍'],['0.75','不利']],RND=.05;
const BUF=[['ab','攻撃力',1],['db','敵の防御力',-1],['gb','与ダメージ',1],['tb','敵の被ダメ',1]];
const dc={bu:false,ca:'',cd:'',cr:'',atk:'',def:'',sk:'100',at:'1',ab:'',db:'',gb:'',tb:'',dir:{ab:1,db:-1,gb:1,tb:1}};
try{const v=JSON.parse(localStorage.getItem(LD));if(v)Object.assign(dc,v,{dir:{...dc.dir,...v.dir}})}catch{}
const keepDc=()=>{try{localStorage.setItem(LD,JSON.stringify(dc))}catch{}};
const dmgOf=v=>(v.atk*(v.bu?.5:1)*Math.max(0,1+v.ab/100)*v.at-v.def*Math.max(0,1+v.db/100))*Math.max(0,1+v.gb/100)*Math.max(0,1+v.tb/100)*v.sk/100;
const crit=v=>Math.max(1,1+(v.ca-v.cd)/100);
const fN=(k,t,ph,x='')=>`<label ${x}>${t}<input data-d="${k}" inputmode="numeric" placeholder="${ph}" value="${E(dc[k])}"></label>`;
const fP=(k,t,ph='0')=>`<label>${t}<span class="pc sm"><input data-d="${k}" inputmode="decimal" placeholder="${ph}" value="${E(dc[k])}"><i>%</i></span></label>`;
const fB=(k,t)=>`<div class="bf"><label for="d-${k}">${t}</label><button data-dir="${k}" aria-label="${t}のアップとダウンを切り替える">${dirT(k)}</button><span class="pc sm"><input id="d-${k}" data-d="${k}" inputmode="decimal" placeholder="0" value="${E(dc[k])}"><i>%</i></span></div>`;
const fT=k=>`<label class="chk"><input type="checkbox" data-chk="${k}" ${dc[k]?'checked':''}>ブシン祭(攻撃力が半分になる)</label>`;
// 入力をまとめて数字にする。must以外の空欄は0。だめな欄があれば名前を返す
const readD=(fs,must)=>{const v={};for(const [k,t] of fs){const n=dc[k].trim()===''&&!must.includes(k)?0:num(dc[k]);if(!(n>=0)||(must.includes(k)&&!n))return {bad:t};v[k]=dc.dir[k]?n*dc.dir[k]:n}return v};
const dmgTool=()=>`<details class="tool" data-keep="atk" ${sc.open.atk?'open':''}><summary><b>ダメージ計算</b><span class="dim">1回の攻撃で出るダメージの目安</span></summary>
  <div class="tl"><div>
   <div class="calc c2">${fN('atk','攻撃力','例: 50,000')}${fN('def','敵の防御力','空欄なら0')}</div>${fT('bu')}
   <div class="bo"><span class="lb">属性</span><div class="seg" role="group" aria-label="属性">${ATT.map(([v,t])=>`<button data-at="${v}" aria-pressed="${dc.at===v}">${t}<small>×${v}</small></button>`).join('')}</div></div>
   <div class="bo">${fP('sk','スキル倍率','100')}<p class="dim">通常攻撃は、全ヒットの合計で100%です。</p></div>
   <div class="bo calc c2">${fP('ca','自分のクリ攻撃倍率')}${fP('cd','敵のクリ防御倍率')}${fP('cr','クリティカルが出る確率','任意')}</div><p class="dim">バフやデバフを足し引きした後の数字を入れてください。</p>
   <div class="bo"><span class="lb">バフとデバフ(同じ種類は足した合計)</span>${BUF.map(([k,t])=>fB(k,t)).join('')}<p class="dim">「アップ」「ダウン」は押すと切り替わります。ストコンの「ダメージ倍率+」は与ダメージに足してください。</p></div>
  </div><div><div id="dout" class="res" aria-live="polite"></div></div></div>
  <p class="dim" style="margin-top:14px">ダメージ=(攻撃力×攻撃バフ×属性−敵の防御力×防御バフ)×与ダメージ×被ダメージ×スキル倍率×クリティカル×乱数(0.95〜1.05)。クリティカル=(100+クリ攻撃倍率−クリ防御倍率)%で、100%は下回りません。2023年7月時点の式なので、今のゲームとは違う可能性があります。</p></details>`;
const dirT=k=>dc.dir[k]>0?'<span class="mv up">▲</span>アップ':'<span class="mv dn">▼</span>ダウン';
const calcD=()=>{const o=$('#dout');if(!o)return;const v=readD([['atk','攻撃力'],['def','敵の防御力'],['sk','スキル倍率'],['ca','クリ攻撃倍率'],['cd','クリ防御倍率'],['cr','クリティカルが出る確率'],...BUF],['atk','sk']);
  if(v.bad){o.innerHTML=`<p class="dim">${v.bad}を数字で入れると、ダメージが出ます。</p>`;return}
  v.at=+dc.at;v.bu=dc.bu;const n=dmgOf(v),c=crit(v),hasC=v.ca>0;if(n<=0){o.innerHTML='<p class="dim">この条件では、式の結果が0以下になります。攻撃力が敵の防御力を下回っているか、ダウンが100%以上です。</p>';return}
  const box=(t,m)=>`<div><p class="dim">${t}</p><p class="out">${jp(Math.round(m))}</p><p class="dim">${jp(Math.floor(m*(1-RND)))}〜${jp(Math.floor(m*(1+RND)))}</p></div>`;
  const base=n*(hasC?c:1),of=x=>dmgOf(x)*(hasC?crit(x):1);
  const up=[['攻撃力のバフ+10%',{ab:v.ab+10}],v.def&&v.db>-100&&['敵の防御力−10%',{db:Math.max(-100,v.db-10)}],['与ダメージ+10%',{gb:v.gb+10}],['敵の被ダメ+10%',{tb:v.tb+10}],hasC&&['クリ攻撃倍率+10%',{ca:v.ca+10}],v.at<1.5&&['有利属性で攻撃',{at:1.5}]].filter(Boolean).map(([t,x])=>[t,of({...v,...x})]).sort((a,b)=>b[1]-a[1]);
  o.innerHTML=`${box('通常',n)}${hasC?box(`クリティカル(×${+c.toFixed(3)})`,n*c)+(v.cr?`<div><p class="dim">1回あたりの平均(期待値)</p><p class="out">${jp(Math.round(n*(1+(c-1)*Math.min(100,v.cr)/100)))}</p></div>`:''):'<p class="dim" style="margin-top:8px">クリ攻撃倍率を入れると、クリティカル時も出ます。</p>'}<p class="dim" style="margin-top:14px">ここから1つだけ変えると(${hasC?'クリティカル時、':''}伸びる順)</p><ul>${up.map(([t,m])=>`<li><span>${t}</span><b>${jp(Math.round(m))}</b><span class="mv up">+${((m/base-1)*100).toFixed(1)}%</span></li>`).join('')}</ul>`};

// ---- 便利ツール: ガチャシミュレーター、ガチャの期待値 ----
// SSの確率は公式の告知(通常3%、シャドウフェス4.5%)。対象1体の確率は以前の値なので、画面で変えられるようにしてある
const LG='kagemasu-gacha',GP=[['ev','イベント','3','1.38'],['pr','プレミアム','3','0.69'],['fe','フェス','4.5','0.69']],TEN=2800,ONE=300,PT=200,SRATE=18;
const gc={k:'ev',ss:'3',up:'1.38',who:'',want:'1',st:'',tk:'',pt:'',ex:true};
try{const v=JSON.parse(localStorage.getItem(LG));if(v)Object.assign(gc,v)}catch{}
const keepG=()=>{try{localStorage.setItem(LG,JSON.stringify(gc))}catch{}};
const TT=n=>n===1?'無凸':n===6?'完凸':`${n-1}凸`,prob=x=>x>=.99995?'100%':x>0&&x<.0001?'0.01%未満':`${(x*100).toFixed(x<.01||x>.999?2:1)}%`;
const gF=(k,t,ph='',u='',x='')=>`<label ${x}>${t}<span class="pc sm"><input data-g="${k}" inputmode="decimal" placeholder="${ph}" value="${E(gc[k])}"><i>${u}</i></span></label>`;
const gRate=()=>`<div class="seg gk" role="group" aria-label="ガチャの種類">${GP.map(([k,t,s])=>`<button data-gk="${k}" aria-pressed="${gc.k===k}">${t}<small>SS ${s}%</small></button>`).join('')}</div><div class="calc c2" style="margin-top:12px">${gF('ss','SS全体の確率','3','%')}${gF('up','狙うキャラの確率','1.38','%')}</div><p class="dim">狙うキャラの確率は目安です。ゲーム内の「提供割合」と違うときは、書き換えてください。</p>`;
// 回数ごとの「n体以上そろう確率」。exは200回ごとに1体もらえる交換、ptは今持っている交換pt
const odds=(p,n,{ex=false,pt=0,upto=0}={})=>{const s=Array(n).fill(0);s[0]=1;const F=[],lim=Math.max(upto,20000);let mean=0;
  for(let N=0;N<=lim;N++){if(N){for(let i=n-1;i>=0;i--)s[i]=s[i]*(1-p)+(i?s[i-1]*p:0)}
    const lack=n-(ex?Math.floor((N+pt)/PT):0);let q=0;for(let i=0;i<lack;i++)q+=s[i];F.push(1-q);mean+=q;if(N>=upto&&q<1e-9)break}
  return {at:N=>F[Math.min(N,F.length-1)],mean:ex?mean:n/p,by:r=>{const i=F.findIndex(x=>x>=r-1e-12);return i<0?null:i}}};

const sim={n:0,stone:0,used:0,ss:0,s:0,a:0,hit:0,got:0,last:[],msg:''};
const ssList=()=>C.filter(c=>c.rarity==='SS').sort((a,b)=>b.date.localeCompare(a.date)||a.name.localeCompare(b.name,'ja'));
const target=()=>byId[gc.who]||ssList()[0],any=l=>l[Math.floor(Math.random()*l.length)];
const simTool=()=>`<details class="tool" data-keep="sim" ${sc.open.sim?'open':''}><summary><b>ガチャシミュレーター</b><span class="dim">幻魔石を使わずに引いて試せる</span></summary>
  <div class="tl"><div>${gRate()}
   <div class="bo"><label>狙うキャラ<select data-g="who">${ssList().map(c=>`<option value="${c.id}" ${c===target()?'selected':''}>${E(c.name)}[${E(c.title)}]</option>`).join('')}</select></label></div>
   <div class="bo gbtn"><button data-gp="1">1回<small>${ONE}石</small></button><button data-gp="10" class="pri">10連<small>${jp(TEN)}石</small></button><button data-gp="until">出るまで<small>200回ごとに止まる</small></button></div>
  </div><div><div id="gout" class="res"></div></div></div>
  <p class="dim" style="margin-top:14px">SSとS(${SRATE}%)とAの確率で毎回抽選し、10連の10体目はS以上になります。実際のガチャの結果を当てるものではありません。どのキャラも試せますが、今そのガチャに出るとは限りません。</p></details>`;
const pull=ten=>{const ss=num(gc.ss),up=num(gc.up),r=Math.random()*100,L=t=>C.filter(c=>t==='SS'?c.rarity==='SS'&&c.type==='恒常'&&c!==target():c.rarity===t&&c.type==='低レア');sim.n++;
  if(r<up){sim.hit++;sim.ss++;return {c:target(),r:'SS',hit:true}}
  if(r<ss){sim.ss++;return {c:any(L('SS')),r:'SS'}}
  if(ten||r<ss+SRATE){sim.s++;return {c:any(L('S')),r:'S'}}
  sim.a++;return {c:any(L('A')),r:'A'}};
const tenPull=()=>{sim.stone+=TEN;return Array.from({length:10},(_,i)=>pull(i===9))};
const badRate=()=>!(num(gc.up)>0)||!(num(gc.ss)<=100)||num(gc.up)>num(gc.ss);
const doPull=k=>{if(badRate()){sim.last=[];drawSim();return}sim.msg='';
  if(k==='1'){sim.stone+=ONE;sim.last=[pull(false)]}
  else if(k==='10')sim.last=tenPull();
  else{const a=sim.n,g=Math.floor(a/PT);let l;do l=tenPull();while(!l.some(x=>x.hit)&&Math.floor(sim.n/PT)===g);sim.last=l;
    sim.msg=l.some(x=>x.hit)?`${sim.n-a}回引いて、狙ったキャラが出ました。最後の10連です。`:`${sim.n-a}回引いても出ませんでした。交換ptが200たまったので、交換できます。`}
  drawSim()};
const swap=()=>{if(sim.n-sim.used<PT)return;sim.used+=PT;sim.got++;sim.msg='交換ptを200使って、1体もらいました。';drawSim()};
const drawSim=()=>{const o=$('#gout');if(!o)return;if(badRate()){o.innerHTML='<p class="dim">狙うキャラの確率を、0より大きく、SS全体の確率以下にしてください。</p>';return}
  const p=sim.n-sim.used,own=sim.hit+sim.got;
  o.innerHTML=`<p class="gmsg" role="status">${sim.msg||(sim.n?'':'ボタンを押すと、ここに結果が出ます。')}</p>${sim.last.length?`<ol class="pulls">${sim.last.map(x=>`<li class="p${x.r} ${x.hit?'hit':''}" title="${E(x.c.name)}[${E(x.c.title)}]">${face(x.c)}<b>${x.r}</b><small>${E(x.c.name)}</small></li>`).join('')}</ol>`:''}
   ${sim.n?`<p class="dim">狙ったキャラ</p><p class="out">${own}体<small>${own?`${TT(Math.min(6,own))}${sim.got?`(うち交換${sim.got}体)`:''}`:'まだ出ていません'}</small></p>
   <ul class="gsum"><li><span>引いた回数</span><b>${jp(sim.n)}回</b></li><li><span>使った幻魔石</span><b>${jp(sim.stone)}</b></li><li><span>SS</span><b>${sim.ss}体(${(sim.ss/sim.n*100).toFixed(1)}%)</b></li><li><span>S / A</span><b>${jp(sim.s)} / ${jp(sim.a)}</b></li><li><span>交換pt</span><b>${jp(p)} / ${PT}</b></li></ul>
   <div class="row"><button data-gp="swap" ${p<PT?'disabled':''}>200ptで交換</button><button data-gp="reset">最初からやり直す</button></div>`:''}`};

const evTool=()=>`<details class="tool" data-keep="gev" ${sc.open.gev?'open':''}><summary><b>ガチャの期待値</b><span class="dim">手持ちの石で何凸までいけるか</span></summary>
  <div class="tl"><div>${gRate()}
   <div class="bo calc c2">${gF('st','持っている幻魔石','例: 28,000')}${gF('tk','チケットで引ける回数','例: 20','回')}${gF('pt','今の交換pt','0','pt')}<label>目標<select data-g="want">${[1,2,3,4,5,6].map(n=>`<option value="${n}" ${+gc.want===n?'selected':''}>${TT(n)}(${n}体)</option>`).join('')}</select></label></div>
   <label class="chk"><input type="checkbox" data-gx="ex" ${gc.ex?'checked':''}>200ptの交換も数える</label>
  </div><div><div id="eout" class="res" aria-live="polite"></div></div></div>
  <div id="etab"></div>
  <p class="dim" style="margin-top:14px">10連は${jp(TEN)}石、1回は${ONE}石、1回引くと1ptとして計算しています。ptの交換は何度でもできるものとしています。目標の体数は、まだ1体も持っていない場合の数です。</p></details>`;
const drawEv=()=>{const o=$('#eout'),t=$('#etab');if(!o)return;const p=num(gc.up)/100,z=v=>v.trim()===''?0:num(v),st=z(gc.st),tk=z(gc.tk),pt=z(gc.pt),w=+gc.want;
  const bad=badRate()?'狙うキャラの確率を、0より大きく、SS全体の確率以下にしてください。':!(st>=0&&tk>=0&&pt>=0)?'石、回数、交換ptは0以上の数字で入れてください。':st>3e6||tk>1e4||pt>1e4?'数が大きすぎて計算できません。':'';
  if(bad){o.innerHTML=`<p class="dim">${bad}</p>`;t.innerHTML='';return}
  const N=Math.floor(st/TEN)*10+Math.floor(st%TEN/ONE)+Math.floor(tk),op={ex:gc.ex,pt:Math.floor(pt),upto:N},all=[1,2,3,4,5,6].map(n=>odds(p,n,op)),d=all[w-1],line=(a,k)=>{const n=d.by(k);return `<li><span>${a}</span><b>${n==null?'20,000回以上':`${jp(n)}回`}</b><span class="dim">${n==null?'':`${jp(Math.ceil(n/10)*TEN)}石`}</span></li>`};
  o.innerHTML=`${N?`<p class="dim">${jp(N)}回引いて、${TT(w)}(${w}体)にできる確率</p><p class="out">${prob(d.at(N))}</p><p class="dim">この回数で出るSSは平均${(N*num(gc.ss)/100).toFixed(1)}体、狙うキャラは平均${(N*p).toFixed(2)}体${gc.ex&&N+op.pt>=PT?`(ほかに交換で${Math.floor((N+op.pt)/PT)}体)`:''}です。</p>`:'<p class="dim">持っている幻魔石か、チケットの回数を入れると、確率が出ます。</p>'}
   <p class="dim" style="margin-top:14px">${TT(w)}(${w}体)までに必要な回数と、全部石で引いたときの石</p><ul>${line('半分の人がそろう',.5)}${line('80%の人がそろう',.8)}${line('95%の人がそろう',.95)}<li><span>平均</span><b>${jp(Math.round(d.mean))}回</b><span class="dim">約${jp(Math.round(d.mean*TEN/1000)*100)}石</span></li>${gc.ex?`<li><span>交換で必ずそろう</span><b>${jp(Math.max(0,PT*w-op.pt))}回</b><span class="dim">${jp(Math.ceil(Math.max(0,PT*w-op.pt)/10)*TEN)}石</span></li>`:''}</ul>`;
  t.innerHTML=`<table class="etab"><caption>凸ごとの一覧</caption><thead><tr><th>目標</th>${N?`<th>${jp(N)}回での確率</th>`:''}<th>平均の回数</th><th>平均の石</th></tr></thead><tbody>${all.map((x,i)=>`<tr class="${i+1===w?'me':''}"><th>${TT(i+1)}</th>${N?`<td>${prob(x.at(N))}</td>`:''}<td>${jp(Math.round(x.mean))}回</td><td>${jp(Math.round(x.mean*TEN/1000)*100)}</td></tr>`).join('')}</tbody></table>`};

const drawG=()=>{drawSim();drawEv()};
const setK=k=>{const g=GP.find(x=>x[0]===k);gc.k=k;gc.ss=g[2];gc.up=g[3];document.querySelectorAll('[data-gk]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.gk===k));for(const f of ['ss','up'])document.querySelectorAll(`[data-g=${f}]`).forEach(i=>i.value=gc[f]);clearSim();keepG();drawG()};
const clearSim=()=>Object.assign(sim,{n:0,stone:0,used:0,ss:0,s:0,a:0,hit:0,got:0,last:[],msg:''});
const setG=e=>{const f=e.dataset.g;gc[f]=e.value;if(['ss','up','who'].includes(f)){if(f!=='who')document.querySelectorAll(`[data-g=${f}]`).forEach(i=>{if(i!==e)i.value=e.value});clearSim();drawSim()}keepG();drawEv()};

// 順位表とグラフに薄く重ねるサイト名。転載されたときに出どころがわかるようにする
const wm=n=>`<div class="wm" aria-hidden="true">${'<span>カゲマス攻略サイト</span>'.repeat(n)}</div>`;
const rk=n=>`<b class="rk ${n<4?'r'+n:''}">${n}</b>`;
const move=(n,p)=>p===n?'<span class="mv">― 変動なし</span>':p>n?`<span class="mv up">▲ ${p-n}つ上昇</span>`:`<span class="mv dn">▼ ${n-p}つ下降</span>`;
const board=()=>{const el=$('#board');if(!el)return;const k=K(),x=X[k],rn=no[k];if(!x){el.innerHTML=`<p class="dim">${loaded?'順位を読み込めませんでした。':'順位を読み込んでいます。'}</p>`;return}
  const a=rounds(k),pn=a[a.findIndex(q=>q.no===rn)+1]?.no,pl=pn===rn-1?'前回':`第${pn}回`,rows=x.rows.filter(r=>r[0]===rn),prev=new Map(x.rows.filter(r=>r[0]===pn).map(r=>[r[2],r])),w=norm(gq).trim();
  const best=r=>{let b=0;for(const [n,q] of x.G.get(r[2]).at)if(n<rn&&(!b||q[1]<b))b=q[1];return b>r[1]};
  const l=rows.map((r,i)=>({r,gap:i?rows[i-1][4]-r[4]:null,p:prev.get(r[2])})).filter(x=>!w||norm([x.r[3],x.p?.[3]].join(' ')).includes(w));
  const cutTo=full||w?l:l.slice(0,20),hasDay=rows.some(r=>r.length>5);
  el.innerHTML=(hasDay?`<p style="margin:0 0 12px"><button id="days" aria-pressed="${showDay}">日ごとのptも表示</button></p>`:'')+(l.length?`<div class="wmbox">${wm(Math.ceil(cutTo.length/3))}<ol class="board">${cutTo.map(({r,gap,p})=>`<li>${rk(r[1])}<div><button class="lk" data-guild="${r[2]}">${E(r[3])}</button>${best(r)?'<span class="best">最高順位を更新</span>':''}<span class="dim">${prev.size?(p?`${move(r[1],p[1])} ${pl}${p[1]}位${p[3]!==r[3]?`。${pl}の名前は「${E(p[3])}」`:''}`:nolink(r[2])?E(S.gnote[r[2]]||'過去の回との対応は不明(改名か新規)'):`${pl}は100位圏外か新規`):'前の回の記録なし'}</span>${showDay&&r.length>5?`<span class="dim">${days(r)}</span>`:''}</div><div class="pt"><b>${r[4].toLocaleString('ja-JP')}</b><span class="dim">${gap==null?'討伐pt':`上と ${gap.toLocaleString('ja-JP')}差`}</span></div></li>`).join('')}</ol></div>${w||l.length<=20?'':`<p style="margin-top:16px"><button id="full">${full?'20位までに戻す':`${rows.at(-1)[1]}位まですべて表示`}</button></p>`}`:'<p class="dim">この回の100位以内に、一致するギルドがありません。</p>')};
const pickRound=k=>`<div class="pick" id="pick"><label>開催回<select id="round">${rounds(k).map(r=>`<option value="${r.no}" ${r.no===no[k]?'selected':''}>第${r.no}回 ${E(roundText(k,r))}</option>`).join('')}</select></label><label>ギルド名で探す<input id="gq" type="search" value="${E(gq)}"></label></div>`;
const season=()=>{const x=S.rounds.find(r=>r.no===no.season);
  return `${pickRound('season')}
  <h2 style="margin:26px 0 6px">${E(x.event)}</h2><p class="dim">${E(x.date.replaceAll('-','/'))}開始${x.attr?` ・ 有利属性 <span class="at ${E(x.attr)}">${E(x.attr)}</span>`:''}${x.chars.length?` ・ ${x.chars.map(E).join('、')}`:''}</p>
  <div id="board" style="margin-top:18px"></div><p class="dim" style="margin-top:14px">「最高順位を更新」は、100位以内の記録どうしで比べています。上位100ギルドの記録です(同点を含む)。${x.cut?`第${x.no}回は上位${x.cut}ギルドだけです。`:''}${NOTE}</p>`};
// 殲滅戦のデイリー順位。data/daily.json の列: 回, 日, 順位, ギルド番号, 名前, 累計pt, 単日pt, 前の順位(1日目は前回の最終順位), 単日の順位, 前日の単日の順位, 前日の単日pt
// トップと殲滅戦のページに、開催中と終了の翌日までの間だけ出す(本人 2026-12-31)
let DAILY=[],dSel=null,dFull=false,dBy='sum';
const dayList=()=>{const no=DAILY[0]?.[0];return no?[...new Set(DAILY.filter(r=>r[0]===no).map(r=>r[1]))].sort():[]};
const warOf=no=>S.warDates.find(w=>w.no===no);
const dailyLive=()=>{const w=warOf(DAILY[0]?.[0]),n=Date.now();return !!w&&n>=+new Date(w.start)&&n<+new Date(w.end)+864e5};
const mv=(n,p)=>p===n?'<span class="mv">―</span>':p>n?`<span class="mv up">▲${p-n}</span>`:`<span class="mv dn">▼${n-p}</span>`;
const diff=r=>r[10]==null||r[6]==null?null:r[6]-r[10],sgn=v=>v===0?'±0':(v>0?'+':'−')+Math.abs(v).toLocaleString('ja-JP');
const daily=(d,n)=>{const no=DAILY[0][0],l=DAILY.filter(r=>r[0]===no&&r[1]===d),J=v=>v.toLocaleString('ja-JP'),hasDay=l.every(r=>r[8]),by=hasDay?dBy:'sum',best=f=>l.reduce((a,r)=>f(r)>(a?f(a):0)?r:a,null);
  const nm=r=>r[3]>=90000?E(r[4]):`<button class="lk" data-guild="${r[3]}" data-k="war">${E(r[4])}</button>`,fact=(t,r,v)=>r?`<li><span>${t}</span><b>${nm(r)}</b><em>${v(r)}</em></li>`:'';
  const top=l.find(r=>r[8]===1),rise=best(r=>r[7]?r[7]-r[2]:0),grow=best(r=>diff(r)??0),was=d===1?'前回':'前日';
  const o=by==='day'?[...l].sort((a,b)=>a[8]-b[8]||a[2]-b[2]):l,main=r=>by==='day'?r[6]:r[5];
  const sub=r=>{const df=diff(r),up=df==null?'':`<span>単日ptは前日より <b class="dl ${df>0?'up':df<0?'dn':''}">${sgn(df)}</b></span>`;
    return by==='day'?`<span>${r[9]?`単日の順位 ${mv(r[8],r[9])} (前日${r[9]}位)`:d===1?'':'前日は50位圏外'}</span><span>合計${r[2]}位</span>${up}`
    :`<span>${r[7]?`${mv(r[2],r[7])} (${was}${r[7]}位)`:d===1?'前回は記録なし':'前日は50位圏外'}</span>${d>1&&r[6]!=null?`<span>${d}日目 ${J(r[6])}${r[8]?` (単日${r[8]}位)`:''}</span>`:''}${up}`};
  return `<ul class="dfacts">${fact('首位',l[0],()=>l[1]?`2位と ${J(l[0][5]-l[1][5])}差`:'')}${fact('単日1位',top,r=>J(r[6]))}${fact('一番順位を上げた',rise,r=>`${was}${r[7]}位から${r[2]}位へ`)}${fact('単日ptを一番伸ばした',grow,r=>`前日より ${sgn(diff(r))}`)}</ul>
  ${hasDay&&d>1?`<div class="dtabs">${[['sum','合計の順位'],['day','単日の順位']].map(([k,t])=>`<button data-dby="${k}" aria-pressed="${k===by}">${t}</button>`).join('')}</div>`:''}
  <div class="wmbox">${wm(Math.ceil(Math.min(n,l.length)/3))}<ol class="board day">${o.slice(0,n).map((r,i)=>`<li>${rk(by==='day'?r[8]:r[2])}<div>${nm(r)}<span class="dim ds">${sub(r)}</span></div><div class="pt"><b>${J(main(r))}</b><span class="dim">${i?`上と ${J(main(o[i-1])-main(r))}差`:by==='day'?'単日pt':'合計pt'}</span></div></li>`).join('')}</ol></div>`};
const dHead=(no,d)=>{const w=warOf(no);return `第${no}回 殲滅戦 <span style="white-space:nowrap">${d}日目${d===dayList().at(-1)&&d===3?'(最終日)':''}の順位</span>${w?`<small class="dim">${day(+new Date(w.start)+(d-1)*864e5)}</small>`:''}`};
const dailyTop=()=>{if(!DAILY.length||!dailyLive())return'';const d=dayList().at(-1);return `<div><div class="hl dt"><h2>${dHead(DAILY[0][0],d)}</h2><button class="more" data-jump="senmetsu:daily">50位まで見る</button></div>${daily(d,5)}</div>`};
const dailyBox=()=>{if(!DAILY.length||!dailyLive())return'';const ds=dayList(),d=ds.includes(dSel)?dSel:ds.at(-1),n=DAILY.filter(r=>r[0]===DAILY[0][0]&&r[1]===d).length;
  return `<div><h2>第${DAILY[0][0]}回のデイリー順位</h2><div class="dtabs">${ds.map(x=>`<button data-dday="${x}" aria-pressed="${x===d}">${x}日目</button>`).join('')}</div>${daily(d,dFull?n:10)}${n>10?`<p style="margin-top:16px"><button id="dfull">${dFull?'10位までに戻す':`${n}位まですべて表示`}</button></p>`:''}<p class="dim" style="margin-top:14px">合計の順位は、その日までのptの合計です。単日の順位は、その日の合計50位以内のギルドの中で付けています。${NOTE}</p></div>`};
const drawDaily=()=>{const t=$('#dtop'),b=$('#daily');if(t){t.innerHTML=dailyTop();t.hidden=!t.innerHTML}if(b){b.innerHTML=dailyBox();b.hidden=!b.innerHTML}};
// 季節イベの最終結果の枠。終了から7日間だけ出す。data/live.json の rows: 順位, ギルド番号, 名前, pt, 前回の最終順位, 同名あり, 前回の最終pt
let LIVE=null,lFull=false;
const liveBox=()=>{if(!LIVE||Date.now()<+new Date(LIVE.end)||Date.now()>=+new Date(LIVE.end)+7*864e5)return'';const l=LIVE.rows,J=v=>v.toLocaleString('ja-JP'),n=lFull?l.length:10,x=S.rounds.find(r=>r.no===LIVE.no);
  const nm=r=>r[1]>=90000?E(r[2]):`<button class="lk" data-guild="${r[1]}" data-k="season">${E(r[2])}</button>`,rise=l.reduce((a,r)=>r[4]&&r[4]-r[0]>(a?a[4]-a[0]:0)?r:a,null),grow=l.reduce((a,r)=>r[6]!=null&&r[3]-r[6]>(a?a[3]-a[6]:0)?r:a,null),fact=(h,r,v)=>r?`<li><span>${h}</span><b>${nm(r)}</b><em>${v}</em></li>`:'';
  return `<div><div class="hl dt"><h2><span style="white-space:nowrap">第${LIVE.no}回の最終結果</span><small class="dim">${x?E(x.event):''}</small></h2></div><ul class="dfacts">${fact('首位',l[0],`2位と ${J(l[0][3]-l[1][3])}差`)}${fact('一番順位を上げた',rise,rise?`前回${rise[4]}位から${rise[0]}位へ`:'')}${fact('ptを一番伸ばした',grow,grow?`前回より +${J(grow[3]-grow[6])}`:'')}</ul>
  <div class="wmbox">${wm(Math.ceil(n/3))}<ol class="board day">${l.slice(0,n).map((r,i)=>`<li>${rk(r[0])}<div>${nm(r)}<span class="dim ds"><span>${r[4]?`${mv(r[0],r[4])} (前回${r[4]}位)`:r[5]?'同じ名前のギルドがあり、前回の順位は不明':r[1]>=90000?E(S.gnote[r[1]]||'過去の回との対応は不明(改名か新規)'):'前回は100位圏外'}</span>${r[6]!=null?`<span>前回より <b class="dl ${r[3]>r[6]?'up':r[3]<r[6]?'dn':''}">${sgn(r[3]-r[6])}</b></span>`:''}</span></div><div class="pt"><b>${J(r[3])}</b><span class="dim">${i?`上と ${J(l[i-1][3]-r[3])}差`:'討伐pt'}</span></div></li>`).join('')}</ol></div>
  <p style="margin-top:16px"><button id="lfull">${lFull?'10位までに戻す':`${l.at(-1)[0]}位まですべて表示`}</button></p><p class="dim" style="margin-top:14px">「前回」は第${LIVE.no-1}回の最終結果です。ptは回ごとにボスのHPなどが違うので、伸びは目安です。${NOTE}</p></div>`};
const drawLive=()=>{const b=$('#live');if(b){b.innerHTML=liveBox();b.hidden=!b.innerHTML}};
const kindNow=()=>view()==='senmetsu'?'殲滅戦':'季節イベ';
// 追加した記録の欄は、入力できる本人か、記録があるときだけ出す
const mine=kind=>canEdit()||Object.values(add.rankings).some(r=>r.kind===kind);
const records=kind=>{const l=Object.entries(add.rankings).filter(([,r])=>r.kind===kind).sort((a,b)=>String(b[1].date).localeCompare(String(a[1].date))||a[1].rank-b[1].rank);
  const T=[['開催日','date'],['イベント','event'],['順位','rank'],['ギルド','name'],['スコア','score']];
  const cell=(r,k)=>k==='rank'?(r.rank?r.rank+'位':''):k==='score'?(r.score?Number(r.score).toLocaleString('ja-JP'):''):r[k];
  return `${l.length?`<div class="scroll"><table class="stack"><thead><tr>${T.map(t=>`<th>${t[0]}</th>`).join('')}${canEdit()?'<th></th>':''}</tr></thead><tbody>${l.map(([id,r])=>`<tr>${T.map(([n,k])=>`<td data-l="${n}">${E(cell(r,k))}</td>`).join('')}${canEdit()?`<td data-l=""><button data-edit="rankings" data-id="${E(id)}">編集</button></td>`:''}</tr>`).join('')}</tbody></table></div>`
  :`<div class="empty"><h3>追加した記録はまだありません</h3><p>${dbState==='wait'?'保存済みの記録を読み込んでいます。':dbState==='none'?'保存済みの記録を読み込めませんでした。claude.aiにログインして開くと表示されます。':kind==='殲滅戦'?'成績表にない回の順位を追加できます。同じギルド名で2回分以上たまると、推移のグラフも出ます。':'成績表にない回の順位を追加できます。'}</p></div>`}
  ${canEdit()?'<div class="links"><button class="pri" data-edit="rankings">順位を追加</button></div>':''}`};
const seasonPage=()=>`<section class="band" id="live" hidden></section><section class="band"><div><h1>季節イベのランキング</h1><div class="links" style="margin:12px 0 18px"><a class="btn" href="#tools">最大スコアの計算は便利ツールへ</a></div><p class="dim" style="margin:0 0 20px">ギルド名を押すと、そのギルドの分析が開きます。</p>${season()}</div></section>`;
// 殲滅戦の日程。公式の日程カレンダーから。終わった回は自動で消える
const day=t=>new Intl.DateTimeFormat('ja-JP',{timeZone:'Asia/Tokyo',month:'numeric',day:'numeric',weekday:'short'}).format(new Date(t));
const warDates=()=>{const l=S.warDates.filter(w=>state(w)!=='終了');return `<h2 style="margin-top:22px">開催日程</h2>${l.length?`<ul class="rows wd">${l.map(w=>`<li><b>第${w.no}回</b><span>${day(w.start)}〜${day(+new Date(w.end)-1)}</span><b class="lim ${lc(w)}">${left(w)}</b></li>`).join('')}</ul>`:'<p class="dim">次回の日程はまだ発表されていません。</p>'}<p class="dim" style="margin-top:10px">対戦は20時、21時、22時、23時のどれか1時間です。<a href="https://www.shadow-garden-mog.jp/guildbattle-calendar/" target="_blank" rel="noopener">公式の日程表からGoogleカレンダーに登録</a></p>`};
const senmetsu=()=>`<section class="band"><div><h1>魔界殲滅戦争</h1>${warDates()}${warBoss()}</div></section>
  <section class="band" id="daily" hidden></section>
  <section class="band field"><div><h2>ギルド順位</h2><p class="dim" style="margin:-6px 0 18px">ギルド名を押すと、そのギルドの分析が開きます。</p>${pickRound('war')}<div id="board" style="margin-top:18px"></div>
  <p class="dim" style="margin-top:14px">「最高順位を更新」は、100位以内の記録どうしで比べています。3日間の合計による上位100ギルドの記録です。第51回は上位50ギルドだけです。第40回は不具合があり、再開催も見送られたため記録がありません。第50回以前の開催日は、4週間周期で計算したものです。${NOTE}</p></div></section>
  <section class="band"><div><h3>お試しバトル</h3><p style="margin-top:8px;max-width:44em">エントリー、マッチング、集計の期間(3日目を除く)に、エントリー画面の左上からボスと試しに戦えます。階層レベルやバフを変えられ、新キャラを借りて使うこともできます。</p><details class="fold"><summary>過去の階層ボスの属性(確認できた回)</summary><ul class="news">${S.warBoss.map(b=>`<li>第${b.no}回 <span class="at ${b.attr}">${b.attr}属性</span> <span class="dim">有利: ${b.adv}</span></li>`).join('')}</ul></details></div></section>
  `;

// ---- ギルド分析 ----
const COL=['#3987e5','#d95926','#199e70','#c98500'],LS='kagemasu-guilds2';
let gs={kind:'season',sel:[],focus:0,range:12},find='',pick=null;
try{const v=JSON.parse(localStorage.getItem(LS));if(v?.sel?.length)gs={kind:'season',...v}}catch{}
const save=()=>{try{localStorage.setItem(LS,JSON.stringify(gs))}catch{}};
const index=rows=>{const G=new Map;for(const r of rows){let g=G.get(r[2]);if(!g)G.set(r[2],g={id:r[2],at:new Map,names:[]});g.at.set(r[0],r);const n=g.names.at(-1);if(n?.name===r[3])n.from=r[0];else g.names.push({name:r[3],from:r[0],to:r[0]})}return {rows,G,top:new Map}};
const other=()=>X[gs.kind==='war'?'season':'war'];
// もう片方の資料にしかいないギルドは、名前だけ借りて記録なしとして扱う
const G=id=>X[gs.kind].G.get(id)||{id,at:new Map,names:[],alt:other()?.G.get(id)?.names[0].name};
const known=id=>Object.values(X).some(x=>x?.G.has(id));
const tidy=()=>{gs.sel=gs.sel.filter(x=>known(x.id));if(!gs.sel.some(x=>x.id===gs.focus))gs.focus=gs.sel[0]?.id??0};
const gname=id=>{const g=G(id);return g.names[0]?.name??g.alt};
const nos=()=>{const a=rounds(gs.kind).map(r=>r.no).sort((x,y)=>x-y);return gs.range?a.slice(-gs.range):a};
const mark=(i,x,y,k=5)=>{const c=`fill="${COL[i]}" stroke="var(--bg)" stroke-width="2"`;return i===0?`<circle cx="${x}" cy="${y}" r="${k}" ${c}/>`:i===1?`<rect x="${x-k}" y="${y-k}" width="${2*k}" height="${2*k}" ${c}/>`:i===2?`<path d="M${x} ${y-k-1}L${x+k+1} ${y+k}H${x-k-1}Z" ${c}/>`:`<path d="M${x} ${y-k-2}L${x+k+2} ${y}L${x} ${y+k+2}L${x-k-2} ${y}Z" ${c}/>`};
const key=i=>`<svg class="key" width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">${mark(i,9,9)}</svg>`;
const nice=m=>{const p=10**Math.floor(Math.log10(m));return [1,2,5,10].map(k=>k*p).find(k=>k>=m)};
// 折れ線。xs:横軸の短いラベル series:[{slot,name,vals}] o:{invert,fmt,label,pick,on}
const line=(el,xs,series,o)=>{const W=el.clientWidth;if(!W)return;const H=W<520?220:280,L=46,Rr=14,T=14,B=30,n=xs.length,v=series.flatMap(s=>s.vals).filter(x=>x!=null),mx=Math.max(...v,o.invert?5:0)||1;
  const step=nice(mx/4),top=o.max??Math.ceil(mx/step)*step,X=i=>n<2?(L+W-Rr)/2:L+(W-L-Rr)*i/(n-1),Y=q=>o.invert?T+(H-T-B)*(q-1)/Math.max(1,top-1):H-B-(H-T-B)*q/top;
  const ticks=o.invert?[1,...Array.from({length:Math.floor(top/step)},(_,i)=>(i+1)*step).filter(t=>t>1&&(t-1)/top>.08)]:Array.from({length:Math.round(top/step)+1},(_,i)=>i*step),ev=Math.max(1,Math.ceil(n/((W-L)/56))),p=o.pick;
  const path=s=>{let d='',on=false;s.vals.forEach((q,i)=>{if(q==null){on=false;return}d+=(on?'L':'M')+X(i).toFixed(1)+' '+Y(q).toFixed(1);on=true});return d};
  const f=document.activeElement===el.querySelector('svg');
  el.innerHTML=`<svg width="${W}" height="${H}" role="img" tabindex="0" aria-label="${E(o.label)}。左右キーで回を移動"><g class="ax">${ticks.map(t=>`<line x1="${L}" x2="${W-Rr}" y1="${Y(t)}" y2="${Y(t)}"/><text x="${L-8}" y="${Y(t)+4}" text-anchor="end">${o.fmt(t)}</text>`).join('')}${xs.map((x,i)=>(n-1-i)%ev?'':`<text x="${X(i)}" y="${H-8}" text-anchor="${n>1&&i===n-1?'end':'middle'}">${E(x)}</text>`).join('')}</g>
  <line class="cross" x1="${X(p)}" x2="${X(p)}" y1="${T}" y2="${H-B}"/>${series.map(s=>`<path d="${path(s)}" fill="none" stroke="${COL[s.slot]}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>${s.vals.map((q,i)=>q==null||(i!==p&&n>16&&(s.vals[i-1]!=null||s.vals[i+1]!=null))?'':mark(s.slot,X(i),Y(q),i===p?6:4)).join('')}`).join('')}</svg>`;
  const g=el.firstElementChild;if(f)g.focus({preventScroll:true});
  g.onpointermove=g.onpointerdown=e=>{const i=Math.max(0,Math.min(n-1,Math.round((e.clientX-g.getBoundingClientRect().left-L)/(W-L-Rr)*(n-1))));if(i!==o.pick)o.on(i)};
  g.onkeydown=e=>{const d={ArrowLeft:-1,ArrowRight:1}[e.key];if(d){e.preventDefault();const i=Math.max(0,Math.min(n-1,p+d));if(i!==p)o.on(i)}}};
const pct=x=>x.toFixed(1)+'%',top1=n=>{const x=X[gs.kind];let m=x.top.get(n);if(m==null){m=Math.max(...x.rows.filter(r=>r[0]===n).map(r=>r[4]));x.top.set(n,m)}return m};
const ser=()=>gs.sel.map(x=>({...x,name:gname(x.id),g:G(x.id)}));
const charts=()=>{if(!$('#c-rank'))return;const a=nos(),l=ser();if(pick==null||pick>=a.length)pick=a.length-1;const no=a[pick],rd=rounds(gs.kind).find(r=>r.no===no),on=i=>{pick=i;charts()};
  $('#read').innerHTML=`<p><b>第${no}回</b> <span class="dim">${E(roundText(gs.kind,rd))}${rd.attr?'・有利属性 '+E(rd.attr):''}</span></p><ul>${l.map(s=>{const r=s.g.at.get(no);return `<li>${key(s.slot)}<b>${r?r[1]+'位':out(gs.kind,no)}</b><span>${E(s.name)}${r?`<span class="dim"> ${r[4].toLocaleString('ja-JP')}pt、1位の${pct(r[4]/top1(no)*100)}${r.length>5?`<br>${days(r)}`:''}</span>`:`<span class="dim"> ${cut(gs.kind,no)}位以内に記録なし</span>`}</span></li>`}).join('')}</ul>`;
  line($('#c-rank'),a.map(n=>n+'回'),l.map(s=>({...s,vals:a.map(n=>s.g.at.get(n)?.[1]??null)})),{invert:1,fmt:t=>t+'位',label:'順位の推移',pick,on});
  line($('#c-pt'),a.map(n=>n+'回'),l.map(s=>({...s,vals:a.map(n=>{const r=s.g.at.get(n);return r?r[4]/top1(n)*100:null})})),{max:100,fmt:t=>t+'%',label:'1位に対する討伐ptの割合の推移',pick,on})};
const avg=l=>l.reduce((a,b)=>a+b,0)/l.length;
const results=()=>{const el=$('#found');if(!el)return;const w=norm(find).trim();if(!w){el.innerHTML='';return}
  const l=[...X[gs.kind].G.values()].filter(g=>g.names.some(n=>norm(n.name).includes(w))).slice(0,8);
  el.innerHTML=l.length?l.map(g=>{const h=g.names.find(n=>norm(n.name).includes(w));const on=gs.sel.some(x=>x.id===g.id);return `<button data-add="${g.id}" ${on||gs.sel.length>3?'disabled':''}><span>${E(gname(g.id))}<span class="dim">${h.name!==gname(g.id)?` 旧名「${E(h.name)}」`:''} 第${g.names[0].to}回 ${g.at.get(g.names[0].to)[1]}位${on?'、追加済み':''}</span></span></button>`}).join('')+(gs.sel.length>3?'<p class="dim">比べられるのは4つまでです。先にどれかを外してください。</p>':''):'<p class="dim">見つかりません。上位100位に入った回があるギルドだけ探せます。</p>'};
const kinds=()=>`<div class="filters">${Object.entries(KN).map(([k,t])=>`<button data-kind="${k}" aria-pressed="${gs.kind===k}">${t}</button>`).join('')}</div>`;
const head=l=>`<section class="band"><div><p class="dim" style="margin:0 0 18px">上位100位の記録から、4つまで比べられます。名前が変わったギルドも同じギルドとして追います。</p>
  ${kinds()}
  <div class="filters">${[[12,'直近12回'],[24,'直近24回'],[0,'全期間']].map(([n,t])=>`<button data-range="${n}" aria-pressed="${gs.range===n}">${t}</button>`).join('')}</div>
  <div class="chips">${l.map(s=>`<span class="chip">${key(s.slot)}<button data-focus="${s.id}" aria-pressed="${s.id===gs.focus}">${E(s.name)}</button><button data-drop="${s.id}" aria-label="${E(s.name)}を外す">外す</button></span>`).join('')}</div>
  <label style="max-width:420px">${l.length?'比べるギルドを追加':'ギルドを選ぶ'}<input id="find" type="search" placeholder="ギルド名(旧名でも可)" value="${E(find)}"></label><div id="found"></div></div></section>`;
// ギルド分析は便利ツールの一番下。#guild で開くと、この欄まで移動する
const guildTool=()=>`<details class="tool" id="guild" data-keep="guild" ${sc.open.guild?'open':''}><summary><b>ギルド分析</b><span class="dim">順位の推移と、ギルド同士の比較</span></summary><div id="ga"></div></details>`;
const drawGa=()=>{const o=$('#ga');if(!o)return;o.innerHTML=guild();charts();results()};
const guild=()=>{if(!X[gs.kind])return `<section class="band"><div>${kinds()}<p class="dim">${loaded?'順位を読み込めませんでした。':'順位を読み込んでいます。'}</p></div></section>`;
  if(!gs.sel.length)return head([])+`<section class="band deep"><div><p>上でギルドを探して選ぶと、順位の推移のグラフと、順位が近いギルドが出ます。</p><p class="dim" style="margin-top:14px">順位表でギルド名を押しても開けます。</p><div class="links"><a class="btn" href="#season">季節イベの順位表</a><a class="btn" href="#senmetsu">殲滅戦の順位表</a></div></div></section>`;
  const a=nos(),l=ser(),f=G(gs.focus),W=gs.kind==='war',slot=l.find(s=>s.id===gs.focus).slot,rows=a.map(n=>f.at.get(n)).filter(Boolean),ranks=rows.map(r=>r[1]),lat=rounds(gs.kind)[0].no,me=f.at.get(lat),last5=ranks.slice(-5);
  const best=rows.length?rows.reduce((x,y)=>y[1]<=x[1]?y:x):null;
  const near=me?X[gs.kind].rows.filter(r=>r[0]===lat&&r[2]!==f.id&&Math.abs(r[1]-me[1])<=3):[];
  const h2h=id=>{const g=G(id);let w=0,t=0;for(const n of a){const x=f.at.get(n),y=g.at.get(n);if(x&&y&&x[1]!==y[1]){t++;if(x[1]<y[1])w++}}return t?`${w}勝${t-w}敗`:'対戦なし'};
  const attrs=W?[]:['赤','緑','黄','青','白'].map(c=>[c,a.filter(n=>S.rounds.find(r=>r.no===n).attr===c).map(n=>f.at.get(n)?.[1]).filter(Boolean)]).filter(x=>x[1].length);
  return `${head(l)}
  <section class="band deep"><div><div id="read" class="read" aria-live="polite"></div><div class="charts"><figure class="wmbox">${wm(2)}<figcaption>順位の推移</figcaption><div id="c-rank"></div></figure><figure class="wmbox">${wm(2)}<figcaption>討伐ptの推移(その回の1位を100%とした割合)</figcaption><div id="c-pt"></div></figure></div><p class="dim">グラフをなぞると、その回の数字が上に出ます。線が切れている回は100位圏外です。${W?'第40回は不具合で再開催も見送られたため、グラフに入れていません。第51回は50位までの資料です。':''}討伐ptは回によって全体の水準が違うため、割合で比べています。</p></div></section>
  <section class="band"><div><h2 style="display:flex;gap:10px;align-items:center">${key(slot)}<span>${E(gname(f.id))}</span></h2>
  <div class="stats"><div><b>${me?me[1]+'位':out(gs.kind,lat)}</b><span>最新(第${lat}回)</span></div><div><b>${best?best[1]+'位':'なし'}</b><span>最高${best?`(第${best[0]}回)`:''}</span></div><div><b>${last5.length?avg(last5).toFixed(1)+'位':'なし'}</b><span>平均順位(期間内の直近${last5.length}回)</span></div><div><b>${ranks.filter(r=>r<=50).length}/${a.length}回</b><span>50位以内</span></div></div>
  <div class="two" style="margin-top:36px"><div><h3>順位が近いギルド(第${lat}回)</h3>${near.length?`<ol class="board">${near.map(r=>{const d=r[4]-me[4],on=gs.sel.some(x=>x.id===r[2]);return `<li>${rk(r[1])}<div><b>${E(r[3])}</b><span class="dim">${d===0?'同点':d>0?`${d.toLocaleString('ja-JP')}pt上`:`${(-d).toLocaleString('ja-JP')}pt下`}。順位の勝敗 ${h2h(r[2])}</span></div><button data-add="${r[2]}" ${on||gs.sel.length>3?'disabled':''}>${on?'比較中':'比べる'}</button></li>`}).join('')}</ol><p class="dim">勝敗は、選んだ期間で両方が100位以内だった回の順位を比べたものです。</p>`:`<p class="dim">最新の回は${cut(gs.kind,lat)}位以内に入っていません。</p>`}</div>
  <div>${W?`<h3>日ごとの討伐pt(直近の記録)</h3>${rows.length?`<div class="scroll"><table><thead><tr><th>回</th><th>1日目</th><th>2日目</th><th>3日目</th></tr></thead><tbody>${rows.slice(-6).reverse().map(r=>`<tr><td>第${r[0]}回</td>${[5,6,7].map(i=>`<td>${man(r[i])}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`:'<p class="dim">この期間の記録がありません。</p>'}`:`<h3>有利属性ごとの平均順位</h3>${attrs.length?`<ul class="attr">${attrs.map(([c,v])=>`<li><span class="at ${c}">${c}</span><b>${avg(v).toFixed(1)}位</b><span class="dim">${v.length}回${v.length<3?'、回数が少ないため参考' :''}</span></li>`).join('')}</ul>`:'<p class="dim">この期間の記録がありません。</p>'}`}
  <h3 style="margin-top:30px">ギルド名の変化</h3>${f.names.length?'':`<p class="dim">${KN[gs.kind]}の100位以内に記録がありません。</p>`}<ul class="news">${f.names.map(n=>`<li>${E(n.name)} <span class="dim">第${n.from===n.to?n.to:n.from+'〜'+n.to}回</span></li>`).join('')}</ul></div></div>
  <details style="margin-top:34px"><summary>数字を表で見る</summary><div class="scroll"><table><thead><tr><th>回</th>${l.map(s=>`<th>${E(s.name)}</th>`).join('')}</tr></thead><tbody>${[...a].reverse().map(n=>`<tr><td>第${n}回</td>${l.map(s=>{const r=s.g.at.get(n);return `<td>${r?`${r[1]}位<br><span class="dim">${r[4].toLocaleString('ja-JP')}pt</span>`:out(gs.kind,n)}</td>`}).join('')}</tr>`).join('')}</tbody></table></div></details></div></section>`};
let warPick=null;
const war=()=>{const el=$('#war');if(!el)return;const l=Object.values(add.rankings).filter(r=>r.kind==='殲滅戦'&&r.rank&&r.name),ds=[...new Set(l.map(r=>r.date))].sort(),by=Map.groupBy?Map.groupBy(l,r=>r.name):l.reduce((m,r)=>m.set(r.name,[...(m.get(r.name)||[]),r]),new Map);
  const names=[...by].filter(([,v])=>new Set(v.map(r=>r.date)).size>1).sort((a,b)=>b[1].length-a[1].length||a[0].localeCompare(b[0])).slice(0,4);if(!names.length){el.innerHTML='';return}
  if(warPick==null||warPick>=ds.length)warPick=ds.length-1;const d=ds[warPick],s=names.map(([name,v],slot)=>({name,slot,vals:ds.map(x=>v.find(r=>r.date===x)?.rank??null)}));
  if(!$('#c-war'))el.innerHTML='<div id="wread" class="read"></div><figure><figcaption>順位の推移</figcaption><div id="c-war"></div></figure>';
  $('#wread').innerHTML=`<p><b>${E(d.replaceAll('-','/'))}</b></p><ul>${s.map(x=>`<li>${key(x.slot)}<b>${x.vals[warPick]?x.vals[warPick]+'位':'記録なし'}</b><span>${E(x.name)}</span></li>`).join('')}</ul>`;
  line($('#c-war'),ds.map(x=>x.slice(2,7).replace('-','/')),s,{invert:1,fmt:t=>t+'位',label:'殲滅戦の順位の推移',pick:warPick,on:i=>{warPick=i;war()}})};
const ro=new ResizeObserver(()=>{charts();war()});ro.observe(main);

const view=()=>{const h=location.hash.slice(1);return h==='ranking'?'season':h==='guild'?'tools':h||'home'};
const render=()=>{const v=view(),c=byId[v];
  main.innerHTML=c?detail(c):({home,chars,events,season:seasonPage,senmetsu,tools}[v]||home)();
  for(const a of document.querySelectorAll('nav a')){const k=a.hash.slice(1);if(k===(c?'chars':v)){a.setAttribute('aria-current','page');const n=a.parentElement;if(n.clientWidth)n.scrollLeft+=a.getBoundingClientRect().left-n.getBoundingClientRect().left-(n.clientWidth-a.offsetWidth)/2}else a.removeAttribute('aria-current')}
  if(v==='home'){tops();drawDaily()} if(v==='chars')grid(); if(v==='tools'){calc();drawO();calcD();drawG();drawGa()} if(v==='season'){board();drawLive()} if(v==='senmetsu'){board();war();drawDaily()}};
let gridY=0,last='';
const go=()=>{if(view()==='home'&&last!=='home')wall=null;if(dlg.open)dlg.close();if(last==='chars')gridY=go.y||0;render();scrollTo(0,view()==='chars'?gridY:0);last=view();if(location.hash==='#guild')jump='guild';const t=jump&&document.getElementById(jump);jump='';if(t){const o=t.closest('details');if(o)o.open=true;if(t.id==='guild')charts();t.scrollIntoView();if(t!==o)t.classList.add('hitmark')}};
addEventListener('scroll',()=>{if(view()==='chars'&&last==='chars')go.y=scrollY},{passive:true});
addEventListener('hashchange',go);
dlg.addEventListener('click',e=>{if(e.target.closest('a[href^="#"]'))dlg.close()});

const FORM={chars:F.map(([k,l])=>[k,l,'area']),
 bosses:[['boss','ボスの名前'],['attr','属性'],['hp','HP'],['score','スコアの目安'],['memo','攻略メモ','area']],
 rankings:[['date','開催日(初日)','date'],['event','イベント名'],['rank','順位','number'],['name','ギルド・名前'],['score','スコア','number']]};
const edit=(col,id)=>{const cur=(id&&add[col][id])||{},t=col==='chars'?`${byId[id].name}[${byId[id].title}]`:col==='bosses'?S.bosses.find(b=>b.id===id).event:(id?'順位を編集':kindNow()+'の順位を追加');
  dlg.innerHTML=`<form id="form"><h2 style="margin:0">${E(t)}</h2>${FORM[col].map(([k,l,ty])=>`<label>${l}${ty==='area'?`<textarea id="f-${k}" name="${k}">${E(cur[k])}</textarea>`:`<input id="f-${k}" name="${k}" type="${ty||'text'}" ${ty==='number'?'min="0" step="1"':''} ${col==='rankings'&&(k==='date'||k==='event')?'required':''} value="${E(cur[k])}">`}</label>`).join('')}
  <p class="msg" id="msg" role="status"></p><div class="row"><button class="pri" type="submit">保存</button><button type="button" id="cancel">閉じる</button>${id&&col==='rankings'?'<button type="button" id="del">削除</button>':''}</div></form>`;
  const fail=e=>{$('#msg').textContent=e&&e.code==='invalid_argument'?'保存できるのは持ち主だけです。':'保存できませんでした。もう一度試してください。';for(const b of dlg.querySelectorAll('button'))b.disabled=false};
  const run=p=>{for(const b of dlg.querySelectorAll('button'))b.disabled=true;p.then(()=>dlg.close(),fail)};
  $('#cancel').onclick=()=>dlg.close();
  if($('#del')){let armed=false;$('#del').onclick=e=>{if(!armed){armed=true;e.target.textContent='本当に削除する';return}run(db.collection(col).doc(id).delete())}}
  $('#form').onsubmit=e=>{e.preventDefault();const d={...cur};for(const [k,v] of new FormData(e.target))d[k]=v.trim();
    if(col==='rankings'){d.kind=cur.kind||kindNow();for(const k of['rank','score'])d[k]=d[k]===''?null:Number(d[k])}
    d.updated=new Date().toISOString();const c=db.collection(col);run((id?c.doc(id):c.doc()).set(d))};
  dlg.showModal()};

const keep=()=>{save();const y=scrollY;drawGa();scrollTo(0,y)};
addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;const d=b.dataset;
  if(d.goto){const t=document.querySelector(`[data-keep=${d.goto}]`);t.open=true;t.scrollIntoView({block:'start'});t.querySelector('summary').focus({preventScroll:true});return}
  if(d.sum){const x=S.bosses.find(q=>q.id===d.sum);dlg.innerHTML=`<img class="sumimg" src="img/${E(x.sum[0])}" width="${x.sum[1]}" height="${x.sum[2]}" alt="${E(x.event)}のボスとスコアのまとめ画像"><p class="dim">画像を長押し(PCは右クリック)すると保存できます。</p><div class="links"><button id="cancel">閉じる</button></div>`;$('#cancel').onclick=()=>dlg.close();dlg.showModal();dlg.scrollTop=0;return}
  if(d.ot||d.oc||d.oreset){const y=scrollY;let q;if(d.ot){ow.tab=d.ot;q=`[data-ot="${d.ot}"]`}else if(d.oc){+d.on<0?delete ow.v[d.oc]:ow.v[d.oc]=+d.on;q=`[data-oc="${d.oc}"][data-on="${d.on}"]`}else{if(ow.arm)ow.v={};q='[data-oreset]'}
    ow.arm=!!d.oreset&&!ow.arm;keepO();drawO();scrollTo(0,y);main.querySelector(q)?.focus({preventScroll:true});return}
  if(d.gk){setK(d.gk);return}
  if(d.gp){if(d.gp==='reset'){clearSim();drawSim()}else if(d.gp==='swap')swap();else doPull(d.gp);return}
  if(d.at){dc.at=d.at;for(const x of b.parentElement.children)x.setAttribute('aria-pressed',x===b);keepDc();calcD();return}
  if(d.dir){dc.dir[d.dir]*=-1;b.innerHTML=dirT(d.dir);keepDc();calcD();return}
  if(d.f){const s=flt[d.f];s.has(d.v)?s.delete(d.v):s.add(d.v);const y=scrollY;render();scrollTo(0,y);const t=$('#count').getBoundingClientRect().top;if(t<190&&innerWidth<1000&&y>200)scrollTo(0,scrollY+t-190);main.querySelector(`[data-v="${d.v}"]`)?.focus({preventScroll:true})}
  else if(d.step){const v=Math.max(0,Math.round(((num(sc.bonus)||0)+ +d.step)*100)/100);$('#bonus').value=v;setB(v)}
  else if(d.sct){sc.tab=+d.sct;calc();main.querySelector(`[data-sct="${d.sct}"]`)?.focus({preventScroll:true})}
  else if(b.id==='clear'){flt.q='';flt.attr.clear();flt.role.clear();flt.type.clear();flt.newest=false;render()}
  else if(b.id==='newest'){flt.newest=!flt.newest;render()}
  else if(b.id==='find-open'){dlg.innerHTML=`<h2 style="margin:0 0 12px">サイト内を検索</h2>${finder('キャラ・イベント・ギルド')}<div class="links"><button id="cancel">閉じる</button></div>`;$('#cancel').onclick=()=>dlg.close();dlg.showModal();dlg.querySelector('input').focus()}
  else if(d.to)document.getElementById(d.to).scrollIntoView()
  else if(d.jump){const [v,id]=d.jump.split(':');jump=id;goTo(v)}
  else if(d.totsu){totsu=+d.totsu;const y=scrollY;render();scrollTo(0,y);document.querySelector(`[data-totsu="${d.totsu}"]`)?.focus({preventScroll:true})}
  else if(d.round){const [k,n]=d.round.split(':');no[k]=+n;gq='';jump='pick';goTo(k==='war'?'senmetsu':'season')}
  else if(d.zukan){flt.q=d.zukan;flt.attr.clear();flt.role.clear();flt.type.clear();goTo('chars')}
  else if(b.id==='days'){showDay=!showDay;board();$('#days').focus({preventScroll:true})}
  else if(b.dataset.dday){dSel=+b.dataset.dday;drawDaily();$(`[data-dday="${dSel}"]`).focus({preventScroll:true})}
  else if(b.dataset.dby){const box=b.closest('#dtop,#daily');dBy=b.dataset.dby;drawDaily();box.querySelector(`[data-dby="${dBy}"]`).focus({preventScroll:true})}
  else if(b.id==='lfull'){lFull=!lFull;drawLive();if(!lFull)$('#live').scrollIntoView()}
  else if(b.id==='dfull'){dFull=!dFull;drawDaily();if(!dFull)$('#daily').scrollIntoView()}
  else if(b.id==='full'){full=!full;board();if(!full)$('#pick').scrollIntoView()}
  else if(d.guild){gs.kind=d.k||K();pick=null;gs.focus=+d.guild;gs.sel=[{id:+d.guild,slot:0}];save();if(b.closest('#ga'))keep();else{jump='guild';goTo('tools')}}
  else if(d.kind){gs.kind=d.kind;pick=null;keep()}
  else if(d.range){gs.range=+d.range;pick=null;keep()}
  else if(d.focus){gs.focus=+d.focus;keep()}
  else if(d.drop){gs.sel=gs.sel.filter(x=>x.id!==+d.drop);if(gs.focus===+d.drop)gs.focus=gs.sel[0]?.id??0;keep()}
  else if(d.add){const id=+d.add;if(gs.sel.length<4&&!gs.sel.some(x=>x.id===id)){gs.sel.push({id,slot:[0,1,2,3].find(i=>!gs.sel.some(x=>x.slot===i))});if(gs.sel.length===1)gs.focus=id;find='';keep()}}
  else if(d.edit)edit(d.edit,d.id)});
addEventListener('input',e=>{if(e.target.dataset.g){setG(e.target);return}if(e.target.dataset.d){dc[e.target.dataset.d]=e.target.value;keepDc();calcD();return}if(e.target.matches('[data-sq]')){search(e.target.nextElementSibling,e.target.value);return}if(e.target.id==='find'){find=e.target.value;results()}else if(e.target.id==='gq'){gq=e.target.value;board()}else if(e.target.id==='q'){flt.q=e.target.value;grid()}else if(e.target.id==='slide'){$('#bonus').value=e.target.value;setB(e.target.value)}else if(e.target.id==='bonus')setB(e.target.value);else if(['hp','goal','dmg'].includes(e.target.id)){sc[e.target.id]=e.target.value;calc()}});

addEventListener('change',e=>{const f=e.target;if(f.dataset.gx){gc.ex=f.checked;keepG();drawEv();return}if(f.dataset.g==='st'&&num(f.value)>=0){f.value=gc.st=jp(num(f.value));keepG();return}if(f.dataset.g)return;if(f.dataset.chk){dc[f.dataset.chk]=f.checked;keepDc();calcD();return}if(['atk','def'].includes(f.dataset.d)&&num(f.value)>=0){f.value=dc[f.dataset.d]=jp(num(f.value));keepDc();return}if(['hp','goal','dmg'].includes(f.id)&&num(f.value)>=0){f.value=sc[f.id]=jp(num(f.value));return}if(e.target.id==='hpno'){document.querySelectorAll('[data-keep]').forEach(d=>sc.open[d.dataset.keep]=d.open);pickHp(+e.target.value);const y=scrollY;render();scrollTo(0,y);$('#hpno').focus({preventScroll:true})}else if(e.target.id==='round'){no[K()]=+e.target.value;const y=scrollY;render();scrollTo(0,y);$('#round').focus({preventScroll:true})}});

// db の内容が変わったときは、入力中の画面を壊さない範囲で描き直す
const soft=()=>{const v=view();if(v==='home')return;if(v==='chars'){grid();return}if(v==='tools')return;if((v==='season'||v==='senmetsu')&&document.activeElement?.matches('#gq,#round'))return;const y=scrollY;render();scrollTo(0,y)};
(async()=>{try{
  [C,S]=await Promise.all(['data/chars.json?v=47fa136b','data/site.json?v=47fa136b'].map(async u=>{const r=await fetch(u);if(!r.ok)throw Error(u);return r.json()}));
  byId=Object.fromEntries(C.map(c=>[c.id,c]));no.season=S.rounds[0].no;no.war=S.wars[0].no;go();
  fetch('data/perf.json?v=47fa136b').then(r=>{if(!r.ok)throw 0;return r.json()}).then(j=>Object.assign(PF,j)).catch(()=>{}).then(()=>{pfDone=true;const v=view();if(v==='chars'){if(flt.q)grid()}else if(byId[v]||/c\d{3}/.test(v))soft()});
  fetch('data/live.json?v=47fa136b').then(r=>{if(!r.ok)throw 0;return r.json()}).then(j=>{LIVE=j;drawLive()}).catch(()=>{});
  fetch('data/daily.json?v=47fa136b').then(r=>{if(!r.ok)throw 0;return r.json()}).then(j=>{DAILY=j;drawDaily()}).catch(()=>{});
  Promise.all(Object.keys(X).map(k=>fetch(`data/${k}.json?v=47fa136b`).then(r=>{if(!r.ok)throw 0;return r.json()}).then(j=>{X[k]=index(j)}).catch(()=>{}))).then(()=>{loaded=true;if(X[gs.kind])tidy();view()==='tools'?drawGa():view()==='home'?tops():board()});
}catch(e){main.innerHTML='<p class="band">データを読み込めませんでした。ページを開き直してください。</p>'}})();

// ---- アプリのように使う(PWA) ----
if('serviceWorker' in navigator)navigator.serviceWorker.register('sw.js').catch(()=>{});
const isApp=matchMedia('(display-mode: standalone)').matches||navigator.standalone;
let prompter=null;
addEventListener('beforeinstallprompt',e=>{e.preventDefault();prompter=e});
if(isApp)$('#app-row').hidden=true;
$('#app-add').onclick=async()=>{if(prompter){prompter.prompt();prompter=null;return}
  const ios=/iPhone|iPad|iPod/.test(navigator.userAgent)||(/Mac/.test(navigator.userAgent)&&navigator.maxTouchPoints>1),and=/Android/.test(navigator.userAgent);
  const step=ios?['このページをSafariで開く','共有ボタン(四角から上向きの矢印)を押す','「ホーム画面に追加」を選んで、「追加」を押す']:and?['このページをChromeで開く','右上の「︙」を押す','「ホーム画面に追加」か「アプリをインストール」を選ぶ']:['このページをChromeかEdgeで開く','アドレスバーの右にあるインストールのアイコンを押す','「インストール」を選ぶ'];
  dlg.innerHTML=`<h2 style="margin:0 0 12px">ホーム画面に追加する</h2><ol class="steps">${step.map(x=>`<li>${x}</li>`).join('')}</ol><p class="dim">一度開いておくと、電波がないときも前回の内容を見られます。</p><div class="links"><button id="cancel">閉じる</button></div>`;$('#cancel').onclick=()=>dlg.close();dlg.showModal()};
// 開いたままのときは、戻ってきたときに新しい版があるか確かめて知らせる
const ver=t=>t.match(/app\.js\?v=(\w+)/)?.[1],myVer=ver(document.documentElement.innerHTML);let seen=Date.now();
document.addEventListener('visibilitychange',()=>{if(document.hidden||!myVer||Date.now()-seen<6e5)return;seen=Date.now();
  fetch('./',{cache:'no-store'}).then(r=>r.ok?r.text():'').then(t=>{const v=ver(t);if(v&&v!==myVer)$('#fresh').hidden=false}).catch(()=>{})});
$('#reload').onclick=()=>location.reload();
}
