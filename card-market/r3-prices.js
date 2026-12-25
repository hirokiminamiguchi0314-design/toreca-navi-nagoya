'use strict'
window.R3Prices=(()=>{
 const records=new WeakMap(),held=[],ttl=259200000
 // 全5タイトルとも開封頻度・取得頻度に差があるため72時間では失効させず、新しい買取表が取得・上書きされるまで「取得日時点の確定価格」として有効にする
 // 72時間を超えた価格も消さずに残し、画面側で「MM/DD 時点」表示にして最新と区別する（stale判定は従来の72時間TTLと同じ取得日時点=stamp基準）
 const noExpiryTitles=['pokemon','one_piece','yu_gi_oh','union_arena','dragon_ball'],ttlFor=t=>noExpiryTitles.includes(t)?Infinity:ttl
 const jan={"4521329462448": "product_4b00eca06337d065e8ac", "4521329462233": "product_b05079f0c583ae88ec81", "4521329431932": "product_2a54c7f20649624568b8", "4521329346038": "product_2c33f2afc91d09a4b033", "4521329361239": "product_4d36cbdb592d87334310", "4521329346182": "product_ac7e72621ef782a45959"}
 const norm=x=>String(x||'').normalize('NFKC').replace(/\s+/g,' ').trim().toLowerCase()
 const condAlias={'未開封':'未明記','シュリンク付':'シュリンク有','シュリンクあり':'シュリンク有','シュリンクなし':'シュリンク無','シュリンク無し':'シュリンク無'};
 function condMatch(pc,rc){const a=norm(pc),b=norm(rc);if(a===b)return true;const list=String(pc||'').split(/[・\/]/).map(norm);if(list.includes(b))return true;const rb=condAlias[b]||b;return list.includes(rb);}
 function matches(p,r){
   if(norm(p.n)!==norm(r.name))return false
   const pn=String(p.n||'').normalize('NFKC'), rn=String(r.name||'').normalize('NFKC')
   if(/EX/.test(pn)!==/EX/.test(rn)||/ex/.test(pn)!==/ex/.test(rn))return false
   if(p.y==='pack'||p.y==='carton')return r.product===p.id||(condMatch(p.cond,r.condition)&&(jan[r.code]===p.id||r.code===p.n))
   if(!r.code)return false
   if(p.y==='box')return r.product===p.id||(condMatch(p.cond,r.condition)&&(jan[r.code]===p.id||r.code===p.n||(r.officialSource==='torecabank'&&r.url==='https://store.torecabank.com/mail_buy_list'&&r.method==='mail_in'&&r.code==='5645'&&p.id===jan['4521329462448'])))
   if(['psa','ars'].includes(p.y)&&norm(r.condition)!==norm(p.y+p.g))return false
   if(r.rarity&&p.r&&norm(r.rarity)!==norm(p.r))return false
   const parts=norm(p.c).split(' ')
   return parts.at(-1)===norm(r.code)&&(!r.series||parts.length===1||norm(r.series)===parts[0])
 }
 const parseObserved=v=>{const s=String(v||'');return /^\d{4}-\d{2}-\d{2}$/.test(s)?Date.parse(s+'T00:00:00+09:00'):Date.parse(s)}
 function attach(data,rows){
   const byId=new Map(data.products.map(p=>[p.id,p]))
   for(const r of rows){
     const p=byId.get(r.product)
     if(!p||p.t!==r.title||p.y!==r.type||r.masterStatus!=='existing'||!matches(p,r)||!Number.isSafeInteger(r.price)||r.price<=0){
       held.push(r.product);continue
     }
     const stamp=parseObserved(r.observed)
     if(!Number.isFinite(stamp)||!/^https:\/\//.test(r.url))continue
     let sid=data.shops.findIndex(s=>s[0]===r.shop)
     if(sid<0)sid=data.shops.push([r.shop,r.region||'未確認',r.region||'未確認'])-1
     let uid=data.urls.indexOf(r.url)
     if(uid<0)uid=data.urls.push(r.url)-1
     const method=({bring_in:0,mail_in:1,both:2})[r.method]??3
     const day=new Date(stamp+32400000).toISOString().slice(0,10)
     const o=[sid,method,r.price,r.state==='confirmed'?0:r.state==='reference'?1:2,r.acceptance==='accepting'?1:['ended','closed'].includes(r.acceptance)?2:0,day,0,uid,0]
     records.set(o,{...r,stamp,accept:r.acceptance,shopName:r.shop})
     p.o.push(o)
   }
 }
 function reference(o,r,now,lim=ttlFor(r?.title)){
   if(!r)return false
   const at=r.stamp||parseObserved(r.observed),checked=r.checked||Date.parse(r.checkedAt)
   if(!(at<=now&&now-at<lim&&checked<=now&&now-checked<lim)||r.conflict||r.issue||r.superseded||r.expiry&&r.expiry<=now)return false
   if(['ended','paused','excluded','closed'].includes(r.acceptance||r.accept)||buybackAcceptance.state(r,now)!=='unknown')return false
   return r.homura===true&&r.accept==='accepting'&&r.url||r.state==='reference'&&o[3]===1&&!!r.url
 }
 function latest(rows,meta,time){
   const buckets=new Map()
   for(const o of rows){
     const r=meta(o),at=time(o)
     if(!Number.isFinite(at)||at>Date.now()||r?.superseded)continue
     const key=JSON.stringify([o[0],o[1],r?.condition||'',r?.unit||(['psa','ars','single'].includes(r?.type)?'枚':''),r?.homura?'conditional':'price'])
     const previous=buckets.get(key)
     if(!previous||at>previous.at)buckets.set(key,{o,at})
     else if(at===previous.at&&(previous.o?.[2]!==o[2]||previous.o?.[3]!==o[3]||previous.o?.[4]!==o[4]))previous.o=null
   }
   return [...buckets.values()].map(x=>x.o).filter(Boolean).sort((a,b)=>b[2]-a[2]||time(b)-time(a))
 }
 // One authoritative view for listings, calculations, store comparison and alerts.
 const meta=o=>records.get(o)||window.priorityMarket?.offerInfo(o)||window.storeFeed?.meta.get(o)
 const stamp=o=>meta(o)?.stamp||parseObserved(meta(o)?.observed||window.packFeed?.offerInfo(o)?.entry?.seen||o[5]+'T00:00:00+09:00')
 // 取得日時点(stamp)から72時間以上経過した価格（表示は残し「MM/DD 時点」バッジを付ける）
 const stale=(o,now=Date.now())=>{const t=stamp(o);return Number.isFinite(t)&&t<=now&&now-t>=ttl}
 const staleDay=o=>{const t=stamp(o);if(!Number.isFinite(t))return '';const d=new Date(t+32400000);return String(d.getUTCMonth()+1).padStart(2,'0')+'/'+String(d.getUTCDate()).padStart(2,'0')}
 const region=o=>{
   const r=meta(o),s=DATA.shops[o[0]]
   const raw=r?.region||s[2]||s[1]||''
   return r?.area||channels.area(s[0],raw)||(/^(愛知|大阪|東京)$/.test(raw)?raw:'未確認')
 }
 const local=o=>!!o&&region(o)==='愛知'&&[0,2].includes(o[1])
 const order=(a,b)=>Number(local(b))-Number(local(a))||b[2]-a[2]||stamp(b)-stamp(a)
 function classify(p,o,now=Date.now()){
   const r=meta(o),s=DATA.shops[o[0]],t=stamp(o),lim=ttlFor(p?.t)
   if(!s||!Number.isSafeInteger(o[2])||o[2]<=0||!Number.isFinite(t)||t>now||r?.product&&r.product!==p.id)return '未確認'
   const gate=r&&buybackAcceptance.state(r,now)
   if(['failed','error'].includes(r?.state))return '取得失敗'
   if(r?.state==='ended')return '受付終了'
   if(r?.expiry&&now>=r.expiry)return '期限切れ'
   if(o[4]===2||gate==='ended'||['ended','closed','paused','excluded'].includes(r?.acceptance||r?.accept)||r?.expiry&&now>=r.expiry)return '受付終了'
   if(gate==='scheduled')return '受付前'
   if(now-t>=lim||r?.superseded)return '期限切れ'
   if(r?.conflict||r?.issue||r?.masterStatus==='pending')return '未確認'
   if(r?.homura||r?.state==='reference')return reference(o,r,now,lim)?'参考価格':'未確認'
   if(r&&r.state!=='confirmed')return '未確認'
   if(!r&&o[3]===1&&o[8])return '参考価格'
   if(![0,1,2].includes(o[1])||!DATA.urls[o[7]])return '未確認'
   if(r){
     const accept=r.acceptance||r.accept,checked=r.checked||Date.parse(r.checkedAt)
     if(accept!=='accepting'||!r.condition||/未確認|未記載|未明記|不明/.test(r.condition)||!r.url||!(checked<=now&&now-checked<lim))return '未確認'
     const info=channels.inspect({...r,accept,stamp:t},s[0],r.region||s[2])
     if(info.blocked||info.flags.length)return '未確認'
   }else return '未確認'
   return '確定価格'
 }
 function historic(p,o){
   const r=meta(o),t=stamp(o),checked=r?.checked||Date.parse(r?.checkedAt)
   if(!r){
     return o[3]===0&&Number.isSafeInteger(o[2])&&o[2]>0&&/^\d{4}-\d{2}-\d{2}$/.test(o[5]||'')&&Number.isFinite(t)&&t<=Date.now()
   }
   if(r.homura||r.state!=='confirmed'||(r.product||r.p)!==p.id||!r.url||!r.condition||/未確認|不明|未記載|未明記/.test(r.condition))return false
   if(r.issue||r.conflict||r.masterStatus==='pending'||!Number.isSafeInteger(o[2])||o[2]<=0||![0,1,2].includes(o[1]))return false
   return (r.acceptance||r.accept)==='accepting'&&t<=checked&&checked<=Date.now()&&checked-t<ttlFor(p?.t)&&(!r.expiry||checked<r.expiry)
 }
 // Hide AMTAF Nagoya Osu stale prices on Mon/Tue and on Wed until a Wed update arrives.
 function hiddenByHoliday(shopName,day,now){
   if(!/AMTAF.*名古屋大須/i.test(String(shopName||'')))return false
   const j=new Date(now+32400000),wd=j.getUTCDay()
   if(wd!==1&&wd!==2&&wd!==3)return false
   const today=j.toISOString().slice(0,10)
   if(wd===3)return String(day||'')<today
   const mon=new Date(j.getTime()-(wd-1)*86400000).toISOString().slice(0,10)
   return String(day||'')<mon
 }
 function offers(p,{shop='',area='',method=''}={}){
   const now=Date.now()
   const rows=p.o.filter(o=>!records.get(o)?.historyOnly&&DATA.shops[o[0]]&&!hiddenByHoliday(DATA.shops[o[0]][0],o[5],now)&&(!shop||String(o[0])===shop)&&(!area||region(o)===area)&&(!method||(method==='unknown'?o[1]===3:[method==='mail'?1:0,2].includes(o[1]))))
   const all=latest(rows,meta,stamp),valid=[],refs=[],other=[]
   for(const o of all){
     const state=classify(p,o,now)
     if(state==='確定価格')valid.push(o)
     else if(state==='参考価格')refs.push(o)
     else other.push({o,state})
   }
   if(!area&&method!=='mail'){valid.sort(order);refs.sort(order)}
   return {all,valid,refs,other}
 }
 const syncState={phase:'価格を取得中',received:0,latest:0,count:0,held:0}
 let previous=''
 const archiveKey='cm44-confirmed-history-v1'
 const histMethods=['bring_in','mail_in','both','']
 const histAccepts=['accepting','ended','closed','']
 const histMaxChars=1200000
 function restoreHistory(data){
   try{
     const stored=JSON.parse(localStorage.getItem(archiveKey)||'[]')
     if(Array.isArray(stored)){
       attach(data,stored.filter(r=>r&&r.state==='confirmed'&&r.historyOnly))
     }else if(stored&&Array.isArray(stored.rows)){
       const tab=s=>typeof s==='string'&&s?s.split('\n'):[]
       const pids=tab(stored.products),shops=tab(stored.shops),urls=tab(stored.urls),conds=tab(stored.conditions)
       const regions=stored.regions||[],times=stored.times||[]
       const byId=new Map(data.products.map(p=>[p.id,p]))
       const out=[]
       for(const x of stored.rows){
         if(!Array.isArray(x))continue
         const [pi,si,ri,mi,ci,price,dayNum,ti,ui,ai]=x
         const pid=pids[pi]
         const p=byId.get(pid)
         if(!p)continue
         const parts=String(p.c||'').trim().split(/\s+/).filter(Boolean)
         const ds=String(dayNum||'')
         const observed=ds.length===8?ds.slice(0,4)+'-'+ds.slice(4,6)+'-'+ds.slice(6,8):''
         out.push({product:pid,title:p.t,type:p.y,name:p.n,code:parts.length?parts[parts.length-1]:(['box','pack','carton'].includes(p.y)?p.id:''),series:parts.length>1?parts[0]:'',masterStatus:'existing',shop:shops[si]||'',region:regions[ri]||'',method:histMethods[mi]??'',condition:conds[ci]||'',price,state:'confirmed',acceptance:histAccepts[ai]??'',observed,checkedAt:new Date(Number(times[ti]||0)*1000).toISOString(),url:urls[ui]||'',historyOnly:true})
       }
       attach(data,out)
     }
   }catch{syncState.history=''}
 }
 function retain(data){
   const days=new Map()
   for(const p of data.products)for(const o of p.o){
     const r=records.get(o)
     if(!r||!historic(p,o)||(!r.historyOnly&&!offers(p).valid.includes(o)))continue
     const key=JSON.stringify([p.id,r.shop,r.region,r.method,r.condition,o[5]])
     if(!days.has(key)||days.get(key).stamp<r.stamp)days.set(key,{product:r.product,shop:r.shop||'',region:r.region||'',method:r.method||'',condition:r.condition||'',price:r.price,observed:r.observed||(o[5]||''),checkedAt:r.checkedAt||'',url:r.url||'',acceptance:r.acceptance||'',stamp:r.stamp,day:o[5]})
   }
   if(!days.size)return
   const all=[...days.values()].sort((a,b)=>(b.day||'').localeCompare(a.day||'')||(b.stamp||0)-(a.stamp||0))
   const prodList=[],prodIdx=new Map(),shopList=[],shopIdx=new Map(),urlList=[],urlIdx=new Map(),regList=[],regIdx=new Map(),condList=[],condIdx=new Map(),timeList=[],timeIdx=new Map()
   const intern=(list,map,v)=>{let i=map.get(v);if(i===undefined){i=list.length;list.push(v);map.set(v,i)}return i}
   const tuples=all.map(x=>{
     const ts=Math.floor((Date.parse(x.checkedAt)||x.stamp||0)/1000)
     const ds=String(x.observed||x.day||'').replace(/-/g,'')
     const mi=histMethods.indexOf(x.method),ai=histAccepts.indexOf(x.acceptance)
     return [intern(prodList,prodIdx,x.product||''),intern(shopList,shopIdx,x.shop||''),intern(regList,regIdx,x.region||''),mi>=0?mi:3,intern(condList,condIdx,x.condition||''),x.price,Number(ds)||0,intern(timeList,timeIdx,ts),intern(urlList,urlIdx,x.url||''),ai>=0?ai:3]
   })
   const head='{"v":2,"products":'+JSON.stringify(prodList.join('\n'))+',"shops":'+JSON.stringify(shopList.join('\n'))+',"urls":'+JSON.stringify(urlList.join('\n'))+',"regions":'+JSON.stringify(regList)+',"conditions":'+JSON.stringify(condList.join('\n'))+',"times":'+JSON.stringify(timeList)+',"rows":['
   const tail=']}'
   let total=head.length+tail.length,fit=0,boundary=0
   for(let i=0;i<tuples.length;i++){
     const len=JSON.stringify(tuples[i]).length+(i?1:0)
     if(total+len>histMaxChars)break
     total+=len;fit=i+1
     if(i===tuples.length-1||tuples[i][6]!==tuples[i+1][6])boundary=fit
   }
   const keepN=fit>=tuples.length?tuples.length:(boundary||fit)
   const save=n=>{
     if(n<=0)return false
     const body=head+tuples.slice(0,n).map(t=>JSON.stringify(t)).join(',')+tail
     try{localStorage.setItem(archiveKey,body);syncState.history='';return true}catch{return false}
   }
   if(save(keepN))return
   for(const frac of [0.5,0.25,0.1])if(save(Math.max(1,Math.floor(keepN*frac))))return
   syncState.history=''
 }
 function replace(data,feed){
   if(!Array.isArray(feed?.prices))return false
   const id=JSON.stringify([feed.prices,feed.acceptance,feed.patrol])
   const changed=id!==previous
   if(changed){
     for(const p of data.products)for(let i=p.o.length-1;i>=0;i--)if(records.has(p.o[i]))p.o.splice(i,1)
     held.length=0
     attach(data,feed.prices)
     restoreHistory(data)
     retain(data)
     previous=id
   }
   Object.assign(syncState,{phase:changed?'取得完了':'更新なし',received:Date.now(),count:feed.prices.length-held.length,held:(feed.heldCount||0)+held.length,latest:feed.prices.reduce((t,r)=>Math.max(t,Date.parse(r.checkedAt)||0),0)})
   return changed
 }
 function info(){
   const fmt=t=>new Date(t).toLocaleString('ja-JP',{timeZone:'Asia/Tokyo',month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'})
   const x=syncState
   return x.phase+(x.history?' ／ '+x.history:'')+(x.held?' ／ 照合保留 '+x.held+'件':'')+(x.received?'　最終同期 '+fmt(x.received)+' JST':'')+(x.latest?' ／ 巡回確認 '+fmt(x.latest):'')
 }
 function notify(){window.dispatchEvent(new Event('cm-price-status'))}
 window.addEventListener('cm-shared-prices',()=>{replace(DATA,priceIntake.snapshot());notify()})
 window.addEventListener('cm-price-failed',()=>{syncState.phase='取得失敗';notify()})
 window.addEventListener('cm-price-same',()=>{syncState.phase='更新なし';syncState.received=Date.now();notify()})
 return {historic,records,held,attach,reference,latest,meta,stamp,region,local,classify,offers,info,syncState,replace,ttlFor,noExpiryTitles,stale,staleDay,staleTtl:ttl}
})()
