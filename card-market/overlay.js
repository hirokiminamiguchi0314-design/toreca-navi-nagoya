window.storeFeed=(()=>{
 const data=window.storeRows,items=new Map(DATA.products.map(p=>[p.id,p])),shops=new Map(data.shops.map(s=>[s.id,s])),product=new Map(data.products.map(p=>[p.id,p]));
 const meta=new WeakMap(),urls=new Map(DATA.urls.map((u,i)=>[u,i])),site=new Map(),links=new Map(),source=DATA.sources.push('保存済み買取表・条件確認用')-1;
 for(let r of data.prices){
  const x=product.get(r.p),s=shops.get(r.shop);
  if(!x||!s||!r.price||!r.stamp||r.stamp>Date.now())continue;
  let p=items.get(r.p);
  if(p&&(x.t!==p.t||x.n!==p.n))continue;
  if(!p){
   p={...x,y:x.y==='graded'?(x.company==='ARS'?'ars':'psa'):x.y,h:null,ref:null,o:[],miss:x.c?0:2,newest:'',ended:false};
   items.set(x.id,p);DATA.products.push(p)
  }
  const method={bring_in:0,mail_in:1,both:2}[r.method]??3;
  const area=channels.area(s.name,s.region),day=new Date(r.stamp+32400000).toISOString().slice(0,10);
  if(!site.has(s.id)){
   const idx=DATA.shops.findIndex(q=>q[0]===s.name);
   site.set(s.id,idx>=0?idx:DATA.shops.push([s.name,area||'未確認',s.region])-1)
  }
  if(!urls.has(r.url))urls.set(r.url,DATA.urls.push(r.url)-1);
  const idx=site.get(s.id),u=urls.get(r.url);
  let offer=p.o.find(v=>v[0]===idx&&v[1]===method&&v[2]===r.price&&v[5]===day&&v[7]===u&&!meta.has(v));
  if(!offer){
   offer=[idx,method,r.price,1,r.accept==='ended'?2:0,day,source,u,0];p.o.push(offer)
  }
  const record={...r,name:p.n,code:p.c,series:p.s,rarity:p.r,shopName:s.name,region:s.region,area,observed:new Date(r.stamp).toISOString(),product:p.id};
  meta.set(offer,record);links.set(r,offer);
  if(day>(p.newest||''))p.newest=day
 }
 function rows(){
  const map=new Map();
  function add(name,region,method,r,linked,kind){
   const a=channels.area(name,region);
   let key=[name,method].join('|');
   if(!map.has(key))map.set(key,{name,region,method,area:a,count:0,valid:0,shown:0,last:0,why:{},list:[]});
   let v=map.get(key);if(!r)return;
   const state=channels.inspect(r,name,region);
   v.count++;v.shown+=+linked;v.last=Math.max(v.last,r.checked||r.stamp||0);
   const ok=linked&&!state.blocked&&r.state==='confirmed'&&r.accept==='accepting'&&r.url&&(state.walk||state.mail);
   if(ok)v.valid++;
   let reason=linked?state.label:'商品照合保留';
   v.why[reason]=(v.why[reason]||0)+1;
   if(linked)v.list.push({r,reason,kind})
  }
  for(const r of data.prices){
   let s=shops.get(r.shop);if(!s)continue;
   add(s.name,s.region,r.method,r,links.has(r),'保存表')
  }
  for(const p of DATA.products)if(!items.has(p.id))items.set(p.id,p);
  for(const r of priceIntake.visible()){
   if(!r.product||!r.price)continue;
   add(r.shop,r.region||'',r.method||'unknown',{...r,p:r.product,stamp:Date.parse(r.observed),checked:Date.parse(r.checkedAt),accept:r.acceptance},items.has(r.product),r.officialSource?'巡回':'画像・X')
  }
  for(const s of [...data.shops,...data.directory.map(r=>({name:r.formal_shop_name,region:r.region}))]){
   if(s.name&&s.name!=='未確認'&&![...map.values()].some(v=>v.name===s.name))add(s.name,s.region,'unknown')
  }
  return [...map.values()]
 }
 return {meta,items,links,rows}
})();
