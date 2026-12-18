(()=>{
const {db,products,by,shops,region,state,current,posted}=marketDB;
const clean=s=>String(s||'').normalize('NFKC').trim().toLowerCase().replace(/\s/g,'');
const alias=new Map(),historic=new Map(),productsByGroup=new Map();
for(const g of db.boxAliases){
 for(const n of [g.name,...g.aliases]){
  const key=g.title+'|'+clean(n);
  if(!alias.has(key))alias.set(key,g);else if(alias.get(key)!==g)alias.set(key,null)
 }
}
function kind(p){
 if(p.y!=='pack')return p.y;
 return /バラパック|1パック|パック単価/.test(p.n+p.cond)&&!/BOX|セット|収録|カートン/i.test(p.n+p.cond)?'loose':'unknown'
}
function name(p){
 if(p.y!=='box'&&kind(p)!=='loose')return p.n;
 const g=alias.get(p.t+'|'+clean(p.n));
 if(g&&(!/初版|第.版|限定|カートン|セット|プロモ|海外|ケース|特典/.test(p.n)||p.n===g.name))return g.name;
 return kind(p)==='loose'?p.n.replace(/\s*バラパック.*$/,''):p.n
}
function group(p){
 if(p.y!=='box'&&kind(p)!=='loose')return p.id;
 return p.t+'|'+clean(name(p))
}
for(const p of products.values()){
 let k=group(p);if(!productsByGroup.has(k))productsByGroup.set(k,[]);productsByGroup.get(k).push(p)
}
for(const x of db.old){
 let [p,t,y,n,c,s,r,condition,shop,label,reg,method,price,st,accept,time,url]=x;
 if(!price||!time||!products.has(p))continue;
 const stamp=Date.parse(/Z$|[+-]\d\d:\d\d$/.test(time)?time:time+'+09:00');
 if(!stamp)continue;
 if(!historic.has(p))historic.set(p,[]);
 historic.get(p).push({p,shop,condition,method,price,stamp,url,accept,state:st,old:true,oldName:label,oldRegion:reg})
}
function columns(p){
 if(p.y!=='box')return [p.y==='pack'?'パック':'買取'];
 if(p.t==='pokemon')return ['シュリあり','シュリなし','バラパック'];
 return p.t==='yu_gi_oh'?['BOX']:['BOX','バラパック']
}
function col(p,r){
 if(p.y==='pack')return kind(p)==='loose'?'バラパック':'不明';
 if(p.y!=='box')return '買取';
 const s=clean(r.condition);
 if(/開封済|カートン|空箱|箱のみ|セット売|ケース単位|訳あり|ジャンク|再シュリンク|シュリンク有無/.test(s))return '不明';
 if(p.t==='pokemon'){
  let y=/シュリンク(有|付|あり)|シュリあり/.test(s),n=/シュリンク(無|なし)|シュリなし/.test(s);
  return y===n?'不明':y?'シュリあり':'シュリなし'
 }
 if(/テープ無|テープなし|シール無|シールなし/.test(s))return 'テープなし';if(p.t==='yu_gi_oh')return 'BOX';
 return /未開封|テープ付|テープ有|シール付|シュリンク付|シュリンク有/.test(s)&&!/テープ無|テープなし|シール無|開封可/.test(s)?'BOX':'不明'
}
const museum=new Map();
for(const raw of db.regionalHistory){
 const r={...raw,unit:({'未開封BOX':'BOX','バラ単価':'バラパック'})[raw.unit]||raw.unit};
 const k=r.title+'|'+clean(r.name);
 if(!museum.has(k))museum.set(k,[]);
 museum.get(k).push(r)
}
function inArea(r,area){
 const name=shops.get(r.shop)?.name||r.shopName||r.oldName||'';
 if(area==='愛知'&&r.synced&&r.expoReference)return true;
 if(area==='通販')return ['mail_in','both'].includes(r.method);
 if(r.method==='mail_in')return false;
 return channels.area(name,r.oldRegion||shops.get(r.shop)?.region)===area
}
function prices(p,items,scope){
 const used=new Set(),seen=new Set(),pool=[],history=[];
 for(const x of items){
  if(used.has(x.id))continue;used.add(x.id);
  for(const r of [...by.get(x.id)||[],...historic.get(x.id)||[]]){
   if(!scope(r)||!r.price||!r.stamp||r.stamp>Date.now())continue;
   let k=[r.p,r.shop,r.method,r.condition,r.stamp,r.price,r.url].join('|');
   if(seen.has(k))continue;seen.add(k);
   let unit=col(x,r);
   if(p.y==='pack'&&unit==='バラパック')unit='パック';
   const label=r.synced?'参考価格・受付未確認':r.old?'保存履歴':state(r);
   const v={...r,unit,label,eligible:!r.old&&current(r),board:!r.old&&posted(r),shopName:shops.get(r.shop)?.short||shops.get(r.shop)?.name||r.oldName};
   pool.push(v);
   if(r.method!=='unknown'&&!r.synced&&r.state!=='unconfirmed'&&!r.issue&&!r.conflict&&r.accept!=='ended'&&r.state!=='ended'&&unit!=='不明')history.push(v)
  }
 }
 if(p.y==='box'){
  for(const v of museum.get(group(p))||[]){
   if(!scope(v)||v.stamp>Date.now())continue;
   if(v.unit==='バラパック'&&!/バラパック|1パック/.test(v.original+v.condition))continue;
   const key=[v.unit,v.shopName,v.price,v.stamp,v.method].join('|');
   if(seen.has(key)||!v.closed&&pool.some(x=>x.unit===v.unit&&x.price===v.price&&x.stamp===v.stamp&&x.url===v.url))continue;
   seen.add(key);
   let r={...v,label:v.closed?'受付停止時の履歴':'鮮度切れ',shop:'archive:'+v.shopName};
   pool.push(r);if(!v.closed&&v.accept!==2&&v.method!=='unknown')history.push(r)
  }
 }
 const cols=columns(p).map(unit=>{
  const list=pool.filter(v=>v.unit===unit&&!v.conflict&&!v.issue&&v.accept!=='ended'&&v.state!=='ended');
  const live=list.filter(v=>(v.eligible||v.board)&&v.state==='confirmed'&&v.accept==='accepting'&&Date.now()-v.stamp<259200000).sort((a,b)=>b.price-a.price||b.stamp-a.stamp);
  const pick=live[0];const past=list.filter(v=>v.label==='鮮度切れ'||v.label==='受付停止時の履歴').sort((a,b)=>b.stamp-a.stamp||b.price-a.price)[0];
  const days=new Map();
  for(const v of history.filter(x=>x.unit===unit)){
   const date=new Date(v.stamp+32400000).toISOString().slice(0,10);
   if(!days.has(date)||days.get(date).price<v.price)days.set(date,v)
  }
  const series=[...days.values()].sort((a,b)=>a.stamp-b.stamp);
  let prior=pick&&series.filter(v=>Math.floor((v.stamp+32400000)/86400000)<Math.floor((pick.stamp+32400000)/86400000)).at(-1);
  return {unit,pick,past,series,delta:prior?pick.price-prior.price:null,percent:prior?(pick.price-prior.price)*100/prior.price:null}
 });
 return {cols,pool:pool.sort((a,b)=>Number(b.board||b.eligible)-Number(a.board||a.eligible)||b.stamp-a.stamp||b.price-a.price),history}
}
window.quotes={inArea,group,kind,name,prices,columns,productsByGroup}
})();
