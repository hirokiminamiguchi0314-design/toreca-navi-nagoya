window.approvedMarket=function({sale36,fifoAlloc,sortedLots,lotAvail,lotCost,todayISO,P,SHOPS,IMG,TITLES,esc:h,box36,meta36,latest36,confirmed36,fresh36,invPeek,invTotals,searchHit}){
 const ids=new Set(P.map(p=>p.id))
 const normImgName=s=>(s||'').normalize('NFKC').replace(/[\s　・\-/()（）【】\[\]]+/g,'')
 const normImgKey=s=>normImgName(s).toLowerCase()
 const stripSetCode=(c,sc)=>{const s=String(c||'').trim();if(sc&&s.toUpperCase().startsWith(String(sc).toUpperCase()+' '))return s.slice(String(sc).length+1).trim();const m=s.match(/^[A-Za-z][A-Za-z0-9\-]{1,7}\s+(\d.*)$/);return m?m[1].trim():s}
 const exCaseOk=(hay,q)=>{
   const qn=String(q||'').normalize('NFKC')
   if(!/(?:EX|ex)/.test(qn))return true
   const hn=String(hay||'').normalize('NFKC')
   return qn.trim().split(/\s+/).filter(Boolean).every(w=>(!/EX/.test(w)||/ex/.test(w)||/EX/.test(hn))&&(!/ex/.test(w)||/EX/.test(w)||/ex/.test(hn)))
 }
 const imgById=new Map(), imgByNC=new Map(), imgByNR=new Map()
 const regImg=(ep)=>{
   if(!ep.priorityImage)return
   imgById.set(ep.id,ep.priorityImage)
   if(ep.n&&ep.c){
     const pc=stripSetCode(ep.c,ep.setCode)
     imgByNC.set(ep.t+'|'+normImgName(ep.n)+'|'+normImgKey(ep.c),ep.priorityImage)
     if(pc)imgByNC.set(ep.t+'|'+normImgName(ep.n)+'|'+normImgKey(pc),ep.priorityImage)
     if(ep.setCode)imgByNC.set(ep.t+'|'+normImgName(ep.n)+'|'+normImgKey(ep.setCode+' '+ep.c),ep.priorityImage)
   }
   if(ep.n&&ep.r&&ep.r!=='未確認'&&!imgByNR.has(ep.t+'|'+normImgName(ep.n)+'|'+normImgKey(ep.r)))imgByNR.set(ep.t+'|'+normImgName(ep.n)+'|'+normImgKey(ep.r),ep.priorityImage)
 }
 for(const ep of P)if(ep.y==='single')regImg(ep)
 for(const ep of (window.CM_MASTER_EXTENSION||[]))regImg(ep)
 for(const p of P){
   p.__cdOrigImg=p.priorityImage||''
   if(!p.priorityImage){
     const pc=stripSetCode(p.c,p.setCode)
     const codeFromN=(!pc&&(p.y==='psa'||p.y==='ars'))?(String(p.n||'').match(/(\d{1,4}\/[A-Za-z0-9\-]+)/)?.[1]||''):''
     const nameClean=codeFromN?String(p.n||'').replace(codeFromN,'').replace(/\bPROMO\b/gi,''):p.n
     const byExact=imgById.get(p.id)||imgByNC.get(p.t+'|'+normImgName(p.n)+'|'+normImgKey(p.c))||(pc?imgByNC.get(p.t+'|'+normImgName(p.n)+'|'+normImgKey(pc)):'')||(codeFromN?imgByNC.get(p.t+'|'+normImgName(nameClean)+'|'+normImgKey(codeFromN)):'')
     const noCode=!pc||/未確認|期/.test(pc)
     p.priorityImage=byExact||(noCode&&p.r&&p.r!=='未確認'?imgByNR.get(p.t+'|'+normImgName(p.n)+'|'+normImgKey(p.r)):'')||''
     if(!p.__cdOrigImg&&p.priorityImage&&(p.y==='psa'||p.y==='ars'))p.__cdRawImg=true
   }
 }
 const master=P.concat((window.CM_MASTER_EXTENSION||[]).filter(p=>!ids.has(p.id)).map(p=>({...p,masterOnly:true,o:[]})))
 const host=document.createElement('div')
 document.body.append(host)
 for(const el of document.body.children)if(el!==host)el.style.setProperty('display','none','important')
 document.body.style.cssText='display:block;background:#faf5e7;margin:0;padding:0;overflow:auto'
 const root=host.attachShadow({mode:'open'})
 root.innerHTML='<link rel="stylesheet" href="approved.css?v=20270101c"><div id="app"></div>'
 const app=root.querySelector('#app'), u=new URLSearchParams(location.search), page=Number(u.get('cm'))
 const archiveRequested=u.get('archive')==='1'
 const scoped=[1,2,3,4,5,6,7,8,11,12,13,14,16,18,19,21,42,43,44,45,46,47,48,49,53,56,57].includes(page)
 const f7DefaultScope=[42,44,46,47,48,56,57].includes(page)
 const capDefaulted=page===2&&!u.has('cap')&&!u.get('q')
 const autoScopeDefault=page===2&&!u.has('region')&&!u.has('method')&&!u.has('fb')&&!u.has('state')&&!u.has('tab')&&!u.has('q')
 if(archiveRequested&&!u.has('hmethod'))u.set('hmethod',u.get('method')||(f7DefaultScope?'':'bring'))
 if(scoped){
   if(!u.has('region'))u.set('region',u.get('method')==='mail'?'':'愛知')
   if(!f7DefaultScope&&!u.has('method'))u.set('method','bring')
   if(page===2&&!u.has('cap')&&!u.get('q'))u.set('cap','1000')
 }
 if(!archiveRequested&&page!==6&&page!==47&&u.get('region')==='未確認'&&u.get('method')==='bring'&&u.get('state')!=='reference')u.set('method','')
 const get=k=>archiveRequested&&k==='method'?u.get('hmethod')||'':k==='shop'&&u.has('shopName')?String(SHOPS.findIndex(s=>s[0]===u.get('shopName'))):u.get(k)||'', title=get('t'), query=get('q'), product=get('id')
 const types={box:'BOX',carton:'カートン',pack:'バラパック',single:'シングル',psa:'PSA',ars:'ARS'}
 const titles=Object.keys(TITLES), money=n=>Number.isFinite(n)?'¥'+n.toLocaleString('ja-JP'):'¥—'
 const freshLabel=t=>'取得した最新買取表の確定価格'
 const bestRule=t=>'最高買取は'+freshLabel(t)+'のみ'
 // 72時間を超えた価格は消さずに「MM/DD 時点」バッジで最新と区別する（R3Prices.staleは従来の72時間TTLを取得日時点=stamp基準で判定）
 const staleTag=(o,cls='')=>o&&R3Prices.stale(o)?`<span class="staleTag${cls?' '+cls:''}" title="取得から72時間を超えた価格です（新しい買取表が届くまで有効）">${R3Prices.staleDay(o)} 時点</span>`:''
 const pages={5:['差益レーダー','PROFIT RADAR'],6:['差益詳細','PROFIT DETAIL'],1:['HOME'],2:['シングル相場','SINGLE MARKET'],3:['需要レーダー','DEMAND RADAR'],4:['需要詳細','DEMAND DETAIL'],7:['在庫管理','INVENTORY'],12:['CARD DATABASE','TRADING CARD CATALOG'],13:['収録弾別カード一覧','CARD DATABASE'],14:['カード詳細','CARD DATABASE'],42:['BOX相場','BOX MARKET'],43:['BOX相場 詳細','BOX DETAIL'],44:['PSA・ARS相場','GRADED MARKET'],45:['鑑定品詳細','GRADED DETAIL'],46:['店舗比較','SHOP COMPARE'],47:['店舗詳細','SHOP DETAIL'],56:['共通検索','GLOBAL SEARCH'],57:['共通検索 結果','SEARCH RESULTS']}
 const route=(n,extra={},keep=false)=>{
   const v=keep?new URLSearchParams(u):new URLSearchParams(title?{t:title}:{})
   v.set('cm',n)
   for(const [k,x] of Object.entries(extra))if(x!==null&&x!==undefined&&(x!==''||['region','method','hmethod'].includes(k)))v.set(k,x);else v.delete(k)
   if('shop' in extra){
     if(extra.shop!==''&&extra.shop!=null&&SHOPS[extra.shop])v.set('shopName',SHOPS[extra.shop][0])
     else v.delete('shopName')
   }
   return 'market.html?'+v
 }
 /* ===== cm=2 愛知・店頭0件のときだけ初回表示を全国（全方法）へ自動フォールバック ===== */
 const autoFbState={checked:false}
 const autoFbActive=()=>page===2&&u.get('fb')==='1'&&get('region')===''&&get('method')===''
 const autoFbSwitch=()=>{u.set('region','');u.set('method','');u.set('fb','1')}
 const autoFbBackHref=()=>route(2,{region:'愛知',method:'bring',fb:null,shop:null},true)
 const autoFbBanner=()=>autoFbActive()?`<div class="sAutoFb" role="status"><span class="sAutoFbMsg"><b>愛知・店頭</b>は現在0件のため、<b>全国</b>を表示しています</span><a class="sAutoFbBack" href="${h(autoFbBackHref())}">愛知・店頭に戻す</a></div>`:''
 const old=(mode,p)=>'market.html?'+new URLSearchParams({mode,title:p?.t||title,product:p?.id||'',region:get('region'),method:get('method'),condition:p?.cond||'',company:p?.company||p?.y||'',grade:p?.g||''})
 const link=(url,label,c='')=>`<a class="${c}" href="${h(url)}">${label}</a>`
 const bar=(n,name)=>`<h2 data-no="0${n}">${h(name)}</h2>`
 const card=x=>`<div class="card">${x||'<p>該当するデータがありません</p>'}</div>`
 const note=x=>`<div class="note">${x}</div>`
 const chips=(k,items)=>'<div class="chips">'+Object.entries(items).sort(([a],[b])=>Number(b===''||b==='all')-Number(a===''||a==='all')).map(([v,label])=>`<button type="button" data-key="${k}" data-value="${h(v)}" class="${get(k)===v?'active':''}">${h(label)}</button>`).join('')+'</div>'
 // 期間ボタンは 7日間 → 30日間 → 90日間 → 全期間 の順（数値キーの自動ソートを避けるため配列で並べる）
 const rangeChips=(curArg)=>{const cur=curArg!==undefined?curArg:(get('range')||'');return '<div class="chips">'+[['7','7日間'],['30','30日間'],['90','90日間'],['0','全期間']].map(([v,label])=>`<button type="button" data-key="range" data-value="${v}" class="${cur===v?'active':''}">${label}</button>`).join('')+'</div>'}
 const select=(k,label,items)=>`<select aria-label="${label}" data-key="${k}"><option value="">${label}：すべて</option>${[...new Set(items.filter(Boolean))].sort().map(x=>`<option ${get(k)===x?'selected':''}>${h(x)}</option>`).join('')}</select>`
 const nav=[[1,'⌂','HOME'],[56,'⌕','検索'],[46,'▦','店舗'],[5,'↗','差益'],[7,'▤','在庫']]
 const side='<aside><b></b>'+titles.map((t,i)=>link(route([1,2,3,5,7,8,9,10,11,12,13,14,32,34,35,42,44,46,48,56,57].includes(page)?page:1,{t:title===t?'':t,id:'',set:'',shop:''},true),`<i>0${i+1}</i><span>${['ポケカ','ワンピース','遊戯王','ユニアリ','ＤＢ'][i]}</span>`,title===t?'on':'')).join('')+'</aside>'
 const bottom='<nav>'+nav.map(([n,i,label])=>link(route(n),`<b>${i}</b>${label}`,page===n||(n===7&&([8,9,10,11].includes(page)||(page>=15&&page<=17)||[26,27,28,50].includes(page)||(page>=51&&page<=53)))||(n===1&&[2,3,42,44,48].includes(page))||(page===57||page===12||page===13||page===14)&&n===56||page===47&&n===46||(page>=18&&page<=19)&&n===5||(page>=20&&page<=25)&&n===1?'on':'')).join('')+'</nav>'
 const brand=`<div class="flex"><a class="brand" href="${route(1)}">CARD MARKET<sub>TRADING CARD PRICE & INVENTORY</sub></a>${link(route(56),'⌕')}　${link('market-alert.html','♧')}</div>`
 const menu=(n,label)=>link(typeof n==='number'?route(n):n,label,'row')
 function homePrices(){
   const groups=[['愛知・店頭',{region:'愛知',method:'bring'}],['大阪・店頭',{region:'大阪',method:'bring'}],['東京・店頭',{region:'東京',method:'bring'}],['郵送',{method:'mail',region:''}]]
   return '<div class="card homeRegions">'+groups.map(([name,params])=>{
     let confirmed=0,refs=0
     for(const p of P){
       if(title&&p.t!==title)continue
       const x=R3Prices.offers(p,{area:params.region,method:params.method})
       confirmed+=Number(!!x.valid.length)
       refs+=Number(!!x.refs.length)
     }
     return `<a class="hrChip" href="${h(route(57,params))}"><span class="hrTop"><b>${h(name)}</b><em class="hrN">${confirmed.toLocaleString('ja-JP')}</em></span><small>確定商品${refs?' ／ 参考 '+refs.toLocaleString('ja-JP')+'商品':''}</small><i aria-hidden="true">›</i></a>`
   }).join('')+'</div>'
 }
 const homeHero=`<div class="homeHero"><a href="${h(route(2))}"><span><b>シングル相場</b><small>カードの最高買取を比較</small></span><i aria-hidden="true">›</i></a><a href="${h(route(42))}"><span><b>BOX相場</b><small>未開封BOX・カートン</small></span><i aria-hidden="true">›</i></a></div>`
 const home=()=>brand+homeHero+homePrices()+`<div class="black" data-bg="ALERT"><h1>MARKET ALERT</h1>${menu('market-alert.html','↗　買取強化・価格上昇')}${menu('market-alert.html','♧　新着買取情報')}</div><h2>分析レーダー</h2><div class="homeRadar">${card(menu(48,'↗　PRICE RADAR'))}${card(menu(3,'◎　需要レーダー'))}${card(menu(5,'↗　差益レーダー'))}</div><div class="grid"><section><h3>相場・比較</h3>${menu(42,'◇　BOX')}${menu(2,'▱　シングル')}${menu(44,'♢　PSA・ARS')}${menu(46,'▦　店舗比較')}</section><section><h3>管理</h3>${menu(12,'▤　CARD DB')}${menu(7,'▤　在庫管理')}${menu(50,'▣　売却管理')}${menu(32,'▦　抽選・予約')}</section></div>`
 const setOf=p=>p.s||p.setCode||box36(p)?.set||''
 const dates=new Map();let dateCache=new WeakMap()
 addEventListener('cm-shared-prices',()=>{dateCache=new WeakMap()})
 const normSet=x=>String(x||'').normalize('NFKC').trim().toUpperCase()
 for(const [name,v] of Object.entries(window.pokemonBoxCatalog||{})){
   for(const id of [v.set,name].filter(Boolean))if(v.release)dates.set(normSet(id),v.release)
 }
 function released(p){
   if(dateCache.has(p))return dateCache.get(p)
   const ids=[p.setCode,p.s,p.s?.split(' ')[0],p.c?.split(' ')[0],p.y==='box'?p.n:'',...(p.o||[]).map(o=>meta36(o)?.series)].filter(Boolean)
   const day=[p.rel,p.t==='pokemon'&&ids.map(k=>dates.get(normSet(k))).find(Boolean),p.y==='box'&&box36(p)?.release].find(d=>/^\d{4}-\d{2}-\d{2}$/.test(d))||''
   dateCache.set(p,day);return day
 }
 const recentFirst=(a,b)=>released(b).localeCompare(released(a))
 function gain(x){
   const inv=invPeek(x.p),lot=inv&&sortedLots(inv).find(l=>lotAvail(inv,l)>0)
   if(!x.valid.length||!lot||!Number.isFinite(lot.unit))return -Infinity
   return x.valid[0][2]-lotCost(lot)/lot.qty
 }
 const kind=p=>/カートン/.test(p.n+' '+(p.cond||''))?'carton':p.y==='pack'&&/BOX|ボックス/i.test(p.cond||'')&&!/バラ|1パック/.test(p.cond||'')?'box':p.y
 const time=R3Prices.stamp,area=R3Prices.region
 function bulkInfo(){
   const rows=storeRows.bulk.filter(r=>r.source_url&&r.checked_at&&r.unit&&r.unit_price_yen&&(!title||({pokemon:/ポケモン/,one_piece:/ワンピース|ONE PIECE/,dragon_ball:/ドラゴンボール/,union_arena:/UNION ARENA/,yu_gi_oh:/遊戯王/})[title]?.test(r.title))&&(!get('region')||r.region?.includes(get('region')))&&(!get('method')||(get('method')==='mail'?r.region?.includes('郵送'):get('method')==='bring'&&/愛知|大阪|東京/.test(r.region))))
   if(!rows.length)return ''
   return '<details><summary>まとめ買取・最低保証の過去資料（現在価格の対象外）</summary>'+rows.map(r=>card('<b>'+h(r.shop)+' ／ '+h(r.region)+'</b><br>'+h([r.title,r.series_regulation,r.category].filter(Boolean).join(' '))+'<br>'+h(r.unit_price_yen)+'円 ／ '+h(r.unit)+'<br>'+h([r.quantity_limit,r.condition,r.exclusions,r.deadline,r.checked_at].filter(Boolean).join(' ／ '))+(/^https:\/\//.test(r.source_url)?menu(r.source_url,'掲載元'):'') )).join('')+'</details>'
 }
 function reviewPrices(){
   const pending=get('region')==='愛知'&&get('method')==='bring'
   const rows=[]
   for(const p of P.filter(match)){
     const x=offers(p)
     if(x.refs.length)rows.push({p,o:x.refs[0],branch:false})
     if(pending&&!get('shop')){
       const o=R3Prices.offers(p,{area:'未確認',method:'bring'}).refs.find(o=>meta36(o)?.officialSource==='otakarasouko')
       if(o)rows.push({p,o,branch:true})
     }
   }
   rows.sort((a,b)=>a.o[2]-b.o[2])
   return rows.length?'<details><summary>参考表を確認・単価の低い順（集計対象外） '+rows.length+'件</summary>'+card(rows.map(({p,o,branch})=>menu(route(6,{id:p.id,...(branch?{region:'未確認',method:'bring'}:{})},true),h(p.n+' '+(p.r||'')+' '+(p.c||''))+'<br>'+shopLabel(o)+' '+money(o[2])+'<small>'+(branch?'本部参考額・プレイズ大須の適用未確認':'参考価格')+'</small>')).join(''))+'</details>':''
 }
 // ===== PROFIT RADAR (cm=5) / PROFIT DETAIL (cm=6) : ideal design =====
 let profitRadarState=null
 const prPad2=n=>String(n).padStart(2,'0')
 const prSigned=n=>Number.isFinite(n)?(n>0?'+':n<0?'-':'')+'¥'+Math.abs(Math.round(n)).toLocaleString('ja-JP'):'—'
 const prRate=n=>Number.isFinite(n)?(n>0?'+':n<0?'-':'')+Math.abs(Math.round(n))+'%':'—'
 const prRate1=n=>Number.isFinite(n)?(n>0?'+':n<0?'-':'')+Math.abs(n).toFixed(1)+'%':'—'
 const prNumStr=v=>{if(v==null)return null;const s=String(v).trim();if(s==='')return null;const n=Number(s);return Number.isFinite(n)?n:null}
 const prUniq=a=>a.filter((v,i)=>a.indexOf(v)===i)
 const prUnitWord=p=>['single','psa','ars'].includes(kind(p))?'枚':'個'
 const prHomeSvg='<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M3.5 11.4 12 4l8.5 7.4v8.1c0 .6-.5 1.1-1.1 1.1h-4.2v-6h-2.8v6H4.6c-.6 0-1.1-.5-1.1-1.1z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></svg>'
 const prSvg=(d,size=16)=>`<svg viewBox="0 0 24 24" width="${size}" height="${size}" aria-hidden="true"><path d="${d}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`
 const prIco={
   tag:prSvg('M20.6 13.4 12.4 5.2H5v7.4l8.2 8.2c.8.8 2 .8 2.8 0l4.6-4.6c.8-.8.8-2 0-2.8zM8.5 9a1.2 1.2 0 1 0 0-2.4 1.2 1.2 0 0 0 0 2.4z',15),
   shield:prSvg('M12 3l7 3v5.2c0 4.4-2.9 7.4-7 9.3-4.1-1.9-7-4.9-7-9.3V6z',14),
   check:prSvg('M4 12.5l5 5L20 6.5',11),
   swap:prSvg('M4 8h15l-4-4M20 16H5l4 4',15),
   cart:prSvg('M3 4h2l2.2 11h10.6L20 8H6.4M9.5 20a1.2 1.2 0 1 0 0-2.4 1.2 1.2 0 0 0 0 2.4zM17 20a1.2 1.2 0 1 0 0-2.4 1.2 1.2 0 0 0 0 2.4z',15),
   pencil:prSvg('M4 20l4-1L19 8l-3-3L5 16z',12)
 }
 function prByPrice(arr){return arr.slice().sort((a,b)=>b[2]-a[2]||time(b)-time(a))[0]||null}
 function prPickOffer(validArr,refArr){
   const v=prByPrice(validArr); if(v)return {o:v,state:'確定'}
   const r=prByPrice(refArr); if(r)return {o:r,state:'参考'}
   return null
 }
 function prSets(p){
   const xb=R3Prices.offers(p,{area:get('region')||'',method:'bring'})
   const xm=R3Prices.offers(p,{method:'mail'})
   const valid=prUniq([...xb.valid,...xm.valid]),refs=prUniq([...xb.refs,...xm.refs])
   const other=[...xb.other,...xm.other].filter((v,i,a)=>a.findIndex(w=>w.o===v.o)===i)
   return {xb,xm,valid,refs,other}
 }
 function prBestOffer(xb,xm,sm){
   const list=[]
   if(sm!=='mail')for(const o of xb.valid)list.push({o,method:'bring',state:'確定'})
   if(sm!=='bring')for(const o of xm.valid)list.push({o,method:'mail',state:'確定'})
   if(!list.length){
     if(sm!=='mail')for(const o of xb.refs)list.push({o,method:'bring',state:'参考'})
     if(sm!=='bring')for(const o of xm.refs)list.push({o,method:'mail',state:'参考'})
   }
   if(!list.length)return null
   list.sort((a,b)=>b.o[2]-a.o[2]||(a.method==='bring'?0:1)-(b.method==='bring'?0:1)||time(b.o)-time(a.o))
   return list[0]
 }
 function profitRadarHeader(name,en){
   const lt=profitRadarState?.latestT||0
   const regionSel=`<select class="drRegion" data-key="region" aria-label="地域">${[['愛知','愛知（店頭）'],['','全国'],['大阪','大阪'],['東京','東京']].map(([v,l])=>`<option value="${v}" ${(get('region')||'')===v?'selected':''}>${l}</option>`).join('')}</select>`
   return `<header class="light singleHead drHead prHead">`+
     `<div class="shRow"><button id="back" class="shBack" aria-label="戻る">‹</button><div class="shTtl"><h1>差益レーダー</h1></div><a class="shHome" href="${h(route(1))}" aria-label="HOME">${prHomeSvg}</a></div>`+
     `<div class="drSubRow"><div class="shSub"><strong>PROFIT RADAR <i class="shSq" aria-hidden="true"></i></strong><small>利益比較分析</small></div>`+
     `<div class="drMeta">${regionSel}<span class="drUpd">${dico.refresh}最終更新 ${fmtMDHM(lt)}</span></div></div>`+
   `</header>`
 }
 function profitDetailHeader(name,en){
   return `<header class="light singleHead pdHead"><div class="shRow"><button id="back" class="shBack" aria-label="戻る">‹</button><div class="shTtl"><h1>${h(name)}</h1></div><a class="shHome" href="${h(route(1))}" aria-label="HOME">${prHomeSvg}</a></div><div class="shSub"><strong>${h(en)}</strong></div></header>`
 }
 function prRow(r,i,basis){
   const p=r.p,o=r.best.o
   const pos=positions.get(p)
   const img=box36(p)?.image||p.priorityImage||(IMG[pos]&&'assets/img/'+IMG[pos])
   const imgHtml=img?'<img loading="lazy" src="'+h(img)+'" alt="">':'<span class="art">'+h(types[kind(p)]||'カード')+'</span>'
   const rate=r.cost>0?Math.round(r.delta*100/r.cost):null
   const isRef=r.state!=='確定'
   const methodLabel=r.method==='mail'?'郵送買取':'店頭持込'
   const mIco=r.method==='mail'?dico.box:dico.store
   const shopName=SHOPS[o[0]]?.[0]||'店舗不明'
   const shopArea=area(o)
   const total=basis==='total'
   const gain=total?r.delta*r.qty:r.delta
   return `<a class="prItem${i===0?' top':''}" href="${h(route(6,{id:p.id},true))}">`+
     `<span class="prRank">${prPad2(i+1)}</span>`+
     `<span class="prImg">${imgHtml}</span>`+
     `<span class="prInfo"><b class="prName">${h(p.n)}${p.r?`<em class="prRar">${h(p.r)}</em>`:''}</b>`+
       `<small class="prCat">${h([p.c,setOf(p)].filter(Boolean).join(' ／ '))}</small>`+
       `<span class="prTags"><span class="prMeth ${r.method}">${mIco}<b>${methodLabel}</b></span><span class="prShop">${h(shopName)}・${h(shopArea)}</span></span>`+
       `<small class="prCost">原価 ${money(r.cost)} ／ ${r.lot?'手持ち '+r.qty+prUnitWord(p):'販売在庫'}</small>`+
       (r.sale?`<span class="prSale"${/^https:\/\//.test(r.sale.saleUrl||'')?` role="link" tabindex="0" data-sale-url="${h(r.sale.saleUrl)}"`:''}>${h(r.sale.seller||'販売店')} ${h(r.sale.condition||'状態A')} ${h(fmtMDHM(Date.parse(r.sale.checkedAt)))}確認${/^https:\/\//.test(r.sale.saleUrl||'')?' <i aria-hidden="true">↗</i>':''}</span>`:'')+
     `</span>`+
     `<span class="prRight"><small class="prLab">${isRef?'参考価格':'最高確定買取'}</small>`+
       `<b class="prPrice">${money(o[2])}</b>`+
       `<span class="prDelta ${r.delta>0?'up':r.delta<0?'down':''}">${prSigned(gain)}${total?'（'+r.qty+prUnitWord(p)+'）':''}${rate!=null?' '+prRate(rate):''}</span>`+
       `<span class="prPill ${isRef?'ref':'conf'}">${isRef?'参考':'確定'}</span>${isRef?'':staleTag(o)}`+
     `</span><i class="prGo" aria-hidden="true">›</i></a>`
 }
 function profitRadar(){
   const sm=get('sm')||'',pcond=get('pcond')||'pos',basis=get('basis')||'',sort=get('sort')||'profit'
   const region=get('region')||''
   const rows=[];let latestT=0,analyzed=0
   for(const p of P.filter(match)){
     const xb=R3Prices.offers(p,{area:region,method:'bring'})
     const xm=R3Prices.offers(p,{method:'mail'})
     for(const o of xb.all){const t=offerChecked(o);if(t>latestT)latestT=t}
     for(const o of xm.all){const t=offerChecked(o);if(t>latestT)latestT=t}
     const useB=sm!=='mail',useM=sm!=='bring'
     if((useB&&xb.valid.length)||(useM&&xm.valid.length))analyzed++
     const best=prBestOffer(xb,xm,sm)
     if(!best)continue
     const inv=invPeek(p)
     const lot=inv&&sortedLots(inv).find(l=>lotAvail(inv,l)>0)
     if(lot&&!Number.isFinite(lot.unit))continue
     const sale=lot?null:sale36(p,best.o)
     const cost=lot?lotCost(lot)/lot.qty:sale?.price
     if(!Number.isFinite(cost)||cost<=0)continue
     const delta=Math.round(best.o[2]-cost)
     const qty=lot?Math.max(1,lotAvail(inv,lot)):1
     rows.push({p,best,cost,delta,qty,lot:!!lot,sale,state:best.state,method:best.method})
   }
   profitRadarState={latestT}
   const confirmed=rows.filter(r=>r.state==='確定')
   const profitRows=confirmed.filter(r=>r.delta>0)
   const maxDelta=profitRows.length?Math.max(...profitRows.map(r=>r.delta)):null
   const avgRate=profitRows.length?Math.round(profitRows.reduce((s,r)=>s+r.delta*100/r.cost,0)/profitRows.length):null
   let list=rows.slice()
   if(pcond==='pos')list=list.filter(r=>r.delta>0)
   else if(pcond==='1000')list=list.filter(r=>r.delta>=1000)
   else if(pcond==='5000')list=list.filter(r=>r.delta>=5000)
   else if(pcond==='10000')list=list.filter(r=>r.delta>=10000)
   else if(pcond==='rate50')list=list.filter(r=>r.cost>0&&r.delta*100/r.cost>=50)
   const metric=r=>basis==='total'?r.delta*r.qty:r.delta
   if(sort==='rate')list.sort((a,b)=>b.delta/b.cost-a.delta/a.cost)
   else if(sort==='price')list.sort((a,b)=>b.best.o[2]-a.best.o[2])
   else if(sort==='time')list.sort((a,b)=>time(b.best.o)-time(a.best.o))
   else if(sort==='name')list.sort((a,b)=>a.p.n.localeCompare(b.p.n,'ja'))
   else if(sort==='profit')list.sort((a,b)=>metric(b)-metric(a)||b.delta-a.delta||b.best.o[2]-a.best.o[2])
   else list.sort((a,b)=>recentFirst(a.p,b.p)||metric(b)-metric(a)||b.delta-a.delta||b.best.o[2]-a.best.o[2])
   const searchForm=`<form class="sSearch prSearch" role="search"><span class="sIco" aria-hidden="true"><svg viewBox="0 0 24 24" width="20" height="20"><circle cx="10.5" cy="10.5" r="6.5" fill="none" stroke="currentColor" stroke-width="2"/><path d="m15.5 15.5 5 5" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg></span><input type="search" aria-label="検索" placeholder="カード名・番号で検索" value="${h(query)}"><button type="submit" class="sScan" aria-label="検索"><svg viewBox="0 0 24 24" width="21" height="21"><path d="M4 8V5.6C4 4.7 4.7 4 5.6 4H8M16 4h2.4c.9 0 1.6.7 1.6 1.6V8M20 16v2.4c0 .9-.7 1.6-1.6 1.6H16M8 20H5.6C4.7 20 4 19.3 4 18.4V16M7 12h10" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg></button></form>`
   const hero=`<div class="black prHero" data-bg="PROFIT">`+
     `<div class="prHeroTop"><span class="prHeroIco">${dico.cards}</span><i class="prHeroBar" aria-hidden="true"></i><b class="prHeroT">仕入れ・売却の差益を自動で算出</b></div>`+
     `<p class="prHeroSub">店頭・郵送の手取り利益を比較し、最も高い売却先を提案</p>`+
     `<div class="prHeroStats">`+
       `<div class="prStat"><small>${dico.bars}分析対象</small><b>${analyzed.toLocaleString('ja-JP')}<span>件</span></b></div>`+
       `<div class="prStat"><small>${dico.trend}利益候補</small><b>${profitRows.length.toLocaleString('ja-JP')}<span>件</span></b></div>`+
       `<div class="prStat hot"><small>${dico.crown}高利益（1枚あたり）</small><b>${maxDelta!=null?prSigned(maxDelta):'—'}</b></div>`+
       `<div class="prStat ${avgRate!=null&&avgRate<0?'loss':''}"><small>${dico.avg}平均利益率</small><b>${avgRate!=null?prRate(avgRate):'—'}</b></div>`+
     `</div></div>`
   const sel=(key,label,opts,cur=get(key))=>`<select class="fchipSel prSel" data-key="${key}" aria-label="${h(label)}">${opts.map(([v,l])=>`<option value="${h(v)}" ${cur===v?'selected':''}>${h(l)}</option>`).join('')}</select>`
   const filters=`<div class="prFilters">`+
     sel('type','種別',[['','種別 すべて'],['single','種別 シングル'],['box','種別 BOX'],['psa','種別 PSA'],['ars','種別 ARS'],['pack','種別 バラパック'],['carton','種別 カートン']])+
     sel('sm','売却方法',[['','売却方法 すべて'],['bring','売却方法 店頭持込'],['mail','売却方法 郵送買取']])+
     sel('pcond','利益条件',[['pos','利益条件 黒字のみ'],['all','利益条件 すべて'],['1000','利益条件 +¥1,000以上'],['5000','利益条件 +¥5,000以上'],['10000','利益条件 +¥10,000以上'],['rate50','利益条件 利益率+50%以上']],pcond)+
   `</div>`
   const sortLabel=({profit:(basis==='total'?'想定総利益が高い順':'想定利益が高い順'),new:'発売日が新しい順',rate:'利益率が高い順',price:'最高買取が高い順',time:'更新日時が新しい順',name:'商品名順'})[sort]||'想定利益が高い順'
   const sortSel=`<select class="prSortSel" data-key="sort" aria-label="並び順">${[['profit','想定利益順'],['new','発売日順'],['rate','利益率順'],['price','最高買取順'],['time','更新順'],['name','商品名順']].map(([v,l])=>`<option value="${v}" ${sort===v?'selected':''}>${l}</option>`).join('')}</select>`
   const basisChips=chips('basis',{'':'1枚あたり',total:'総利益'})
   const rankHead=`<div class="prRankHead"><div class="prRankT"><h2>差益候補ランキング<small>（${h(sortLabel)}）</small></h2>`+
     `<div class="prRankSub"><span class="drEn">PROFIT RANKING <i aria-hidden="true"></i></span>${sortSel}</div></div>`+
     `<div class="prBasis">${basisChips}</div></div>`
   const listHtml=list.length
     ? `<section class="prList">${list.slice(0,limit).map((r,i)=>prRow(r,i,basis)).join('')}</section>`+more(list.length)
     : (rows.length?`<p class="prEmpty">条件に合う差益候補がありません</p>`
       : `<div class="prEmpty"><b>差益候補はまだありません</b><p>${freshLabel(title)}と比較できるよう、手持ち在庫（購入ロットの原価）または確認済みの販売在庫価格がある商品が対象です。在庫を登録すると差益を自動で算出します。</p><div class="prEmptyActs"><a href="${h(route(51))}">在庫を登録</a><a href="${h(route(7))}">在庫管理</a><a href="${h(route(3))}">需要レーダー</a></div></div>`)
   const noteHtml=note('分析対象は、'+h(region||'全国')+'の店頭と全国の郵送で'+freshLabel(title)+'がある商品です。差益は「最高確定買取 − 手持ちロット原価（または確認済み販売在庫価格）」の経費前・1枚あたり。参考価格は確定に含めず、確定がなければ参考として表示します。経費控除後の最終手取り・利益は差益詳細で試算できます。')
   const acts=`<div class="prActs"><a class="prAct" href="${h(route(3))}">${dico.trend}<span>需要レーダーで<br>探す</span></a><a class="prAct" href="${h(route(46))}">${dico.store}<span>店舗比較</span></a><a class="prAct" href="${h(route(51))}">${dico.box}<span>仕入れを<br>登録</span></a></div>`
   const foot=`<div class="spFoot">${reviewPrices()}${bulkInfo()}${menu(old('radar'),'既存の仕入れ試算へ')}${historyEntrance()}<div id="syncInfo" role="status">${h(scopeInfo())}</div></div>`
   return searchForm+hero+filters+rankHead+listHtml+noteHtml+acts+foot
 }
 function prModel(vals){
   const p=pick
   const sets=prSets(p)
   const xb=sets.xb,xm=sets.xm
   const validAll=[...sets.valid].sort((a,b)=>b[2]-a[2]||time(b)-time(a))
   const refAll=[...sets.refs].sort((a,b)=>b[2]-a[2]||time(b)-time(a))
   const topValid=validAll[0]||null
   const topRef=topValid?null:(refAll[0]||null)
   const topOffer=topValid||topRef||null
   const isRef=!topValid&&!!topRef
   const avg=validAll.length?Math.round(validAll.reduce((s,o)=>s+o[2],0)/validAll.length):null
   const bring=prPickOffer(xb.valid,xb.refs),mail=prPickOffer(xm.valid,xm.refs)
   const inv=invPeek(p),totals=inv?invTotals(inv):null
   const lots=inv?sortedLots(inv).filter(l=>lotAvail(inv,l)>0):[]
   const lot=lots.find(l=>String(l.id)===get('lot'))||lots[0]||null
   const lotUnit=lot&&Number.isFinite(lot.unit)?Math.round(lotCost(lot)/lot.qty):null
   const sale=topOffer?sale36(p,topOffer):null
   const autoCost=lotUnit!=null?lotUnit:(sale?Math.round(sale.price):null)
   const costV=prNumStr(vals.baseCost)
   const cost=costV!=null?costV:autoCost
   const qty=Math.max(1,Math.min(999,Math.round(prNumStr(vals.units)??1)))
   const travel=prNumStr(vals.travel),postage=prNumStr(vals.postage),charges=prNumStr(vals.charges)??0,manual=prNumStr(vals.manualQuote)
   const bNet=bring&&travel!=null?bring.o[2]-travel:null
   const mNet=mail&&postage!=null?mail.o[2]-postage:null
   const fFee=manual!=null?Math.floor(manual*10/100):null
   const fNet=manual!=null&&postage!=null?manual-fFee-postage:null
   const ready=[]
   if(bNet!=null)ready.push({key:'bring',net:bNet,fee:travel})
   if(mNet!=null)ready.push({key:'mail',net:mNet,fee:postage})
   if(fNet!=null)ready.push({key:'flea',net:fNet,fee:fFee+postage})
   ready.sort((a,b)=>b.net-a.net)
   const best=ready[0]||null
   const simNet=best?best.net*qty-charges:null
   const simCost=cost!=null?cost*qty:null
   const simFees=best?best.fee*qty+charges:null
   const simProfit=simNet!=null&&simCost!=null?simNet-simCost:null
   const simRate=simProfit!=null&&simCost>0?simProfit*100/simCost:null
   const unitProfit=topOffer&&cost!=null?topOffer[2]-cost:null
   return {p,sets,xb,xm,topValid,topRef,topOffer,isRef,avg,bring,mail,inv,totals,lots,lot,lotUnit,sale,autoCost,cost,qty,travel,postage,charges,manual,bNet,mNet,fFee,fNet,best,simNet,simCost,simFees,simProfit,simRate,unitProfit}
 }
 const prGainHtml=g=>g==null?'—':`<span class="${g>0?'gain':g<0?'loss':''}">${prSigned(g)}</span>`
 function profitDetail(){
   if(!pick)return note('商品未照合')
   const p=pick
   const same=draft.product===p.id
   const init={baseCost:same&&draft.baseCost!=null?String(draft.baseCost):'',travel:same?String(draft.travel??''):'',postage:same?String(draft.postage??''):'',charges:same?String(draft.charges??''):'',manualQuote:same?String(draft.manualQuote??''):'',units:same&&draft.units?String(draft.units):'1'}
   let m=prModel(init)
   if(init.baseCost===''&&m.autoCost!=null){init.baseCost=String(m.autoCost);m=prModel(init)}
   const unitWord=prUnitWord(p)
   const pos=positions.get(p)
   const img=box36(p)?.image||p.priorityImage||(IMG[pos]&&'assets/img/'+IMG[pos])
   const imgHtml=img?`<img loading="lazy" src="${h(img)}" alt="">`:`<span class="art">${h(types[kind(p)]||'カード')}</span>`
   const xForStats={valid:m.sets.valid,refs:m.sets.refs,other:m.sets.other}
   const dst=detailStats(p,xForStats)
   const need=dst.level==='high'?'高':dst.level==='mid'?'中':'低'
   const cond=/^通常$|未確認|未記載|未明記|^$/.test(p.cond||'')?'':p.cond
   const tab=get('tab')||''
   const cat=[types[kind(p)],p.r,p.cond].filter(Boolean).join(' ')
   const hero=`<section class="dhero pdHero">`+
     `<i class="pdHeroGhost" aria-hidden="true">PROFIT</i>`+
     `<div class="pdHeroMain">`+
       `<div class="pdHeroImg">${imgHtml}</div>`+
       `<div class="pdHeroInfo">`+
         `<span class="dneed ${dst.level}">${prSvg('M5 20V10M12 20V4M19 20v-7',11)}需要：${need}</span>`+
         `<h2 class="pdHeroName">${h(p.n)}</h2>`+
         `<small class="pdHeroMeta">${h([p.c,setOf(p)].filter(Boolean).join(' ／ '))}</small>`+
         `<div class="pdHeroFoot"><div class="pdHeroTags"><span class="pdTagType">${h(TITLES[p.t]||'')}</span>${p.r?`<span class="pdTagRar">${h(p.r)}</span>`:''}${cond?`<span class="pdTagRar">${h(cond)}</span>`:''}</div>`+
         `<span class="pdStamp ${m.isRef?'ref':''}" title="${cat}">${prIco.shield}<span><b>${m.isRef?'参考価格':'確定価格'}</b><small>${m.isRef?'REFERENCE PRICE':'CONFIRMED PRICE'}</small></span></span></div>`+
       `</div>`+
     `</div>`+
   `</section>`
   const stats=`<div class="black pdStats" data-bg="PROFIT">`+
     `<div class="pdStat"><small>${m.isRef?'最高参考価格':'最高買取価格'}</small><b${String(m.topOffer?.[2]??'').length>7?' class="sm"':''}>${money(m.topOffer?.[2])}</b>${m.topOffer&&!m.isRef&&R3Prices.stale(m.topOffer)?`<span class="pdStatStale">${staleTag(m.topOffer)}</span>`:''}</div>`+
     `<div class="pdStat"><small>${m.isRef?'平均参考価格':'平均買取価格'}</small><b${String(m.avg??'').length>7?' class="sm"':''}>${money(m.avg)}</b></div>`+
     `<div class="pdStat"><small>想定仕入れ価格</small><b id="pdStatCost"${String(m.cost??'').length>7?' class="sm"':''}>${money(m.cost)}</b></div>`+
     `<div class="pdStat accent${m.isRef?' ref':''}"><small>想定利益 / ${unitWord}</small><b id="pdStatProfit" class="${m.unitProfit>0?'gain':m.unitProfit<0?'loss':''}">${m.unitProfit!=null?prSigned(m.unitProfit):'—'}</b></div>`+
   `</div>`
   const tabs=[['','売却方法別の利益比較'],['shops','店舗別買取価格'],['chart','価格推移'],['demand','需要推移']]
   const tabsHtml=`<div class="pdTabs" role="tablist">`+tabs.map(([v,l])=>`<button type="button" role="tab" aria-selected="${tab===v}" class="pdTab${tab===v?' active':''}" data-key="tab" data-value="${v}">${l}</button>`).join('')+`</div>`
   const bgain=m.bring&&m.bNet!=null&&m.cost!=null?m.bNet-m.cost:null
   const mgain=m.mail&&m.mNet!=null&&m.cost!=null?m.mNet-m.cost:null
   const fgain=m.fFee!=null&&m.fNet!=null&&m.cost!=null?m.fNet-m.cost:null
   const bestKey=m.best?.key||''
   const bringRow=m.bring
     ? `<div class="pdMethod${bestKey==='bring'?' best':''}" data-pdrow="bring">`+
         `<div class="pdMhead"><span class="pdMico">${dico.store}</span><div class="pdMname"><b>店頭持込</b><small>（${h(get('region')||'全国')}エリア）</small></div>`+
           `<span class="pdMstate ${m.bring.state==='確定'?'ok':'ref'}">${m.bring.state==='確定'?'✓ 確定':'★ 参考'}</span>${m.bring.state==='確定'&&R3Prices.stale(m.bring.o)?staleTag(m.bring.o):''}<span class="pdBest" data-pdbest="bring" ${bestKey==='bring'?'':'hidden'}>${bestKey==='bring'?'ベスト':''}</span></div>`+
         `<div class="pdMgrid g4">`+
           `<div><small>買取価格</small><b>${money(m.bring.o[2])}</b></div>`+
           `<div><small>経費（交通費等）</small><span class="pdFeeWrap"><input id="pdTravel" name="travel" type="number" inputmode="numeric" min="0" step="1" placeholder="未入力" value="${h(init.travel)}" aria-label="店頭交通費"><i>円</i></span></div>`+
           `<div><small>最終手取り</small><b id="pdNetBring">${m.bNet!=null?money(m.bNet):'—'}</b></div>`+
           `<div class="pdGainCell"><small>利益</small><b id="pdGainBring">${prGainHtml(bgain)}</b></div>`+
         `</div>`+
       `</div>`
     : `<div class="pdMethod none" data-pdrow="bring"><div class="pdMhead"><span class="pdMico">${dico.store}</span><div class="pdMname"><b>店頭持込</b><small>（${h(get('region')||'全国')}エリア）</small></div><span class="pdMstate none">未取得</span></div><p class="pdNone">この地域の店頭買取価格はまだ取得されていません。</p></div>`
   const mailRow=m.mail
     ? `<div class="pdMethod${bestKey==='mail'?' best':''}" data-pdrow="mail">`+
         `<div class="pdMhead"><span class="pdMico">${dico.box}</span><div class="pdMname"><b>郵送買取</b><small>（全国）</small></div>`+
           `<span class="pdMstate ${m.mail.state==='確定'?'ok':'ref'}">${m.mail.state==='確定'?'✓ 確定':'★ 参考'}</span>${m.mail.state==='確定'&&R3Prices.stale(m.mail.o)?staleTag(m.mail.o):''}<span class="pdBest" data-pdbest="mail" ${bestKey==='mail'?'':'hidden'}>${bestKey==='mail'?'ベスト':''}</span></div>`+
         `<div class="pdMgrid g4">`+
           `<div><small>買取価格</small><b>${money(m.mail.o[2])}</b></div>`+
           `<div><small>送料・梱包費</small><span class="pdFeeWrap"><input id="pdPostage" name="postage" type="number" inputmode="numeric" min="0" step="1" placeholder="未入力" value="${h(init.postage)}" aria-label="送料・梱包費"><i>円</i></span></div>`+
           `<div><small>最終手取り</small><b id="pdNetMail">${m.mNet!=null?money(m.mNet):'—'}</b></div>`+
           `<div class="pdGainCell"><small>利益</small><b id="pdGainMail">${prGainHtml(mgain)}</b></div>`+
         `</div>`+
       `</div>`
     : `<div class="pdMethod none" data-pdrow="mail"><div class="pdMhead"><span class="pdMico">${dico.box}</span><div class="pdMname"><b>郵送買取</b><small>（全国）</small></div><span class="pdMstate none">未取得</span></div><p class="pdNone">全国の郵送買取価格はまだ取得されていません。</p></div>`
   const fleaRow=`<div class="pdMethod flea${bestKey==='flea'?' best':''}" data-pdrow="flea">`+
       `<div class="pdMhead"><span class="pdMico">${prIco.tag}</span><div class="pdMname"><b>フリマ</b><small>（メルカリ想定）</small></div>`+
         `<span class="pdMstate ref">★ 参考</span><span class="pdBest" data-pdbest="flea" ${bestKey==='flea'?'':'hidden'}>${bestKey==='flea'?'参考上ベスト':''}</span></div>`+
       `<div class="pdMgrid g5">`+
         `<div><small>販売価格</small><span class="pdFeeWrap"><input id="pdFleaPrice" name="manualQuote" type="number" inputmode="numeric" min="0" step="1" placeholder="入力" value="${h(init.manualQuote)}" aria-label="フリマ販売価格"><i>円</i></span></div>`+
         `<div><small>手数料(10%)</small><b id="pdFee10">${m.fFee!=null?money(m.fFee):'—'}</b></div>`+
         `<div><small>送料・梱包費</small>${m.mail?`<b id="pdFleaShip">${m.postage!=null?money(m.postage):'未入力'}</b>`:`<span class="pdFeeWrap"><input id="pdPostage" name="postage" type="number" inputmode="numeric" min="0" step="1" placeholder="未入力" value="${h(init.postage)}" aria-label="送料・梱包費"><i>円</i></span>`}</div>`+
         `<div><small>最終手取り</small><b id="pdNetFlea">${m.fNet!=null?money(m.fNet):'—'}</b></div>`+
         `<div class="pdGainCell"><small>利益</small><b id="pdGainFlea">${prGainHtml(fgain)}</b></div>`+
       `</div>`+
     `</div>`
   const methodNote=note('買取価格は取得した最新買取表の確定価格（新しい買取表が取得されるまで有効。72時間を超えた価格は「MM/DD 時点」表示）で、参考価格は参考として表示します。交通費・送料・フリマ販売価格を入力すると、経費控除後の最終手取りと利益を算出します（未入力の経費は試算しません）。フリマは入力した販売価格から手数料10%・送料を差し引いた参考試算で、実際の手数料・送料は条件により異なります。')
   const tabHtml=tab==='shops'
     ? dsec('店舗別買取価格','BUYBACK BY STORE')+detailShopList(p,m.sets)
     : tab==='chart'
     ? detailChart(p,m.topOffer,'価格推移','PRICE HISTORY')
     : tab==='demand'
     ? dsec('需要分析','DEMAND ANALYSIS')+detailStatsGrid(p,m.sets)+note('需要分析は買取掲載店舗数と前回比から算出します。')+`<a class="pdMore" href="${h(route(4,{id:p.id},true))}">需要詳細を見る ›</a>`
     : `<div id="pdMethods">${bringRow}${mailRow}${fleaRow}</div>`+methodNote
   const invCard=`<section class="pdCard" id="pdInvCard">`+
     `<div class="pdCardHead"><h3>手持ち在庫・売却数量</h3><span>INVENTORY / LOT</span><i aria-hidden="true"></i></div>`+
     `<div class="pdInvRow"><span>現在の在庫数</span><b>${m.totals?m.totals.remain:0}${unitWord}</b></div>`+
     `<div class="pdInvRow"><span>売却予定数</span><span class="pdStepper"><button type="button" data-pdstep="-1" aria-label="売却予定数を減らす">−</button><b id="pdQtyVal">${m.qty}</b><button type="button" data-pdstep="1" aria-label="売却予定数を増やす">＋</button></span></div>`+
     `<div class="pdInvRow"><span>取得単価（原価）</span><span class="pdCostEdit"><input id="pdCost" name="baseCost" type="number" inputmode="numeric" min="0" step="1" placeholder="未入力" value="${h(init.baseCost)}" aria-label="取得単価（原価）"><i>円 / ${unitWord} ${prIco.pencil}</i></span></div>`+
     `<a class="pdLotLink" href="${h(route(8,{id:p.id},true))}">${dico.box}<span>購入ロット連携</span><b aria-hidden="true">›</b></a>`+
     `${m.lots.length>1?chips('lot',Object.fromEntries(m.lots.map(l=>[l.id,'#'+l.id+' '+l.date+' '+l.src]))):''}`+
     `${!(m.totals&&m.totals.remain>0)?'<small class="pdInvHint">在庫未登録。在庫個別登録で購入ロットを登録すると、在庫数・原価と連携します。</small>':''}`+
   `</section>`
   const simCard=`<section class="pdCard pdSimCard">`+
     `<div class="pdCardHead"><h3 id="pdSimTitle">売却シミュレーション（${m.qty}${unitWord}）</h3><span>SIMULATION</span><i aria-hidden="true"></i></div>`+
     `<div class="pdSimGrid">`+
       `<div class="pdSimBox"><small>想定総利益</small><b id="pdSimGain">${prGainHtml(m.simProfit)}</b><small id="pdSimVia">${m.best?({bring:'店頭持込',mail:'郵送買取',flea:'フリマ参考'})[m.best.key]+(m.isRef?'・参考':'')+'で試算':'経費を入力すると算出'}</small></div>`+
       `<div class="pdSimRows">`+
         `<div><span>総売却額（手取り）</span><b id="pdSimNet">${m.simNet!=null?money(m.simNet):'—'}</b></div>`+
         `<div><span>総原価</span><b id="pdSimCost">${m.simCost!=null?money(m.simCost):'—'}</b></div>`+
         `<div><span>諸経費合計</span><b id="pdSimFee">${m.simFees!=null?money(m.simFees):'—'}</b></div>`+
         `<div><span>利益率（原価基準）</span><b id="pdSimRate" class="pdRate">${m.simRate!=null?prRate1(m.simRate):'—'}</b></div>`+
       `</div>`+
     `</div>`+
     `<div class="pdChargeRow"><label for="pdCharges">共通経費（送料・交通費とは別）</label><span><input id="pdCharges" name="charges" type="number" inputmode="numeric" min="0" step="1" placeholder="0" value="${h(init.charges)}" aria-label="共通経費"><i>円</i></span></div>`+
   `</section>`
   const actions=`<div class="pdFootBtns"><a class="pdBtnGhost" href="${h(route(8,{id:p.id},true))}">在庫管理で詳細 ›</a><a class="pdBtnPurple" href="${h(go(20,{id:p.id}))}">${prIco.swap}複数店舗売却で振分</a></div>`+
     `<a class="pdBtnGreen" href="${h(go(15,{id:p.id}))}">${prIco.cart}売却予定リストに追加</a>`+
     `<div class="pdQuick"><a href="${h(route(46))}">店舗比較</a><a href="${h(route(49,{id:null,product:p.id,tab:'registered'},false))}">アラート登録</a><a href="${h(go(52,{id:p.id}))}">在庫登録</a></div>`
   const noPrice=!m.topOffer?note('確定・参考買取価格がありません。取得元の買取表を確認してください。'):''
   const saleSrc=(m.sale&&m.lotUnit==null)?`<div class="pdSaleSrc" id="pdSaleSrc"><span class="pdSaleTag">販売在庫</span>${/^https:\/\//.test(m.sale.saleUrl||'')?`<a href="${h(m.sale.saleUrl)}" target="_blank" rel="noopener">${h(m.sale.seller||'販売店')} ↗</a>`:h(m.sale.seller||'販売店')}<span class="pdSaleCond">${h(m.sale.condition||'状態A')}</span><b>${money(m.sale.price)}</b><small>${h(fmtMDHM(Date.parse(m.sale.checkedAt)))} 取得・72時間以内</small></div>`:''
   return `<div class="pdWrap">${noPrice}${hero}${stats}${saleSrc}${tabsHtml}${tabHtml}${invCard}${simCard}${actions}${dspFoot()}</div>`
 }
 function pdVals(){
   const g=(sel,key)=>{const el=app.querySelector(sel);return el?el.value:(draft.product===pick?.id?String(draft[key]??''):'')}
   const q=app.querySelector('#pdQtyVal')
   return {baseCost:g('#pdCost','baseCost'),travel:g('#pdTravel','travel'),postage:g('#pdPostage','postage'),charges:g('#pdCharges','charges'),manualQuote:g('#pdFleaPrice','manualQuote'),units:q?q.textContent:(draft.product===pick?.id&&draft.units?String(draft.units):'1')}
 }
 function pdUpdate(){
   if(page!==6||!pick||archiveMode)return
   if(!app.querySelector('#pdCost')||!app.querySelector('.pdWrap'))return
   const vals=pdVals()
   const m=prModel(vals)
   Object.assign(draft,{product:pick.id,baseCost:vals.baseCost,travel:vals.travel,postage:vals.postage,charges:vals.charges,manualQuote:vals.manualQuote,units:String(m.qty)})
   try{sessionStorage.setItem(draftKey,JSON.stringify(draft))}catch{}
   const set=(id,html)=>{const el=app.querySelector('#'+id);if(el)el.innerHTML=html}
   set('pdStatCost',money(m.cost))
   set('pdStatProfit',m.unitProfit!=null?prSigned(m.unitProfit):'—')
   const statP=app.querySelector('#pdStatProfit');if(statP)statP.className=m.unitProfit>0?'gain':m.unitProfit<0?'loss':''
   set('pdNetBring',m.bNet!=null?money(m.bNet):'—')
   set('pdGainBring',m.bring&&m.bNet!=null&&m.cost!=null?prGainHtml(m.bNet-m.cost):'—')
   set('pdNetMail',m.mNet!=null?money(m.mNet):'—')
   set('pdGainMail',m.mail&&m.mNet!=null&&m.cost!=null?prGainHtml(m.mNet-m.cost):'—')
   set('pdFee10',m.fFee!=null?money(m.fFee):'—')
   set('pdFleaShip',m.postage!=null?money(m.postage):'未入力')
   set('pdNetFlea',m.fNet!=null?money(m.fNet):'—')
   set('pdGainFlea',m.fFee!=null&&m.fNet!=null&&m.cost!=null?prGainHtml(m.fNet-m.cost):'—')
   for(const el of app.querySelectorAll('[data-pdbest]')){
     const k=el.dataset.pdbest,isBest=!!m.best&&m.best.key===k
     el.hidden=!isBest
     el.textContent=isBest?(k==='flea'?'参考上ベスト':'ベスト'):''
     const row=el.closest('.pdMethod');if(row)row.classList.toggle('best',isBest)
   }
   const unitWord=prUnitWord(m.p)
   set('pdSimTitle',`売却シミュレーション（${m.qty}${unitWord}）`)
   set('pdSimGain',prGainHtml(m.simProfit))
   set('pdSimVia',m.best?({bring:'店頭持込',mail:'郵送買取',flea:'フリマ参考'})[m.best.key]+(m.isRef?'・参考':'')+'で試算':'経費を入力すると算出')
   set('pdSimNet',m.simNet!=null?money(m.simNet):'—')
   set('pdSimCost',m.simCost!=null?money(m.simCost):'—')
   set('pdSimFee',m.simFees!=null?money(m.simFees):'—')
   set('pdSimRate',m.simRate!=null?prRate1(m.simRate):'—')
 }
 app.addEventListener('input',e=>{
   if(page!==6||!pick||archiveMode)return
   if(!e.target.closest||!e.target.closest('.pdWrap'))return
   pdUpdate()
 })
 app.addEventListener('change',e=>{
   if(page!==6||!pick||archiveMode)return
   if(!e.target.closest||!e.target.closest('.pdWrap'))return
   pdUpdate()
 })
 app.addEventListener('click',e=>{
   if(page!==6||!pick||archiveMode)return
   const b=e.target.closest&&e.target.closest('[data-pdstep]')
   if(!b)return
   e.preventDefault()
   const cur=Math.max(1,Math.round(prNumStr(app.querySelector('#pdQtyVal')?.textContent)??1))
   const next=Math.max(1,Math.min(999,cur+Number(b.dataset.pdstep)))
   const el=app.querySelector('#pdQtyVal');if(el)el.textContent=String(next)
   pdUpdate()
 })
 app.addEventListener('input',e=>{
   if(page!==8||!pick||archiveMode||get('lot'))return
   if(!e.target.closest||!e.target.closest('.invSimCard'))return
   invDetailUpdate()
 })
 app.addEventListener('change',e=>{
   if(page!==8||!pick||archiveMode||get('lot'))return
   if(!e.target.closest||!e.target.closest('.invSimCard'))return
   invDetailUpdate()
 })
 app.addEventListener('click',e=>{
   if(page!==8||!pick||archiveMode||get('lot'))return
   const b=e.target.closest&&e.target.closest('[data-invstep]')
   if(!b)return
   e.preventDefault()
   const cur=Math.max(1,Math.round(prNumStr(app.querySelector('#invQtyVal')?.textContent)??1))
   const max=Math.max(1,invTotals(invPeek(pick)).remain||1)
   const next=Math.max(1,Math.min(max,cur+Number(b.dataset.invstep)))
   const el=app.querySelector('#invQtyVal');if(el)el.textContent=String(next)
   invDetailUpdate()
 })
 function margins(n){
   if(n===5)return profitRadar()
   if(!pick)return note('商品未照合')
   return profitDetail()
 }
 const shrinkOf=o=>{const c=String(meta36(o)?.condition||'').normalize('NFKC');if(/シュリンク\s*(有|付|あり)|シュリ有/.test(c)||/テープ\s*(付き?|あり|有(?!無))/.test(c)||/テープ\s*カット不可/.test(c))return 'with';if(/シュリンク\s*(無|な?し)|シュリ無/.test(c)||/テープ\s*カット(?!\s*不可)|テープ\s*(なし|無し?)/.test(c))return 'without';return ''}
 /* BOX詳細（cm=43）: シュリンク有・無の両方の有効データがある時だけ状態タブを出し、選択中の状態だけで集計・表示する */
 let boxStateCur=''
 const boxStateInfo=p=>{
   const raw=R3Prices.offers(p,{shop:get('shop'),area:get('region'),method:get('method')})
   const live=[...raw.valid,...raw.refs,...(raw.other||[]).filter(v=>v.state!=='期限切れ').map(v=>v.o)]
   let w=false,wo=false
   for(const o of live){const s=shrinkOf(o);if(s==='with')w=true;else if(s==='without')wo=true}
   return {with:w,without:wo,both:w&&wo}
 }
 const shrinkFilter=()=>{if(page===43&&boxStateCur)return boxStateCur;const v=page===42||page===43?get('shrink'):'';return v==='with'||v==='without'?v:''}
 function offers(p,override={}){
   const x=R3Prices.offers(p,{shop:get('shop'),area:get('region'),method:get('method'),...override})
   const sh=shrinkFilter()
   if(!sh)return x
   const ok=o=>shrinkOf(o)===sh
   return {all:x.all.filter(ok),valid:x.valid.filter(ok),refs:x.refs.filter(ok),other:x.other.filter(v=>ok(v.o))}
 }
 const shopLabel=o=>h(SHOPS[o[0]][0])+'・'+h(area(o))+'／'+(['店頭','郵送','店頭・郵送'][o[1]]||'方法未確認')
 function atLabel(o){
   const format=t=>new Date(t).toLocaleString('ja-JP',{timeZone:'Asia/Tokyo',month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'})+' JST'
   const checked=meta36(o)?.checked||Date.parse(meta36(o)?.checkedAt)
   return Number.isFinite(checked)?format(checked)+' ／ 価格時点 '+format(time(o)):meta36(o)?.observed||meta36(o)?.stamp?format(time(o)):o[5]+' 時刻未確認'
 }
 function shopQuotes(x){
   const rows=[...x.valid,...x.refs,...(x.other||[]).map(v=>v.o)]
   return [[0,'店頭'],[2,'店頭・郵送共通'],[1,'郵送'],[3,'方法未確認']].map(([method,name])=>{
     const group=rows.filter(o=>o[1]===method)
     return group.length?'<strong>'+name+'</strong>'+group.map(o=>{
     const r=meta36(o),url=DATA.urls[o[7]]
     return '<section class="shopQuote">'+quote(o,x.other?.find(v=>v.o===o)?.state||(x.valid.includes(o)?'確定価格':r?.homura?'条件付き参考価格':'参考価格'))+'<small>'+h(r?.condition||o[9]||'状態未確認')+' ／ 上限 '+h(r?.limit||'未確認')+' ／ '+h(o[4]===2||buybackAcceptance.state(r||{})==='ended'?'受付終了':r?.application||((r?.accept||r?.acceptance)==='accepting'||o[4]===1?'受付中':'受付未確認'))+'</small>'+(r?.terms||r?.limit||r?.hours?'<details><summary>買取条件</summary>'+h([r.terms,r.limit,r.hours,r.advance].filter(Boolean).join(' ／ '))+'</details>':'')+(/^https:\/\//.test(url)?link(url,'取得元を開く ↗'):'')+'</section>'
   }).join(''):''
   }).join('')||note('価格未取得')
 }
 function quote(o,label){
   return `<div class="quote"><small>${o?shopLabel(o)+'<br>取得 '+h(atLabel(o)):'価格未取得'}</small><div class="price">${money(o?.[2])}<small>${label}</small>${staleTag(o)}</div></div>`
 }
 const positions=new Map(P.map((p,i)=>[p,i]))
 function item(p,prices,detail=false){
   const i=positions.get(p),img=box36(p)?.image||p.priorityImage||(IMG[i]&&'assets/img/'+IMG[i])
   const target=page===5?6:p.masterOnly?14:page===7?8:page===3?4:page===13?14:['psa','ars'].includes(p.y)?45:p.y==='single'?0:43
   const dest=!target?route(2,{id:p.id},true):route(target,{id:p.id},true)
   const stock=invPeek(p),totals=stock&&invTotals(stock)
   const {valid,refs,other=[]}=prices
   const trend=valid[0]&&[2,42,44].includes(page)?movement(p,valid[0]):null
   return link(detail?(p.masterOnly?route(13,{set:p.s},true):old('market',p)):dest,`${img?'<img loading="lazy" src="'+h(img)+'" alt="">':'<span class="art">'+h(types[kind(p)])+'</span>'}<div class="grow"><span class="badge">${h([types[kind(p)],p.g,p.cond].filter(Boolean).join(' '))}</span><br><b>${h(p.n)}</b> ${h(p.r)}<small>${h([p.c,setOf(p),TITLES[p.t],released(p)?'発売 '+released(p):''].filter(Boolean).join(' ／ '))}</small>${page===7?'所有 '+totals.remain+'個　原価 '+money(totals.remainCost):''}${[3,4].includes(page)?'買取店舗 '+new Set(valid.map(o=>o[0])).size+'店':''}${other.length&&!valid.length&&!refs.length?quote(other[0].o,other[0].state):valid.length||!refs.length?quote(valid[0],valid.length?(R3Prices.local(valid[0])?'愛知店頭・最高確定':'最高確定買取'):'未取得'):''}${trend?'<small>前日比 '+profit(trend.delta)+'</small>':''}${refs.length?quote(refs[0],meta36(refs[0])?.homura?'条件付き参考価格':'参考価格'):''}</div>›`,'row')
 }
 // ===== SINGLE MARKET / DEMAND RADAR : ideal design =====
 const pad2=n=>String(n).padStart(2,'0')
 const fmtMDHM=t=>{if(!Number.isFinite(t)||t<=0)return '—';const d=new Date(t+32400000);return pad2(d.getUTCMonth()+1)+'/'+pad2(d.getUTCDate())+' '+pad2(d.getUTCHours())+':'+pad2(d.getUTCMinutes())}
 const singleTabDefs=[['all','すべて'],['boost','買取強化'],['rise','値上がり'],['new','新着']]
 const singleTabBanner={all:'すべての',boost:'買取強化',rise:'値上がり',new:'新着'}
 const offerChecked=o=>{const r=meta36(o);return Date.parse(r?.checkedAt||r?.observed||'')||time(o)||0}
 function latestChecked(rows){
   let m=0
   for(const x of rows){
     for(const o of (x.valid||[]).concat(x.refs||[],(x.other||[]).map(v=>v.o))){const t=offerChecked(o);if(t>m)m=t}
   }
   return m
 }
 function priceSeries(p,anchor){
   if(!anchor)return []
   const map=new Map()
   for(const o of p.o){
     if(!archived(p,o))continue
     if(area(o)!==area(anchor))continue
     if(anchor[1]!==2&&o[1]!==2&&o[1]!==anchor[1])continue
     const day=jstDay(time(o))
     if(!map.has(day))map.set(day,[])
     map.get(day).push(o)
   }
   return [...map].sort(([a],[b])=>a.localeCompare(b)).map(([day,rows])=>({day,price:Math.max(...rows.map(o=>o[2]))}))
 }
 function singleStat(x){
   const validRank=[...x.valid].sort((a,b)=>b[2]-a[2]||time(b)-time(a))
   const refRank=[...x.refs].sort((a,b)=>b[2]-a[2]||time(b)-time(a))
   const otherTop=x.other?.length?[...x.other].sort((a,b)=>b.o[2]-a.o[2])[0]:null
   const validTop=validRank[0]||null
   const top=validTop||refRank[0]||otherTop?.o||null
   const isRef=!validTop&&!!refRank[0]
   const ser=priceSeries(x.p,top)
   const curDay=top?jstDay(time(top)):''
   let prev=null,prevDay=''
   for(let i=ser.length-1;i>=0;i--){if(ser[i].day<curDay){prev=ser[i].price;prevDay=ser[i].day;break}}
   const delta=prev!=null&&top?top[2]-prev:null
   const pts=ser.map(r=>r.price)
   if(top){
     if(pts.length&&ser[ser.length-1].day===curDay)pts[pts.length-1]=top[2]
     else pts.push(top[2])
   }
   const shops=[],seen=new Set()
   for(const o of validRank){if(seen.has(o[0]))continue;seen.add(o[0]);shops.push({id:o[0],name:SHOPS[o[0]]?.[0]||'店舗不明',price:o[2],o})}
   let boostPost=false,newest=0
   for(const o of validRank){
     const r=meta36(o),terms=(r?.terms||'')+' '+(r?.application||'')
     if(/強化|高価買取|数量限定/.test(terms))boostPost=true
     const t=offerChecked(o);if(t>newest)newest=t
   }
   if(!newest&&top)newest=offerChecked(top)
   const isBoost=shops.length>=2||(delta!=null&&delta>0)||boostPost
   return {validTop,top,isRef,ser,pts,prev,prevDay,delta,shops,boostPost,newest,isBoost}
 }
 function sparkline(pts,dir,uid){
   if(!pts||!pts.length)return ''
   const W=82,H=30,px=2.5,py=4
   const col=dir>0?'#e5484d':dir<0?'#2f6bd8':'#a8a29e'
   const flat=pts.length<2||Math.max(...pts)===Math.min(...pts)
   if(flat){
     const y=H/2
     return `<svg class="sspark" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" aria-hidden="true"><line x1="${px}" y1="${y}" x2="${W-px}" y2="${y}" stroke="${col}" stroke-width="1.6" opacity=".8"/><circle cx="${W-px}" cy="${y}" r="2.4" fill="${col}"/></svg>`
   }
   const min=Math.min(...pts),max=Math.max(...pts),span=max-min
   const X=i=>px+(W-2*px)*i/(pts.length-1)
   const Y=v=>py+(H-2*py)*(1-(v-min)/span)
   const line=pts.map((v,i)=>(i?'L':'M')+X(i).toFixed(1)+' '+Y(v).toFixed(1)).join(' ')
   const area=line+' L '+X(pts.length-1).toFixed(1)+' '+H+' L '+px+' '+H+' Z'
   const gid='spg'+uid
   return `<svg class="sspark" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" aria-hidden="true"><defs><linearGradient id="${gid}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${col}" stop-opacity=".22"/><stop offset="1" stop-color="${col}" stop-opacity="0"/></linearGradient></defs><path d="${area}" fill="url(#${gid})"/><path d="${line}" fill="none" stroke="${col}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/><circle cx="${X(pts.length-1).toFixed(1)}" cy="${Y(pts[pts.length-1]).toFixed(1)}" r="2.4" fill="${col}"/></svg>`
 }
 function singleCard(x,i,opts={}){
   const p=x.p,st=x.ss||singleStat(x),top=st.top
   const pos=positions.get(p)
   const img=box36(p)?.image||p.priorityImage||(IMG[pos]&&'assets/img/'+IMG[pos])
   const dest=route(opts.demand?4:2,{id:p.id},true)
   const rank=pad2(i+1)
   const rawCond=top?(meta36(top)?.condition||p.cond||''):(p.cond||'')
   const cond=/^通常$|未確認|未記載|未明記|^$/.test(rawCond)?'':rawCond
   const rar=p.r&&p.r!=='未確認'?p.r:'カード'
   const code=String(p.c||'').replace(/^[A-Za-z0-9]+\s+(?=\d)/,'')
   const meta=[rar,code||p.s||''].filter(Boolean).join('｜')
   const favKey='product|'+p.id
   const fav=favorites().has(favKey)
   const imgHtml=img?'<img loading="lazy" src="'+h(img)+'" alt="">':'<span class="art">'+h(types[kind(p)]||'カード')+'</span>'
   if(!top){
     return `<div class="sitem"><a class="srow${opts.demand?' drow':''} notop" href="${h(dest)}"><span class="srank" aria-hidden="true">${rank}</span><span class="simg">${imgHtml}</span><span class="sinfo"><b class="sname">${h(p.n)}</b><small class="smeta">${h(meta)}${cond?'<em class="scond">'+h(cond)+'</em>':''}</small><span class="sshops"><span class="sbadge other">価格未取得</span></span></span><span class="sright"><span class="sstarPad"></span><b class="sprice off">¥—</b></span></a><button type="button" class="sstar" aria-label="お気に入り" aria-pressed="${fav}" data-star="${h(favKey)}">${fav?'★':'☆'}</button></div>`
   }
   const d=st.delta
   const deltaHtml=d!=null&&d!==0?`<small class="sdelta ${d>0?'up':'down'}">${d>0?'↑ +':'↓ -'}${money(Math.abs(d))}</small>`:''
   const shopName=id=>SHOPS[id]?.[0]||'店舗不明'
   const badge=(o,cls)=>`<span class="sbadge ${cls}" title="${h(shopName(o[0])+' '+money(o[2]))}"><i aria-hidden="true">👑</i><span class="sbName">${h(shopName(o[0]))}</span><b>${money(o[2])}</b></span>`
   let badges=''
   if(st.shops.length){
     badges+=badge(st.shops[0].o,'top')
     if(st.shops.length===2)badges+=badge(st.shops[1].o,'second')
     else if(st.shops.length>2)badges+=`<span class="sbadge other">他${st.shops.length-1}店舗</span>`
   }else if(st.isRef){
     badges+=badge(top,'second')+'<span class="sbadge other">参考</span>'
   }else{
     badges+=`<span class="sbadge other">${h(x.other?.find(v=>v.o===top)?.state||'未確認')}</span>`
   }
   // 72時間を超えた価格は「MM/DD 時点」バッジで表示（取得した最新買取表の値。新しい表が届くまで残す）
   if(top&&R3Prices.stale(top))badges+=`<span class="sbadge stale" title="取得から72時間を超えた価格です">${R3Prices.staleDay(top)} 時点</span>`
   const inner=`<span class="srank" aria-hidden="true">${rank}</span><span class="simg">${imgHtml}</span><span class="sinfo"><b class="sname">${h(p.n)}</b><small class="smeta">${h(meta)}${cond?'<em class="scond">'+h(cond)+'</em>':''}</small><span class="sshops">${badges}</span>${st.prev!=null?`<small class="sprev">前回 ${money(st.prev)}</small>`:''}</span><span class="sright"><span class="sstarPad"></span><b class="sprice">${money(top[2])}</b>${deltaHtml}${sparkline(st.pts,d,i)}</span>${opts.bars?'<span class="dbars">'+opts.bars+'</span>':''}`
   return `<div class="sitem"><a class="srow${opts.demand?' drow':''}" href="${h(dest)}">${inner}</a><button type="button" class="sstar" aria-label="お気に入り" aria-pressed="${fav}" data-star="${h(favKey)}">${fav?'★':'☆'}</button></div>`
 }
 function singleTabs(active,counts){
   return '<div class="sTabs" role="tablist" aria-label="カード一覧の絞り込み">'+singleTabDefs.map(([k,label])=>`<button type="button" role="tab" aria-selected="${active===k}" data-key="tab" data-value="${k}" class="stab${active===k?' active':''}">${label}${k==='rise'&&counts.rise>0?'<i class="dot" title="上昇'+counts.rise+'件"></i>':''}</button>`).join('')+'</div>'
 }
 function singleBannerHTML(label,count,latestT,extra){
   return `<div class="black sbBanner" data-bg="${extra&&extra.bg?extra.bg:'SINGLE'}"><div class="sbHead"><span class="sbTitle"><i class="sbBar" aria-hidden="true"></i>${h(label)}カード（全${Number(count).toLocaleString('ja-JP')}件）</span><span class="sbUpdate">更新 ${fmtMDHM(latestT)}</span></div>${extra&&extra.html?'<div class="sbExtra">'+extra.html+'</div>':''}<i class="sbRing" aria-hidden="true"></i></div>`
 }
 function singleEmptyGuide(guides){
   if(!guides||!guides.length)return '<p class="empty">該当するカードがありません</p>'
   return '<div style="margin:6px 0 12px;padding:14px;border:1px solid #d9cfb8;border-radius:12px;background:#fffdf8;display:flex;flex-direction:column;gap:8px">'+
     '<p style="margin:0;font-size:12px;line-height:1.6;color:#5d5445">この条件では0件です。下のボタンで絞り込みを変えて表示できます。</p>'+
     guides.map(([href,label])=>`<a href="${h(href)}" style="display:block;text-align:center;padding:11px 12px;border-radius:10px;background:#5b21b6;color:#fff;font-size:13px;font-weight:700;text-decoration:none">${h(label)}</a>`).join('')+
   '</div>'
 }
 function pageHeader(name,en){
   const tt=title?TITLES[title]:''
   return `<header class="light singleHead smHead"><div class="shRow"><button id="back" class="shBack" aria-label="戻る">‹</button><div class="shTtl"><h1${tt?' aria-label="'+h(tt)+'｜'+h(name)+'"':''}>${tt?h(tt)+'<span class="shSep" aria-hidden="true"></span>'+h(name):h(name)}</h1></div><a class="shHome" href="${h(route(1))}" aria-label="HOME"><svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M3.5 11.4 12 4l8.5 7.4v8.1c0 .6-.5 1.1-1.1 1.1h-4.2v-6h-2.8v6H4.6c-.6 0-1.1-.5-1.1-1.1z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></svg></a></div><div class="shSub"><strong>${h(en)} <i class="shSq" aria-hidden="true"></i></strong><small>${h(tt||'全タイトル')}</small></div></header>`
 }
 const aliases={ポケカ:'pokemon',ワンピ:'one_piece',遊戯王:'yu_gi_oh',ユニアリ:'union_arena',db:'dragon_ball'}
 function match(p,shopOnly=false){
   const k=kind(p)
   if(title&&title!==p.t||get('type')&&get('type')!==k||get('set')&&setOf(p)!==get('set')||get('cond')&&get('cond')!==p.cond||get('grade')&&get('grade')!==p.g||get('rare')&&get('rare')!==p.r)return false
   if(page===42&&!['box','pack','carton'].includes(k)||page===44&&!['ars','psa'].includes(k)||[2,12,13].includes(page)&&k!=='single'||page===7&&!(invPeek(p)&&invTotals(invPeek(p)).remain>0))return false
   if(shopOnly===true)return true
   if(!exCaseOk([p.n,p.c,p.s,p.r,setOf(p)].filter(Boolean).join(' '),query))return false
   const words=query.normalize('NFKC').toLowerCase().trim().split(/\s+/).filter(Boolean)
   return words.every(w=>Object.hasOwn(aliases,w)?aliases[w]===p.t:searchHit(p,w)||p.setCode?.toLowerCase()===w||[k,types[k],TITLES[p.t]].some(v=>v?.toLowerCase().includes(w)))
 }
 const historyKey='cm44-search-session'
 const recent=()=>JSON.parse(sessionStorage.getItem(historyKey)||'[]')
 function run(q){
   if(q)sessionStorage.setItem(historyKey,JSON.stringify([q,...recent().filter(x=>x!==q)].slice(0,30)))
   location.href=route(page===56?57:page,(page===12||page===13)?{q,pg:null}:{q},true)
 }
 const fields=()=>`<form><input type="search" aria-label="検索" placeholder="商品名・カード番号・収録弾" value="${h(query)}"><button>検索</button></form>${chips('t',{'':'全タイトル',...TITLES})}${[2,12,13].includes(page)?'':chips('type',{'':'全種別',...Object.fromEntries(Object.entries(types).filter(([k])=>page===42?['box','pack','carton'].includes(k):page===44?['psa','ars'].includes(k):true))})}<div class="chips">${select('set','収録弾',master.map(setOf))}${select('cond','状態',master.map(p=>p.cond))}${select('grade','グレード',P.map(p=>p.g))}${select('rare','レアリティ',master.map(p=>p.r))}${select('region','地域',['愛知','大阪','東京','未確認']).replace('地域：すべて','全国')}</div>${chips('method',{'':'店頭＋郵送',bring:'店頭のみ',mail:'郵送のみ',unknown:'方法未確認'})}`
 function searchTop(){
   return fields()+bar(1,'最近の検索')+card(recent().map((x,i)=>`<div class="row"><button class="grow" data-search="${i}">⌕　${h(x)}</button><button aria-label="履歴削除" data-delete="${i}">×</button></div>`).join('')+'<div class="row"><button data-delete="all">検索履歴をすべて削除</button>'+link(route(56,{t:''}),'検索条件をクリア')+'</div>')+note('全タイトルを横断検索できます。価格未取得の商品も検索できます。')+'<footer><button class="cta" id="submit">検索する ›</button></footer>'
 }


 let limit=40
 const more=count=>count>limit?'<button id="more">さらに表示（残り'+(count-limit)+'件）</button>':''

 const singleSortLabels={'':'発売日順',boost:'買取強化順',demand:'需要順',price:'最高確定買取価格順',up:'値上がり順',down:'値下がり順',time:'更新順',name:'商品名順',profit:'利益順',release:'発売日順'}
 function singleTrio(){
   const dropdown=(key,opts)=>`<select aria-label="${opts[0][1]}" data-key="${key}">${opts.map(([v,k])=>`<option value="${h(v)}" ${get(key)===v?'selected':''}>${h(k)}</option>`).join('')}</select>`
   const region=dropdown('region',[['','全国'],['愛知','愛知'],['大阪','大阪'],['東京','東京'],['未確認','郵送・全国']])
   const shops=dropdown('shop',[['','全店舗'],...SHOPS.map((s,i)=>[String(i),s[0]])])
   const sort=dropdown('sort',[['','発売日順'],['boost','買取強化順'],['demand','需要順'],['price','最高確定買取価格順'],['up','値上がり順'],['down','値下がり順'],['time','更新順'],['name','商品名順'],['profit','利益順'],['release','発売日順']])
   return `<div class="trio sTrio">${region}${shops}${sort}</div>`
 }
 function singleFilterSummary(){
   const r=get('region'),m=get('method'),sid=get('shop')
   const parts=[]
   if(m==='mail'&&!r)parts.push('郵送・全国')
   else{
     const rl=r==='未確認'?'郵送・全国':(r||'全国')
     const ml={bring:'店頭',mail:'郵送',unknown:'方法未確認'}[m]||''
     parts.push(ml?rl+'・'+ml:rl)
   }
   if(sid!==''&&SHOPS[sid])parts.push(SHOPS[sid][0])
   const sk=get('sort')
   if(sk&&sk!=='release')parts.push(singleSortLabels[sk]||sk)
   return parts.join(' ／ ')
 }
 function singleFilterDetails(){
   let open=false;try{open=sessionStorage.getItem('cm2-filter-open')==='1'}catch{}
   return `<details class="sFilterWrap"${open?' open':''}><summary><span class="sfLbl">絞り込み</span><span class="sfVal">${h(singleFilterSummary())} <i aria-hidden="true">▾</i></span></summary><div class="sfBody">${singleTrio()}${singleMoreFilters()}</div></details>`
 }
 function singleFilters(){
   const form=`<form class="sSearch" role="search"><span class="sIco" aria-hidden="true"><svg viewBox="0 0 24 24" width="20" height="20"><circle cx="10.5" cy="10.5" r="6.5" fill="none" stroke="currentColor" stroke-width="2"/><path d="m15.5 15.5 5 5" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg></span><input type="search" aria-label="検索" placeholder="カード名・番号で検索" value="${h(query)}"><button type="submit" class="sScan" aria-label="検索"><svg viewBox="0 0 24 24" width="21" height="21"><path d="M4 8V5.6C4 4.7 4.7 4 5.6 4H8M16 4h2.4c.9 0 1.6.7 1.6 1.6V8M20 16v2.4c0 .9-.7 1.6-1.6 1.6H16M8 20H5.6C4.7 20 4 19.3 4 18.4V16M7 12h10" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg></button></form>`
   return form+chips('cap',{all:'すべて',100:'100円以下',500:'500円以下',1000:'1,000円以下',5000:'5,000円以下',owned:'手持ち'})
 }
 function singleMoreFilters(){
   return chips('state',{'':'確定価格のみ',all:'未取得も含む',confirmed:'確定価格あり',reference:'参考価格あり',unknown:'未確認・受付終了',expired:'期限切れ',none:'価格未取得'})+chips('t',{'':'全タイトル',...TITLES})+chips('method',{'':'店頭＋郵送',bring:'店頭のみ',mail:'郵送のみ',unknown:'方法未確認'})+'<div class="chips">'+select('set','収録弾',master.map(setOf))+select('rare','レアリティ',master.map(p=>p.r))+select('cond','状態',master.map(p=>p.cond))+'</div>'
 }
 function stepNav(){
   if(page>=51&&page<=53&&!archiveMode)return ''
   if(page>=15&&page<=25&&!archiveMode)return ''
   if(page>=9&&page<=11&&!archiveMode)return bulkSteps()
   const groups=[[9,11,['カード選択','購入情報','内容確認']],[15,17,['商品選択','売却情報','確認・登録']],[20,25,['商品選択','振り分け','ルート','経費','利益','比較']],[51,53,['商品選択','購入情報','登録確認']]]
   const flow=groups.find(([a,b])=>page>=a&&page<=b)
   if(!flow)return ''
   return '<div class="steps">'+flow[2].map((label,i)=>`<div class="${page>=flow[0]+i?'done':''}"><b>${page>flow[0]+i?'✓':i+1}</b>${label}</div>`).join('')+'</div>'
 }
 function inventoryRows(data){
   return '<div class="stockRows"><div><small>商品名</small><small>所有数</small><small>評価額／点</small><small>想定利益</small></div>'+data.slice(0,limit).map(x=>{
     const t=invTotals(invPeek(x.p)),o=x.valid[0]
     return link(route(8,{id:x.p.id},true),`<b>${h(x.p.n)}<small>${h(x.p.c+' '+x.p.r)}</small></b><span>${t.remain}</span><span>${money(o?.[2])}</span><span>${o?profit(o[2]*t.remain-t.remainCost):'—'}</span>`)
   }).join('')+'</div>'+more(data.length)
 }
 function stockSummary(data){
   const t={qty:0,cost:0,total:0,known:0,missing:0}
   for(const x of data){
     const v=invTotals(invPeek(x.p))
     t.qty+=v.remain;t.cost+=v.remainCost
     if(!x.valid.length)t.missing+=v.remain
     else {t.total+=v.remain*x.valid[0][2];t.known+=v.remainCost}
   }
   const any=t.qty>t.missing
   return '<div class="black" data-bg="INVENTORY"><div class="summaryGrid">'+[['総在庫数',t.qty+'点'],['取得原価合計',money(t.cost)],['評価額合計',money(any?t.total:null)],['想定利益',any?profit(t.total-t.known):'—']].map(([k,v])=>'<b><small>'+k+'</small>'+v+'</b>').join('')+'</div><small>確定相場なし '+t.missing+'点は評価・利益の対象外</small></div>'
 }
 // ===== INVENTORY (cm=7) / INVENTORY DETAIL (cm=8) : ideal design =====
 const invIcon=(d,size=16)=>prSvg(d,size)
 const invIco={
   coin:invIcon('M12 4c4.4 0 8 1.6 8 3.5S16.4 11 12 11 4 9.4 4 7.5 7.6 4 12 4zM4 7.5V12c0 1.9 3.6 3.5 8 3.5s8-1.6 8-3.5V7.5M4 12v4.5c0 1.9 3.6 3.5 8 3.5s8-1.6 8-3.5V12',17),
   chart:invIcon('M5 20V11M12 20V4M19 20v-6',17),
   trend:invIcon('M3 16.5l6-6 4 4 7.5-8.5M14.5 6H21v6.5',17),
   layers:invIcon('M12 3.5l9 4.7-9 4.7-9-4.7zM3 12.4l9 4.7 9-4.7M3 16.4l9 4.7 9-4.7',17),
   plus:invIcon('M12 5v14M5 12h14',14),
   down:invIcon('M12 4v12M7 11l5 5 5-5M5 20h14',14),
   scan:invIcon('M4 8V5h3M17 5h3v3M20 16v3h-3M7 19H4v-3M7 12h10',14),
   gear:invIcon('M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM19.4 13l1.4-1-1.5-2.6-1.6.5-1.5-.9-.3-1.7h-3l-.3 1.7-1.5.9-1.6-.5-1.5 2.6 1.4 1-1.4 1 1.5 2.6 1.6-.5 1.5.9.3 1.7h3l.3-1.7 1.5-.9 1.6.5 1.5-2.6z',13),
   crown:invIcon('M3 8l4 4 5-6 5 6 4-4-2 11H5z',11),
   store:invIcon('M3 9l1.5-5h15L21 9M4 9v11h16V9M9 20v-6h6v6M3 9h18',15),
   mail:invIcon('M4 6h16v12H4zM4 7l8 6 8-6',15),
   cart:invIcon('M3 4h2l2.2 11h10.6L20 8H6.4M9.5 20a1.2 1.2 0 1 0 0-2.4 1.2 1.2 0 0 0 0 2.4zM17 20a1.2 1.2 0 1 0 0-2.4 1.2 1.2 0 0 0 0 2.4z',15),
   pencil:invIcon('M4 20l4-1L19 8l-3-3L5 16zM14 6l4 4',12),
   box:invIcon('M3 4h18v4H3zM5 8v11h14V8M10 12h4',15)
 }
 const invSigned=n=>Number.isFinite(n)?(n>0?'+':n<0?'-':'')+'¥'+Math.abs(Math.round(n)).toLocaleString('ja-JP'):'—'
 const invArea=()=>{const r=get('region');return r&&r!=='未確認'?r:'愛知'}
const invLotPlanned=(inv,id)=>(inv.plans||[]).filter(pl=>pl.status==='active').reduce((s,pl)=>s+(pl.alloc||[]).filter(a=>a.lotId===id).reduce((n,a)=>n+(a.qty-(a.sold||0)),0),0)
 function invBest(p){
   const xb=R3Prices.offers(p,{area:invArea(),method:'bring'})
   const xm=R3Prices.offers(p,{method:'mail',area:''})
   const uniq=a=>a.filter((o,i)=>a.indexOf(o)===i)
   const valid=uniq([...xb.valid,...xm.valid]).sort((a,b)=>b[2]-a[2]||time(b)-time(a))
   const refs=uniq([...xb.refs,...xm.refs]).sort((a,b)=>b[2]-a[2]||time(b)-time(a))
   return {xb,xm,valid,refs,vb:valid[0]||null,rb:valid[0]?null:(refs[0]||null)}
 }
 function invKnown(inv){
   let knownQty=0,knownCost=0,unknownQty=0
   for(const l of (inv?.lots||[])){
     const qty=Math.max(0,(l.qty||0)-(l.sold||0))
     if(!qty)continue
     const cost=lotCost(l)-(l.soldCost||0)
     if(l.unitKnown===false||l.unit==null)unknownQty+=qty
     else{knownQty+=qty;knownCost+=cost}
   }
   return {knownQty,knownCost:Math.round(knownCost),unknownQty,allKnown:unknownQty===0}
 }
 function invInfo(p){
   const inv=invPeek(p);if(!inv)return null
   const t=invTotals(inv),k=invKnown(inv)
   const b=invBest(p),top=b.vb||b.rb||null,ref=!b.vb&&!!b.rb
   const unitCost=k.knownQty>0?Math.round(k.knownCost/k.knownQty):null
   const evalUnit=top?top[2]:null
   const gainTotal=evalUnit!=null&&t.remain>0&&k.allKnown?evalUnit*t.remain-k.knownCost:null
   const gainUnit=evalUnit!=null&&unitCost!=null&&k.allKnown?evalUnit-unitCost:null
   const gainRate=gainTotal!=null&&k.knownCost>0?Math.round(gainTotal*100/k.knownCost):null
   return {inv,t,k,b,top,ref,unitCost,evalUnit,gainTotal,gainUnit,gainRate}
 }
 function invHero(prods,extra){
   let qty=0,cost=0,val=0,valCost=0,valQty=0,missing=0,planned=0,unknown=0
   for(const p of prods){
     const iv=invPeek(p),t=invTotals(iv),k=invKnown(iv)
     qty+=t.remain;cost+=k.knownCost;planned+=t.planned;unknown+=k.unknownQty
     const b=invBest(p)
     if(b.vb&&t.remain>0&&k.allKnown){val+=t.remain*b.vb[2];valCost+=k.knownCost;valQty+=t.remain}
     else if(t.remain>0)missing+=t.remain
   }
   if(extra){qty+=extra.qty||0;cost+=extra.cost||0;missing+=extra.qty||0;unknown+=extra.unknownQty||0}
   const gain=valQty?val-valCost:null
   const rate=gain!=null&&valCost>0?Math.round(gain*100/valCost):null
   const cell=(ico,label,value,sub,cls)=>`<div class="invHeroCell${cls?' '+cls:''}"><div class="invHeroTop">${ico}<small>${label}</small></div><b>${value}</b>${sub||''}</div>`
   return `<div class="black invHero" data-bg="INVENTORY">`+
     `<div class="invHeroTop2">`+
       cell(`<span class="invHIco">${dico.cards}</span>`,'総在庫数',`${qty.toLocaleString('ja-JP')}<span>点</span>`,'','lead')+
       cell(`<span class="invHIco">${invIco.coin}</span>`,'取得原価合計',money(cost),'','lead')+
     `</div>`+
     `<div class="invHeroBot3">`+
       cell(`<span class="invHIco">${invIco.chart}</span>`,'評価額合計<small class="invHeroSub">（買取基準）</small>',valQty?money(val):'—')+
       cell(`<span class="invHIco">${invIco.trend}</span>`,'想定利益',gain!=null?`<em class="${gain>0?'':gain<0?'dn':''}">${invSigned(gain)}</em>`:'—',rate!=null?`<small class="invHeroRate">（利益率 ${(rate>0?'+':'')+rate}%）</small>`:'','hot')+
       cell(`<span class="invHIco">${invIco.layers}</span>`,'売却予定数',`${planned.toLocaleString('ja-JP')}<span>点</span>`)+ 
     `</div>`+
     (missing||unknown?`<small class="invHeroNote">${missing?`確定相場なし ${missing.toLocaleString('ja-JP')}点`:''}${missing&&unknown?' ／ ':''}${unknown?`原価不明 ${unknown.toLocaleString('ja-JP')}点`:''}は評価・利益の対象外 ／ 評価額は${h(invArea())}店頭・全国郵送の最高確定買取（取得した最新買取表）基準</small>`:`<small class="invHeroNote">評価額は${h(invArea())}店頭・全国郵送の最高確定買取（取得した最新買取表）基準</small>`)+ 
   `</div>`
 }
 function invFilters(){
   const ownedProds=master.filter(p=>{const iv=invPeek(p);return iv&&invTotals(iv).remain>0})
   const kinds=[...new Set(ownedProds.map(kind))]
   const conds=[...new Set(ownedProds.map(p=>p.cond).filter(Boolean))]
   const sel=(key,label,opts)=>`<select class="invSel" data-key="${key}" aria-label="${label}">${opts.map(([v,l])=>`<option value="${h(v)}" ${get(key)===v?'selected':''}>${h(l)}</option>`).join('')}</select>`
   return `<div class="invFilters">`+
     sel('type','種別',[['','種別 すべて'],...kinds.map(k=>[k,'種別 '+types[k]])])+
     sel('cond','状態',[['','状態 すべて'],...conds.map(c=>[c,'状態 '+c])])+
     sel('stock','在庫',[['','在庫 すべて'],['planned','売却予定あり'],['unalloc','未割当あり']])+
   `</div>`+
   `<form class="sSearch invSearch" role="search"><span class="sIco" aria-hidden="true"><svg viewBox="0 0 24 24" width="20" height="20"><circle cx="10.5" cy="10.5" r="6.5" fill="none" stroke="currentColor" stroke-width="2"/><path d="m15.5 15.5 5 5" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg></span><input type="search" aria-label="検索" placeholder="カード名で検索" value="${h(query)}"><button type="submit" class="sScan" aria-label="検索"><svg viewBox="0 0 24 24" width="21" height="21"><path d="M4 8V5.6C4 4.7 4.7 4 5.6 4H8M16 4h2.4c.9 0 1.6.7 1.6 1.6V8M20 16v2.4c0 .9-.7 1.6-1.6 1.6H16M8 20H5.6C4.7 20 4 19.3 4 18.4V16M7 12h10" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg></button></form>`
 }
 const invPageSize=20
 function invListHead(count){
   const sort=get('sort')||''
   return `<div class="invListHead"><div class="invListT"><h2>在庫一覧<small>（ALL ${count} ITEMS）</small></h2></div>`+
     `<div class="invListR"><span>全${count}件<i aria-hidden="true"></i></span><select class="invSort" data-key="sort" aria-label="並び替え">${[['','想定利益順'],['eval','評価額順'],['qty','所持数順'],['cost','取得原価順'],['rate','利益率順'],['name','商品名順']].map(([v,l])=>`<option value="${v}" ${sort===v?'selected':''}>${l}</option>`).join('')}</select></div></div>`
 }
 function invRows(rows){
   if(!rows.length)return ''
   return `<div class="invTable">`+
     `<div class="invThead"><span></span><span>カード名</span><span>所持数</span><span>評価額/枚</span><span>想定利益</span><span></span></div>`+
     rows.map(({p,i})=>{
       const pos=positions.get(p)
       const img=box36(p)?.image||p.priorityImage||(IMG[pos]&&'assets/img/'+IMG[pos])
       const imgHtml=img?`<img loading="lazy" src="${h(img)}" alt="">`:`<span class="art">${h(types[kind(p)]||'カード')}</span>`
       const rar=p.r&&p.r!=='未確認'?`<em class="invRar">${h(p.r)}</em>`:''
       const gain=i.gainTotal
       return `<a class="invRow" href="${h(route(8,{id:p.id},true))}">`+
         `<span class="invImg">${imgHtml}</span>`+
         `<span class="invName"><b>${h(p.n)}</b>${rar}<small>${h([p.c,setOf(p)].filter(Boolean).join(' ／ '))}</small></span>`+
         `<span class="invQty">${i.t.remain}<small>${prUnitWord(p)}</small></span>`+
         `<span class="invEval">${i.evalUnit!=null?money(i.evalUnit):'—'}${i.ref?'<small class="invRefMark">参考</small>':(i.top&&R3Prices.stale(i.top)?`<small class="invStaleMark">${R3Prices.staleDay(i.top)} 時点</small>`:'')}</span>`+
         `<span class="invGain ${gain>0?'up':gain<0?'dn':''}">${gain!=null?invSigned(gain):'—'}</span>`+
         `<i class="invGo" aria-hidden="true">›</i>`+
       `</a>`
     }).join('')+`</div>`
 }
 function invPager(total,cur){
   const pages=Math.ceil(total/invPageSize)
   if(pages<=1)return ''
   const href=n=>route(7,{ip:n===1?null:String(n)},true)
   const nums=[]
   for(let n=1;n<=pages;n++){
     if(n===1||n===pages||Math.abs(n-cur)<=1)nums.push(n)
     else if(nums[nums.length-1]!=='…')nums.push('…')
   }
   return `<div class="invPager">`+
     (cur>1?`<a href="${h(href(cur-1))}" aria-label="前のページ">‹</a>`:'<span class="off">‹</span>')+
     nums.map(n=>n==='…'?'<span class="dots">…</span>':`<a href="${h(href(n))}" class="invPgNum${n===cur?' on':''}"${n===cur?' aria-current="page"':''}>${n}</a>`).join('')+
     (cur<pages?`<a href="${h(href(cur+1))}" aria-label="次のページ">›</a>`:'<span class="off">›</span>')+
   `</div>`
 }
 function invEmpty(){
   return `<div class="invEmpty"><b>在庫はまだありません</b><p>購入したカードを登録すると、所有数・取得原価・評価額・想定利益をここで一括管理できます。</p><div class="invEmptyActs"><a href="${h(route(51))}">＋ 在庫を個別登録</a><a href="${h(route(9))}">収録弾から一括登録</a></div></div>`
 }
 function invActsMain(){
   return `<div class="invActs">`+
     `<a class="invAct primary" href="${h(route(51))}"><i>${invIco.plus}</i><span>在庫を追加</span></a>`+
     `<button type="button" id="csv" class="invAct"><i>${invIco.down}</i><span>CSV出力</span></button>`+
     `<a class="invAct" href="${h(route(9))}"><i>${invIco.scan}</i><span>在庫一括編集</span></a>`+
     `<a class="invAct" href="${h(go(15))}"><i>${invIco.cart}</i><span>売却予定リストに追加</span></a>`+
     `<a class="invAct" href="${h(route(5))}"><i>${invIco.trend}</i><span>差益レーダーで分析</span></a>`+
     `<a class="invAct" href="${h(route(3))}"><i>${invIco.chart}</i><span>需要レーダーで確認</span></a>`+
   `</div>`+
   `<div class="invQuick"><a href="${h(route(50))}">売却管理</a><a href="${h(route(46))}">店舗比較</a><a href="${h(route(6))}">差益詳細</a></div>`
 }
 function invSimModel(p,cfg){
   const inv=invPeek(p),t=invTotals(inv)
   const remain=Math.max(0,t.remain),unitWord=prUnitWord(p)
   const qty=remain>0?Math.max(1,Math.min(remain,Math.round(prNumStr(cfg.qty)??remain))):0
   const unitCost=remain>0?Math.round(t.remainCost/remain):null
   const costTotal=remain>0?Math.round(t.remainCost*qty/remain):null
   const xb=R3Prices.offers(p,{area:invArea(),method:'bring'})
   const xm=R3Prices.offers(p,{method:'mail',area:''})
   const bO=xb.valid[0]||xb.refs[0]||null,mO=xm.valid[0]||xm.refs[0]||null
   const travel=prNumStr(cfg.travel),postage=prNumStr(cfg.postage)
   const fleaPrice=prNumStr(cfg.fleaPrice),fleaShip=prNumStr(cfg.fleaShip)
   const bring={o:bO,conf:!!xb.valid[0],net:bO?bO[2]*qty:null,expense:travel}
   const mail={o:mO,conf:!!xm.valid[0],net:mO?mO[2]*qty:null,expense:postage}
   const fleaNet=fleaPrice!=null?fleaPrice*qty:null
   const fleaFee=fleaNet!=null?Math.floor(fleaNet*0.1):null
   const fleaExpense=fleaNet!=null&&fleaShip!=null?fleaFee+fleaShip:null
   const flea={price:fleaPrice,net:fleaNet,fee:fleaFee,ship:fleaShip,expense:fleaExpense}
   bring.profit=bring.net!=null&&travel!=null&&costTotal!=null?bring.net-travel-costTotal:null
   mail.profit=mail.net!=null&&postage!=null&&costTotal!=null?mail.net-postage-costTotal:null
   flea.profit=fleaNet!=null&&fleaExpense!=null&&costTotal!=null?fleaNet-fleaExpense-costTotal:null
   const ready=[['bring',bring.profit],['mail',mail.profit],['flea',flea.profit]].filter(x=>x[1]!=null).sort((a,b)=>b[1]-a[1])
   const bestKey=ready[0]?ready[0][0]:''
   return {qty,remain,unitWord,unitCost,costTotal,bring,mail,flea,travel,postage,bestKey,cfg}
 }
 const invFleaFeeText=f=>f.fee==null?'—':f.ship==null?`手数料 ${money(f.fee)}（送料未入力）`:money(f.fee+f.ship)
 function invSimHtml(p,m){
   const uw=m.unitWord,qty=m.qty,cfg=m.cfg||{}
   const gainHtml=v=>v!=null?invSigned(v):'—'
   const gainCls=v=>v==null?'':v>0?'gain':v<0?'loss':''
   const bringRow=m.bring.o
     ? `<div class="invSimRow${m.bestKey==='bring'?' best':''}" data-invrow="bring">`+
         `<div class="invSimRh"><span class="invSimIco">${invIco.store}</span><b>店頭持込</b><span class="invState ${m.bring.conf?'ok':'ref'}">${m.bring.conf?'確定':'参考'}</span><span class="invSimUnit">想定買取単価 ${money(m.bring.o[2])}</span>${m.bring.conf&&R3Prices.stale(m.bring.o)?staleTag(m.bring.o):''}<span class="invBest" data-invbest="bring"${m.bestKey==='bring'?'':' hidden'}>${invIco.crown}ベスト</span></div>`+
         `<div class="invSimGrid g3">`+
           `<div><small>売却額（<span data-invqty>${qty}</span>${uw}）</small><b id="invNetBring">${money(m.bring.net)}</b></div>`+
           `<div><small>経費（交通費・雑費）</small><span class="invFee"><input id="invTravel" type="number" inputmode="numeric" min="0" step="1" placeholder="未入力" value="${h(cfg.travel??'')}" aria-label="店頭持込の交通費・雑費"><i>円</i></span></div>`+
           `<div class="invGainCell"><small>想定利益</small><b id="invProfitBring" class="${gainCls(m.bring.profit)}">${gainHtml(m.bring.profit)}</b></div>`+
         `</div>`+
       `</div>`
     : `<div class="invSimRow" data-invrow="bring"><div class="invSimRh"><span class="invSimIco">${invIco.store}</span><b>店頭持込</b><span class="invState none">未取得</span></div><p class="invSimNone">${h(invArea())}の店頭買取価格はまだ取得されていません。</p></div>`
   const mailRow=m.mail.o
     ? `<div class="invSimRow${m.bestKey==='mail'?' best':''}" data-invrow="mail">`+
         `<div class="invSimRh"><span class="invSimIco">${invIco.mail}</span><b>郵送買取</b><span class="invState ${m.mail.conf?'ok':'ref'}">${m.mail.conf?'確定':'参考'}</span><span class="invSimUnit">想定買取単価 ${money(m.mail.o[2])}</span>${m.mail.conf&&R3Prices.stale(m.mail.o)?staleTag(m.mail.o):''}<span class="invBest" data-invbest="mail"${m.bestKey==='mail'?'':' hidden'}>${invIco.crown}ベスト</span></div>`+
         `<div class="invSimGrid g3">`+
           `<div><small>売却額（<span data-invqty>${qty}</span>${uw}）</small><b id="invNetMail">${money(m.mail.net)}</b></div>`+
           `<div><small>経費（送料・梱包材）</small><span class="invFee"><input id="invPostage" type="number" inputmode="numeric" min="0" step="1" placeholder="未入力" value="${h(cfg.postage??'')}" aria-label="郵送買取の送料・梱包材"><i>円</i></span></div>`+
           `<div class="invGainCell"><small>想定利益</small><b id="invProfitMail" class="${gainCls(m.mail.profit)}">${gainHtml(m.mail.profit)}</b></div>`+
         `</div>`+
       `</div>`
     : `<div class="invSimRow" data-invrow="mail"><div class="invSimRh"><span class="invSimIco">${invIco.mail}</span><b>郵送買取</b><span class="invState none">未取得</span></div><p class="invSimNone">全国の郵送買取価格はまだ取得されていません。</p></div>`
   const fleaRow=`<div class="invSimRow${m.bestKey==='flea'?' best':''}" data-invrow="flea">`+
     `<div class="invSimRh"><span class="invSimIco">${invIco.cart}</span><b>フリマ</b><span class="invState ref">参考</span><span class="invSimUnit">入力単価から試算</span><span class="invBest" data-invbest="flea"${m.bestKey==='flea'?'':' hidden'}>${invIco.crown}参考上ベスト</span></div>`+
     `<div class="invSimGrid g4">`+
       `<div><small>販売単価 / ${uw}（入力）</small><span class="invFee"><input id="invFleaPrice" type="number" inputmode="numeric" min="0" step="1" placeholder="入力" value="${h(cfg.fleaPrice??'')}" aria-label="フリマ販売単価"><i>円</i></span></div>`+
       `<div><small>売却額（<span data-invqty>${qty}</span>${uw}）</small><b id="invNetFlea">${m.flea.net!=null?money(m.flea.net):'—'}</b></div>`+
       `<div><small>経費（手数料10%・送料）</small><span class="invFeeFee"><b id="invFeeFlea">${invFleaFeeText(m.flea)}</b><span class="invFeeShip">送料<input id="invFleaShip" type="number" inputmode="numeric" min="0" step="1" placeholder="未入力" value="${h(cfg.fleaShip??'')}" aria-label="フリマの送料"><i>円</i></span></span></div>`+
       `<div class="invGainCell"><small>想定利益</small><b id="invProfitFlea" class="${gainCls(m.flea.profit)}">${gainHtml(m.flea.profit)}</b></div>`+
     `</div>`+
   `</div>`
   return bringRow+mailRow+fleaRow
 }
 function invDetailVals(){
   const g=id=>{const el=app.querySelector('#'+id);return el?el.value:''}
   const q=app.querySelector('#invQtyVal')
   return {qty:q?q.textContent.trim():'',travel:g('invTravel'),postage:g('invPostage'),fleaPrice:g('invFleaPrice'),fleaShip:g('invFleaShip')}
 }
 function invDetailUpdate(){
   if(page!==8||!pick||archiveMode||get('lot'))return
   if(!app.querySelector('.invSimCard'))return
   const vals=invDetailVals(),m=invSimModel(pick,vals)
   try{sessionStorage.setItem('cm44-inv-sim-'+pick.id,JSON.stringify(vals))}catch{}
   const set=(id,html)=>{const el=app.querySelector('#'+id);if(el)el.innerHTML=html}
   const setCls=(id,cls)=>{const el=app.querySelector('#'+id);if(el)el.className=cls}
   const uw=m.unitWord
   set('invSimTitle',`売却シミュレーション<small>（売却枚数: ${m.qty}${uw}）</small>`)
   for(const el of app.querySelectorAll('[data-invqty]'))el.textContent=String(m.qty)
   if(m.bring.net!=null){set('invNetBring',money(m.bring.net));set('invProfitBring',m.bring.profit!=null?invSigned(m.bring.profit):'—');setCls('invProfitBring',m.bring.profit==null?'':m.bring.profit>0?'gain':m.bring.profit<0?'loss':'')}
   if(m.mail.net!=null){set('invNetMail',money(m.mail.net));set('invProfitMail',m.mail.profit!=null?invSigned(m.mail.profit):'—');setCls('invProfitMail',m.mail.profit==null?'':m.mail.profit>0?'gain':m.mail.profit<0?'loss':'')}
   set('invNetFlea',m.flea.net!=null?money(m.flea.net):'—')
   set('invFeeFlea',invFleaFeeText(m.flea))
   set('invProfitFlea',m.flea.profit!=null?invSigned(m.flea.profit):'—');setCls('invProfitFlea',m.flea.profit==null?'':m.flea.profit>0?'gain':m.flea.profit<0?'loss':'')
   for(const el of app.querySelectorAll('[data-invbest]')){
     const k=el.dataset.invbest,isBest=!!m.bestKey&&m.bestKey===k
     el.hidden=!isBest
     const row=el.closest('.invSimRow');if(row)row.classList.toggle('best',isBest)
   }
 }
 function invListHeader(){
   return `<header class="light singleHead invHead">`+
     `<div class="shRow"><button id="back" class="shBack" aria-label="戻る">‹</button><div class="shTtl invTtl"><h1>在庫管理</h1><span class="invEn">INVENTORY</span></div><a class="shHome" href="${h(route(1))}" aria-label="HOME">${prHomeSvg}</a></div>`+
     `<div class="shSub invSub"><small>仕入れ・在庫・売却・利益を一括管理</small></div>`+
   `</header>`
 }
 function invDetailHeader(){
   return `<header class="light singleHead invHead invdHead">`+
     `<div class="shRow"><button id="back" class="shBack" aria-label="戻る">‹</button><div class="shTtl invTtl"><h1>在庫詳細</h1></div><a class="shHome" href="${h(route(1))}" aria-label="HOME">${prHomeSvg}</a></div>`+
     `<div class="shSub invSub"><strong>INVENTORY DETAIL</strong></div>`+
   `</header>`
 }
 function inventoryDetail(p){
   const inv=invPeek(p)
   if(!inv||!inv.lots.length)return note('在庫登録がありません。在庫個別登録から購入ロットを登録してください。')+menu(route(51),'＋ 在庫を個別登録')
   if(get('lot'))return lotEditor(p,inv)
   const info=invInfo(p),t=info.t,lots=sortedLots(inv),unitWord=prUnitWord(p),remain=t.remain
   const tab=get('tab')||''
   const pos=positions.get(p)
   const img=box36(p)?.image||p.priorityImage||(IMG[pos]&&'assets/img/'+IMG[pos])
   const imgHtml=img?`<img loading="lazy" src="${h(img)}" alt="">`:`<span class="art">${h(types[kind(p)]||'カード')}</span>`
   const cond=/^通常$|未確認|未記載|未明記|^$/.test(p.cond||'')?'':p.cond
   const hero=`<section class="dhero invdHero">`+
     `<i class="invdGhost" aria-hidden="true">INVENTORY</i>`+
     `<div class="invdHeroMain">`+
       `<div class="invdHeroImg">${imgHtml}</div>`+
       `<div class="invdHeroInfo">`+
         `<span class="invdTag">${h(TITLES[p.t]||'商品')}</span>`+
         `<h2 class="invdName">${h(p.n)}</h2>`+
         `<small class="invdCat">${h([TITLES[p.t],types[kind(p)],p.r].filter(Boolean).join(' ／ '))}</small>`+
         (p.c?`<small class="invdCode">カード No. ${h(p.c)}</small>`:'')+
         `<div class="invdTags"><span class="invdPill type">${h(TITLES[p.t]||'')}</span><span class="invdPill">${h(types[kind(p)])}</span>${p.r?`<span class="invdPill">${h(p.r)}</span>`:''}${cond?`<span class="invdPill">${h(cond)}</span>`:''}${p.g?`<span class="invdPill">${h(p.g)}</span>`:''}</div>`+
         `<span class="invdStamp pdStamp${info.ref?' ref':''}">${prIco.shield}<span><b>${info.ref?'参考価格基準':'評価基準'}</b><small>VALUATION</small></span></span>`+
       `</div>`+
     `</div>`+
   `</section>`
   const stats=`<div class="black invdStats" data-bg="INVENTORY">`+
     `<div class="invdStat"><small>所持数</small><b>${remain}<span>${unitWord}</span></b></div>`+
     `<div class="invdStat"><small>取得原価 / ${unitWord}</small><b>${info.unitCost!=null?money(info.unitCost):'—'}</b></div>`+
     `<div class="invdStat"><small>評価額 / ${unitWord}</small><b>${info.evalUnit!=null?money(info.evalUnit):'—'}</b>${info.top&&!info.ref&&R3Prices.stale(info.top)?`<span class="invdStatNote">${R3Prices.staleDay(info.top)} 時点</span>`:''}</div>`+
     `<div class="invdStat"><small>想定利益 / ${unitWord}</small><b class="${info.gainUnit==null?'':info.gainUnit>0?'gain':info.gainUnit<0?'loss':''}">${info.gainUnit!=null?invSigned(info.gainUnit):'—'}</b></div>`+
     `<div class="invdStat accent"><small>想定利益合計</small><b class="${info.gainTotal==null?'':info.gainTotal>0?'gain':info.gainTotal<0?'loss':''}">${info.gainTotal!=null?invSigned(info.gainTotal):'—'}</b></div>`+
   `</div>`
   const tabs=`<div class="invdTabs" role="tablist">`+[['','在庫詳細'],['shops','店舗別買取'],['sales','売却履歴']].map(([v,l])=>`<button type="button" role="tab" aria-selected="${tab===v}" class="invdTab${tab===v?' active':''}" data-key="tab" data-value="${v}">${l}</button>`).join('')+`</div>`
   let body=''
   if(tab==='shops'){body=dsec('店舗別買取','BUYBACK BY STORE')+detailShopList(p,prSets(p))}
   else if(tab==='sales'){
     const rows=sales.filter(x=>x.p.id===p.id)
     body=dsec('売却履歴','SELL HISTORY')+(rows.length?historyList(rows):note('この在庫の売却履歴はまだありません。'))+`<div class="invQuick"><a href="${h(go(15,{id:p.id}))}">すぐ売却</a><a href="${h(route(26))}">売却履歴一覧</a></div>`
   } else {
     const lotHead=`<div class="invLotHead"><span>取得日</span><span>取得先</span><span>数量</span><span>単価</span><span>合計金額</span><span>残数</span><span></span></div>`
     const lotRows=lots.map(l=>{
       const rem=l.qty-l.sold,pl=invLotPlanned(inv,l.id)
       return `<div class="invLotRow">`+
         `<span class="invLotDate">${h(String(l.date||'未記録').replaceAll('-','/'))}</span>`+
         `<span class="invLotSrc"><em>${h(l.src||'未入力')}</em></span>`+
         `<span class="invLotQ">${l.qty}</span>`+
         `<span class="invLotU">${l.unitKnown===false?'原価不明':money(l.unit)}</span>`+
         `<span class="invLotT">${l.unitKnown===false?'—':money(lotCost(l))}</span>`+
         `<span class="invLotR">${rem}${pl>0?`<small>予定${pl}</small>`:''}</span>`+
         `<a class="invLotEdit" href="${h(route(8,{id:p.id,lot:l.id,flow:started()},true))}" aria-label="ロット #${l.id} を編集">${invIco.pencil}</a>`+
       `</div>`+(l.proof?`<div class="invLotProof">${proofView(l.proof)}</div>`:'')
     }).join('')
     const lotsCard=`<div class="dsec"><h2>ロット別在庫<small>（${lots.length}ロット・合計${remain}${unitWord}）</small></h2><span>INVENTORY / LOT</span></div>`+
       `<div class="invLotCard">${lotHead}${lotRows}<a class="invLotAdd" href="${h(route(52,{id:p.id,flow:started()},true))}">${invIco.plus}ロットを追加</a></div>`
     const anchor=info.top||offers(p).valid[0]||offers(p).refs[0]||null
     const chartHtml=`<div class="invdChart">${detailChart(p,anchor,'価格推移（買取価格）','PRICE HISTORY')}</div>`
     const simKey='cm44-inv-sim-'+p.id
     let cfg={}
     try{cfg=JSON.parse(sessionStorage.getItem(simKey)||'{}')||{}}catch{}
     if(cfg.qty==null||!Number.isFinite(Number(cfg.qty)))cfg.qty=String(Math.max(1,remain))
     const m=invSimModel(p,cfg)
     const sellSet=`<div class="invdSellSet">`+
       `<div><small>売却数量の設定</small><b>所持数量<span>${remain}${unitWord}</span></b></div>`+
       `<div class="invdStepper"><small>売却予定数量</small><span><button type="button" data-invstep="-1" aria-label="売却数量を減らす">−</button><b id="invQtyVal">${m.qty}</b><button type="button" data-invstep="1" aria-label="売却数量を増やす">＋</button></span></div>`+
     `</div>`
     const simCard=`<div class="invSimCard">`+
       `<div class="invSimHead"><h3 id="invSimTitle">売却シミュレーション<small>（売却枚数: ${m.qty}${unitWord}）</small></h3><span class="invSimGear">経費の設定（編集可）${invIco.gear}</span></div>`+
       invSimHtml(p,m)+
       `<small class="invSimNote">想定買取単価は店頭持込=${h(invArea())}の最高価格・郵送買取=全国の最高価格（取得した最新買取表の確定を優先し、なければ参考価格）。フリマは入力値からの参考試算（手数料10%）です。経費が未入力の方法は想定利益を算出しません。</small>`+
     `</div>`
     body=lotsCard+chartHtml+sellSet+simCard
   }
   const acts=`<div class="invActs">`+
     `<a class="invAct primary" href="${h(route(51))}"><i>${invIco.plus}</i><span>在庫を追加</span></a>`+
     `<button type="button" id="csv" class="invAct"><i>${invIco.down}</i><span>CSV出力</span></button>`+
     `<a class="invAct" href="${h(route(9))}"><i>${invIco.scan}</i><span>在庫一括編集</span></a>`+
     `<a class="invAct" href="${h(go(15,{id:p.id}))}"><i>${invIco.cart}</i><span>売却予定リストに追加</span></a>`+
     `<a class="invAct" href="${h(route(5))}"><i>${invIco.trend}</i><span>差益レーダーで分析</span></a>`+
     `<a class="invAct" href="${h(route(3))}"><i>${invIco.chart}</i><span>需要レーダーで確認</span></a>`+
   `</div>`+
   `<div class="invActs sub">`+
     `<a class="invAct" href="${h(route(6,{id:p.id},true))}"><i>${invIco.trend}</i><span>差益詳細で試算</span></a>`+
     `<a class="invAct" href="${h(go(20,{id:p.id}))}"><i>${invIco.layers}</i><span>複数店舗売却</span></a>`+
     `<a class="invAct" href="${h(route(52,{id:p.id,flow:started()},true))}"><i>${invIco.box}</i><span>購入ロットを追加</span></a>`+
     `<a class="invAct" href="${h(go(18,{id:p.id}))}"><i>${invIco.store}</i><span>売却先比較</span></a>`+
   `</div>`+
   `<div class="invQuick"><a href="${h(route(7))}">在庫管理へ戻る</a><a href="${h(route(50))}">売却管理</a><a href="${h(route(26))}">売却履歴</a></div>`
   return `<div class="invdWrap">${hero}${stats}${tabs}${body}${acts}${dspFoot()}</div>`
 }

 let demandHeaderState=null
 function listings(){
   const shopMatches=page===46&&query?new Set(SHOPS.flatMap((s,i)=>s[0].normalize('NFKC').toLowerCase().includes(query.normalize('NFKC').toLowerCase())?[i]:[])):new Set()
   let base=master.filter(p=>match(p,shopMatches.size>0))
   if(page===2&&autoScopeDefault&&!autoFbState.checked){
     autoFbState.checked=true
     let hasLocal=false
     for(const p of base){if(offers(p,{shop:'',area:'愛知',method:'bring'}).valid.length){hasLocal=true;break}}
     if(!hasLocal){
       let hasNation=false
       for(const p of base){if(R3Prices.offers(p,{shop:'',area:'',method:''}).valid.length){hasNation=true;break}}
       if(hasNation)autoFbSwitch()
     }
   }
   let filters=page===2?singleFilters():fields()+([42,44,46,47,57].includes(page)?chips('state',{'':'価格ありのみ',all:'未取得も含む',confirmed:'確定価格あり',reference:'参考価格あり',unknown:'未確認・受付終了',expired:'期限切れ',none:'価格未取得'}):'')
   if([12,13].includes(page)){base.forEach(released);base.sort(recentFirst)}
   if(page===13){
     const tiles=base.slice(0,limit).map(p=>{
       const i=positions.get(p),img=p.priorityImage||(IMG[i]&&'assets/img/'+IMG[i])
       return link(route(14,{id:p.id},true),(img?'<img loading="lazy" src="'+h(img)+'" alt="">':'<div class="art">画像未取得</div>')+h(p.n)+'<small>'+h(p.c+' '+p.r)+'</small>')
     }).join('')
     return '<div class="black" data-bg="DATABASE"><small>収録弾</small><h2>'+h(get('set'))+'</h2>'+base.length+'件</div>'+filters+bar(1,'カード一覧')+'<div class="tiles">'+tiles+'</div>'+more(base.length)
   }
   if(page===12){
     const sets=new Map()
     for(const p of base)if(setOf(p))sets.set(setOf(p),(sets.get(setOf(p))||0)+1)
     return '<div class="black" data-bg="DATABASE"><h1>CARD<br>DATABASE</h1><br>'+filters+'</div>'+bar(1,'収録弾一覧')+chips('fav',{'':'すべて',1:'お気に入り'})+card([...sets].filter(([s])=>!get('fav')||favorites().has('set|'+s)).slice(0,limit).map(([s,n])=>'<div class="flex">'+favorite('set|'+s)+menu(route(13,{set:s,fav:null},true),h(s)+'　全'+n+'件 ›')+'</div>').join(''))+more([...sets.keys()].filter(s=>!get('fav')||favorites().has('set|'+s)).length)
   }
   let data=base.map(p=>({p,...offers(p)}))
   if([2,42,44,57].includes(page))data.sort((a,b)=>Number(!!b.valid.length)-Number(!!a.valid.length)||Number(!!b.refs.length)-Number(!!a.refs.length)||Number(R3Prices.local(b.valid[0]||b.refs[0]))-Number(R3Prices.local(a.valid[0]||a.refs[0])))
   if(page===57&&!get('region'))data.sort((a,b)=>Number(b.valid.some(o=>area(o)==='愛知'&&o[1]!==1))-Number(a.valid.some(o=>area(o)==='愛知'&&o[1]!==1)))
   if(!get('state')&&[2,42,44,57].includes(page))data=data.filter(x=>x.all.length>0)
   if(get('state')==='all'||get('state')==='none'){}
   if(get('state')==='confirmed')data=data.filter(x=>x.valid.length)
   if(get('state')==='reference')data=data.filter(x=>x.refs.length)
   if(get('state')==='none')data=data.filter(x=>!x.valid.length&&!x.refs.length&&!x.other.length)
   if(get('state')==='unknown')data=data.filter(x=>x.other.some(v=>v.state!=='期限切れ'))
   if(get('state')==='expired')data=data.filter(x=>x.other.some(v=>v.state==='期限切れ'))
   if(page===3)data=data.filter(x=>x.valid.length||x.refs.length).sort((a,b)=>(!get('sort')?recentFirst(a.p,b.p):0)||(new Set(b.valid.map(o=>o[0])).size-new Set(a.valid.map(o=>o[0])).size)||(new Set(b.all.map(o=>o[0])).size-new Set(a.all.map(o=>o[0])).size)||((b.valid[0]?.[2]||b.refs[0]?.[2]||0)-(a.valid[0]?.[2]||a.refs[0]?.[2]||0)))
   if(page===47)data=data.filter(x=>x.all.length).sort((a,b)=>b.valid.length-a.valid.length||b.refs.length-a.refs.length)
   if(page===46)return storeComparison(data,filters,shopMatches)
   const price=x=>(get('state')==='reference'?x.refs[0]:x.valid[0])?.[2]??-1
   if(![2,3].includes(page)&&['up','down'].includes(get('sort'))){
     data=data.map(x=>({...x,m:movement(x.p,x.valid[0])})).filter(x=>x.m&&(get('sort')==='up'?x.m.delta>0:x.m.delta<0)).sort((a,b)=>Math.abs(b.m.delta)-Math.abs(a.m.delta))
   }
   if(!get('sort')&&[2,42,44].includes(page))data.sort((a,b)=>recentFirst(a.p,b.p))
   if(get('sort')==='profit' )data.sort((a,b)=>gain(b)-gain(a))
   if(get('sort')==='price' )data.sort((a,b)=>price(b)-price(a))
   if(get('sort')==='time' ){const newest=x=>Math.max(0,...x.valid.concat(x.refs).map(time));data.sort((a,b)=>newest(b)-newest(a))}
   if(get('sort')==='name' )data.sort((a,b)=>a.p.n.localeCompare(b.p.n,'ja'))
   if(!get('sort')&&query&&![2,3,42,44].includes(page))data.sort((a,b)=>Number(b.p.n===query)-Number(a.p.n===query))
   if(page===3){
     const band=get('band'),period=Number(get('period'))||0
     const topP=x=>x.valid.length?Math.max(...x.valid.map(o=>o[2])):(x.refs.length?Math.max(...x.refs.map(o=>o[2])):0)
     if(band==='1000')data=data.filter(x=>topP(x)>0&&topP(x)<=1000)
     else if(band==='5000')data=data.filter(x=>topP(x)>0&&topP(x)<=5000)
     else if(band==='20000')data=data.filter(x=>topP(x)>0&&topP(x)<=20000)
     else if(band==='high')data=data.filter(x=>topP(x)>20000)
     if(period){const cutoff=Date.now()-period*86400000;data=data.filter(x=>Math.max(0,...[...x.valid,...x.refs].map(time))>=cutoff)}
     data.forEach(x=>{x.ss=singleStat(x)})
     if(get('sort')==='up')data=data.filter(x=>x.ss.validTop&&x.ss.delta>0).sort((a,b)=>b.ss.delta-a.ss.delta)
     else if(get('sort')==='down')data=data.filter(x=>x.ss.validTop&&x.ss.delta<0).sort((a,b)=>a.ss.delta-b.ss.delta)
   }
   let summary=''
   let singleCtx=null
   if(page===2){
     if(!get('state'))data=data.filter(x=>x.valid.length)
     data.forEach(x=>{x.ss=singleStat(x)})
     const latestT=latestChecked(data)
     const uncapped=data.slice()
     const capKey=get('cap')
     const capOn=capKey&&capKey!=='all'&&capKey!=='owned'
     if(capOn)data=data.filter(x=>get('state')==='reference'?x.refs.some(o=>o[2]<=Number(capKey)):x.valid.length&&Math.max(...x.valid.map(o=>o[2]))<=Number(capKey))
     if(capKey==='owned')data=data.filter(x=>invPeek(x.p)&&invTotals(invPeek(x.p)).remain>0)
     const countOf=rows=>({all:rows.length,boost:rows.filter(x=>x.ss.isBoost).length,rise:rows.filter(x=>x.ss.delta>0).length,new:rows.filter(x=>x.ss.newest===latestT&&latestT>0).length})
     let autoCapNote=''
     if(capDefaulted&&capKey==='1000'&&!data.length&&uncapped.length){u.set('cap','all');data=uncapped.slice();autoCapNote='1,000円以下の掲載がないため、全価格帯を表示しています。';filters=singleFilters()}
     const capStillOn=capOn&&!autoCapNote
     const uncappedCounts=countOf(uncapped)
     const counts=autoCapNote?uncappedCounts:countOf(data)
     const tab=get('tab')||(counts.boost?'boost':'all')
     if(tab==='boost')data=data.filter(x=>x.ss.isBoost)
     else if(tab==='rise')data=data.filter(x=>x.ss.delta>0)
     else if(tab==='new')data=data.filter(x=>x.ss.newest===latestT&&latestT>0)
     const tabUncapped=tab==='boost'?uncappedCounts.boost:tab==='rise'?uncappedCounts.rise:tab==='new'?uncappedCounts.new:uncappedCounts.all
     const guides=[]
     if(tab!=='all'&&counts.all>0)guides.push([route(2,{tab:'all'},true),'すべてのカードを見る（'+counts.all.toLocaleString('ja-JP')+'件）'])
     if(capStillOn&&tabUncapped>0)guides.push([route(2,{cap:'all'},true),'価格帯をすべてにして見る（'+tabUncapped.toLocaleString('ja-JP')+'件）'])
     if(tab!=='all'&&capStillOn&&uncappedCounts.all>0)guides.push([route(2,{tab:'all',cap:'all'},true),'すべてのカード・全価格帯を見る（'+uncappedCounts.all.toLocaleString('ja-JP')+'件）'])
     const topPrice=x=>x.ss.validTop?x.ss.validTop[2]:(x.ss.top?x.ss.top[2]:-1)
     const boostScore=x=>(x.ss.isBoost?1e12:0)+x.ss.shops.length*1e9+((x.ss.delta||0)>0?5e8:0)+(x.ss.boostPost?1e7:0)-topPrice(x)
     const sk=get('sort')||''
     if(sk==='')data.sort((a,b)=>recentFirst(a.p,b.p)||boostScore(b)-boostScore(a)||b.ss.newest-a.ss.newest||b.p.n.localeCompare(a.p.n,'ja'))
     else if(sk==='boost')data.sort((a,b)=>boostScore(b)-boostScore(a)||b.ss.newest-a.ss.newest||b.p.n.localeCompare(a.p.n,'ja'))
     else if(sk==='demand')data.sort((a,b)=>b.ss.shops.length-a.ss.shops.length||topPrice(b)-topPrice(a)||b.ss.newest-a.ss.newest)
     else if(sk==='price')data.sort((a,b)=>topPrice(b)-topPrice(a)||b.ss.newest-a.ss.newest)
     else if(sk==='up')data=data.filter(x=>x.ss.delta>0).sort((a,b)=>b.ss.delta-a.ss.delta)
     else if(sk==='down')data=data.filter(x=>x.ss.delta<0).sort((a,b)=>a.ss.delta-b.ss.delta)
     else if(sk==='time')data.sort((a,b)=>b.ss.newest-a.ss.newest)
     else if(sk==='name')data.sort((a,b)=>a.p.n.localeCompare(b.p.n,'ja'))
     else if(sk==='profit')data.sort((a,b)=>gain(b)-gain(a))
     else if(sk==='release')data.sort((a,b)=>recentFirst(a.p,b.p))
     summary=singleBannerHTML(singleTabBanner[tab]||'すべての',data.length,latestT)
     singleCtx={tab,counts,latestT,guides,autoCapNote}
   }
   if(page===47)summary=shopInfo(data)
   if(page===7){
     const allProds=master.filter(p=>{const iv=invPeek(p);return iv&&invTotals(iv).remain>0})
     const scopeProds=allProds.filter(p=>!title||p.t===title)
     const stock=get('stock')||''
     let rows=data.map(x=>({p:x.p,i:invInfo(x.p)}))
     if(stock==='planned')rows=rows.filter(r=>r.i.t.planned>0)
     else if(stock==='unalloc')rows=rows.filter(r=>r.i.t.unalloc>0)
     const sk=get('sort')||''
     if(sk==='eval')rows.sort((a,b)=>(b.i.evalUnit??-1)-(a.i.evalUnit??-1))
     else if(sk==='qty')rows.sort((a,b)=>b.i.t.remain-a.i.t.remain)
     else if(sk==='cost')rows.sort((a,b)=>b.i.t.remainCost-a.i.t.remainCost)
     else if(sk==='rate')rows.sort((a,b)=>(b.i.gainRate??-1e12)-(a.i.gainRate??-1e12))
     else if(sk==='name')rows.sort((a,b)=>a.p.n.localeCompare(b.p.n,'ja'))
     else if(sk==='profit')rows.sort((a,b)=>{const ga=a.i.gainTotal,gb=b.i.gainTotal;if(ga==null&&gb!=null)return 1;if(gb==null&&ga!=null)return -1;if(ga!=null&&gb!=null&&gb!==ga)return gb-ga;return (b.i.evalUnit??-1)-(a.i.evalUnit??-1)||b.i.t.remain-a.i.t.remain})
     else rows.sort((a,b)=>{const r=recentFirst(a.p,b.p);if(r)return r;const ga=a.i.gainTotal,gb=b.i.gainTotal;if(ga==null&&gb!=null)return 1;if(gb==null&&ga!=null)return -1;if(ga!=null&&gb!=null&&gb!==ga)return gb-ga;return (b.i.evalUnit??-1)-(a.i.evalUnit??-1)||b.i.t.remain-a.i.t.remain})
     const total=rows.length
     const pages=Math.max(1,Math.ceil(total/invPageSize))
     const cur=Math.min(pages,Math.max(1,Number(get('ip'))||1))
     const pageRows=rows.slice((cur-1)*invPageSize,cur*invPageSize)
     const customRows=invCustomEntries()
     const customHtml=customRows.length?invCustomHead(customRows.length)+invCustomRowsHtml(customRows):''
     return invHero(scopeProds,invCustomSummary(customRows))+invFilters()+
       (allProds.length?invListHead(total)+invRows(pageRows)+(total?invPager(total,cur):note('条件に合う在庫がありません。'))+customHtml:(customRows.length?customHtml:invEmpty()))+
       invBatchPanel()+
       invActsMain()+
       `<div class="spFoot">${historyEntrance()}<div id="syncInfo" role="status">${h(scopeInfo())}</div></div>`
   }
   const heading=page===47?SHOPS[get('shop')]?.[0]:({3:'需要ランキング',7:'在庫一覧',13:get('set'),42:'BOX相場一覧',57:'検索結果'})[page]||pages[page][0]
   const demandBars=x=>{
     if(page!==3)return ''
     const seen=new Set(), rows=[]
     for(const o of [...x.valid,...x.refs]){
       if(seen.has(o[0]))continue
       seen.add(o[0])
       rows.push({name:SHOPS[o[0]]?.[0]||'不明',price:o[2],isRef:x.refs.includes(o)})
       if(rows.length>=3)break
     }
     if(!rows.length)return ''
     const top=Math.max(1,...rows.map(r=>r.price))
     return '<div class="miniBars">'+rows.map((r,i)=>`<div class="miniBarRow"><span>${h(r.name)}</span><div class="miniBarTrack"><div class="miniBarFill ${i===0?'is-top':''}" style="width:${Math.max(8,Math.round(r.price*100/top))}%"></div></div><b>${money(r.price)}${r.isRef?'<small>参</small>':''}</b></div>`).join('')+'</div>'
   }
   if(page===3){
     const latestT=latestChecked(data)
     demandHeaderState={latestT}
     const shopsN=new Set(data.flatMap(x=>x.valid.map(o=>o[0]))).size
     const riseCard=x=>!!(x.ss&&x.ss.validTop&&x.ss.delta>0)
     const riseN=data.filter(riseCard).length
     const spikeN=data.filter(x=>riseCard(x)&&x.ss.prev>0&&x.ss.delta*100/x.ss.prev>=50).length
     const drStat=(label,value,unit,iconHtml,cls='')=>`<div class="drStat ${cls}"><div class="drStatTop">${iconHtml}<small>${label}</small></div><b>${value}<span>${unit}</span></b></div>`
     const sortSel=`<select class="drSort" data-key="sort" aria-label="並び順">${[['','発売日順'],['demand','需要順'],['up','値上がり順'],['down','値下がり順'],['price','最高確定買取価格順'],['time','価格更新日時順'],['profit','利益順'],['name','商品名順']].map(([v,l])=>`<option value="${v}" ${get('sort')===v?'selected':''}>${l}</option>`).join('')}</select>`
     const drSubLbl=({demand:'買取掲載数が多い順',up:'値上がり順',down:'値下がり順',price:'最高確定買取価格順',time:'価格更新日時順',profit:'利益順',name:'商品名順'})[get('sort')||'']||'発売日が新しい順'
     const banner=`<div class="black drBanner" data-bg="DEMAND"><div class="drBannerL"><div class="drBannerT">${dico.bars}<span>需要のあるカードを<br>自動検出</span></div><p class="drBannerSub">複数店舗の買取表から共通して<br>高値・強化されているカードを抽出</p></div><div class="drStats">${drStat('対象店舗',shopsN,'店舗',dico.store)}${drStat('抽出カード',data.length,'件',dico.cards)}${drStat('需要増加',(riseN>0?'+':'')+riseN,'件',dico.trend,'rise')}${drStat('高騰候補',spikeN,'件',dico.crown)}</div></div>`
     return banner+demandFilterRow()+
       `<div class="drRankHead"><div><h2>需要ランキング<small>（${h(drSubLbl)}）</small></h2><small class="drEn">DEMAND RANKING <i aria-hidden="true"></i></small></div>${sortSel}</div>`+
       `<section class="drList">${data.slice(0,limit).map((x,i)=>drRow(x,i)).join('')||'<p class="empty">該当するカードがありません</p>'}</section>`+more(data.length)+
       note('需要順は買取掲載店舗数→最高確定買取価格の順。需要上昇は同一地域・同一方法の直近の以前の取得日の最高確定買取との比較、高騰候補は前回比+50%以上のカードです。'+bestRule(title)+'で、参考価格・未確認価格は集計対象外です。')+'<div class="spFoot">'+historyEntrance()+'<div id="syncInfo" role="status">'+h(scopeInfo())+'</div></div>'
   }
   if(page===2){
     const refLink=get('region')==='愛知'&&get('method')==='bring'&&!get('shop')?menu(route(2,{region:'未確認',method:'bring',state:'reference',shop:null},true),'本部の店頭参考表を見る（愛知への適用未確認）'):''
     return filters+singleTabs(singleCtx.tab,singleCtx.counts)+singleFilterDetails()+summary+(singleCtx.autoCapNote?'<div class="note">'+h(singleCtx.autoCapNote)+'</div>':'')+autoFbBanner()+'<section class="slist">'+(data.length?data.slice(0,limit).map((x,i)=>singleCard(x,i)).join(''):singleEmptyGuide(singleCtx.guides))+'</section>'+more(data.length)+'<details class="sMore"><summary>状態・収録弾・レアリティ別の表示</summary><div class="note">買取強化：複数店舗が買取中／前回比上昇／店舗が強化・数量限定高価買取を告知したカード。値上がり：前回（直近の以前の取得日）の最高確定買取より上昇したカード。新着：最新の取得バッチ（'+fmtMDHM(singleCtx.latestT)+'）で取得したカード。</div>'+singleMoreFilters()+'</details>'+note(bestRule(title)+'。参考価格・未確認価格は集計対象外です。前回比は同一地域・同一方法の直近の以前の取得日の最高確定買取との比較です。')+'<div class="spFoot">'+historyEntrance()+refLink+'<div id="syncInfo" role="status">'+h(scopeInfo())+'</div></div>'
   }
   return (page===2?filters+summary:summary+filters)+(page===2?'':chips('sort',{'':([42,44].includes(page)?'発売日順':page===3?'需要順':'検索一致度順'),profit:'利益順',price:get('state')==='reference'?'参考価格順':'最高確定買取価格順',time:'価格更新日時順',...([2,42,44].includes(page)?{up:'上昇順',down:'下落順'}:{}),name:'商品名順'}))+bar(1,heading+'　'+data.length+'件')+card('<section class="'+([2,3,7].includes(page)?'ranking':'')+'">'+(data.slice(0,limit).map((x,i)=>{const rowHtml=item(x.p,x).replace('class="row">','class="row">'+([2,3].includes(page)?'<span class="rank">'+(i+1)+'</span>':''));return page===3?rowHtml+demandBars(x):rowHtml}).join('')||'<p>検索結果なし</p>')+'</section>')+more(data.length)+note(bestRule(title)+'。参考価格・未確認価格は集計対象外です。')+(page===57?'<footer>'+link(route(56,{},true),'‹ 検索TOPに戻る')+link(route(56,{t:''}),'検索条件をクリア','cta')+'</footer>':'')
 }
 // ===== DETAIL / DEMAND RADAR : refined design (IMG_9637 / IMG_9638) =====
const dstateCls=s=>/確定/.test(s)?'ok':/期限切れ|受付終了|取得失敗|終了/.test(s)?'expired':/参考/.test(s)?'ref':'unknown'
// 当日枠の「本日受付終了」（acceptance=ended を当日取得した行）。最高買取の計算（valid）には入れない。
const jstDayOfT=t=>{const n=Number.isFinite(t)?t:Date.parse(t);return Number.isFinite(n)?new Date(n+32400000).toISOString().slice(0,10):''}
const endedTodayOffer=o=>{const r=meta36(o);const a=r&&(r.acceptance||r.accept);if(a!=='ended')return false;const ck=r&&(Number.isFinite(r.checked)?r.checked:Date.parse(r.checkedAt||''));return jstDayOfT(Number.isFinite(ck)?ck:time(o))===jstDayOfT(Date.now())}
const dsvgIco=(d,size=16)=>`<svg viewBox="0 0 24 24" width="${size}" height="${size}" aria-hidden="true"><path d="${d}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`
const dico={
  store:dsvgIco('M3 9l1.5-5h15L21 9M4 9v11h16V9M9 20v-6h6v6M3 9h18'),
  cards:dsvgIco('M4 7h11v13H4zM8 4h12v13'),
  trend:dsvgIco('M22 7l-8.5 8.5-5-5L2 17M16 7h6v6'),
  crown:dsvgIco('M3 8l4 4 5-6 5 6 4-4-2 11H5z'),
  bars:dsvgIco('M5 20V10M12 20V4M19 20v-7'),
  avg:dsvgIco('M4 19h16M6 15l4-4 3 2 5-6'),
  box:dsvgIco('M3 4h18v4H3zM5 8v11a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8M10 12h4'),
  bell:dsvgIco('M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9M10.3 21a1.94 1.94 0 0 0 3.4 0'),
  compare:dsvgIco('M3 3v18h18M7 17V9M12 17V5M17 17v-3'),
  filter:dsvgIco('M3 5h18l-7 8v5l-4 2v-7L3 5z',13),
  refresh:dsvgIco('M20 11a8 8 0 0 0-14.9-4M4 4v4h4M4 13a8 8 0 0 0 14.9 4M20 20v-4h-4',12)
}
const dsec=(title,en)=>`<div class="dsec"><h2>${title}</h2><span>${h(en)}</span></div>`
const dscopeLabel=()=>{const r=get('region'),m=get('method'),mt=m==='mail'?'郵送':m==='unknown'?'方法未確認':m==='bring'?'店頭':'',sh=page===43?'':shrinkFilter();const parts=[r==='未確認'?'郵送・全国':r||'全国',mt,sh?(title==='one_piece'?{with:'テープ付のみ',without:'テープカットのみ'}:{with:'シュリ有のみ',without:'シュリ無のみ'})[sh]:''].filter(Boolean);return (r||mt||sh)?`<small>（${h(parts.join('・'))}）</small>`:''}
const dfoot=(href,label)=>`<div class="dfoot"><button type="button" id="back" class="dbackBtn">‹ 戻る</button>${href?`<a class="dcta" href="${h(href)}">${h(label)}</a>`:''}</div>`+dspFoot()
const dspFoot=()=>`<div class="spFoot">${historyEntrance()}<div id="syncInfo" role="status">${h(scopeInfo())}</div></div>`
function detailStats(p,x){
  const validRank=[...x.valid].sort((a,b)=>b[2]-a[2]||time(b)-time(a))
  const st=singleStat({p,...x})
  const top=st.top
  const shops=new Set(x.valid.map(o=>o[0])).size
  const avg=x.valid.length?Math.round(x.valid.reduce((s,o)=>s+o[2],0)/x.valid.length):null
  const pct=(st.prev!=null&&st.prev>0&&top)?Math.round((top[2]-st.prev)*100/st.prev):null
  const level=!top?'low':(shops>=3||(pct!=null&&pct>=50))?'high':(shops>=2||(pct!=null&&pct>0))?'mid':'low'
  return {validRank,st,top,shops,avg,pct,level}
}
function detailHero(p,x,linkable=true){
  const i=positions.get(p)
  const img=box36(p)?.image||p.priorityImage||(IMG[i]&&'assets/img/'+IMG[i])
  const imgHtml=img?'<img loading="lazy" src="'+h(img)+'" alt="">':'<span class="art">'+h(types[kind(p)]||'カード')+'</span>'
  const ds=detailStats(p,x)
  const top=ds.top, st=ds.st
  const validTop=ds.validRank[0]||null
  const refTop=[...x.refs].sort((a,b)=>b[2]-a[2]||time(b)-time(a))[0]||null
  const otherTop=x.other?.length?[...x.other].sort((a,b)=>b.o[2]-a.o[2])[0]:null
  const otherToday=!!otherTop&&endedTodayOffer(otherTop.o)
  const isRef=!validTop&&!!refTop
  const priceLabel=validTop?(R3Prices.local(validTop)?'愛知店頭・最高確定':'最高確定買取'):isRef?(meta36(refTop)?.homura?'条件付き参考価格':'参考価格'):otherTop?(otherToday?'本日受付終了':(otherTop.state||'未確認')):'未取得'
  const rawCond=p.cond||''
  const cond=/^通常$|未確認|未記載|未明記|^$/.test(rawCond)?'':rawCond
  const cat=[types[kind(p)],p.r||p.g,cond].filter(Boolean).join(' ／ ')
  const titleLine=[cat,TITLES[p.t]].filter(Boolean).join(' ｜ ')
  const meta=[p.c,setOf(p),released(p)?'発売 '+released(p):''].filter(Boolean).join(' ／ ')
  const favKey='product|'+p.id, fav=favorites().has(favKey)
  const href=old('market',p)
  const d=st.delta
  const needLabel=top?`需要：${ds.level==='high'?'高':ds.level==='mid'?'中':'低'}`:'需要：—'
  const badge=validTop?`<span class="sbadge top"><i aria-hidden="true">👑</i><span class="sbName">${shopLabel(validTop)}</span><b>${money(validTop[2])}</b></span>`
    :isRef?`<span class="sbadge second"><span class="sbName">${shopLabel(refTop)}</span><b>${money(refTop[2])}</b></span><span class="sbadge other">参考</span>`
    :otherTop?`<span class="sbadge other"><span class="sbName">${shopLabel(otherTop.o)}</span><b>${money(otherTop.o[2])}</b></span><span class="sbadge ${otherToday?'today':'other'}">${h(otherToday?'本日受付終了':(otherTop.state||'未確認'))}</span>`:''
  const imgTag=linkable?`<a class="dheroImg" href="${h(href)}" aria-label="${h(p.n)}">${imgHtml}</a>`:`<span class="dheroImg">${imgHtml}</span>`
  const nameTag=linkable?`<a class="dheroName" href="${h(href)}"><b>${h(p.n)}</b></a>`:`<b class="dheroName">${h(p.n)}</b>`
  return `<section class="dhero">`+
    `<div class="dheroMain">`+
      imgTag+
      `<div class="dheroInfo">`+
        `<div class="dheroTop"><span class="dneed ${ds.level}">${dsvgIco('M5 20V10M12 20V4M19 20v-7',11)}${h(needLabel)}</span><button type="button" class="dstar" aria-label="お気に入り" aria-pressed="${fav}" data-star="${h(favKey)}">${fav?'★':'☆'}</button></div>`+
        nameTag+
        `<small class="dheroCat">${h(titleLine)}</small>`+
        `<small class="dheroMeta">${h(meta)}</small>`+
        `<div class="dheroPriceRow"><b class="dheroPrice">${money(top?top[2]:undefined)}</b>${d!=null&&d!==0?`<span class="dheroDelta ${d>0?'up':'down'}">${d>0?'↑ +':'↓ -'}${money(Math.abs(d))}</span>`:''}</div>`+
        `<small class="dheroLab">${h(priceLabel)}</small>`+
      `</div>`+
    `</div>`+
    (badge?`<div class="dheroFoot">${badge}${top&&R3Prices.stale(top)?staleTag(top):''}${top?`<small class="dheroAt">取得 ${h(atLabel(top))}</small>`:''}</div>`:'')+
  `</section>`
}
function detailStatsGrid(p,x){
  const s=detailStats(p,x)
  const top=s.top
  const pctTxt=s.pct==null?'—':(s.pct>0?'+':'')+s.pct+'%'
  const pctCls=s.pct>0?'up':s.pct<0?'down':''
  return `<div class="dgrid4">`+
    `<div class="dcell"><div class="dcellTop"><small>買取掲載店舗</small>${dico.store}</div><b class="dcellVal">${s.shops}<small>店舗</small></b></div>`+
    `<div class="dcell"><div class="dcellTop"><small>最高買取単価</small>${dico.store}</div><b class="dcellVal">${money(top?top[2]:undefined)}${s.st.delta>0?'<em>↑</em>':s.st.delta<0?'<em class="dn">↓</em>':''}</b>${top&&R3Prices.stale(top)?`<div class="dcellStale">${staleTag(top)}</div>`:''}</div>`+
    `<div class="dcell"><div class="dcellTop"><small>平均買取単価</small>${dico.avg}</div><b class="dcellVal">${money(s.avg!=null?s.avg:undefined)}</b></div>`+
    `<div class="dcell accent"><div class="dcellTop"><small>前回比・上昇率</small>${dico.trend}</div><b class="dcellVal ${pctCls}">${pctTxt}</b></div>`+
  `</div>`
}
function detailCompare(groups){
  const rows=[...groups].map(([k,o],idx)=>{
    const parts=k.split(' ／ ')
    return `<div class="dcmpRow${idx===0?' is-top':''}"><span class="dcmpTags">${parts.map((t,i)=>`<span class="dpill ${i===0?'cond':i===1?'area':i===2?'method':'other'}">${h(t)}</span>`).join('')}${R3Prices.stale(o)?staleTag(o):''}</span><b class="dcmpPrice">${money(o[2])}</b></div>`
  }).join('')
  return `<div class="dcmpCard">${rows||'<p>該当するデータがありません</p>'}</div>`
}
function detailShopList(p,x){
  const shopCanon=o=>String(SHOPS[o[0]]?.[0]||o[0]).normalize('NFKC').replace(/[（(][^）)]*[）)]/g,'').trim()
  const condOf=o=>String(meta36(o)?.condition||o[9]||p.cond||'').normalize('NFKC').trim()
  const dedup=(arr,keyFn)=>{
    const m=new Map()
    for(const item of arr){
      const o=item.o||item
      const k=keyFn(o)
      const prev=m.get(k)
      if(!prev||time(o)>time(prev.o||prev)||(time(o)===time(prev.o||prev)&&o[2]>(prev.o||prev)[2]))m.set(k,item)
    }
    return [...m.values()]
  }
  const validRank=dedup([...x.valid],o=>shopCanon(o)+'|'+o[1]+'|'+condOf(o)).sort((a,b)=>b[2]-a[2]||time(b)-time(a))
  const topOffer=validRank[0]||null
  const validSM=new Set(validRank.map(o=>shopCanon(o)+'|'+o[1]))
  const validSMC=new Set(validRank.map(o=>shopCanon(o)+'|'+o[1]+'|'+condOf(o)))
  const refRank=dedup([...x.refs].filter(o=>!validSMC.has(shopCanon(o)+'|'+o[1]+'|'+condOf(o))),o=>shopCanon(o)+'|'+o[1]+'|'+condOf(o)).sort((a,b)=>b[2]-a[2]||time(b)-time(a))
  const refSM=new Set(refRank.map(o=>shopCanon(o)+'|'+o[1]))
  const todayEndedRank=dedup([...(x.other||[])].filter(v=>endedTodayOffer(v.o)&&!validSMC.has(shopCanon(v.o)+'|'+v.o[1]+'|'+condOf(v.o))).map(v=>({o:v.o,state:'本日受付終了'})),o=>shopCanon(o)+'|'+o[1]+'|'+condOf(o)).sort((a,b)=>b.o[2]-a.o[2]||time(b.o)-time(a.o))
  const otherSorted=dedup([...(x.other||[])].filter(v=>!endedTodayOffer(v.o)&&!validSM.has(shopCanon(v.o)+'|'+v.o[1])&&!refSM.has(shopCanon(v.o)+'|'+v.o[1])),o=>shopCanon(o)+'|'+o[1]).sort((a,b)=>time(b.o)-time(a.o)||b.o[2]-a.o[2])
  const entries=[
    ...validRank.map(o=>({o,state:'確定価格'})),
    ...todayEndedRank,
    ...refRank.map(o=>({o,state:meta36(o)?.homura?'条件付き参考価格':'参考価格'})),
    ...otherSorted.map(v=>({o:v.o,state:v.state||'未確認'}))
  ]
  if(!entries.length)return note('価格未取得')
  const groups=[[0,'店頭'],[2,'店頭・郵送共通'],[1,'郵送'],[3,'方法未確認']].map(([method,name])=>{
    const sub=entries.filter(e=>e.o[1]===method)
    if(!sub.length)return null
    const byShop=new Map()
    for(const e of sub){
      const k=shopCanon(e.o)+(e.state==='本日受付終了'?'|endedToday':'')
      if(!byShop.has(k))byShop.set(k,[])
      byShop.get(k).push(e)
    }
    const shopGroups=[...byShop.values()].map(arr=>{
      arr.sort((a,b)=>(a.state==='確定価格'?0:a.state.includes('参考')?1:2)-(b.state==='確定価格'?0:b.state.includes('参考')?1:2)||b.o[2]-a.o[2]||time(b.o)-time(a.o))
      return {lead:arr[0],items:arr}
    })
    shopGroups.sort((a,b)=>(a.lead.state==='確定価格'?0:a.lead.state.includes('参考')?1:2)-(b.lead.state==='確定価格'?0:b.lead.state.includes('参考')?1:2)||b.lead.o[2]-a.lead.o[2]||time(b.lead.o)-time(a.lead.o))
    return {name,group:shopGroups}
  }).filter(Boolean)
  const multi=groups.length>1
  let sparkUid=0
  const shortCond=c=>String(c||'').replace(/シュリンク有|シュリンク付き?/,'シュリ有').replace(/シュリンクなし|シュリンク無/,'シュリ無').replace(/未開封BOX.*/,'未開封').replace(/通常/,'')||'標準'
  const pastEntries=[]
  const activeHtml=groups.map(({name,group})=>{
    let n=0
    const renderRow=({lead,items})=>{
      n++
      sparkUid++
      const o=lead.o,state=lead.state,r=meta36(o),url=DATA.urls[o[7]],isTop=o===topOffer
      const shopName=SHOPS[o[0]]?.[0]||'店舗不明'
      const methodName=['店頭','郵送','店頭・郵送'][o[1]]||'方法未確認'
      const mv=state==='確定価格'?movement(p,o,1,true):null
      const d=mv?mv.delta:null
      const deltaHtml=d!=null&&d!==0?`<small class="sdelta ${d>0?'up':'down'}">${d>0?'↑ +':'↓ -'}${money(Math.abs(d))}</small>`:''
      const pts=series(p,o,7).map(pt=>pt.o[2])
      const condBadges=items.map((it,idx)=>{
        const cl=shortCond(condOf(it.o))
        const cls=idx===0&&state==='確定価格'?(isTop?'top':'second'):'other'
        return `<span class="sbadge ${cls}"><span class="sbName">${h(cl)}</span><b>${money(it.o[2])}</b></span>`
      }).join('')
      const termsList=items.map(it=>{const rr=meta36(it.o);return [shortCond(condOf(it.o)),rr?.terms,rr?.limit?'上限:'+rr.limit:'',rr?.hours].filter(Boolean).join(' / ')}).filter(Boolean)
      const hasTerms=termsList.length>0
      const rank=pad2(n)
      const endedToday=state==='本日受付終了'||endedTodayOffer(o)
      const stateLabel=endedToday?'本日受付終了':state
      const stateCls=endedToday?'today':dstateCls(state)
      const accepted=endedToday?'':(o[4]===2||buybackAcceptance.state(r||{})==='ended'?'受付終了':r?.application||((r?.accept||r?.acceptance)==='accepting'||o[4]===1?'受付中':''))
      return `<div class="dshopRankRow${isTop?' is-top':''}">`+
        `<span class="srank dshopRank" aria-hidden="true">${rank}</span>`+
        `<div class="dshopRankMid">`+
          `<div class="dshopNameLine">${dshopIconHtml(shopName)}<a class="dshopName dshopNameLink" href="${h(page===43?route(43,{id:p.id,shop:o[0],q:''},true):route(47,{shop:o[0],q:''},true))}" aria-label="${h(shopName)} の店舗詳細">${h(shopName)}<span class="dshopGo" aria-hidden="true">›</span></a>${isTop?'<span class="topBadge"><i aria-hidden="true">👑</i> 最高</span>':''}<span class="dstate ${stateCls}">${h(stateLabel)}</span>${accepted?`<span class="dstate ${accepted==='受付中'?'ok':accepted==='受付終了'?'expired':'unknown'}">${h(accepted)}</span>`:''}${state==='確定価格'&&R3Prices.stale(o)?staleTag(o):''}</div>`+
          `<div class="sshops dshopCondBadges">${condBadges}</div>`+
          `<small class="dshopAt">${h(area(o))}／${h(methodName)} ・ 取得 ${h(atLabel(o))}${mv?.prev?` ・ 前回 ${money(mv.prev[2])}`:''}</small>`+
          `<div class="dshopMiniActs">`+
            (hasTerms?`<details class="dterms"><summary class="dminiBtn">条件 ▾</summary><div class="termBody">${h(termsList.join(' ／ '))}</div></details>`:'')+
            (/^https:\/\//.test(url)?`<a class="dminiBtn primary" href="${h(url)}" target="_blank" rel="noopener">取得元 ↗</a>`:'')+
          `</div>`+
        `</div>`+
        `<div class="dshopRankRight">`+
          `<b class="sprice dshopRPrice${state==='確定価格'?'':' off'}">${money(o[2])}</b>`+
          deltaHtml+
          (pts.length?sparkline(pts,d||0,'ds'+sparkUid):'')+
        `</div>`+
      `</div>`
    }
    const active=group.filter(g=>g.lead.state==='確定価格'||g.lead.state.includes('参考')||g.lead.state==='本日受付終了')
    const stale=group.filter(g=>!(g.lead.state==='確定価格'||g.lead.state.includes('参考')||g.lead.state==='本日受付終了'))
    for(const g of stale)for(const it of g.items)pastEntries.push(it.o)
    if(!active.length)return ''
    const activeShops=active.filter(g=>g.lead.state!=='本日受付終了').length
    const head=multi?`<div class="dshopGroupHead">${h(name)}<small>${(activeShops||active.length)}店舗</small></div>`:''
    return head+active.map(renderRow).join('')
  }).join('')
  /* 期限切れ・過去の掲載は店舗｜金額｜日付の1行表に畳む（カードで縦に並べない） */
  const dpastDate=o=>{const dt=jstDay(time(o));const s=/^\d{4}-\d{2}-\d{2}$/.test(dt)?dt:String(o[5]||'');return /^\d{4}-\d{2}-\d{2}$/.test(s)?s.slice(5).replace('-','/'):'—'}
  const pastHtml=pastEntries.length?`<details class="sMore dshopExpiredMore"><summary>過去の掲載（${pastEntries.length}件）</summary><div class="dpastTable">`+[...pastEntries].sort((a,b)=>time(b)-time(a)||b[2]-a[2]).map(e=>{
    const sh=SHOPS[e[0]]?.[0]||'店舗不明'
    const cl=shortCond(condOf(e))
    return `<div class="dpastRow"><span class="dpastShop">${h(sh)}${cl&&cl!=='標準'?`<small>${h(cl)}</small>`:''}</span><b class="dpastPrice">${money(e[2])}</b><span class="dpastDate">${dpastDate(e)}</span></div>`
  }).join('')+`</div></details>`:''
  return `<div class="dshopWrap${activeHtml?'':' dshopWrapPast'}">${activeHtml}${pastHtml}</div>`
}
/* ===== 価格推移グラフ: 実データ100%の履歴シード（window.CM_PRICE_HISTORY）をグラフ計算だけに使用 =====
   現在の最高買取・平均・店舗数（直近72時間ルール）の集計には一切混ぜない。 */
const PHS=window.CM_PRICE_HISTORY||null
const phDates=PHS&&PHS.dates||[],phProducts=PHS&&PHS.products||[],phAreas=PHS&&PHS.areas||[],phAlias=PHS&&PHS.alias||{}
const phByProduct=(()=>{const m=new Map();if(PHS&&Array.isArray(PHS.rows))for(const r of PHS.rows){const pid=phProducts[r[0]];if(!pid)continue;const a=m.get(pid);if(a)a.push(r);else m.set(pid,[r])}return m})()
const phMD=d=>{if(!d)return '';const m=+d.slice(5,7),dd=+d.slice(8,10);return (Number.isFinite(m)?m:d.slice(5,7))+'/'+(Number.isFinite(dd)?dd:d.slice(8,10))}
const phYen=n=>'¥'+Number(n||0).toLocaleString('ja-JP')
const phStateLabel=s=>s==='w'?'シュリ有':s==='o'?'シュリ無':s==='u'?'状態未明記':s==='s'?'同一状態':(s||'')
function historyPoints(p,ctx){
  const rows=phByProduct.get(p.id)
  if(!rows||!ctx||ctx.shopKey===-2)return []
  const map=new Map(),cut=ctx.days?jstDay(Date.now()-(ctx.days-1)*86400000):''
  for(const r of rows){
    if(ctx.state&&r[3]!==ctx.state)continue
    if(ctx.shopKey>=0){if(r[2]!==ctx.shopKey)continue}
    else if(ctx.areaCode&&(phAreas[r[2]]||0)!==ctx.areaCode)continue
    const day=phDates[r[1]]
    if(!day||cut&&day<cut)continue
    const prev=map.get(day)
    if(prev==null||r[4]>prev)map.set(day,r[4])
  }
  return [...map].map(([day,price])=>({day,price})).sort((a,b)=>a.day.localeCompare(b.day))
}
function historyCtx(p,anchor){
  const sidRaw=get('shop'),shopName=sidRaw!==''&&SHOPS[sidRaw]?SHOPS[sidRaw][0]:''
  let shopKey=-1
  if(shopName)shopKey=Object.prototype.hasOwnProperty.call(phAlias,shopName)?phAlias[shopName]:-2
  let state
  if(p.y==='box'){
    if(page===43&&boxStateCur)state=boxStateCur==='without'?'o':'w'
    else{const t=anchor?shrinkOf(anchor):'';state=t==='with'?'w':t==='without'?'o':'u'}
  }else state='s'
  const areaCode=shopKey>=0?0:({愛知:1,大阪:2,東京:3}[get('region')]||0)
  return {state,shopKey,areaCode,shopName}
}
function historyBadge(p,all){
  if(!all||all.length<2)return ''
  const end=all[all.length-1]
  const rel=released(p)||''
  const relPt=/^\d{4}-\d{2}-\d{2}$/.test(rel)?all.find(x=>x.day===rel):null
  const base=relPt||all[0]
  if(!base||base.price<=0)return ''
  const delta=end.price-base.price
  const pct=Math.round(delta*100/base.price)
  const dir=delta>0?'up':delta<0?'down':'flat'
  const sign=delta>0?'+':delta<0?'-':'±'
  const pctTxt=(delta>0?'+':delta<0?'-':'')+Math.abs(pct)+'%'
  return `<span class="dchartBadge ${dir}"><em>${relPt?'発売日比':'記録開始比'}</em>（${phMD(base.day)}→${phMD(end.day)}）<b>${sign}${phYen(Math.abs(delta))}</b>（${pctTxt}）</span>`
}
function detailLineChart(rows){
  const W=320,H=200,padL=12,padR=12,padT=40,padB=34
  const vals=rows.map(r=>r.price)
  const max=Math.max(...vals),min=Math.min(...vals),span=(max-min)||1
  const n=rows.length
  const X=i=>n===1?(padL+(W-padL-padR)/2):padL+(W-padL-padR)*i/(n-1)
  const Y=v=>padT+(H-padT-padB)*(n===1?0.5:1-(v-min)/span)
  const pts=rows.map((r,i)=>[X(i),Y(r.price)])
  const line=pts.map((q,i)=>(i?'L':'M')+q[0].toFixed(1)+' '+q[1].toFixed(1)).join(' ')
  const area=line+` L ${pts[n-1][0].toFixed(1)} ${H-padB} L ${pts[0][0].toFixed(1)} ${H-padB} Z`
  const grid=[0,.5,1].map(t=>{const y=(padT+(H-padT-padB)*t).toFixed(1);return `<line x1="${padL}" y1="${y}" x2="${W-padR}" y2="${y}" stroke="#e9dfc9" stroke-width="1"${t===1?'':' stroke-dasharray="3 4"'} pointer-events="none"/>`}).join('')
  const dots=pts.map((q,i)=>`<circle cx="${q[0].toFixed(1)}" cy="${q[1].toFixed(1)}" r="${i===n-1?3.8:2.7}" fill="${i===n-1?'#5b21b6':'#7c3aed'}" stroke="#fff" stroke-width="1.5" pointer-events="none"/>`).join('')
  /* 価格ラベル: 「最新→開始→最高→最安」の順で必ず配置（6点以下は残りの点も全点トライ）。
     従来は右端・上端で候補が全部はみ出す／隣の点と重なると黙って消えていたため、
     上下への多段逃がし・右端 text-anchor="end" 固定・端寄せアンカーで取りこぼしをなくす。 */
  let iMax=0,iMin=0
  for(let i=1;i<n;i++){if(rows[i].price>rows[iMax].price)iMax=i;if(rows[i].price<rows[iMin].price)iMin=i}
  const keyIdx=[...new Set([n-1,0,iMax,iMin])]
  const prio=n<=6?[...keyIdx,...rows.map((_,i)=>i).filter(i=>!keyIdx.includes(i))]:keyIdx
  const _cv=(()=>{try{return document.createElement('canvas').getContext('2d')}catch{return null}})()
  const tw=s=>{if(_cv){try{_cv.font='700 9px -apple-system,BlinkMacSystemFont,"Hiragino Sans",sans-serif';const w=_cv.measureText(s).width;if(w>0)return w}catch{}}return s.length*5.0}
  const placed=[],pointLabels=[]
  const dotBoxes=pts.map(q=>[q[0]-3.4,q[1]-3.4,q[0]+3.4,q[1]+3.4])
  const hitsBox=a=>placed.some(b=>!(a[2]<b[0]-1||a[0]>b[2]+1||a[3]<b[1]-1||a[1]>b[3]+1))
  const hitsDot=(a,i)=>dotBoxes.some((b,bi)=>bi!==i&&!(a[2]<b[0]||a[0]>b[2]||a[3]<b[1]||a[1]>b[3]))
  const place=(i,scan)=>{
    const [x,y]=pts[i]
    const txt=`${phMD(rows[i].day)} ${money(rows[i].price)}`
    const w=tw(txt)
    const tryAt=(anc,tx,ty)=>{
      const x0=anc==='start'?tx:anc==='end'?tx-w:tx-w/2
      const box=[x0,ty-7.4,x0+w,ty+2.6]
      if(box[0]<2||box[2]>W-2||box[1]<8||box[3]>H-18)return false
      if(hitsBox(box)||hitsDot(box,i))return false
      placed.push(box)
      pointLabels.push(`<text x="${tx.toFixed(1)}" y="${ty.toFixed(1)}" text-anchor="${anc}" font-size="9" font-weight="700" fill="#4c1d95" font-family="-apple-system,BlinkMacSystemFont,sans-serif" stroke="#fffdf8" stroke-width="2.6" stroke-linejoin="round" paint-order="stroke" pointer-events="none">${h(txt)}</text>`)
      return true
    }
    const A=[]
    if(x>W-84)A.push(['end',Math.min(x-6,W-2)],['end',W-2],['middle',x],['start',Math.min(x+6,W-2-w)])
    else if(x<84)A.push(['start',Math.max(x+6,2)],['start',2],['middle',x],['end',x-6])
    else A.push(['middle',x],['end',x-6],['start',x+6])
    for(const dy of [-8,13,-18,23,-28,33,-38,44,-49,55,-60,66,-72,-85])for(const [anc,tx] of A)if(tryAt(anc,tx,y+dy))return true
    if(scan)for(let ty=18;ty<=H-20;ty+=11)for(const [anc,tx] of A)if(tryAt(anc,tx,ty))return true
    return false
  }
  for(const i of prio){if(i<0||i>=n)continue;place(i,keyIdx.includes(i))}
  const labelIdx=n<=5?rows.map((_,i)=>i):[...new Set([0,Math.round((n-1)/4),Math.round((n-1)/2),Math.round((n-1)*3/4),n-1])]
  const xlabels=labelIdx.map(i=>`<text x="${X(i).toFixed(1)}" y="${H-7}" text-anchor="${n===1?'middle':i===0?'start':i===n-1?'end':'middle'}" font-size="9.5" fill="#6d6455" font-family="-apple-system,sans-serif" pointer-events="none">${h(phMD(rows[i].day))}</text>`).join('')
  const ptsData=rows.map((r,i)=>[+pts[i][0].toFixed(1),+pts[i][1].toFixed(1),r.day,r.price])
  return `<svg class="dchartSvg" viewBox="0 0 ${W} ${H}" role="img" aria-label="価格推移グラフ" data-pts='${JSON.stringify(ptsData)}'><defs><linearGradient id="dchartGrad" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8b5cf6" stop-opacity=".26"/><stop offset="1" stop-color="#8b5cf6" stop-opacity="0"/></linearGradient></defs>${grid}<rect x="0" y="0" width="${W}" height="${H}" fill="transparent"/><g pointer-events="none">${n>1?`<path d="${area}" fill="url(#dchartGrad)"/>`:''}<path d="${line}" fill="none" stroke="#7c3aed" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>${dots}${pointLabels.join('')}${xlabels}</g><g class="dchartCursor" style="display:none" pointer-events="none"><line class="dchartCursorLine" x1="0" y1="${padT}" x2="0" y2="${H-padB}" stroke="#a78bfa" stroke-width="1" stroke-dasharray="3 3"/><circle class="dchartCursorRing" cx="0" cy="0" r="6.5" fill="none" stroke="#7c3aed" stroke-width="1.6"/></g></svg>`
}
/* 価格履歴グラフ: 点タップ（タッチは pointerdown）／PCはホバーで、その日の日付・価格・前回比をツールチップ表示 */
function dchartPts(svg){try{return JSON.parse(svg.dataset.pts||'[]')}catch{return[]}}
function dchartHide(svg){
  if(!svg)return
  const wrap=svg.closest('.dchartWrap');if(wrap){const tip=wrap.querySelector('.dchartTip');if(tip)tip.classList.remove('on')}
  const g=svg.querySelector('.dchartCursor');if(g)g.style.display='none'
  try{delete svg.dataset.sel}catch{}
}
function dchartShow(svg,i){
  const data=dchartPts(svg);if(!data.length)return
  i=Math.max(0,Math.min(data.length-1,i))
  svg.dataset.sel=String(i)
  const p=data[i],vb=svg.viewBox&&svg.viewBox.baseVal,vw=(vb&&vb.width)||320,vh=(vb&&vb.height)||200
  const g=svg.querySelector('.dchartCursor')
  if(g){g.style.display='';const ln=g.querySelector('line'),rg=g.querySelector('circle');if(ln){ln.setAttribute('x1',p[0]);ln.setAttribute('x2',p[0])}if(rg){rg.setAttribute('cx',p[0]);rg.setAttribute('cy',p[1])}}
  const wrap=svg.closest('.dchartWrap'),tip=wrap&&wrap.querySelector('.dchartTip');if(!tip)return
  let iMax=0,iMin=0;data.forEach((q,k)=>{if(q[3]>data[iMax][3])iMax=k;if(q[3]<data[iMin][3])iMin=k})
  const tags=[];if(i===data.length-1)tags.push('最新');if(i===iMax)tags.push('最高');if(i===iMin)tags.push('最安');if(i===0)tags.push('開始')
  tip.textContent=''
  const top=document.createElement('div');top.className='dchartTipTop'
  const b=document.createElement('b');b.textContent=phMD(p[2]);top.append(b)
  for(const t of tags){const s=document.createElement('span');s.className='dchartTipTag';s.textContent=t;top.append(s)}
  const pr=document.createElement('div');pr.className='dchartTipPrice';pr.textContent=money(p[3])
  const dl=document.createElement('div');dl.className='dchartTipDelta'
  if(i===0){const s=document.createElement('span');s.textContent='記録開始の価格';dl.append(s)}
  else{
    const prev=data[i-1],d=p[3]-prev[3],pct=prev[3]>0?Math.round(d*100/prev[3]):0
    const s=document.createElement('span');s.textContent=`前回 ${phMD(prev[2])} ${money(prev[3])}`;dl.append(s)
    const bb=document.createElement('b');bb.className=d>0?'up':d<0?'down':'flat'
    bb.textContent=`${d>0?'+':d<0?'-':'±'}${money(Math.abs(d))}（${d>0?'+':d<0?'-':''}${Math.abs(pct)}%）`
    dl.append(bb)
  }
  tip.append(top,pr,dl);tip.classList.add('on')
  const sr=svg.getBoundingClientRect(),wr=wrap.getBoundingClientRect()
  const px=(p[0]/vw)*sr.width+(sr.left-wr.left),py=(p[1]/vh)*sr.height+(sr.top-wr.top)
  const tw2=tip.offsetWidth,th2=tip.offsetHeight
  let left=Math.round(px-tw2/2);left=Math.max(4,Math.min(left,wr.width-tw2-4))
  let topPx=Math.round(py-th2-12);if(topPx<0)topPx=Math.round(py+16);if(topPx<0)topPx=0
  tip.style.left=left+'px';tip.style.top=topPx+'px'
}
function dchartNearest(svg,cx){
  const data=dchartPts(svg);if(!data.length)return 0
  const r=svg.getBoundingClientRect(),vb=svg.viewBox&&svg.viewBox.baseVal,vw=(vb&&vb.width)||320
  const vx=(cx-r.left)/Math.max(1,r.width)*vw
  let bi=0,bd=Infinity
  data.forEach((p,i)=>{const dd=Math.abs(p[0]-vx);if(dd<bd){bd=dd;bi=i}})
  return bi
}
app.addEventListener('click',e=>{
  const t=e.target,svg=t&&t.closest?t.closest('.dchartSvg'):null
  if(svg){dchartShow(svg,dchartNearest(svg,e.clientX));return}
  app.querySelectorAll('.dchartSvg[data-sel]').forEach(dchartHide)
})
app.addEventListener('pointerdown',e=>{
  if(e.pointerType==='mouse')return
  const t=e.target,svg=t&&t.closest?t.closest('.dchartSvg'):null
  if(svg)dchartShow(svg,dchartNearest(svg,e.clientX))
})
app.addEventListener('pointermove',e=>{
  if(e.pointerType!=='mouse')return
  const t=e.target,svg=t&&t.closest?t.closest('.dchartSvg'):null
  if(svg)dchartShow(svg,dchartNearest(svg,e.clientX))
})
app.addEventListener('pointerout',e=>{
  if(e.pointerType!=='mouse')return
  const t=e.target,svg=t&&t.closest?t.closest('.dchartSvg'):null
  if(!svg)return
  if(e.relatedTarget&&svg.contains(e.relatedTarget))return
  dchartHide(svg)
})
function detailChart(p,anchor,title='価格履歴',en='PRICE HISTORY'){
  const ctx=historyCtx(p,anchor)
  const all=historyPoints(p,{...ctx,days:0})
  const rVal=get('range')
  const auto=(all.length&&all[0].day<jstDay(Date.now()-6*86400000))?'0':'7'
  const eff=rVal!==''?rVal:auto
  const days=eff==='0'?0:Number(eff)
  const rows=historyPoints(p,{...ctx,days})
  const scopeTxt=(ctx.shopKey>=0?`${ctx.shopName}のみ`:(ctx.areaCode?`${get('region')||'全国'}の全店舗 最高`:'全店舗 最高'))+' ／ '+phStateLabel(ctx.state)
  const head=`<div class="dchartHead">${historyBadge(p,all)}<div class="dchartScope">${h(scopeTxt)}</div></div>`
  return dsec(h(title),en)+rangeChips(eff)+(rows.length?`<div class="dchartCard">${head}<div class="dchartWrap">${detailLineChart(rows)}<div class="dchartTip" role="status" aria-live="polite"></div></div><div class="dchartHint">点をタップで日付・価格・前回比</div></div>`+note('同一商品・同一状態の記録日です。過去掲載・期限切れも含みます（最高買取・平均・店舗数の集計には使用しません）。'):note('比較できる確定履歴がありません。'))
}
function detailActions(p,kind){
  const act=(href,label,svg)=>`<a class="dact" href="${h(href)}"><span class="dactIco" aria-hidden="true">${svg}</span><b>${h(label)}</b><i class="dactGo" aria-hidden="true">›</i></a>`
  const alertHref=route(49,{id:null,product:p.id,tab:'registered'},false)
  if(kind==='demand')return `<div class="dactions">`+
    act(route(46,{region:get('region'),method:get('method')}),'掲載店舗一覧',dico.store)+
    act(alertHref,'価格アラート登録',dico.bell)+
    act(route(52,{id:p.id,flow:started()}),'在庫登録',dico.box)+
    act(route(6,{id:p.id},true),'差益レーダー',dico.trend)+
  `</div>`
  return `<div class="dactions">`+
    act(route(52,{id:p.id,flow:started()}),'在庫登録',dico.box)+
    act(route(6,{id:p.id},true),'差益レーダー',dico.trend)+
    act(old('compare',p),'店舗比較',dico.compare)+
    act(alertHref,'MARKET ALERTに登録',dico.bell)+
  `</div>`
}
function detailSimulation(p,x){
  const s=detailStats(p,x)
  const top=s.top
  const sale=top?sale36(p,top):null
  const inv=invPeek(p),totals=inv&&invTotals(inv)
  const lots=inv?sortedLots(inv).filter(l=>lotAvail(inv,l)>0):[]
  const lot=lots[0]
  const unitCost=lot&&Number.isFinite(lot.unit)?Math.round(lotCost(lot)/lot.qty):null
  const cost=sale?.price??unitCost
  const gainVal=(top&&cost!=null)?top[2]-cost:null
  const rate=(gainVal!=null&&cost>0)?Math.round(gainVal*100/cost):null
  const left=sale
    ?`<div class="dsimRow"><span class="dsimName">${h(sale.seller||'販売店')}</span><span class="dsimPill">${h(sale.condition||'状態未確認')}</span><b>${money(sale.price)}</b></div><small class="dsimSrc">確認 ${h(String(sale.checkedAt||'').slice(0,10))}${/^https:\/\//.test(sale.saleUrl||'')?` ・ <a href="${h(sale.saleUrl)}" target="_blank" rel="noopener">販売ページ ↗</a>`:''}</small>`
    :unitCost!=null
    ?`<div class="dsimRow"><span class="dsimName">手持ち在庫${lot.src?'（'+h(lot.src)+'）':''}</span><b>${money(unitCost)}</b></div><small class="dsimSrc">購入ロット${lot.date?' '+h(lot.date):''}の1点あたり原価</small>`
    :`<small class="dsimSrc">販売在庫・購入ロットの登録なし</small>`
  const right=top
    ?`<div class="dsimRow"><span class="dsimName">👑 ${h(SHOPS[top[0]]?.[0]||'店舗不明')}</span><b>${money(top[2])}</b></div>`+
     `<div class="dsimResult"><span>想定利益／枚</span><b>${gainVal!=null?profit(gainVal):'—'}</b></div>`+
     `<div class="dsimResult"><span>利益率</span><b class="rate">${rate!=null?rate+'%':'—'}</b></div>`
    :`<small class="dsimSrc">確定買取価格なし</small>`
  return dsec('仕入れ・売却シミュレーション','SIMULATION')+
    `<div class="dsimWrap"><div class="dsimGrid">`+
      `<div class="dsimCol"><small class="dsimLabel">仕入れ候補（販売価格）</small>${left}</div>`+
      `<div class="dsimCol"><small class="dsimLabel">売却先（買取価格）</small>${right}</div>`+
    `</div>`+
    `<a class="dsimStock" href="${h(route(8,{id:p.id},true))}">${dico.box}<span>手持ち在庫連携</span><b>在庫 ${totals?totals.remain:0}枚 ›</b></a>`+
    `<div class="dsimMoreRow"><a class="dsimMore" href="${h(route(6,{id:p.id},true))}">差益詳細で試算する ›</a></div></div>`+
    note('販売在庫・手持ち在庫は登録データのみ。想定利益は販売価格（または在庫原価）と最高確定買取の差で、経費・手数料は含みません。')
}
function drRow(x,i){
  const p=x.p,st=x.ss||singleStat(x),top=st.top
  const pos=positions.get(p)
  const img=box36(p)?.image||p.priorityImage||(IMG[pos]&&'assets/img/'+IMG[pos])
  const imgHtml=img?'<img loading="lazy" src="'+h(img)+'" alt="">':'<span class="art">'+h(types[kind(p)]||'カード')+'</span>'
  const d=st.validTop?st.delta:null
  const pct=st.validTop&&st.prev!=null&&st.prev>0&&top?Math.round((top[2]-st.prev)*100/st.prev):null
  const upHtml=d>0&&pct!=null?`↗ +${pct}%`:d<0&&pct!=null?`↘ ${pct}%`:'—'
  const isRef=!st.validTop&&!!top
  const cat=[types[kind(p)],p.r].filter(Boolean).join(' ／ ')
  const dest=route(4,{id:p.id},true)
  return `<a class="dritem${i===0?' top':''}" href="${h(dest)}">`+
    `<span class="drRank">${i===0?'<i aria-hidden="true">👑</i>':''}${i+1}</span>`+
    `<span class="drImg">${imgHtml}</span>`+
    `<span class="drInfo"><b class="drName">${h(p.n)}</b><small class="drCat">${h(cat)}</small></span>`+
    `<span class="drStatCol"><small>買取掲載</small><b>${st.shops.length}<small>店舗</small></b></span>`+
    `<span class="drStatCol"><small>${isRef?'参考価格':'最高買取'}</small><b class="${isRef?'ref':''}">${money(top?top[2]:undefined)}</b></span>`+
    `<span class="drStatCol"><small>需要上昇</small><b class="drUp ${d>0?'up':d<0?'down':''}">${upHtml}</b></span>`+
  `</a>`
}
function demandFilterRow(){
  const rare=[...new Set(master.map(p=>p.r).filter(Boolean))].sort()
  const sel=(key,label,opts)=>`<select class="fchipSel" data-key="${key}" aria-label="${label}">${opts.map(([v,l])=>`<option value="${v}" ${get(key)===v?'selected':''}>${l}</option>`).join('')}</select>`
  const rareOpts=[['','全レアリティ'],...rare.map(r=>[r,r])]
  const bandOpts=[['','全価格帯'],['1000','〜¥1,000'],['5000','〜¥5,000'],['20000','〜¥20,000'],['high','¥20,000〜']]
  const periodOpts=[['','全期間'],['7','7日間'],['30','30日間']]
  const panel=`<form><input type="search" aria-label="検索" placeholder="商品名・カード番号・収録弾" value="${h(query)}"><button>検索</button></form>`+
    `<div class="chips">${select('set','収録弾',master.map(setOf))}${select('cond','状態',master.map(p=>p.cond))}${select('grade','グレード',P.map(p=>p.g))}</div>`+
    chips('t',{'':'全タイトル',...TITLES})+chips('type',{'':'全種別',...types})+chips('method',{'':'店頭＋郵送',bring:'店頭のみ',mail:'郵送のみ',unknown:'方法未確認'})
  return `<div class="dFilterRow">`+
    `<details class="fchip"><summary>${dico.filter}条件絞り込み<i aria-hidden="true">▾</i></summary><div class="fpanel">${panel}</div></details>`+
    sel('rare','レアリティ',rareOpts)+sel('band','価格帯',bandOpts)+sel('period','期間',periodOpts)+
  `</div>`
}
function demandRadarHeader(name,en){
  const lt=demandHeaderState?.latestT||0
  const regionSel=`<select class="drRegion" data-key="region" aria-label="地域">${[['','全国'],['愛知','愛知'],['大阪','大阪'],['東京','東京'],['未確認','郵送・全国']].map(([v,l])=>`<option value="${v}" ${get('region')===v?'selected':''}>${l}</option>`).join('')}</select>`
  return `<header class="light singleHead drHead">`+
    `<div class="shRow"><button id="back" class="shBack" aria-label="戻る">‹</button><div class="shTtl"><h1>需要レーダー<small>（買取需要分析）</small></h1></div><a class="shHome" href="${h(route(1))}" aria-label="HOME"><svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M3.5 11.4 12 4l8.5 7.4v8.1c0 .6-.5 1.1-1.1 1.1h-4.2v-6h-2.8v6H4.6c-.6 0-1.1-.5-1.1-1.1z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></svg></a></div>`+
    `<div class="drSubRow"><div class="shSub"><strong>DEMAND RADAR <i class="shSq" aria-hidden="true"></i></strong><small>${h(title?TITLES[title]:'全タイトル')}</small></div>`+
    `<div class="drMeta">${regionSel}<span class="drUpd">${dico.refresh}最終更新 ${fmtMDHM(lt)}</span></div></div>`+
  `</header>`
}
function demand(p,x){
  const anchor=detailStats(p,x).top||x.refs[0]||x.other?.[0]?.o
  return detailHero(p,x,false)+
    dsec('需要分析','DEMAND ANALYSIS')+detailStatsGrid(p,x)+
    dsec('店舗別買取価格'+dscopeLabel(),'BUYBACK BY STORE')+detailShopList(p,x)+
    detailSimulation(p,x)+
    detailChart(p,anchor,'需要推移グラフ','DEMAND TREND')+
    detailActions(p,'demand')+
    dfoot(route(8,{id:p.id},true),'在庫詳細へ ›')
}
function detail(){
  const p=master.find(x=>x.id===product)
  if(!p)return note('商品ID未照合・保留')
  if(page===2&&autoScopeDefault&&!autoFbState.checked){
    autoFbState.checked=true
    if(!offers(p,{shop:'',area:'愛知',method:'bring'}).valid.length&&R3Prices.offers(p,{shop:'',area:'',method:''}).valid.length)autoFbSwitch()
  }
  boxStateCur=''
  const st43=page===43&&!p.masterOnly?boxStateInfo(p):null
  if(st43&&st43.both){const v=get('shrink');boxStateCur=((v==='with'&&st43.with)||(v==='without'&&st43.without))?v:(st43.with?'with':'without')}
  const x=offers(p)
  if(page===4)return demand(p,x)
  const groups=new Map()
  for(const o of x.valid){
    const k=[o[9]||meta36(o)?.condition||p.cond,area(o),['店頭','郵送','店頭・郵送'][o[1]]].filter(Boolean).join(' ／ ')
    if(!groups.has(k))groups.set(k,o)
  }
  const anchor=detailStats(p,x).top
  if(page===45){
    const same=P.filter(q=>q.id===p.id||p.cid&&q.cid===p.cid&&q.t===p.t&&q.c===p.c&&q.r===p.r)
    const grades=same.filter(q=>['single','ars','psa'].includes(q.y)).map(q=>{const go=offers(q).valid[0];return report(h([types[q.y],q.g,q.cond].filter(Boolean).join(' ')),money(go?.[2])+(go&&R3Prices.stale(go)?staleTag(go):''))}).join('')
    return detailHero(p,x)+
      dsec('需要分析','DEMAND ANALYSIS')+detailStatsGrid(p,x)+
      dsec('グレード別・素体価格比較','GRADE COMPARE')+card(grades)+
      dsec('地域別・店舗別買取比較'+dscopeLabel(),'BUYBACK BY STORE')+detailShopList(p,x)+
      detailChart(p,anchor,'価格履歴','PRICE HISTORY')+
      dsec('鑑定による差額・参考利益試算','GRADING SIMULATION')+
      form(card(input('raw','素体取得原価（実原価）')+input('gradingCost','鑑定費用')+input('delivery','往復送料・その他経費')+input('saleCost','売却時追加経費')+'<div id="gradeResult"></div>')+note('鑑定結果・将来利益を保証しません。試算は在庫に反映しません。')+detailActions(p,'single'),'参考利益を試算')+dspFoot()
  }
  if(p.masterOnly)return detailHero(p,x)+note('商品照合保留・価格と在庫は未接続')+dfoot()
  const opTapeBox=p.t==='one_piece'||title==='one_piece'
  const st43Tabs=st43&&st43.both?`<div class="dstateTabs" role="tablist" aria-label="${opTapeBox?'テープ状態':'シュリンク状態'}">`+
    ['with','without'].filter(s=>st43[s]).map(s=>`<button type="button" role="tab" aria-selected="${boxStateCur===s}" class="dstateTab${boxStateCur===s?' active':''}" data-key="shrink" data-value="${s}">${opTapeBox?({with:'テープ付',without:'テープカット'})[s]:({with:'シュリ有',without:'シュリ無'})[s]}</button>`).join('')+
  `</div>`:''
  /* 店舗詳細から開いた単一店舗モードでは、同じ店の重複カードを出さず1行のリンクに置き換える */
  const sidNow=get('shop'),shopNow=sidNow!==''&&SHOPS[sidNow]?SHOPS[sidNow]:null
  const shopOneLine=shopNow?`<div class="dshopOneLine"><a class="dshopOneBack" href="${h(route(47,{shop:sidNow,q:''},true))}">← ${h(shopNow[0])}</a><a class="dshopOneAll" href="${h(route(43,{shop:null},true))}">全店舗で比較する ›</a></div>`:''
  return autoFbBanner()+detailHero(p,x,false)+st43Tabs+
    dsec('需要分析','DEMAND ANALYSIS')+detailStatsGrid(p,x)+
    (groups.size?dsec('状態別・地域別比較','STATE / AREA')+detailCompare(groups):'')+
    (shopOneLine||dsec('店舗別買取価格'+dscopeLabel(),'BUYBACK BY STORE')+detailShopList(p,x))+
    detailChart(p,anchor,'価格履歴','PRICE HISTORY')+
    detailActions(p,'single')+
    dfoot()
}
 const historyPages=[2,3,4,5,6,8,14,42,43,44,45,46,47,48,49,57]
 const archiveMode=historyPages.includes(page)&&get('archive')==='1'
 function sourcePanel(){
   const db=window.Mochi7
   if(!db)return note('店舗・巡回履歴の読込失敗')
   const labels={success:'取得成功',failed:'取得失敗',no_update:'更新なし',unconfirmed:'未確認'}
   const url=(x,l)=>/^https?:\/\//i.test(x||'')?menu(x,l+' ↗'):''
   const back=menu(route(46,{region:get('region'),method:get('method')}),'店舗比較に戻る ›')
   const one=db.routes.find(s=>s.id===get('sid'))
   const baseURL={sources:1,pool:get('pool'),region:get('region'),method:get('method'),q:query}
   if(one){
     const events=one.events.filter(e=>!get('result')||e[1]===get('result'))
     return menu(route(46,baseURL),'店舗一覧に戻る ›')+bar(1,one.name)+card(h([one.area,one.channel,one.titles].filter(Boolean).join(' ／ '))+one.web.map(x=>url(x,'登録サイト')).join('')+one.x.map(x=>url('https://x.com/'+x,'X @'+h(x))).join('')+one.source.map(x=>url(x,'登録出典')).join('')+note(h(one.note||''))+one.rules.map(a=>report('取得経路',h(a.filter(Boolean).join(' ／ ')))).join('')+one.calendar.map(a=>report('休業・定休',h(a.filter(Boolean).join(' ／ ')))).join('')+(one.check?note(h(one.check)):'')+menu(route(46,{archive:1,hmethod:'',region:get('region'),hshop:one.name}),'店舗の価格履歴 ›'))+bar(2,'巡回履歴　'+events.length+'件')+chips('result',{'':'すべて',...labels})+events.slice(0,limit).map(([at,status,via,posted,fetched,source,error,memo,checked])=>card(report(h(at),h(labels[status]||status))+'<small>'+h(via)+'<br>'+h('掲載 '+(posted||'未確認')+' ／ 取得 '+(fetched||'未確認')+' ／ 確認 '+(checked||'未確認'))+'<br>'+h([error,memo].filter(Boolean).join(' ／ '))+'</small>'+url(source,'出典'))).join('')+more(events.length)
   }
   const list=db.routes.filter(s=>get('pool')==='legacy'?s.id.startsWith('archive:'):!s.id.startsWith('archive:')).filter(s=>(!get('region')||s.region===get('region')||get('region')==='愛知'&&s.local)&&(!get('method')||s.channel==='both'||(get('method')==='mail'?s.channel.includes('郵送'):s.channel.includes('店頭')))&&(!query||normSet([s.name,s.area,...s.x,s.titles].join(' ')).includes(normSet(query))))
   return back+bar(1,'店舗・取得経路　'+list.length+'件')+chips('pool',{'':'店舗マスター',legacy:'名称照合保留'})+'<form><input type="search" placeholder="店舗・地域・X" value="'+h(query)+'"><button>検索</button></form>'+chips('region',{'':'全国',愛知:'愛知',大阪:'大阪',東京:'東京',未確認:'郵送・全国'})+chips('method',{'':'全方法',bring:'店頭',mail:'郵送'})+list.slice(0,limit).map(s=>card(menu(route(46,{...baseURL,sid:s.id}),'<div class="grow"><b>'+h(s.name)+'</b><small>'+h(s.channel+' ／ '+s.area)+'<br>'+h(s.check||(s.events.length?s.events[0][0]+' '+labels[s.events[0][1]]:'巡回履歴なし'))+'</small></div>›'))).join('')+more(list.length)
 }
 function mochiReview(){
   const entries=(window.Mochi7?.review||[]).filter(r=>!title||r.t===title)
   return bar(1,'照合保留　'+entries.length+'件')+chips('t',{'':'全タイトル',...TITLES})+note('個別出典・商品・価格を確認するまで現在相場と履歴集計から除外します。')+entries.map(x=>card(report(h(x.name),money(x.price))+'<small>'+h([x.shop,x.day,x.code,x.cond,x.reason].filter(Boolean).join(' ／ '))+'</small>'+(/^https:\/\//.test(x.url)?menu(x.url,'取得元 ↗'):''))).join('')
 }

 function historyEntrance(){
   if(get('sources')||!historyPages.includes(page))return ''
   const p=master.find(x=>x.id===product)
   const sid=get('shop'),shop=sid?SHOPS[sid]?.[0]:''
   return (page===46&&!archiveMode?menu(route(46,{sources:1,region:get('region'),method:get('method')}),'店舗・取得経路・巡回履歴 ›'):'')+menu(route(page,{archive:archiveMode?null:1,hproduct:null,hshop:archiveMode?null:shop,hquery:archiveMode?null:p?.n||query,hmethod:null,hperiod:null,hend:null,hstart:null},true),archiveMode?'現在の価格に戻る ›':'店舗別の買取履歴・期間集計 ›')
 }
 function archiveRows(){
   const db=window.CM_HISTORY
   const mochi=window.Mochi7
   if(!db||!mochi)return note('履歴読込失敗')
   const rows=[],kinds={bring:'店頭',mail:'郵送',both:'店頭・郵送共通',unknown:'方法未確認'}
   const region=get('region')
   if(region==='未確認'&&get('hmethod')==='bring')u.set('hmethod','')
   const method=get('hmethod'),shop=get('hshop'),q=normSet(get('hquery')),kindFilter=get('htype')||([42,43].includes(page)?'box':[44,45].includes(page)?'psa':page===2?'single':'')
   const scope=(p,s,m)=>p&&s&&(!region||region===s.region)&&(!title||p.t===title)&&(!method||m===method||m==='both'&&['bring','mail'].includes(method))&&(!kindFilter||kindFilter===p.y)
   function add(p,s,r){
     if(!scope(p,s,r.method)||!r.day||!Number.isSafeInteger(r.price)||r.price<=0)return
     const label=[p.n,p.c,p.r,p.g,p.s].filter(Boolean).join(' ')
     if(q&&!normSet(label+' '+s.name+' '+p.s).includes(q))return

     rows.push({...r,p:p.id,label,s:s.name,region:s.region})
   }
   if(mochi)for(const r of mochi.rows)add(mochi.products[r.p],mochi.stores[r.shop],r)
   for(const r of db.rows)add(db.products[r.p],db.stores[r.shop],{...r,origin:'ハナトレ'})
   const shops=new Map(storeRows.shops.map(s=>[s.id,s])),items=new Map(storeRows.products.map(p=>[p.id,p]))
   for(const r of storeRows.prices){
     const p=items.get(r.p),s=shops.get(r.shop)
     if(!p||!s||!r.stamp||r.issue||r.conflict)continue
     const method=({bring_in:'bring',mail_in:'mail',both:'both'})[r.method]||'unknown'
     const area=channels.area(s.name,s.region)||'未確認'
     add(p.y==='graded'?{...p,y:(p.company||'psa').toLowerCase(),g:p.company+p.g}:p,{name:s.name,region:area},{shop:s.id,day:jstDay(r.stamp),cond:r.condition||'状態未確認',price:r.price,url:r.url,note:r.terms,method,origin:'CM44保存表',posted:r.observed,checked:r.checked})
   }
   for(const r of window.CM6Archive?.saved||[]){
     add({id:r.product,n:r.name,y:r.type,c:r.code,r:r.rarity,t:r.title,g:r.grade,s:r.series},{name:r.shop,region:channels.area(r.shop,r.region)||'未確認'},{...r,day:jstDay(Date.parse(r.observed)),method:({bring_in:'bring',mail_in:'mail',both:'both'})[r.method]||'unknown',cond:r.condition||'状態未確認',posted:r.observed,acquired:r.checkedAt,checked:r.lastChecked,note:r.terms,origin:'CM44巡回'})
   }
   const end=get('hend'),start=get('hstart')
   const shopsInScope=[...new Set([...rows.map(r=>r.s),shop].filter(Boolean))]
   const filtered=rows.filter(r=>(!shop||r.s===shop)&&(!start||r.day>=start)&&(!end||r.day<=end))
   const grouped=new Map()
   for(const r of filtered){
     const key=JSON.stringify([r.p,r.s,r.method,r.cond,r.unit||'',r.region,r.origin,r.limit||'',r.terms||''])
     if(!grouped.has(key))grouped.set(key,[])
     grouped.get(key).push(r)
   }
   const fmt=x=>!x?'未記録':Number.isFinite(+new Date(x))?new Date(x).toLocaleString('ja-JP',{timeZone:'Asia/Tokyo'}):String(x)
   const list=[...grouped.values()].map(a=>a.sort((a,b)=>a.day.localeCompare(b.day)||String(a.posted||'').localeCompare(String(b.posted||'')))).sort((a,b)=>b.at(-1).day.localeCompare(a.at(-1).day)||b.length-a.length)
   const guarantees=db.guarantees.filter(g=>{
     const s=db.stores[g.storeId]
     return s&&(!shop||s.name===shop)&&(!region||s.region===region)&&(!title||title===({pokeca:'pokemon',onepiece:'one_piece'})[g.game])&&(!start||g.asOf>=start)&&(!end||g.asOf<=end)&&(!q||normSet(g.label+s.name).includes(q))
   })
   const bulk=(!method||method==='unknown')&&guarantees.length?'<details><summary>最低保証・条件別の掲載履歴 '+guarantees.length+'件（方法未確認）</summary>'+guarantees.map(g=>card(report(h(db.stores[g.storeId].name),money(g.amount))+h([g.asOf,g.label,...(g.conditions||[]),g.note].filter(Boolean).join(' ／ '))+(/^https:\/\//.test(g.sourceUrl)?menu(g.sourceUrl,'出典 ↗'):''))).join('')+'</details>':''
   const html=list.slice(0,limit).map(a=>{
     const r=a.at(-1),v=a.map(x=>x.price),delta=(v.at(-1)/v[0]-1)*100
     const unambiguous=a[0].day!==r.day&&a.filter(x=>x.day===r.day).length===1&&a.filter(x=>x.day===a[0].day).length===1
     const rate=unambiguous?(delta>0?'+':'')+delta.toFixed(1)+'%':'比較不可'
     return card('<details><summary><b>'+h(r.label)+'</b><br>'+h(r.s+' ／ '+kinds[r.method])+'<br>'+h(r.cond)+'　'+h(r.day)+'　'+money(v.at(-1))+'　'+a.length+'件</summary>'+report('最高 ／ 最安',money(Math.max(...v))+' ／ '+money(Math.min(...v)))+report('平均 ／ 期間変動率',money(Math.round(v.reduce((s,n)=>s+n,0)/v.length))+' ／ '+rate)+a.slice().reverse().map(x=>report(h(x.day),money(x.price))+'<small>'+h('掲載 '+fmt(x.posted)+' ／ 取得 '+fmt(x.acquired)+' ／ 最終確認 '+fmt(x.checked))+'<br>'+h(x.note||'')+'</small>'+(/^https:\/\//.test(x.url)?menu(x.url,'出典 ↗'):'出典未記録')).join('')+'</details>')
   }).join('')
   const form='<form id="archiveSearch"><input name="hquery" type="search" value="'+h(get('hquery'))+'" placeholder="商品名・カード番号・店舗"><label>開始日<input type="date" name="hstart" value="'+h(start)+'"></label><label>終了日<input type="date" name="hend" value="'+h(end)+'"></label><button>検索</button></form>'
   return bar(1,'買取履歴')+note('履歴専用。参考表を含み、最高買取・利益には使いません。方法未確認の記録は「方法未確認」または「全方法」で確認できます。')+form+chips('t',{'':'全タイトル',...TITLES})+chips('region',{'':'全国',愛知:'愛知',大阪:'大阪',東京:'東京',未確認:'郵送・全国'})+chips('hmethod',{'':'全方法',...kinds})+chips('htype',{'':'画面の種別',...types})+select('hshop','店舗',shopsInScope)+bulk+bar(2,'期間集計　'+filtered.length+'件')+(html||note('該当履歴なし'))+more(list.length)
 }

 function scopeInfo(){
   const sh=shrinkFilter(),rl=get('region')==='未確認'?'郵送・全国':(get('region')||'全国')
   return (scoped&&![1,16,18,19,21].includes(page)?rl+' ／ '+({bring:'店頭',mail:'郵送',unknown:'方法未確認'}[get('method')]||'全方法')+(sh?' ／ '+(title==='one_piece'?{with:'テープ付のみ',without:'テープカットのみ'}:{with:'シュリ有のみ',without:'シュリ無のみ'})[sh]:'')+'　':'')+R3Prices.info()
 }
 function homeSyncInfo(){
   const x=R3Prices.syncState||{}
   const parts=[]
   if(x.received)parts.push('最終同期 '+fmtMDHM(x.received))
   if(x.held)parts.push('確認待ち '+x.held+'件')
   return parts.length?parts.join('・'):R3Prices.info()
 }
 function ltEnhanceSearch(html){
  return String(html).replace(/<input\b[^>]*\btype="search"[^>]*>/g,tag=>/enterkeyhint=/.test(tag)?tag:tag.replace(/>$/,' enterkeyhint="search" inputmode="search" autocomplete="off" autocorrect="off" autocapitalize="none" spellcheck="false">'))
}
function render(){
   const alertMode=page===49&&!pick&&!archiveMode
   const profitList=page===5&&!archiveMode
   const profitView=page===6&&!!pick&&!archiveMode
   const invList=page===7&&!archiveMode
   const invView=page===8&&!!pick&&!archiveMode
   const bulkMode=page>=9&&page<=11&&!archiveMode
   const cdTop=page===12&&!archiveMode
   const cdSet=page===13&&!archiveMode
   const cdDetail=page===14&&!archiveMode
   const cdMode=cdTop||cdSet||cdDetail
   const sellMode=page>=15&&page<=19&&!archiveMode
   const msMode=page>=20&&page<=25&&!archiveMode&&!(page===25&&get('plan'))
   const shMode=[26,27,28,50].includes(page)&&!archiveMode
   const ltMode=page>=32&&page<=40&&!archiveMode
   const stMode=page>=51&&page<=53&&!archiveMode
   const f7Mode=[42,44,46,47,48,56,57].includes(page)&&!archiveMode&&!(page===46&&get('sources'))
   const [name,en]=alertMode?['アラート','MARKET ALERT']:(pages[page]||['抽選・予約管理','LOTTERY & RESERVATION'])
   document.title=(bulkMode?'在庫追加':name)+' | CARD MARKET'
   const compact=[2,3,4,5,6,7,8,9,10,11,12,13,14].includes(page)
   const body=page===46&&get('sources')?sourcePanel():archiveMode?archiveRows():workflow(page)??(cdTop?cdTopPage():cdSet?cdSetPage():cdDetail?cdDetailPage():page===1?home():page===56?searchTop():[43,45,4].includes(page)?detail():pages[page]?listings():note('情報未取得'))
   const header=alertMode?alertHeader():sellMode?sellHead(page):shMode?shHead(page):msMode?msHead(page):ltMode?ltHead(page):stMode?stHead(page):f7Mode?f7Head(page):compact?(page===3&&!archiveMode?demandRadarHeader(name,en):profitList?profitRadarHeader(name,en):profitView?profitDetailHeader(name,en):invList?invListHeader():invView?invDetailHeader():bulkMode?bkHeader():cdTop?cdHeader('top'):cdSet?cdHeader('set'):cdDetail?cdHeader('detail'):page===2||page===3?pageHeader(name,en):`<header class="light"><div class="flex"><button id="back">‹</button><div class="grow"><h1>${h(page===2&&title?TITLES[title]+' ｜ '+name:name)}</h1><strong>${en}</strong></div>${link(route(1),'⌂')}</div></header>`):`<header data-bg="${en}">${brand}<br><div class="flex"><div class="grow"><h1>${name}</h1><strong>${en}</strong><small>${h(query||TITLES[title]||'全タイトル')}　${h((get('region')==='未確認'?'郵送・全国':get('region')||'全国')+' ／ '+({bring:'店頭',mail:'郵送',unknown:'方法未確認'}[get('method')]||'全方法'))}</small></div><div class="side"><small>GLOBAL</small>${page>=56?'検索':page>=51||page===7||page===8?'在庫':page===50||page>=15&&page<=28?'売却':page>=32&&page<=40?'抽選':page===46||page===47?'比較':page===44||page===45?'鑑定':'相場'}</div></div></header>`
   const detailView=!archiveMode&&!!product&&[2,4,43,45].includes(page)
   const movedMeta=((page===2||page===3||page===5)&&!archiveMode)||profitView||detailView||alertMode||invList||invView||bulkMode||cdMode||sellMode||shMode||msMode||ltMode||stMode||f7Mode
   app.innerHTML=ltEnhanceSearch(side+'<main class="'+(page===1?'home':compact?'compact':'')+(page===2||page===3?' spage':'')+(page===3&&!archiveMode?' drpage':'')+(profitList?' prpage':'')+(profitView?' pdpage':'')+(invList?' invpage':'')+(invView?' invdpage':'')+(bulkMode?' bkpage':'')+(cdMode?' cdpage':'')+(sellMode||shMode||msMode||stMode?' sdpage':'')+(msMode?' mspage':'')+(shMode?' shpage':'')+(ltMode?' ltpage':'')+(stMode?' stpage':'')+(f7Mode?' sdpage f7page':'')+(detailView?' dpage':'')+(alertMode?' alpage':'')+'">'+(page===1?'':header)+stepNav()+(movedMeta?'':'<div id="syncInfo" role="status">'+h(page===1?homeSyncInfo():scopeInfo())+'</div>'+historyEntrance())+body+'</main>'+bottom)
   updateHints()
 }
 function change(k,v){
   const changes={[k]:v};if(archiveMode&&['region','hmethod','htype','t'].includes(k))changes.hshop=null
   if(archiveMode&&k==='region'&&v==='未確認'&&get('hmethod')==='bring')changes.hmethod=''
   if(page===7&&k!=='ip')changes.ip=null
   if(page===9&&['t','set','rare','cond','cat','sort'].includes(k))changes.pg=null
   if(page===9&&k==='t')changes.rare=''
   if((page===12||page===13)&&['q','rare','sort','view','t'].includes(k))changes.pg=null
   if(app.querySelector('input[type=search]'))changes.q=app.querySelector('input[type=search]').value.trim()
   if(k==='method'&&v==='mail'&&get('method')!=='mail'&&!u.has('chosenRegion')&&page!==47)changes.region=''
   if(k==='method'&&v==='bring'&&get('region')==='未確認'&&page!==47&&get('state')!=='reference')changes.region=''
   if(k==='region'&&(v===''||v==='未確認')&&page!==47&&get('state')!=='reference')changes.method=''
   if(k==='region')changes.chosenRegion='1'
   if(['region','method'].includes(k)&&page!==47)changes.shop=null
   if(['region','method','shop'].includes(k))changes.fb=null
   if(k==='t')Object.assign(changes,{set:'',cond:'',grade:''})
   location.href=route(page,changes,true)
 }
 app.onsubmit=e=>{e.preventDefault();if(e.target.id==='shSearchForm'){const v=e.target.querySelector('input')?.value.trim()||'';location.href=route(page,{q:v||null},true);return}if(e.target.id==='shEditForm'){shSubmitEdit(e.target);return}if(e.target.id==='alertForm'){alertRegister(e.target);return}if(e.target.id==='alertSearch'){const aq=(e.target.querySelector('input')?.value||'').trim();location.href=route(49,{tab:'registered',alertq:aq||null,product:null},true);return}if(e.target.id==='archiveSearch'){location.href=route(page,Object.fromEntries(new FormData(e.target)),true);return}if(e.target.classList.contains("flow")){submitFlow(e.target);return}run(e.target.querySelector('input').value.trim())}
 app.onchange=e=>{if(e.target.dataset.key)change(e.target.dataset.key,e.target.value)}
 app.addEventListener('toggle',e=>{const t=e.target;if(!t||!t.matches)return;try{if(t.matches('.f7Fold'))sessionStorage.setItem('cm42-fold-open',t.open?'1':'0');else if(t.matches('.sFilterWrap'))sessionStorage.setItem('cm2-filter-open',t.open?'1':'0')}catch{}},true)
 app.addEventListener('click',e=>{const s=e.target.closest('[data-sale-url]');if(!s)return;e.preventDefault();e.stopPropagation();const u=s.dataset.saleUrl;if(/^https:\/\//.test(u))window.open(u,'_blank','noopener')},true)
 app.addEventListener('keydown',e=>{if(e.key!=='Enter'&&e.key!==' ')return;const s=e.target.closest('[data-sale-url]');if(!s)return;e.preventDefault();e.stopPropagation();const u=s.dataset.saleUrl;if(/^https:\/\//.test(u))window.open(u,'_blank','noopener')},true)
 app.onclick=e=>{
   const ak=e.target.closest('[data-akey]')
   if(ak){if(alertMarkRead([ak.dataset.akey]))alertCache=null;if(ak.tagName!=='A'){e.preventDefault();render()}return}
   const ab=e.target.closest('button[data-alert-toggle],button[data-alert-delete],button[data-alert-readall],button[data-alert-focus]')
   if(ab){
     const a=ab.dataset
     if('alertFocus'in a){e.preventDefault();const t=app.querySelector('#alertForm, #alertSearch');if(t)t.scrollIntoView({behavior:'smooth',block:'center'});return}
     const s=alertLoad()
     if('alertToggle'in a){const r=s.rules.find(x=>x.id===a.alertToggle);if(r){r.active=!r.active;alertSave(s);alertCache=null;render()}return}
     if('alertDelete'in a){const i=s.rules.findIndex(x=>x.id===a.alertDelete);if(i>=0){s.rules.splice(i,1);alertSave(s);alertCache=null;render()}return}
     if('alertReadall'in a){const d=alertData();const now=Date.now();for(const n of d.notifications)if(!n.read)s.read[n.key]=now;alertSave(s);alertCache=null;render();return}
   }
   const b=e.target.closest('button')
   if(!b)return
   const d=b.dataset
   if(d.batchparse){
     const ta=b.closest('.invBatchBody')?.querySelector('.invBatchTa')
     try{
       const batch=batchParsePayload(ta?ta.value:'')
       batchState={batch,dup:!!batchImportedRecord(batch.id)}
     }catch(err){batchState={error:(err&&err.message)||'取り込みデータを読み取れませんでした'}}
     syncBatchModal();return
   }
   if(d.shdel){shDeleteSale();return}
   if(d.shscroll){const el=app.querySelector('#'+d.shscroll);if(el)el.scrollIntoView({behavior:'smooth',block:'start'});return}
   if(d.proof){showProof(d.proof).catch(e=>alert(e.message));return}
   if('paid'in d){
     const base=pick&&invPeek(pick)?.sales.find(s=>String(s.id)===get('sale'))
     if(!base||!confirm(d.paid+' の入金を記録しますか？'))return
     const stay=d.keep==='27'
     save(db=>{
       let n=0
       for(const [id,inv] of Object.entries(db.inv))for(const s of inv.sales){
         const same=base.transaction?s.transaction===base.transaction:id===product&&s.id===base.id
         if(same&&s.dest===d.paid&&s.payment==='未入金'){s.payment='入金済み';s.paidAt=todayISO();n++}
       }
       check(n>0,'未入金の対象がありません（すでに入金済みです）')
     },stay?27:26,stay?{params:{id:product,sale:String(base.id),flow:started()}}:{}).catch(e=>alert(e.message))
     return
   }
   if(b.id==='addShop'){
     Object.assign(draft,Object.fromEntries(new FormData(b.closest('form'))))
     draft.shopCount=storeKeys().length+1
     sessionStorage.setItem(draftKey,JSON.stringify(draft));render();return
   }
   if(b.id==='bulkApply'){
     const f=b.closest('form')
     if(!f)return
     const eff=Object.fromEntries(new FormData(f))
     Object.assign(draft,{bdate:eff.bdate||'',bsrc:eff.bsrc||'',bunit:eff.bunit??'',bstate:eff.bstate||''})
     for(const id of bkChosenIds()){
       if(draft.bdate)draft['d'+id]=draft.bdate
       if(draft.bsrc)draft['s'+id]=draft.bsrc
       if(String(draft.bunit??'')!=='')draft['u'+id]=draft.bunit
       if(draft.bstate)draft['st'+id]=draft.bstate
     }
     try{sessionStorage.setItem(draftKey,JSON.stringify(draft))}catch{}
     const y=scrollY;render();scrollTo(0,y)
     return
   }
   if(d.bkstep){
     e.preventDefault()
     const id=d.bkid,delta=Number(d.bkstep)
     const inp=app.querySelector('[name="q'+id+'"]')
     if(!inp)return
     const next=Math.max(1,Math.round(Number(inp.value)||1)+delta)
     inp.value=String(next);draft['q'+id]=String(next)
     try{sessionStorage.setItem(draftKey,JSON.stringify(draft))}catch{}
     bkSyncStep2()
     return
   }
   if('bkclear'in d||'bkclearfields'in d){
     e.preventDefault()
     for(const id of bkChosenIds())for(const k of ['q','u','d','s','st','ex'])delete draft[k+id]
     if('bkclear'in d){draft.chosenIds=[];delete draft.lines}
     if('bkclearfields'in d){delete draft.bdate;delete draft.bsrc;delete draft.bunit;delete draft.bstate}
     try{sessionStorage.setItem(draftKey,JSON.stringify(draft))}catch{}
     const y=scrollY;render();scrollTo(0,y)
     return
   }
   if('bkclearall'in d){
     e.preventDefault()
     for(const id of bkChosenIds())for(const k of ['q','u','d','s','st','ex'])delete draft[k+id]
     draft.chosenIds=[];delete draft.lines;delete draft.proof
     try{sessionStorage.removeItem(draftKey);sessionStorage.removeItem('cm44-flow-9')}catch{}
     location.assign(route(9,{flow:null},true))
     return
   }
   if(d.star){const f=favorites();if(f.has(d.star))f.delete(d.star);else f.add(d.star);localStorage.setItem(prefKey,JSON.stringify([...f]));render();return}
   if(d.cdstep){e.preventDefault();const cp=cdDetailState();if(cp&&cp.p)cdAdjustOwn(cp.p,Number(d.cdstep));return}
   if(b.id==='csv'){exportStock();return}
   if(d.key)change(d.key,d.value)
   if('search'in d)run(recent()[d.search])
   if('delete'in d){sessionStorage.setItem(historyKey,JSON.stringify(d.delete==='all'?[]:recent().filter((x,i)=>i!==+d.delete)));render()}
   if(b.id==='submit')run(app.querySelector('input').value.trim())
   if(b.id==='more'){limit+=40;render()}
   if(b.id==='back'){if(history.length>1)history.back();else location.href=route(1)}
 }


 const prefKey='cm44-r3-favorites'
 const favorites=()=>new Set(JSON.parse(localStorage.getItem(prefKey)||'[]'))
 const favorite=k=>`<button type="button" class="heart" aria-label="お気に入り" aria-pressed="${favorites().has(k)}" data-star="${h(k)}">${favorites().has(k)?'♥':'♡'}</button>`
 const shopKey=id=>'shop|'+JSON.stringify(SHOPS[id])
 function historyFor(p,o,days,store=false){
   const day=jstDay(Date.now()-days*86400000)
   if(!o||jstDay(time(o))<=day)return
   const oTime=time(o),oCond=normSet(meta36(o)?.condition||p.cond),oArea=area(o)
   const base=p.o.filter(r=>r!==o&&archived(p,r)&&time(r)<oTime&&jstDay(time(r))<jstDay(oTime))
   const exact=base.filter(r=>sameTerms(p,o,r)&&jstDay(time(r))===day&&(!store||r[0]===o[0]))
   if(exact.length)return R3Prices.latest(exact,meta36,time)[0]
   const sameShop=base.filter(r=>r[0]===o[0]&&(!oCond||!normSet(meta36(r)?.condition||p.cond)||normSet(meta36(r)?.condition||p.cond)===oCond))
   if(sameShop.length)return sameShop.sort((a,b)=>time(b)-time(a))[0]
   if(store)return undefined
   const sameArea=base.filter(r=>area(r)===oArea&&r[1]===o[1]&&(!oCond||!normSet(meta36(r)?.condition||p.cond)||normSet(meta36(r)?.condition||p.cond)===oCond))
   if(sameArea.length)return sameArea.sort((a,b)=>time(b)-time(a))[0]
   const anyPast=base.filter(r=>!oCond||!normSet(meta36(r)?.condition||p.cond)||normSet(meta36(r)?.condition||p.cond)===oCond)
   return anyPast.sort((a,b)=>time(b)-time(a))[0]
 }
 function movement(p,o,days=1,store=false){
   const prev=historyFor(p,o,days,store)
   if(!prev)return null
   const delta=o[2]-prev[2]
   return {prev,delta,rate:delta*100/prev[2]}
 }
 function priceChanges(p,days){
   return card(offers(p).valid.map(o=>{
     const m=movement(p,o,days,true)
     return report(shopLabel(o),m?money(m.prev[2])+' → '+money(o[2])+'<br>'+profit(m.delta)+' ('+m.rate.toFixed(1)+'%)':money(o[2])+'<small>比較不可</small>')
   }).join(''))
 }
 function storeComparison(data,filters,shopMatches){
   const stores=new Map()
   for(const x of data)for(const o of x.all){
     const id=o[0]
     if(shopMatches.size&&!shopMatches.has(id))continue
     if(!stores.has(id))stores.set(id,{valid:new Set(),refs:new Set(),other:new Set(),expired:new Set(),rises:new Set(),falls:new Set(),last:null})
     const s=stores.get(id)
     if(!s.last||time(o)>time(s.last))s.last=o
     if(x.valid.includes(o)){
       s.valid.add(x.p.id)
       const m=movement(x.p,o,1,true)
       if(m?.delta>0)s.rises.add(x.p.id)
       if(m?.delta<0)s.falls.add(x.p.id)
     }
     if(x.other.some(v=>v.o===o))(x.other.find(v=>v.o===o).state==='期限切れ'?s.expired:s.other).add(x.p.id)
     if(x.refs.includes(o))s.refs.add(x.p.id)
   }
   const fav=favorites()
   const list=[...stores].filter(([id,s])=>(!get('fav')||fav.has(shopKey(id)))&&(!get('state')||get('state')==='none'&&!(s.valid.size+s.refs.size+s.other.size+s.expired.size)||get('state')==='expired'&&s.expired.size||get('state')==='unknown'&&s.other.size||get('state')==='reference'&&s.refs.size||get('state')==='confirmed'&&s.valid.size)).sort((a,b)=>b[1].valid.size-a[1].valid.size||b[1].refs.size-a[1].refs.size||time(b[1].last)-time(a[1].last))
   return filters+chips('fav',{'':'全店舗',yes:'お気に入り店舗'})+bar(1,'店舗比較')+list.slice(0,limit).map(([id,s])=>{
     const label=`<div class="grow"><b>${h(SHOPS[id][0])}</b><small>${h(SHOPS[id][2])}</small><div class="metrics">${f7ShopMetricBadges(s.valid.size,s.refs.size,s.rises.size,s.falls.size)}</div><small>最終取得　${h(atLabel(s.last))}</small></div>`
     return card(favorite(shopKey(id))+menu(route(47,{shop:id,q:shopMatches.size?'':query},true),label))
   }).join('')+more(list.length)+(list.length?'':note('該当店舗なし'))
 }
 function shopInfo(data){
   const id=get('shop'),shop=SHOPS[id]
   if(!shop)return note('店舗未照合')
   const dir=storeRows.directory.find(s=>s.formal_shop_name===shop[0])
   const all=data.flatMap(x=>x.all).sort((a,b)=>time(b)-time(a))
   const meta=all.map(meta36).find(x=>x?.hours||x?.terms)
   const linkTo=dir?.official_website||meta?.url
   return bar(1,'店舗基本情報')+card(favorite(shopKey(id))+report(h(shop[0]),h(shop[2]))+report('営業時間',h(meta?.hours||'未確認'))+report('買取条件',h(meta?.terms||'未確認'))+(/^https:\/\//.test(linkTo)?menu(linkTo,'公式情報を開く ↗'):''))+bar(2,'買取情報サマリー')+card(report('確定価格',data.filter(x=>x.valid.length).length+'件')+report('参考価格',data.filter(x=>x.refs.length).length+'件')+report('最終取得',all.length?h(atLabel(all[0])):'未取得'))
 }
 function exportStock(){
   const values=[['商品ID','商品名','番号','状態','ロット','購入日','購入先','購入数','売却済','残数','残原価']]
   for(const p of owned.filter(match))for(const l of invPeek(p).lots)values.push([p.id,p.n,p.c,p.cond,l.id,l.date,l.src,l.qty,l.sold,l.qty-l.sold,lotCost(l)-l.soldCost])
   const csv=values.map(row=>row.map(v=>'"'+String(v??'').replace(/^[\s]*[=+@-]/,"'$&").replaceAll('"','""')+'"').join(',')).join('\r\n')
   const url=URL.createObjectURL(new Blob(['\ufeff',csv],{type:'text/csv;charset=utf-8'}))
   const a=document.createElement('a');a.href=url;a.download='CM44在庫_'+todayISO()+'.csv';a.click()
   setTimeout(()=>URL.revokeObjectURL(url),30000)
 }


 const preview='cm44-preview-inv-v1'
 const snapshot=localStorage.getItem(preview), source=localStorage.getItem('cm-inv-v1')
 const ledger=JSON.parse(snapshot||source||'{"v":1,"inv":{},"lotSeq":0,"saleSeq":0,"planSeq":0}')
 ledger.reservations??=[]
 ledger.savedPlans??=[]
 const byId=new Map(P.map(p=>[p.id,p]))
 const draftKey='cm44-flow-'+(get('flow')||page), draft=JSON.parse(sessionStorage.getItem(draftKey)||'{}')
 const sum=(a,fn)=>a.reduce((n,x)=>n+fn(x),0)
 const started=()=>crypto.randomUUID()
 const go=(n,params={})=>route(n,{flow:get('flow')||started(),...params},true)
 const step=(n,params={})=>{sessionStorage.setItem(draftKey,JSON.stringify(draft));location.assign(route(n,{flow:get('flow')||page,...params},true))}
 const check=(ok,msg)=>{if(!ok)throw Error(msg)}
 const num=(v,min=0)=>{const n=Number(v);check(v!==''&&Number.isSafeInteger(n)&&n>=min,'金額・数量を確認してください');return n}
 const input=(name,label,type='number',init='',min=0,req=true)=>`<label>${label}<input name="${name}" type="${type}" ${page===52&&get('rid')&&['src','qty','unit','date'].includes(name)?'readonly':''} ${req?'required':''} ${type==='number'?'min="'+min+'" step="1" inputmode="numeric"':''} value="${h(draft[name]??init)}"></label>`
 const choice=(name,label,options)=>`<label>${label}<select name="${name}" required>${Object.entries(options).map(([k,v])=>`<option value="${h(k)}" ${draft[name]===k?'selected':''}>${h(v)}</option>`).join('')}</select></label>`

 function proofView(ref){
   return ref?`<button type="button" data-proof="${h(ref.key)}">原本を見る　${h(ref.name)}</button>`:''
 }
 function storedFile(action,key,value){
   return new Promise((resolve,reject)=>{
     const open=indexedDB.open('cm44-r3-private-documents',1)
     open.onupgradeneeded=()=>open.result.createObjectStore('documents')
     open.onerror=()=>reject(open.error)
     open.onsuccess=()=>{
       const db=open.result,tx=db.transaction('documents',action==='get'?'readonly':'readwrite')
       const files=tx.objectStore('documents')
       const request=action==='get'?files.get(key):files.put(value,key)
       tx.oncomplete=()=>{db.close();resolve(request.result)}
       tx.onabort=()=>{db.close();reject(tx.error||Error('原本保存失敗'))}
     }
   })
 }
 async function addProof(file){
   check(/^image\/(jpeg|png|heic|heif|webp)$/.test(file.type),'写真の形式を確認してください')
   const bytes=await file.arrayBuffer()
   const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),v=>v.toString(16).padStart(2,'0')).join('')
   await storedFile('put',hash,{bytes,type:file.type})
   return {key:hash,name:file.name}
 }
 async function showProof(key){
   const r=await storedFile('get',key)
   check(r,'この端末に原本がありません')
   const url=URL.createObjectURL(new Blob([r.bytes],{type:r.type}))
   const panel=document.createElement('dialog')
   panel.innerHTML='<button type="button">閉じる</button><img alt="証憑原本"><a download="receipt">原本を保存</a>'
   panel.querySelector('img').src=url;panel.querySelector('a').href=url
   panel.querySelector('button').onclick=()=>panel.close()
   panel.onclose=()=>{URL.revokeObjectURL(url);panel.remove()}
   root.append(panel);panel.showModal()
 }


 const form=(body,label)=>`<form class="flow">${body}${[16,35,52].includes(page)?'<label>予約票・レシート・証憑（任意）<input id="proofFile" type="file" accept="image/jpeg,image/png,image/heic,image/heif,image/webp"></label><small>原本はこの端末のブラウザに保存します。画像の内容は手動で確認してください。</small>':''}${[16,17,35,52,53].includes(page)?proofView(draft.proof):''}<footer><button type="button" id="back">‹ 戻る</button><button class="cta">${label} ›</button></footer></form>`
 const report=(label,value)=>`<div class="row"><span class="grow">${label}</span><b>${value}</b></div>`
 const profit=x=>`<span class="${x>0?'gain':x<0?'loss':''}">${money(x)}</span>`
 const pick=byId.get(product)
 const owned=P.filter(p=>invPeek(p)?.lots.length&&invTotals(invPeek(p)).remain>0)
 const sales=P.flatMap(p=>(invPeek(p)?.sales||[]).map(s=>({p,s})))
 const confirmNote=note('検証用コピーに保存します。元の在庫・会計は変更しません。')
 const selected=()=>draft.lines||[]
 const fees=['shipping','fee','grading','extra']
 const costs=()=>sum(fees,k=>num(draft[k]))
 const addLot=(db,p,line)=>{
   check(p&&!p.masterOnly,'商品照合保留')
   const inv=db.inv[p.id]??={lots:[],sales:[],plans:[],history:[]}
   const id=++db.lotSeq
   check(Number.isSafeInteger(id)&&!inv.lots.some(l=>l.id===id),'ロット番号要確認')
   const certs=(line.cert||'').trim().split(/\s+/).filter(Boolean)
   check(!Object.values(db.inv).some(v=>v.lots.some(l=>l.certs?.some(k=>certs.includes(k)))),'登録済みの鑑定番号です')
   const lot={proof:line.proof,certs,id,seq:id,date:line.date,qty:num(line.qty,1),unit:line.unit==null?null:num(line.unit),extra:num(line.extra),src:line.src,sold:0,soldCost:0,memo:line.memo||'',receipt:line.receipt||'',fees:line.fees}
   if(line.unitKnown===false)lot.unitKnown=false
   if(line.feesUnknown)lot.feesUnknown=true
   if(line.cond)lot.cond=line.cond
   if(line.company)lot.company=line.company
   if(line.grade)lot.grade=line.grade
   if(line.case)lot.caseStatus=line.case
   if(line.buyMode)lot.buyMode=line.buyMode
   num(lotCost(lot))
   inv.lots.push(lot);inv.history.unshift({t:todayISO(),text:'購入ロット #'+id+' を登録'})
 }
 async function save(update,next,opts={}){
   check(navigator.locks,'排他制御を利用できないため保存を保留しました')
   await navigator.locks.request(preview,()=>{
     check(localStorage.getItem(preview)===snapshot&&localStorage.getItem('cm-inv-v1')===source,'別画面で更新されました。再読み込みしてください')
     const db=structuredClone(ledger)
     check(db.v===1&&db.inv,'在庫形式を確認してください')
     db.operations??=[]
     const token=get('flow')
     check(token&&!db.operations.includes(token),'登録済み、または手順が無効です')
     update(db)
     db.operations.push(token)
     const out=JSON.stringify(db)
     localStorage.setItem(preview,out)
     if(opts.real)localStorage.setItem('cm-inv-v1',out)
     sessionStorage.removeItem(draftKey)
     location.replace(route(next,opts.params||{}))
   })
 }

// ===== BATCH STOCK IMPORT (📥 まとめて取り込み) =====
// #import=<base64url(UTF-8 JSON)>（URLフラグメントはサーバーへ送信されない）または手動JSON貼り付けから、
// 確認カードを経て購入ロットを一括登録する。データはこの端末のlocalStorage内だけで扱う。
let batchState=null, batchBusy=false, batchModalEl=null
const batchNorm=x=>String(x==null?'':x).normalize('NFKC').replace(/\s+/g,' ').trim()
const batchHash=s=>{let x=2166136261;s=batchNorm(s).toLowerCase();for(let i=0;i<s.length;i++){x^=s.charCodeAt(i);x=Math.imul(x,16777619)}return (x>>>0).toString(36)}
function batchReadDb(){
  let raw=null
  try{raw=localStorage.getItem(preview)||localStorage.getItem('cm-inv-v1')}catch{}
  let db=null
  try{db=raw?JSON.parse(raw):null}catch{db=null}
  if(!db||db.v!==1||!db.inv||typeof db.inv!=='object')db={v:1,inv:{},lotSeq:0,planSeq:0,saleSeq:0}
  db.v=1;db.inv=db.inv||{};db.lotSeq=Number(db.lotSeq)||0;db.planSeq=Number(db.planSeq)||0;db.saleSeq=Number(db.saleSeq)||0
  db.imports=Array.isArray(db.imports)?db.imports:[]
  return db
}
function batchUnb64(s){
  const t=String(s||'').replace(/-/g,'+').replace(/_/g,'/')
  const bin=atob(t+'==='.slice(0,(4-t.length%4)%4))
  const bytes=Uint8Array.from(bin,c=>c.charCodeAt(0))
  return new TextDecoder('utf-8').decode(bytes)
}
function batchParsePayload(raw){
  let s=String(raw==null?'':raw).trim()
  if(!s)throw Error('取り込みデータがありません')
  let obj=null
  if(/^\{/.test(s)||/^%7B/i.test(s)){
    try{obj=JSON.parse(decodeURIComponent(s))}catch{try{obj=JSON.parse(s)}catch{throw Error('JSONを読み取れませんでした')}}
  }else{
    let txt
    try{txt=batchUnb64(decodeURIComponent(s))}catch{throw Error('取り込みコードを読み取れませんでした')}
    try{obj=JSON.parse(txt)}catch{throw Error('取り込みデータ（JSON）を読み取れませんでした')}
  }
  return batchNormalize(obj)
}
function batchNormalize(obj){
  if(!obj||typeof obj!=='object')throw Error('取り込みデータの形式を確認してください')
  if(Array.isArray(obj))obj={r:obj}
  const rawRows=obj.r||obj.rows||obj.items||obj.lines||[]
  if(!Array.isArray(rawRows)||!rawRows.length)throw Error('取り込む商品がありません')
  const items=[]
  rawRows.forEach((row,i)=>{
    let p='',n='',s='',q=1,u=null,m=''
    if(Array.isArray(row)){[p,n,s,q,u,m]=row}
    else if(row&&typeof row==='object'){
      p=row.p??row.pid??row.id??row.productId??row.product??''
      n=row.n??row.name??row.title??''
      s=row.s??row.src??row.shop??row.store??''
      q=row.q??row.qty??row.quantity??1
      u=row.u??row.unit??row.price??row.unitCost??row.unit_price??null
      m=row.m??row.memo??row.note??''
    }
    p=String(p||'').trim();n=String(n||'').trim();s=String(s||'').trim();m=String(m||'').trim()
    if(p&&!n){const mp=byId.get(stCanonId(p));if(mp)n=mp.n}
    if(!n)throw Error((i+1)+'行目の商品名がありません')
    const qty=Number(q),unit=Number(u)
    if(!Number.isSafeInteger(qty)||qty<1)throw Error((i+1)+'行目「'+(n||p)+'」の数量を確認してください')
    if(u===''||u==null||!Number.isFinite(unit)||unit<0)throw Error((i+1)+'行目「'+(n||p)+'」の単価を確認してください')
    items.push({p,n,s,q:qty,u:Math.round(unit),m})
  })
  const id=String(obj.i??obj.id??obj.batchId??'').trim()||('b-'+batchHash(JSON.stringify(items)))
  const name=String(obj.b??obj.name??obj.title??'まとめて取り込み').trim()||'まとめて取り込み'
  let d=String(obj.d??obj.date??'').trim()
  if(!/^\d{4}-\d{2}-\d{2}$/.test(d))d=todayISO()
  return {id,name,date:d,items}
}
function batchTotals(b){return {n:b.items.length,qty:b.items.reduce((s,x)=>s+x.q,0),total:b.items.reduce((s,x)=>s+x.q*x.u,0)}}
function batchImportedRecord(id){try{return batchReadDb().imports.find(x=>x&&x.id===id)||null}catch{return null}}
function batchItemProduct(it){
  if(!it.p)return null
  let id=it.p
  try{id=stCanonId(id);if(window.CMResolveId)id=window.CMResolveId(id);id=stCanonId(id)}catch{}
  const p=byId.get(id)
  return p&&!p.masterOnly?p:null
}
async function batchApply(b){
  const write=async()=>{
    const db=batchReadDb()
    const already=db.imports.find(x=>x&&x.id===b.id)
    if(already)return {dup:true,rec:already}
    let n=0,qty=0,total=0,matched=0
    for(const it of b.items){
      const p=batchItemProduct(it)
      const pid=p?p.id:('custom:'+batchHash(it.n))
      let inv=db.inv[pid]
      if(!inv||typeof inv!=='object')inv=db.inv[pid]={lots:[],plans:[],sales:[],history:[]}
      inv.lots=Array.isArray(inv.lots)?inv.lots:[];inv.plans=Array.isArray(inv.plans)?inv.plans:[];inv.sales=Array.isArray(inv.sales)?inv.sales:[];inv.history=Array.isArray(inv.history)?inv.history:[]
      if(!p){inv.name=it.n;inv.custom=true}
      const id=++db.lotSeq
      const lot={certs:[],id,seq:id,date:b.date,qty:it.q,unit:it.u,unitKnown:true,extra:0,src:it.s,sold:0,soldCost:0,memo:it.m||'',receipt:'',fees:{},batch:b.id}
      inv.lots.push(lot)
      inv.history.unshift({t:todayISO(),text:'まとめて取込 #'+id+'「'+b.name+'」を登録'+(it.m?'（'+it.m+'）':'')})
      if(inv.history.length>120)inv.history.length=120
      n++;qty+=it.q;total+=it.q*it.u;matched+=p?1:0
    }
    db.imports.push({id:b.id,name:b.name,date:b.date,n,qty,total,matched,at:new Date().toISOString()})
    const out=JSON.stringify(db)
    localStorage.setItem(preview,out)
    localStorage.setItem('cm-inv-v1',out)
    return {ok:true,n,qty,total,matched}
  }
  if(navigator.locks&&'request'in navigator.locks)return await navigator.locks.request(preview,write)
  return await write()
}
function batchClearHash(){try{if(location.hash&&/import=/.test(location.hash))history.replaceState(null,'',location.pathname+location.search)}catch{}}
function batchCloseModal(){if(batchModalEl){batchModalEl.remove();batchModalEl=null}}
function syncBatchModal(){
  batchCloseModal()
  const st=batchState
  if(!st)return
  const el=document.createElement('div')
  if(st.error){
    el.className='cmBatchOverlay'
    el.innerHTML=`<div class="cmBatchCard cmBatchErr" role="dialog" aria-modal="true" aria-label="まとめて取り込み">`+
      `<div class="cmBatchHead"><span class="cmBatchIco">📥</span><div><h2>まとめて取り込み</h2><small>取り込めませんでした</small></div></div>`+
      `<p class="cmBatchMsg">${h(st.error)}</p>`+
      `<div class="cmBatchBtns"><button type="button" class="cmBatchCancel" data-batch="close">閉じる</button></div></div>`
    el.addEventListener('click',ev=>{if(ev.target===el||ev.target.closest('[data-batch]')){batchClearHash();batchState=null;syncBatchModal()}})
    root.append(el);batchModalEl=el;return
  }
  const b=st.batch
  const rec=batchImportedRecord(b.id)
  const dup=!!(st.dup||rec)
  const t=batchTotals(b)
  const rows=b.items.map((it,i)=>{
    const p=batchItemProduct(it)
    const masterNote=p&&batchNorm(p.n)!==batchNorm(it.n)?`<small class="cmBatchMaster">カード照合：${h(p.n)}</small>`:''
    return `<div class="cmBatchRow"><span class="cmBatchNo">${i+1}</span><div class="cmBatchMain"><b class="cmBatchName">${h(it.n)}</b>${masterNote}<small class="cmBatchSub">${h(it.s||'購入先未記入')}${it.m?'・'+h(it.m):''}</small></div><span class="cmBatchTag${p?' ok':''}">${p?'カード照合':'名称のみ'}</span><div class="cmBatchCalc"><b>${money(it.q*it.u)}</b><small>${it.q}点 × ${money(it.u)}</small></div></div>`
  }).join('')
  const dateTxt=String(b.date).replaceAll('-','/')
  const dupAt=rec&&rec.at?String(rec.at).slice(0,10).replaceAll('-','/')+' 登録':''
  el.className='cmBatchOverlay'
  el.innerHTML=`<div class="cmBatchCard" role="dialog" aria-modal="true" aria-labelledby="cmBatchTitle">`+
    `<div class="cmBatchHead"><span class="cmBatchIco">📥</span><div><h2 id="cmBatchTitle">${h(b.name)}</h2><small>${h(dateTxt)}・全${t.n}件（${t.qty}点）</small></div></div>`+
    `<div class="cmBatchMeta"><div><small>合計金額</small><b>${money(t.total)}</b></div><div><small>点数</small><b>${t.qty}点</b></div><div><small>登録先</small><b>在庫ロット</b></div></div>`+
    (dup?`<div class="cmBatchDup" role="status"><b>このバッチは取り込み済みです</b>${dupAt?`<span>${h(dupAt)}</span>`:'<span>二重登録は行いません</span>'}</div>`:'')+
    `<div class="cmBatchList" aria-label="取り込み内容">${rows}</div>`+
    `<p class="cmBatchNote">${dup?'二重登録を防ぐため、内容の追加は行いません。':'確認後に「まとめて追加」を押すまで在庫は変更しません。各商品は購入ロットとして保存されます。'}</p>`+
    `<div class="cmBatchBtns">`+(dup?`<button type="button" class="cmBatchCancel" data-batch="close">閉じる</button>`:`<button type="button" class="cmBatchCancel" data-batch="cancel">キャンセル</button><button type="button" class="cmBatchAdd" data-batch="add" ${batchBusy?'disabled':''}>まとめて追加（${t.n}件）</button>`)+`</div>`+
    `</div>`
  el.addEventListener('click',ev=>{
    if(ev.target===el){batchOnAction(dup?'close':'cancel',b);return}
    const btn=ev.target.closest('[data-batch]');if(!btn)return
    batchOnAction(btn.dataset.batch,b)
  })
  root.append(el);batchModalEl=el
}
async function batchOnAction(action,b){
  if(action==='close'||action==='cancel'){batchClearHash();batchState=null;syncBatchModal();return}
  if(action!=='add'||batchBusy)return
  batchBusy=true;syncBatchModal()
  try{
    const res=await batchApply(b)
    if(res.dup){batchBusy=false;batchClearHash();batchState={batch:b,dup:true};syncBatchModal();return}
    try{sessionStorage.setItem('cm-batch-toast',JSON.stringify({name:b.name,n:res.n,qty:res.qty,total:res.total}))}catch{}
    batchClearHash()
    location.reload()
  }catch(e){
    batchBusy=false
    batchState={error:(e&&e.message)||'在庫へ保存できませんでした'}
    syncBatchModal()
  }
}
function batchInitFromHash(){
  const mh=String(location.hash||'').match(/(?:^#|&)import=([^&]*)/)
  if(!mh)return
  let raw=mh[1]
  try{raw=decodeURIComponent(raw)}catch{}
  try{
    const b=batchParsePayload(raw)
    batchState={batch:b,dup:!!batchImportedRecord(b.id)}
  }catch(e){
    batchState={error:(e&&e.message)||'取り込みデータを読み取れませんでした'}
    batchClearHash()
  }
}
function batchToastOnLoad(){
  let t=null
  try{t=JSON.parse(sessionStorage.getItem('cm-batch-toast')||'null');sessionStorage.removeItem('cm-batch-toast')}catch{}
  if(!t)return
  const el=document.createElement('div')
  el.className='cmBatchToast';el.setAttribute('role','status')
  el.textContent='✅ '+t.name+' を'+t.n+'件（'+t.qty+'点・'+money(t.total)+'）在庫に追加しました'
  el.addEventListener('click',()=>el.remove())
  root.append(el)
  setTimeout(()=>{el.remove()},5200)
}
function invBatchPanel(){
  return `<details class="invBatch"><summary>📥 まとめて取り込み</summary>`+
    `<div class="invBatchBody"><p class="invBatchHint">JSONを貼り付けて確認すると、確認カードから在庫へまとめて追加できます。</p>`+
    `<textarea class="invBatchTa" rows="4" aria-label="まとめて取り込みJSON" placeholder='{"b":"まとめて取り込み","d":"2027-01-01","r":[["","商品名","購入先",1,1000]]}'></textarea>`+
    `<button type="button" class="invBatchGo" data-batchparse="1">内容を確認する</button></div></details>`
}
function invCustomEntries(){
  const out=[]
  if(get('stock')||get('type')||get('cond'))return out
  const q=String(query||'').normalize('NFKC').toLowerCase().trim()
  for(const [pid,inv] of Object.entries(ledger.inv||{})){
    if(!String(pid).startsWith('custom:')||!inv||!Array.isArray(inv.lots)||!inv.lots.length)continue
    const t=invTotals(inv)
    if(!(t.remain>0))continue
    const name=inv.name||(inv.lots[inv.lots.length-1]&&inv.lots[inv.lots.length-1].memo)||'名称のみ商品'
    if(q&&!String(name).normalize('NFKC').toLowerCase().includes(q))continue
    out.push({pid,name,t,k:invKnown(inv)})
  }
  return out
}
function invCustomSummary(customRows){
  const c={qty:0,cost:0,unknownQty:0}
  for(const r of customRows){c.qty+=r.t.remain;c.cost+=r.k.knownCost;c.unknownQty+=r.k.unknownQty}
  return c
}
function invCustomHead(count){
  return `<div class="invListHead invcHead"><div class="invListT"><h2>名称のみ在庫<small>（NAME ONLY ${count} ITEMS）</small></h2></div><div class="invListR"><span>全${count}件</span></div></div>`
}
function invCustomRowsHtml(customRows){
  return `<div class="invTable invcTable">`+
    `<div class="invThead"><span></span><span>商品名</span><span>所持数</span><span>評価額/枚</span><span>想定利益</span><span></span></div>`+
    customRows.map(({name,t,k})=>`<div class="invRow invRowCustom">`+
      `<span class="invImg"><span class="art">名称のみ</span></span>`+
      `<span class="invName"><b>${h(name)}</b><small>名称のみ・商品ID未登録${k.knownQty>0?' ／ 取得原価 '+money(k.knownCost):''}</small></span>`+
      `<span class="invQty">${t.remain}<small>点</small></span>`+
      `<span class="invEval">—</span>`+
      `<span class="invGain">—</span>`+
      `<i class="invGo invGoOff" aria-hidden="true"></i>`+
    `</div>`).join('')+`</div>`
}
 Object.assign(pages,{8:['在庫詳細','INVENTORY DETAIL'],9:['収録弾一括登録','BULK ENTRY'],10:['収録弾一括登録','BULK ENTRY'],11:['登録内容確認','BULK ENTRY'],15:['すぐ売却','SELL NOW'],16:['すぐ売却','SELL NOW'],17:['すぐ売却','SELL NOW'],18:['売却先比較','SELL COMPARISON'],19:['比較結果','SELL COMPARISON'],26:['売却履歴','SELL HISTORY'],27:['売却履歴 詳細','SELL HISTORY DETAIL'],28:['売却履歴 集計','SELL HISTORY SUMMARY'],48:['PRICE RADAR','PRICE RADAR TOP'],49:['価格変動詳細','PRICE RADAR DETAIL'],50:['売却管理','SELL MANAGEMENT'],51:['在庫個別登録','STOCK ENTRY'],52:['在庫個別登録','STOCK ENTRY'],53:['在庫個別登録','STOCK ENTRY']})
 ;['複数店舗売却','店舗振り分け','売却ルート確認','経費設定','利益確認','プラン比較'].forEach((name,i)=>pages[20+i]=[name,'MULTI STORE SELL'])
 ;['抽選・予約','抽選・予約詳細','自分の抽選・予約','手動登録','予約詳細','支払予定','カレンダー','購入・受取','抽選・予約設定'].forEach((name,i)=>pages[32+i]=[name,'LOTTERY & RESERVATION'])
// ===== BULK REGISTER (cm=9/10/11) : ideal design =====
let bkTopCache=new Map(), bkSetIdxCache=new Map()
addEventListener('cm-shared-prices',()=>{bkTopCache=new Map()})
const bkNorm=x=>String(x||'').normalize('NFKC').toLowerCase().replace(/\s+/g,'')
const bkTitle=()=>title||'pokemon'
const bkRar=r=>{const v=String(r||'').trim();return (!v||v==='未確認'||/[\/\s]/.test(v))?'':v}
const bkCode=p=>{const c=String(p.c||'');const sc=String(p.setCode||'');return sc&&c.toLowerCase().startsWith(sc.toLowerCase()+' ')?c.slice(sc.length+1):c||'No.未確認'}
const bkPageSize=12
function bkTop(p){
  if(!p)return {v:null,r:null}
  if(bkTopCache.has(p.id))return bkTopCache.get(p.id)
  const uniq=a=>a.filter((o,i)=>a.indexOf(o)===i)
  let res={v:null,r:null}
  if(!p.masterOnly&&(p.o||[]).length){
    const xb=R3Prices.offers(p,{area:'愛知',method:'bring'})
    const xm=R3Prices.offers(p,{method:'mail',area:''})
    const valid=uniq([...xb.valid,...xm.valid]).sort((a,b)=>b[2]-a[2]||time(b)-time(a))
    const refs=uniq([...xb.refs,...xm.refs]).sort((a,b)=>b[2]-a[2]||time(b)-time(a))
    res={v:valid[0]||null,r:valid[0]?null:(refs[0]||null)}
  }
  bkTopCache.set(p.id,res);return res
}
function bkSetList(t){
  if(bkSetIdxCache.has(t))return bkSetIdxCache.get(t)
  const m=new Map()
  for(const p of P){
    if(p.y!=='single'||p.t!==t)continue
    const s=setOf(p);if(!s)continue
    let o=m.get(s)
    if(!o){o={name:s,count:0,rel:''};m.set(s,o)}
    o.count++
    const rel=p.rel||released(p)||''
    if(rel>o.rel)o.rel=rel
  }
  const arr=[...m.values()].sort((a,b)=>String(b.rel).localeCompare(String(a.rel))||b.count-a.count||a.name.localeCompare(b.name,'ja'))
  bkSetIdxCache.set(t,arr);return arr
}
const bkSetCards=(t,set)=>P.filter(p=>p.y==='single'&&p.t===t&&setOf(p)===set)
function bkSetArt(setName,cards){
  const cat=window.pokemonBoxCatalog||{}
  const n=bkNorm(setName)
  const codes=new Set(cards.map(p=>bkNorm(p.setCode)).filter(Boolean))
  for(const [k,v] of Object.entries(cat)){
    if(!v||!v.boxImage)continue
    const kk=bkNorm(k)
    if(kk===n||codes.has(bkNorm(v.set))||(n.length>2&&(n.includes(kk)||kk.includes(n))))return v.boxImage
  }
  const box=P.find(p=>p.y==='box'&&p.priorityImage&&bkNorm(p.n).includes(n))
  if(box)return box.priorityImage
  return cards.find(p=>p.priorityImage)?.priorityImage||''
}
const bkQtyOf=id=>{const v=Math.round(Number(draft['q'+id]));return Number.isSafeInteger(v)&&v>0?v:1}
const bkChosenIds=()=>(draft.chosenIds||[]).filter((id,i,a)=>byId.has(id)&&a.indexOf(id)===i)
function bkSyncStep2(){
  if(page!==10)return
  const lines=[...app.querySelectorAll('.bkLine')]
  let n=0,q=0;const items=[]
  for(const ln of lines){
    const nm=ln.querySelector('.bkLineMain>b')?.textContent||''
    const v=Math.round(Number(ln.querySelector('input[name^="q"]')?.value))
    const qty=Number.isSafeInteger(v)&&v>0?v:1
    n++;q+=qty;items.push('<li><span>'+h(nm)+'</span><b>'+qty+'枚</b></li>')
  }
  for(const el of app.querySelectorAll('[data-bks2count]'))el.innerHTML=n+'件 <span>合計 '+q+'枚</span>'
  const ul=app.querySelector('.bkPick ul');if(ul)ul.innerHTML=items.join('')
}
function bkSelInfo(){const ids=bkChosenIds();return {ids,n:ids.length,q:ids.reduce((s,id)=>s+bkQtyOf(id),0)}}
function bkSyncSel(){
  if(page!==9)return
  const {n,q}=bkSelInfo()
  for(const el of app.querySelectorAll('[data-bkselcount]'))el.textContent='選択中：'+n+'件（合計'+q+'枚）'
  for(const el of app.querySelectorAll('.bkCard')){const cb=el.querySelector('input[name="chosen"]');if(cb)el.classList.toggle('on',cb.checked)}
  const cta=app.querySelector('.bkCta');if(cta)cta.disabled=n===0
}
function bkHeader(){
  return `<header class="light singleHead invHead bkHead">`+
    `<div class="shRow"><button id="back" class="shBack" aria-label="戻る">‹</button>`+
      `<div class="shTtl invTtl bkTtl"><h1>在庫追加<small class="bkKakko">（収録弾から一括登録）</small></h1><span class="bkEn">BULK REGISTER</span></div>`+
      `<a class="shHome" href="${h(route(1))}" aria-label="HOME">${prHomeSvg}</a></div>`+
    `<div class="shSub invSub bkSub"><small>収録弾のカード一覧から、複数カードを選択して<br>まとめて在庫に登録できます</small></div>`+
  `</header>`
}
function bulkSteps(){
  const defs=[['STEP1','収録弾・カード選択'],['STEP2','購入情報入力'],['STEP3','登録内容確認']]
  const cur=page-8
  return `<ol class="bkSteps">`+defs.map(([st,label],i)=>{
    const n=i+1
    const state=n<cur?'done':n===cur?'cur':'todo'
    const sub=n<cur?'済':n>cur?'未完了':(cur===2?'入力中':'')
    return `<li class="bkStep ${state}">`+
      `<i class="bkStepNo">${n<cur||(n===cur&&n===1)?'✓':n}</i>`+
      `<span class="bkStepT"><b>${st}</b>${h(label)}${sub?`<small>${sub}</small>`:''}</span>`+
    `</li>`
  }).join('')+`</ol>`
}
const bkModeTabs=()=>`<div class="bkMode">`+
  `<a href="${h(route(51))}">✓ 個別登録</a>`+
  `<a class="on" href="${h(route(9,{},true))}">✓ 収録弾から一括登録</a>`+
`</div>`
function bkPager(total,cur){
  const pages=Math.ceil(total/bkPageSize)
  if(pages<=1)return ''
  const href=n=>route(9,{pg:n===1?null:String(n)},true)
  const nums=[]
  for(let n=1;n<=pages;n++){
    if(n===1||n===pages||Math.abs(n-cur)<=1)nums.push(n)
    else if(nums[nums.length-1]!=='…')nums.push('…')
  }
  return `<div class="bkPager">`+
    (cur>1?`<a href="${h(href(cur-1))}" aria-label="前のページ">‹</a>`:'<span class="off">‹</span>')+
    nums.map(n=>n==='…'?'<span class="dots">…</span>':`<a href="${h(href(n))}" class="${n===cur?'on':''}"${n===cur?' aria-current="page"':''}>${n}</a>`).join('')+
    (cur<pages?`<a href="${h(href(cur+1))}" aria-label="次のページ">›</a>`:'<span class="off">›</span>')+
  `</div>`
}
function bulkStep1(){
  const t=bkTitle(), sets=bkSetList(t)
  const tabs=bkModeTabs()
  if(!sets.length)return tabs+note('このタイトルの収録弾データは未登録です。')
  const curSet=(get('set')&&sets.find(s=>s.name===get('set')))||sets[0]
  const setName=curSet.name
  const all=bkSetCards(t,setName)
  const rarCount=new Map();for(const p of all){const r=bkRar(p.r);if(r)rarCount.set(r,(rarCount.get(r)||0)+1)}
  const rareOrder=['SAR','SR','AR','UR','RR','R','U','C','MUR','MA','ACE']
  const rarKeys=[...rarCount.keys()].sort((a,b)=>{const ia=rareOrder.indexOf(a),ib=rareOrder.indexOf(b);return (ia<0?99:ia)-(ib<0?99:ib)||rarCount.get(b)-rarCount.get(a)||a.localeCompare(b)})
  const catOf=p=>String(p.category||'').trim()
  const catCount=new Map();for(const p of all){const c=catOf(p);catCount.set(c,(catCount.get(c)||0)+1)}
  const catOrder=['ポケモン','トレーナーズ','グッズ','サポート','スタジアム','エネルギー']
  const catKeys=[...catCount.keys()].sort((a,b)=>{const ia=catOrder.indexOf(a),ib=catOrder.indexOf(b);return (ia<0?90:ia)-(ib<0?90:ib)||catCount.get(b)-catCount.get(a)})
  const rare=get('rare'),cat=get('cat')
  let cards=all.slice()
  if(rare)cards=cards.filter(p=>p.r===rare)
  if(cat)cards=cards.filter(p=>(cat==='__none__'?catOf(p)==='':catOf(p)===cat))
  if(query){
    const words=query.normalize('NFKC').toLowerCase().trim().split(/\s+/).filter(Boolean)
    cards=cards.filter(p=>exCaseOk([p.n,p.c,p.s,p.r].join(' '),query)&&words.every(w=>searchHit(p,w)||String(p.c||'').toLowerCase().includes(w)||String(p.n||'').toLowerCase().includes(w)))
  }
  const numOf=p=>{const m=String(p.c||'').replace(/^[A-Za-z0-9]+ /,'').match(/^(\d+)/);return m?Number(m[1]):99999}
  const sort=get('sort')||''
  if(sort==='name')cards.sort((a,b)=>a.n.localeCompare(b.n,'ja')||numOf(a)-numOf(b))
  else if(sort==='price')cards.sort((a,b)=>{const bv=bkTop(b),av=bkTop(a);return (bv.v?bv.v[2]:bv.r?bv.r[2]:-1)-(av.v?av.v[2]:av.r?av.r[2]:-1)||numOf(a)-numOf(b)})
  else if(sort==='numd')cards.sort((a,b)=>numOf(b)-numOf(a)||String(a.c).localeCompare(String(b.c)))
  else cards.sort((a,b)=>numOf(a)-numOf(b)||String(a.c).localeCompare(String(b.c))||a.n.localeCompare(b.n,'ja'))
  const total=cards.length
  const pages=Math.max(1,Math.ceil(total/bkPageSize))
  const cur=Math.min(pages,Math.max(1,Number(get('pg'))||1))
  const rows=cards.slice((cur-1)*bkPageSize,cur*bkPageSize)
  const chosen=new Set(bkChosenIds())
  const sel=bkSelInfo()
  const art=bkSetArt(setName,all)
  const rarSummary=rarKeys.slice(0,4).map(r=>h(r)+' '+rarCount.get(r)).join(' / ')
  const titleSel=`<select data-key="t" aria-label="タイトル">`+titles.map(k=>`<option value="${h(k)}" ${k===t?'selected':''}>${h(TITLES[k])}</option>`).join('')+`</select>`
  const setSel=`<select data-key="set" aria-label="収録弾">`+sets.map(s=>`<option value="${h(s.name)}" ${s.name===setName?'selected':''}>${h(s.name)}（全${s.count}種）</option>`).join('')+`</select>`
  const rareChips=chips('rare',{'':'すべて',...Object.fromEntries(rarKeys.map(r=>[r,r]))})
  const catSel=`<label class="bkMini"><small>タイプ</small><select data-key="cat" aria-label="タイプ">`+[['','すべて'],...catKeys.map(c=>[c===''?'__none__':c,c===''?'未確認':c])].map(([v,l])=>`<option value="${h(v)}" ${(cat||'')===v?'selected':''}>${h(l)}</option>`).join('')+`</select></label>`
  const sortSel=`<label class="bkMini"><small>並び替え</small><select data-key="sort" aria-label="並び替え">`+[['','カード番号▲'],['numd','カード番号▼'],['price','最高買取順'],['name','カード名順']].map(([v,l])=>`<option value="${v}" ${sort===v?'selected':''}>${h(l)}</option>`).join('')+`</select></label>`
  const grid=rows.map(p=>{
    const on=chosen.has(p.id)
    const pos=positions.get(p),img=p.priorityImage||(IMG[pos]&&'assets/img/'+IMG[pos])
    const iv=invPeek(p),own=iv?invTotals(iv).remain:0
    const top=bkTop(p)
    const price=top.v?'最高買取 '+money(top.v[2]):top.r?'参考 '+money(top.r[2]):'最高買取 —'
    return `<label class="bkCard${on?' on':''}">`+
      `<input type="checkbox" name="chosen" value="${h(p.id)}" ${on?'checked':''} aria-label="${h(p.n)} を選択">`+
      `<span class="bkImg">${img?`<img loading="lazy" src="${h(img)}" alt="">`:`<span class="art">画像なし</span>`}</span>`+
      `<span class="bkNo">${h(bkCode(p))}</span>`+
      `<b class="bkName">${h(p.n)}</b>`+
      (bkRar(p.r)?`<em class="bkRar">${h(bkRar(p.r))}</em>`:'')+
      `<small class="bkPrice">${price}</small>`+
      `<small class="bkOwn">所持 ${own}枚</small>`+
    `</label>`
  }).join('')||`<p class="bkEmpty">該当するカードがありません</p>`
  return tabs+
    `<div class="bkSels">`+
      `<label class="bkSel"><small>タイトル</small>${titleSel}</label>`+
      `<label class="bkSel"><small>収録弾（パック・シリーズ）</small>${setSel}</label>`+
    `</div>`+
    `<section class="black bkHero" data-bg="BULK REGISTER">`+
      `<div class="bkHeroImg">${art?`<img src="${h(art)}" alt="">`:'<span class="art">パック</span>'}</div>`+
      `<div class="bkHeroInfo"><h2 class="bkHeroName">${h(setName)}</h2>`+
        `<div class="bkHeroMeta"><span><small>発売日</small><b>${h(curSet.rel?curSet.rel.replaceAll('-','/'):'未確認')}</b></span>`+
        `<span><small>登録カード</small><b>全${all.length}種</b></span></div>`+
        (rarSummary?`<small class="bkHeroRar">${rarSummary} など</small>`:'')+
      `</div></section>`+
    rareChips+
    `<div class="bkFilterRow">${catSel}${sortSel}<form class="sSearch bkSearch" role="search"><span class="sIco" aria-hidden="true"><svg viewBox="0 0 24 24" width="18" height="18"><circle cx="10.5" cy="10.5" r="6.5" fill="none" stroke="currentColor" stroke-width="2"/><path d="m15.5 15.5 5 5" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg></span><input type="search" aria-label="検索" placeholder="カード名・番号で検索" value="${h(query)}"></form></div>`+
    `<div class="bkListHead"><b>全${total}件</b><span data-bkselcount>選択中：${sel.n}件（合計${sel.q}枚）</span><button type="button" class="bkClear" data-bkclear>選択クリア</button></div>`+
    `<small class="bkListNote">商品・価格データが登録済みのカードを表示しています。未登録のカードは「個別登録」から商品を選んで登録できます。</small>`+
    `<form class="flow bkForm">`+
      `<div class="bkGrid">${grid}</div>`+
      bkPager(total,cur)+
      `<div class="bkDock"><div class="bkBar"><span class="bkBarIco" aria-hidden="true">✓</span><span data-bkselcount>選択中：${sel.n}件（合計${sel.q}枚）</span><button type="button" class="bkClear on" data-bkclear>選択クリア</button></div>`+
      `<button type="submit" class="bkCta" ${sel.n===0?'disabled':''}>次へ：購入情報入力 <span aria-hidden="true">→</span></button></div>`+
    `</form>`
}
let bkSrcCache=null
function bkSrcDatalist(){
  if(!bkSrcCache){
    const base=['自宅在庫','メルカリ','ヤフオク','フリマ','ポケモンセンター','ホビーステーション','楽天','Amazon']
    bkSrcCache=[...new Set([...base,...SHOPS.map(s=>s[0])])]
  }
  return `<datalist id="bkSrcList">`+bkSrcCache.map(s=>`<option value="${h(s)}"></option>`).join('')+`</datalist>`
}
const bkStateOpts=cur=>{const list=['未確認','美品','微傷','傷あり'];const all=list.includes(cur)?list:[cur,...list];return all.map(s=>`<option ${cur===s?'selected':''}>${h(s)}</option>`).join('')}
function bulkStep2(){
  const sel=bkSelInfo(),ids=sel.ids
  if(!sel.n)return note('商品が選択されていません。')+menu(route(9,{flow:get('flow')}),'収録弾・カード選択へ戻る')
  const drafts=ids.map(id=>byId.get(id))
  const val=(k,id,def='')=>{const v=draft[k+id];return v===undefined||v===null?def:v}
  const thumbs=drafts.slice(0,4).map(p=>{const pos=positions.get(p),img=p.priorityImage||(IMG[pos]&&'assets/img/'+IMG[pos]);return img?`<img loading="lazy" src="${h(img)}" alt="">`:''}).join('')
  const picked=ids.map(id=>{const p=byId.get(id);return `<li><span>${h(p.n)}</span><b>${bkQtyOf(id)}枚</b></li>`}).join('')
  const bstate=draft.bstate??'美品'
  const lines=drafts.map(p=>{
    const id=p.id
    const qty=val('q',id,'1'),date=val('d',id,todayISO()),src=val('s',id,''),unit=val('u',id,''),st=val('st',id,'未確認'),ex=val('ex',id,'')
    const pos=positions.get(p),img=p.priorityImage||(IMG[pos]&&'assets/img/'+IMG[pos])
    return `<article class="bkLine">`+
      `<div class="bkLineTop">`+
        `<span class="bkLineImg">${img?`<img loading="lazy" src="${h(img)}" alt="">`:'<span class="art">画像なし</span>'}</span>`+
        `<div class="bkLineMain">`+
          `<b>${h(p.n)}</b>`+
          `<div class="bkLineSub"><small>${h(bkCode(p))}</small>${bkRar(p.r)?`<em class="bkRar">${h(bkRar(p.r))}</em>`:''}</div>`+
          `<div class="bkQtyRow"><small>枚数</small>`+
            `<button type="button" data-bkstep="-1" data-bkid="${h(id)}" aria-label="枚数を減らす">−</button>`+
            `<input name="q${h(id)}" type="number" inputmode="numeric" min="1" step="1" value="${h(qty)}" aria-label="${h(p.n)} の枚数">`+
            `<button type="button" data-bkstep="1" data-bkid="${h(id)}" aria-label="枚数を増やす">＋</button>`+
          `</div>`+
        `</div>`+
      `</div>`+
      `<div class="bkFields">`+
        `<label>購入日<input name="d${h(id)}" type="date" value="${h(date)}"></label>`+
        `<label>購入先<input name="s${h(id)}" type="text" list="bkSrcList" placeholder="選択" value="${h(src)}"></label>`+
        `<label>取得単価<span class="bkYen"><i>¥</i><input name="u${h(id)}" type="number" inputmode="numeric" min="0" step="1" placeholder="未入力" value="${h(unit)}"></span></label>`+
        `<label>状態<select name="st${h(id)}">${bkStateOpts(st)}</select></label>`+
      `</div>`+
      `<label class="bkExRow">経費（任意）<span class="bkYen"><i>¥</i><input name="ex${h(id)}" type="number" inputmode="numeric" min="0" step="1" placeholder="0" value="${h(ex)}"></span></label>`+
    `</article>`
  }).join('')
  return `<form class="flow bkForm">`+
    `<div class="bkChosen"><div class="bkChosenRow">`+
      `<span class="bkChosenIco" aria-hidden="true">▤</span>`+
      `<div class="bkChosenL"><small>選択中のカード</small><b data-bks2count>${sel.n}件 <span>合計 ${sel.q}枚</span></b></div>`+
      `<div class="bkThumbs">${thumbs}</div>`+
    `</div><details class="bkPick"><summary>内訳を見る ›</summary><ul>${picked}</ul></details></div>`+
    `<section class="bkBulk">`+
      `<h3 class="bkSect"><span class="bkSectIco" aria-hidden="true">⛁</span>一括入力<small>（選択中の${sel.n}件に同じ内容を設定）</small></h3>`+
      `<div class="bkBulkGrid">`+
        `<label>購入日<input name="bdate" type="date" value="${h(draft.bdate||'')}"></label>`+
        `<label>購入先<input name="bsrc" type="text" list="bkSrcList" placeholder="選択してください" value="${h(draft.bsrc||'')}"></label>`+
        `<label>購入単価<span class="bkYen"><i>¥</i><input name="bunit" type="number" inputmode="numeric" min="0" step="1" placeholder="例: 12000（任意）" value="${h(draft.bunit??'')}"></span></label>`+
        `<label>状態<select name="bstate">${['美品','微傷','傷あり','未確認'].map(s=>`<option ${bstate===s?'selected':''}>${s}</option>`).join('')}</select></label>`+
      `</div>`+
      `<button type="button" id="bulkApply" class="bkApply">✓ 一括反映</button>`+
    `</section>`+
    `<div class="bkNote"><b>補足</b><ul><li>購入先はシングルの仕入れ先です</li><li>購入単価が未入力のカードは「原価不明」として登録します</li><li>状態・購入日・購入先は後から個別に編集できます</li></ul></div>`+
    `<div class="bkEditHead"><h3>個別編集<small>（${sel.n}件）</small></h3><button type="button" class="bkClear" data-bkclearfields>🗑 全てクリア</button></div>`+
    lines+
    bkSrcDatalist()+
    `<footer class="bkFoot"><button type="button" id="back" class="bkBack">‹ 戻る</button><button type="submit" class="cta bkNext">次へ：登録内容確認 ›</button></footer>`+
  `</form>`
}
function bulkStep3(){
  const lines=draft.lines||[]
  if(!lines.length)return note('登録内容がありません。')+menu(route(9,{flow:get('flow')}),'収録弾・カード選択へ戻る')
  const items=lines.map(l=>({l,p:byId.get(l.id),top:bkTop(byId.get(l.id))})).filter(x=>x.p)
  if(!items.length)return note('商品照合保留のため登録できません。')+menu(route(9,{flow:get('flow')}),'収録弾・カード選択へ戻る')
  const totalQty=sum(lines,l=>l.qty)
  const known=items.filter(x=>x.l.unitKnown!==false)
  const unknownQty=sum(items.filter(x=>x.l.unitKnown===false),x=>x.l.qty)
  const costKnown=sum(known,x=>x.l.qty*x.l.unit+(x.l.extra||0))
  const extraTotal=sum(lines,l=>l.extra||0)
  const priced=items.filter(x=>x.top.v)
  const takeTotal=sum(priced,x=>x.l.qty*x.top.v[2])
  const pricedKnown=priced.filter(x=>x.l.unitKnown!==false)
  const profitKnown=pricedKnown.length?sum(pricedKnown,x=>x.l.qty*x.top.v[2]-(x.l.qty*x.l.unit+(x.l.extra||0))):null
  const sets=[...new Set(items.map(x=>setOf(x.p)).filter(Boolean))]
  const setLabel=sets.length===1?sets[0]:sets.length>1?sets.length+'収録弾':'収録弾未確認'
  const art=sets.length===1?bkSetArt(sets[0],items.map(x=>x.p)):(items.find(x=>x.p.priorityImage)?.p.priorityImage||'')
  const noPrice=items.length-priced.length
  const rows=items.map(({l,p})=>{
    const pos=positions.get(p),img=p.priorityImage||(IMG[pos]&&'assets/img/'+IMG[pos])
    const unknown=l.unitKnown===false
    return `<article class="bkCfm">`+
      `<span class="bkCfmChk" aria-hidden="true">✓</span>`+
      `<span class="bkCfmImg">${img?`<img loading="lazy" src="${h(img)}" alt="">`:'<span class="art">画像なし</span>'}</span>`+
      `<div class="bkCfmMain">`+
        `<div class="bkCfmTop"><b>${h(p.n)}</b><small>${h(bkCode(p))}</small>${bkRar(p.r)?`<em class="bkRar">${h(bkRar(p.r))}</em>`:''}</div>`+
        `<div class="bkCfmMeta">`+
          `<span><small>枚数</small><b>${l.qty}</b></span>`+
          `<span><small>購入日</small><b>${h(String(l.date||'').replaceAll('-','/')||'—')}</b></span>`+
          `<span><small>購入先</small><b>${h(l.src||'未入力')}</b></span>`+
          `<span><small>状態</small><b>${h(l.memo||'未確認')}</b></span>`+
        `</div>`+
        (l.extra>0?`<small class="bkCfmEx">経費 ${money(l.extra)}</small>`:'')+
      `</div>`+
      `<div class="bkCfmR">${unknown?'<em class="bkUnknown">原価不明</em>':`<small>小計</small><b>${money(l.qty*l.unit+(l.extra||0))}</b>`}</div>`+
    `</article>`
  }).join('')
  return `<form class="flow bkForm">`+
    `<section class="black bkHero bkHeroCfm" data-bg="BULK REGISTER">`+
      `<div class="bkHeroImg">${art?`<img src="${h(art)}" alt="">`:'<span class="art">パック</span>'}</div>`+
      `<div class="bkHeroInfo">`+
        `<small class="bkHeroKicker">登録内容確認</small>`+
        `<span class="bkHeroEn">CONFIRM</span>`+
        `<h2 class="bkHeroName sm">${h(setLabel)}</h2>`+
        `<div class="bkHeroStats"><div><small>選択カード数</small><b>${items.length}<span>件</span></b></div><div><small>登録枚数合計</small><b>${totalQty}<span>枚</span></b></div></div>`+
      `</div>`+
    `</section>`+
    `<div class="bkSumHead"><h2>登録予定の内訳</h2><span>SUMMARY</span></div>`+
    `<div class="bkStats">`+
      `<div class="bkStat"><i class="bkStatIco" aria-hidden="true">⛁</i><small>取得原価合計<em>（入力済みのみ）</em></small><b>${money(costKnown)}</b></div>`+
      `<div class="bkStat"><i class="bkStatIco" aria-hidden="true">ⓘ</i><small>原価不明</small><b>${unknownQty}<span>枚</span></b></div>`+
      `<div class="bkStat"><i class="bkStatIco" aria-hidden="true">▥</i><small>想定買取額<em>（最高買取基準）</em></small><b>${priced.length?money(takeTotal):'—'}</b></div>`+
      `<div class="bkStat"><i class="bkStatIco" aria-hidden="true">↗</i><small>想定利益<em>（入力済みのみ）</em></small><b class="${profitKnown==null?'':profitKnown>0?'gain':profitKnown<0?'loss':''}">${profitKnown==null?'—':invSigned(profitKnown)}</b></div>`+
    `</div>`+
    `<div class="bkSumFoot"><span>経費合計 <b>${money(extraTotal)}</b></span><span>買取価格未取得 <b>${noPrice}件</b></span></div>`+
    `<div class="bkCfmHead"><b>確認リスト <span>${items.length}件</span></b><small>内容をご確認の上、一括で登録します</small></div>`+
    rows+
    `<div class="bkNote"><b>補足</b><ul><li>原価不明は利益確定に含めない</li><li>状態・購入日・購入先は後から個別編集可能</li><li>想定買取額は最高確定買取（取得した最新買取表・愛知店頭／全国郵送）基準</li></ul></div>`+
    `<label class="bkProof">レシート・証憑（任意）<input id="proofFile" type="file" accept="image/jpeg,image/png,image/heic,image/heif,image/webp"></label>`+
    `<small class="bkProofNote">原本はこの端末のブラウザに保存します。画像の内容は手動で確認してください。</small>`+
    proofView(draft.proof)+
    `<footer class="bkFoot bkFoot3"><button type="button" id="back" class="bkBack">‹ 戻る</button><button type="button" class="bkGhost" data-bkclearall>選択内容をクリア</button><button type="submit" class="cta bkSubmit">＋ 一括で在庫に登録</button></footer>`+
  `</form>`
}
 // ===== CARD DATABASE (cm=12 TOP / cm=13 SET CARDS / cm=14 CARD DETAIL) : ideal design =====
 const cdTitleEn={pokemon:'POKÉMON CARD GAME',one_piece:'ONE PIECE CARD GAME',yu_gi_oh:'YU-GI-OH! CARD GAME',union_arena:'UNION ARENA',dragon_ball:'DRAGON BALL CARD GAME'}
 const cdTitleFull={pokemon:'ポケモンカードゲーム',one_piece:'ONE PIECEカードゲーム',yu_gi_oh:'遊戯王Official Card Game',union_arena:'UNION ARENA',dragon_ball:'ドラゴンボール カードゲーム'}
 const cdIco={
   book:'<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M4 6c2.6-1.4 5.3-1.4 8 0 2.7-1.4 5.4-1.4 8 0v12.5c-2.6-1.4-5.3-1.4-8 0-2.7-1.4-5.4-1.4-8 0z" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/><path d="M12 6v12.5M7 9.2v4M17 9.2v4" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>',
   search:'<svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5" fill="none" stroke="currentColor" stroke-width="2"/><path d="m15.5 15.5 5 5" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
   layers:'<svg viewBox="0 0 24 24" width="19" height="19" aria-hidden="true"><path d="M12 4l8.5 4.5L12 13 3.5 8.5z" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/><path d="M3.5 12.5 12 17l8.5-4.5M3.5 16.5 12 21l8.5-4.5" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/></svg>',
   grid:'<svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true"><rect x="4" y="4" width="7" height="7" rx="1.2" fill="currentColor"/><rect x="13" y="4" width="7" height="7" rx="1.2" fill="currentColor"/><rect x="4" y="13" width="7" height="7" rx="1.2" fill="currentColor"/><rect x="13" y="13" width="7" height="7" rx="1.2" fill="currentColor"/></svg>',
   list:'<svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
   cal:'<svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true"><rect x="4" y="5.5" width="16" height="14" rx="2.5" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M4 10h16M8.5 3.5v4M15.5 3.5v4" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>',
   cards:'<svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true"><rect x="4" y="6" width="12" height="14" rx="2" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M8 3.5h10a2 2 0 0 1 2 2V17" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>',
   tag:'<svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true"><path d="M4 4h7l9 9-7 7-9-9z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><circle cx="8.5" cy="8.5" r="1.3" fill="currentColor"/></svg>',
   box:'<svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true"><path d="M3.5 7.5 12 3l8.5 4.5v9L12 21l-8.5-4.5z" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/><path d="M3.5 7.5 12 12l8.5-4.5M12 12v9M7.8 5.3l8.5 4.5" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/></svg>',
   trend:'<svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true"><path d="M3 17l6-6 4 4 8-9" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/><path d="M14 6h7v7" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>',
   tap:'<svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true"><path d="M9 11V5.5a1.5 1.5 0 0 1 3 0V11m0-2.5a1.5 1.5 0 0 1 3 0V11m0-1.5a1.4 1.4 0 0 1 2.8 0V15c0 3.3-2.4 5.5-5.5 5.5-2.6 0-4-1.2-5.4-3.4l-2-3.4c-.5-1 .3-2 1.3-1.8.5.1.9.4 1.2.9L9 14" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>',
   info:'<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><circle cx="12" cy="12" r="8.5" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M12 11v6" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><circle cx="12" cy="7.7" r="1" fill="currentColor"/></svg>',
   bell:'<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M6 16.5V11a6 6 0 1 1 12 0v5.5l1.5 2h-15zM10 19.5a2 2 0 0 0 4 0" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round"/></svg>',
   heart:'<svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true"><path d="M12 20s-7.5-4.6-7.5-10A4.3 4.3 0 0 1 12 7.6 4.3 4.3 0 0 1 19.5 10c0 5.4-7.5 10-7.5 10z" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/></svg>',
   heartOn:'<svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true"><path d="M12 20s-7.5-4.6-7.5-10A4.3 4.3 0 0 1 12 7.6 4.3 4.3 0 0 1 19.5 10c0 5.4-7.5 10-7.5 10z" fill="currentColor" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/></svg>'
 }
 const cdRar=r=>{const v=String(r||'').trim();return (!v||v==='未確認'||/[\/\s]/.test(v))?'':v}
 const cdRank=['SAR','SR','AR','UR','RR','R','U','C','MUR','MA','CSR','SSR','HR','ACE','SP','RRR','UC','L','SEC','S','CHR','TR','SE','PSE','QCSE','N','PR','GMR','CR']
 const cdRarOrder=r=>{const i=cdRank.indexOf(String(r||'').toUpperCase());return i<0?60:i}
 const cdRarCls=r=>{const v=String(r||'').toUpperCase();if(/^(SAR|MUR|MA|CSR|SSR|HR|UR|ACE)$/.test(v))return 'hi';if(v==='SR')return 'sr';if(v==='AR')return 'ar';if(/^(RR|RRR)$/.test(v))return 'rr';return ''}
 const cdRarHtml=r=>r?`<em class="cdRar ${cdRarCls(r)}">${h(r)}</em>`:''
 const cdNameHtml=name=>{const s=String(name||'');const m=s.match(/^(.*?)(ex)$/i);return m?h(m[1])+'<em class="cdEx">'+h(m[2])+'</em>':h(s)}
 const cdCodeOf=p=>{let c=String(p&&p.c||'').trim();const sc=String(p&&p.setCode||'').trim();if(sc&&c.toLowerCase().startsWith(sc.toLowerCase()+' '))c=c.slice(sc.length+1);else{const m=c.match(/^([A-Za-z][A-Za-z0-9]{0,5})\s+(\d.*)$/);if(m)c=m[2]}return c.trim()||'No.未確認'}
 const cdNumKey=p=>cdCodeOf(p).replace(/\s+/g,'').toUpperCase()
 const cdNumVal=c=>{const m=String(c||'').match(/(\d+)/);return m?Number(m[1]):999999}
 let cdCodeCache=new Map()
 function cdCodeMap(t){
   if(cdCodeCache.has(t))return cdCodeCache.get(t)
   const m=new Map()
   for(const p of master){
     if(p.y!=='single'||p.t!==t)continue
     let s=String(p.s||'').trim();const sc=String(p.setCode||'').trim()
     if(!sc||!s)continue
     if(s.toLowerCase().startsWith(sc.toLowerCase()+' ')&&s.length>sc.length+1)s=s.slice(sc.length+1).trim()
     if(!s||s===sc)continue
     let c=m.get(sc);if(!c){c=new Map();m.set(sc,c)}
     c.set(s,(c.get(s)||0)+1)
   }
   const out=new Map()
   for(const [sc,c] of m)out.set(sc,[...c.entries()].sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0],'ja'))[0][0])
   cdCodeCache.set(t,out);return out
 }
 const cdSetKey=p=>{
   let s=String(p&&p.s||'').trim();const sc=String(p&&p.setCode||'').trim()
   if(s&&sc&&s.toLowerCase().startsWith(sc.toLowerCase()+' ')&&s.length>sc.length+1)s=s.slice(sc.length+1).trim()
   if(sc&&(!s||s===sc))s=cdCodeMap(p.t).get(sc)||s||sc
   else if(s&&!sc){
     const map=cdCodeMap(p.t)
     if(map.get(s))s=map.get(s)
     else{const i=s.indexOf(' ');if(i>0){const rest=s.slice(i+1).trim();if(rest&&map.get(s.slice(0,i)))s=rest}}
   }
   return s||'__none__'
 }
 const cdSetLabel=k=>k==='__none__'?'収録弾未登録':k
 const cdOwn=p=>{try{const iv=invPeek(p);return iv?Math.max(0,invTotals(iv).remain||0):0}catch{return 0}}
 let cdTitleCache=new Map(), cdSameCache=new Map()
 addEventListener('cm-shared-prices',()=>{cdSameCache=new Map()})
 function cdTitleCards(t){
   if(cdTitleCache.has(t))return cdTitleCache.get(t)
   const g=new Map()
   for(const p of master){
     if(p.y!=='single'||p.t!==t)continue
     const sk=cdSetKey(p),k=sk+'\u0001'+cdNumKey(p)
     let a=g.get(k);if(!a){a=[];g.set(k,a)}
     a.push(p)
   }
   const out=[]
   for(const [k,rs] of g){
     const sk=k.split('\u0001')[0]
     const pP=rs.find(x=>!x.masterOnly&&x.priorityImage)||rs.find(x=>!x.masterOnly)||rs.find(x=>x.priorityImage)||rs[0]
     const img=(rs.map(x=>x.masterOnly?x.priorityImage:(x.__cdOrigImg||'')).find(Boolean))||''
     const rar=rs.map(x=>cdRar(x.r)).find(Boolean)||''
     const cond=rs.map(x=>String(x.cond||'').trim()).find(c=>c&&c!=='未確認')||''
     const name=(rs.find(x=>x.n)||pP).n||''
     const rel=sk==='__none__'?'':(rs.map(x=>released(x)).find(Boolean)||'')
     out.push({key:k,setKey:sk,id:pP.id,p:pP,img,n:name,c:cdCodeOf(pP),r:rar,cond,rel,rows:rs})
   }
   out.sort((a,b)=>a.setKey.localeCompare(b.setKey,'ja')||cdNumVal(a.c)-cdNumVal(b.c)||String(a.c).localeCompare(String(b.c),'ja',{numeric:true})||a.n.localeCompare(b.n,'ja'))
   cdTitleCache.set(t,out);return out
 }
 /* 収録弾一覧のサムネイル：その弾のBOX／デッキ等のパッケージ画像を最優先（コード完全一致→正規化名完全一致）。無い弾だけカード画像へフォールバック */
 const cdPkgNk=s=>String(s||'').normalize('NFKC').toLowerCase().replace(/[^0-9a-z\u3040-\u30ff\u4e00-\u9fff]+/g,'')
 const cdPkgCode=s=>String(s||'').normalize('NFKC').toLowerCase().replace(/[^0-9a-z]+/g,'')
 const cdPkgBadBracket=new Set(['box','set','pack','card','dx','new'])
 const cdPkgCodeish=t=>{const x=String(t||'').trim();if(!/^[A-Za-z0-9\-]+$/.test(x))return false;if(/\d/.test(x))return true;return /^[A-Za-z]{3,6}$/.test(x)&&!cdPkgBadBracket.has(x.toLowerCase())}
 const cdPkgPre=['遊戯王ocgデュエルモンスターズ','遊戯王ocg','遊戯王デュエルモンスターズ','遊戯王','yu-gi-oh!ocg','yu-gi-oh!','デュエルモンスターズ','ocg'].map(cdPkgNk)
 function cdPkgCore(s){
   let v=String(s||'').normalize('NFKC').replace(/[【\[（(]([^】\]）)]{1,24})[】\]）)]/g,(m,tok)=>cdPkgCodeish(tok)?' ':m)
   v=v.replace(/(?:^|\s)(?:box|ボックス|初版|再販|第[12]版)(?=\s|$)/gi,' ')
   let k=cdPkgNk(v),ch=true
   while(ch){ch=false;for(const pre of cdPkgPre){if(pre&&k.startsWith(pre)&&k.length>pre.length){k=k.slice(pre.length);ch=true;break}}}
   return k
 }
 function cdPkgCodes(name,img){
   const out=new Set(),n=String(name||'').normalize('NFKC').toUpperCase()
   for(const m of n.matchAll(/[【\[（(]([^】\]）)]{1,24})[】\]）)]/g)){const tok=m[1].trim();if(cdPkgCodeish(tok))out.add(cdPkgCode(tok))}
   for(const m of n.matchAll(/(^|[^A-Za-z0-9])((?:OP|EB|ST|PRB|UA|EX|PC|FB|SB|FS)[-\s]?\d{2}[A-Z]{0,3})(?![A-Za-z0-9])/g))out.add(cdPkgCode(m[2]))
   if(img&&!/\/dbfw_/.test(img)){
     const b=String(img).split('/').pop().replace(/\.[a-z0-9]+$/i,'').toLowerCase()
     if(/^[a-z]{1,4}\d{2}[a-z]{0,3}$/.test(b))out.add(cdPkgCode(b))
   }
   out.delete('');return out
 }
 let cdPkgCache=null
 function cdSetPackageLookup(){
   if(cdPkgCache)return cdPkgCache
   const byCode=new Map(),byName=new Map()
   const cat=window.pokemonBoxCatalog||{}
   for(const [name,v] of Object.entries(cat)){
     if(!v||!v.boxImage)continue
     const nk='pokemon|'+cdPkgNk(name)
     if(nk!=='pokemon|'&&!byName.has(nk))byName.set(nk,{img:v.boxImage,codes:new Set(v.set?[cdPkgCode(v.set)]:[])})
     if(v.set){const ck='pokemon|'+cdPkgCode(v.set);if(!byCode.has(ck))byCode.set(ck,v.boxImage)}
   }
   for(const p of master){
     if(p.y!=='box'&&p.y!=='pack')continue
     const img=p.priorityImage||'';if(!img)continue
     if(p.t!=='dragon_ball'&&/\/dbfw_/.test(img))continue
     const codes=cdPkgCodes(p.n,img)
     if(p.t==='dragon_ball'&&p.s)codes.add(cdPkgCode(p.s))
     for(const c of codes){const k=p.t+'|'+c;if(c&&!byCode.has(k))byCode.set(k,img)}
     const ck=p.t+'|'+cdPkgCore(p.n)
     if(ck!==p.t+'|'&&!byName.has(ck))byName.set(ck,{img,codes})
   }
   cdPkgCache={byCode,byName};return cdPkgCache
 }
 function cdSetPackageImg(t,name,codes){
   const L=cdSetPackageLookup()
   const cs=new Set(codes||[])
   for(const c of cdPkgCodes(name,''))cs.add(c)
   // 1) セットコード完全一致
   for(const c of cs){const m=L.byCode.get(t+'|'+c);if(m)return m}
   // 2) 正規化した弾名の完全一致（双方にコードがある場合は一致するものだけ許可＝誤爆防止）
   const cand=L.byName.get(t+'|'+cdPkgCore(name))
   if(cand&&!(cs.size&&cand.codes.size&&![...cs].some(c=>cand.codes.has(c))))return cand.img
   return ''
 }
 function cdSetIndex(t){
   const m=new Map()
   for(const c of cdTitleCards(t)){
     let o=m.get(c.setKey)
     if(!o){o={key:c.setKey,name:cdSetLabel(c.setKey),t,count:0,rel:'',img:'',best:null,codes:new Set()};m.set(c.setKey,o)}
     o.count++
     if(c.setKey!=='__none__'&&c.rel>o.rel)o.rel=c.rel
     for(const r of (c.rows||[])){
       if(r.setCode)o.codes.add(cdPkgCode(r.setCode))
       if(t==='dragon_ball'&&r.s)o.codes.add(cdPkgCode(r.s))
     }
     if(t==='dragon_ball'&&c.setKey!=='__none__')o.codes.add(cdPkgCode(c.setKey))
     if(c.img){const cand={img:c.img,rank:cdRarOrder(c.r),num:cdNumVal(c.c)};if(!o.best||cand.rank<o.best.rank||(cand.rank===o.best.rank&&cand.num<o.best.num))o.best=cand}
   }
   return [...m.values()].map(o=>{
     const cardImg=o.best?o.best.img:''
     const pkg=o.key==='__none__'?'':cdSetPackageImg(t,o.name,o.codes)
     return {key:o.key,name:o.name,t,count:o.count,rel:o.rel,img:pkg||cardImg}
   }).sort((a,b)=>String(b.rel).localeCompare(String(a.rel))||b.count-a.count||a.name.localeCompare(b.name,'ja'))
 }
 function cdAllSets(t){return t?cdSetIndex(t):titles.flatMap(k=>cdSetIndex(k))}
 function cdSetCards(t,sk){return cdTitleCards(t).filter(c=>c.setKey===sk)}
 function cdSetState(){
   const t0=title||'pokemon'
   const sets=cdSetIndex(t0)
   let sk=get('set')
   if(!sk||!sets.some(s=>s.key===sk)){const first=sets.find(s=>s.key!=='__none__')||sets[0];sk=first?first.key:'__none__'}
   const set=sets.find(s=>s.key===sk)||{key:sk,name:cdSetLabel(sk),t:t0,count:0,rel:'',img:''}
   return {t:t0,key:sk,set,cards:cdSetCards(t0,sk),sets}
 }
 const cdRareCounts=cards=>{const c=new Map();for(const x of cards)if(x.r)c.set(x.r,(c.get(x.r)||0)+1);return c}
 function cdWords(q){return String(q||'').normalize('NFKC').toLowerCase().trim().split(/\s+/).filter(Boolean)}
 function cdHit(c,words){return exCaseOk([c.n,c.c,c.setKey].join(' '),query)&&words.every(w=>searchHit(c.p,w)||String(c.n||'').normalize('NFKC').toLowerCase().includes(w)||String(c.c||'').toLowerCase().includes(w)||String(c.setKey||'').normalize('NFKC').toLowerCase().includes(w))}
 const cdFavOn=k=>favorites().has(k)
 function cdFavBtn(k,cls){const on=cdFavOn(k);return `<button type="button" class="${cls}${on?' on':''}" data-star="${h(k)}" aria-label="お気に入り" aria-pressed="${on}">${on?'♥':'♡'}</button>`}
 function cdHeader(kind){
   const favTop=kind==='top'&&get('fav')==='1'
   const act=kind==='top'?route(12,{fav:favTop?null:1,q:null,rare:null,pg:null},true):null
   const tools=kind==='set'?(()=>{const st=cdSetState();const on=cdFavOn('set|'+st.set.name);return `<button type="button" class="cdHeadFav${on?' on':''}" data-star="set|${h(st.set.name)}" aria-label="お気に入り" aria-pressed="${on}"><b>${on?'♥':'♡'}</b><small>お気に入り</small></button>`})():`<div class="cdTools"><a class="cdTool${favTop?' on':''}" href="${h(act)}"><b>${favTop?'♥':'♡'}</b><small>お気に入り</small></a><a class="cdTool" href="market-alert.html"><b>${cdIco.bell}</b><small>通知</small></a></div>`
   const titleHtml=kind==='top'?'CARD DATABASE<small class="cdKakko">（カード図鑑）</small>':kind==='set'?'収録弾別カード一覧':'CARD DETAIL<small class="cdKakko">（カード詳細）</small>'
   const sub=kind==='top'?'<b>TRADING CARD CATALOG</b><p>全5タイトルの全カードを収録弾・カード一覧から検索・確認できます（価格情報は含みません）</p>':kind==='set'?'<b>SET CARDS</b>':'<b>TRADING CARD CATALOG</b>'
   return `<header class="light singleHead cdHead cdHead-${kind}"><div class="cdHRow"><button id="back" class="shBack cdBack" aria-label="戻る">‹</button><div class="cdHTtl"><i class="cdSq" aria-hidden="true"></i><h1>${titleHtml}</h1></div>${tools}</div><div class="cdHSub">${sub}</div></header>`
 }
 function cdPager(total,cur,size,pnum){
   const pages=Math.max(1,Math.ceil(total/size))
   if(pages<=1)return ''
   const href=n=>route(pnum,{pg:n<=1?null:String(n)},true)
   const nums=[]
   for(let n=1;n<=pages;n++){if(n===1||n===pages||Math.abs(n-cur)<=1)nums.push(n);else if(nums[nums.length-1]!=='…')nums.push('…')}
   return `<div class="cdPager">`+
     (cur>1?`<a href="${h(href(cur-1))}" aria-label="前のページ">‹</a>`:'<span class="off" aria-hidden="true">‹</span>')+
     nums.map(n=>n==='…'?'<span class="dots">…</span>':`<a class="${n===cur?'on':''}" href="${h(href(n))}"${n===cur?' aria-current="page"':''}>${n}</a>`).join('')+
     (cur<pages?`<a href="${h(href(cur+1))}" aria-label="次のページ">›</a>`:'<span class="off" aria-hidden="true">›</span>')+
   `</div><small class="cdCount">${total?((cur-1)*size+1)+' - '+Math.min(total,cur*size)+' / 全'+total+'種':'0件'}</small>`
 }
 function cdCardTile(c){
   const own=cdOwn(c.p)
   return `<div class="cdCard"><a class="cdCardLink" href="${h(route(14,{id:c.id},true))}">`+
     `<span class="cdCardImg">${c.img?`<img loading="lazy" src="${h(c.img)}" alt="">`:'<span class="art">画像未取得</span>'}</span>`+
     `<span class="cdCardTop"><b class="cdCardName">${cdNameHtml(c.n)}</b>${cdRarHtml(c.r)}</span>`+
     `<small class="cdCardCode">${h(c.c)}</small>`+
     `<small class="cdCardOwn">所持：${own}枚</small>`+
   `</a>${cdFavBtn('product|'+c.id,'cdHeart')}</div>`
 }
 function cdRowItem(c){
   const own=cdOwn(c.p)
   return `<div class="cdRow"><a class="cdRowLink" href="${h(route(14,{id:c.id},true))}">`+
     `<span class="cdRowImg">${c.img?`<img loading="lazy" src="${h(c.img)}" alt="">`:'<span class="art">画像未取得</span>'}</span>`+
     `<span class="cdRowMain"><b>${cdNameHtml(c.n)}</b><small>${h(c.c)}</small></span>`+
     `${cdRarHtml(c.r)}<span class="cdRowOwn">所持 ${own}枚</span><i class="cdChev" aria-hidden="true">›</i>`+
   `</a>${cdFavBtn('product|'+c.id,'cdHeart cdRowHeart')}</div>`
 }
 function cdTopPage(){
   const t=title,rare=get('rare')||'',favOnly=get('fav')==='1'
   const words=cdWords(query)
   const searching=!!(query||rare)
   const rareCounts=new Map()
   for(const tt of (t?[t]:titles))for(const [k,n] of cdRareCounts(cdTitleCards(tt)))rareCounts.set(k,(rareCounts.get(k)||0)+n)
   const rareList=[...rareCounts.entries()].sort((a,b)=>cdRarOrder(a[0])-cdRarOrder(b[0])||b[1]-a[1]).slice(0,18).map(([v])=>v)
   if(rare&&!rareList.includes(rare))rareList.unshift(rare)
   const rareSel=`<select class="cdSel" data-key="rare" aria-label="レアリティ"><option value="">レアリティ：すべて</option>${rareList.map(v=>`<option value="${h(v)}" ${rare===v?'selected':''}>${h(v)}</option>`).join('')}</select>`
   const titleSel=`<select class="cdSel" data-key="t" aria-label="タイトル"><option value="">タイトル：すべて</option>${titles.map(k=>`<option value="${h(k)}" ${t===k?'selected':''}>${h(TITLES[k])}</option>`).join('')}</select>`
   const hero=`<form class="black cdHero" data-bg="DATABASE" role="search">`+
     `<div class="cdHeroTop"><span class="cdHeroIco">${cdIco.book}</span>`+
       `<div class="cdHeroTtl"><b>CARD</b><b>DATABASE<i class="cdDot" aria-hidden="true"></i></b></div>`+
       `<span class="cdHeroSide">ALL CARDS<em>5 TITLES / LOG</em></span></div>`+
     `<div class="cdSearchBar"><span class="cdSIco">${cdIco.search}</span><input type="search" aria-label="検索" placeholder="カード名・カード番号・収録弾で検索..." value="${h(query)}"></div>`+
     `<div class="cdHeroRow">${rareSel}${titleSel}<button type="submit" class="cdGo">${cdIco.search}<b>検索</b></button></div>`+
   `</form>`
   if(searching){
     const cards=[]
     for(const tt of (t?[t]:titles))for(const c of cdTitleCards(tt)){
       if(rare&&c.r!==rare)continue
       if(words.length&&!cdHit(c,words))continue
       cards.push(c)
     }
     cards.sort((a,b)=>String(b.rel).localeCompare(String(a.rel))||cdNumVal(a.c)-cdNumVal(b.c)||a.n.localeCompare(b.n,'ja'))
     const total=cards.length,size=12,pages=Math.max(1,Math.ceil(total/size)),cur=Math.min(pages,Math.max(1,Number(get('pg'))||1))
     const rows=cards.slice((cur-1)*size,cur*size)
     const head=`<div class="cdListHead"><h2 class="cdListH">${cdIco.layers}<span>検索結果<small>（全${total.toLocaleString('ja-JP')}種）</small></span></h2><span class="cdListEn">CARD LIST<i></i></span></div>`
     const clear=`<div class="cdClearRow"><a href="${h(route(12,{q:null,rare:null,pg:null},true))}">検索条件をクリア</a></div>`
     return hero+clear+head+(rows.length?`<div class="cdGrid">${rows.map(cdCardTile).join('')}</div>`:note('条件に合うカードがありません。'))+cdPager(total,cur,size,12)
   }
   const allSets=cdAllSets(t)
   let sets=allSets
   let favCards=[]
   if(favOnly){
     const f=favorites()
     sets=sets.filter(s=>f.has('set|'+s.name))
     for(const k of f){
       if(!String(k).startsWith('product|'))continue
       const id=String(k).slice(8),p=byId.get(id)
       if(!p||p.y!=='single'||(t&&p.t!==t))continue
       const list=cdTitleCards(p.t),c=list.find(x=>x.id===id)
       if(c)favCards.push(c)
     }
     favCards=favCards.filter((c,i,a)=>a.indexOf(c)===i)
   }
   const shown=sets.slice(0,limit)
   const label=favOnly?'お気に入り':(t?TITLES[t]:'全タイトル')
   const relText=s=>s.rel?s.rel.replaceAll('-','/')+' 発売':'発売日未確認'
   const rows=shown.map((s,i)=>`<div class="cdSetRow${i===0?' top':''}"><a class="cdSetLink" href="${h(route(13,{set:s.key,t:s.t},true))}">`+
     `<span class="cdSetImg">${s.img?`<img loading="lazy" src="${h(s.img)}" alt="">`:'<span class="art">画像未取得</span>'}</span>`+
     `<span class="cdSetMain"><b>${cdNameHtml(s.name)}</b><small>${h(relText(s))}${t?'':' ・ '+h(TITLES[s.t])}</small></span>`+
     `<span class="cdSetCnt">全${s.count}種</span><i class="cdChev" aria-hidden="true">›</i></a>${cdFavBtn('set|'+s.name,'cdFav')}</div>`).join('')
   const listHead=`<div class="cdSetHead"><h2 class="cdSetH">${cdIco.layers}<span>収録弾一覧<small>（${h(label)}）</small></span><em class="cdPill">全${sets.length}弾</em></h2><span class="cdListEn">SET LIST<i></i></span></div>`+
     `<div class="cdTapHint">${cdIco.tap}<span>タップでカード一覧へ →</span></div>`
   const listBody=sets.length?`<div class="cdSetList">${rows}</div>`+(sets.length>limit?`<button type="button" id="more" class="cdMore">さらに表示 ▾</button>`:'')
     :note(favOnly?'お気に入りの収録弾はまだありません。':'該当する収録弾がありません。')
   const favBlock=favOnly&&favCards.length?`<div class="cdListHead"><h2 class="cdListH">${cdIco.layers}<span>お気に入りカード<small>（全${favCards.length}種）</small></span></h2><span class="cdListEn">CARD LIST<i></i></span></div><div class="cdGrid">${favCards.slice(0,12).map(cdCardTile).join('')}</div>`:''
   return hero+listHead+listBody+favBlock
 }
 function cdSetPage(){
   const st=cdSetState(),t=st.t,set=st.set,cards=st.cards
   const rc=cdRareCounts(cards)
   const rarKeys=[...rc.keys()].sort((a,b)=>cdRarOrder(a)-cdRarOrder(b)||rc.get(b)-rc.get(a))
   const rare=get('rare')||'',view=get('view')==='list'?'list':'grid',sort=get('sort')||''
   const code=(cards.map(c=>{const r=c.rows.find(x=>x.setCode);return r?r.setCode:''}).find(Boolean))||''
   const fav=cdFavOn('set|'+set.name)
   const total=cards.length
   const art=set.key==='__none__'?'':bkSetArt(set.name,cards.map(c=>c.p).concat(cards.flatMap(c=>c.rows)))
   const rarSummary=rarKeys.slice(0,8).map(r=>`<span><b>${h(r)}</b> ${rc.get(r)}種</span>`).join('')
   const hero=`<div class="black cdSHero" data-bg="CARDS">`+
     `<div class="cdSHeroTxt"><small class="cdGame">${h(cdTitleEn[t]||TITLES[t]||'')}</small>`+
       `<h2 class="cdSHeroName${String(set.name).length>14?' sm':''}">${cdNameHtml(set.name)}</h2>`+
       `<span class="cdSHeroSub">${h(code||set.key)}<i class="cdDot" aria-hidden="true"></i></span>`+
       `<ul class="cdSMeta"><li>${cdIco.cal}<span>発売日 ${set.rel?h(set.rel.replaceAll('-','/')):'未確認'}</span></li>`+
       `<li>${cdIco.cards}<span>全${total}種</span></li>`+
       `<li>${cdIco.tag}<span>${h(cdTitleFull[t]||TITLES[t]||'')}</span></li></ul>`+
       (rarSummary?`<div class="cdSHeroRars">${rarSummary}</div>`:'')+
       `<button type="button" class="cdSHeroFav${fav?' on':''}" data-star="set|${h(set.name)}" aria-pressed="${fav}">${fav?'♥':'♡'} お気に入り</button></div>`+
     `<span class="cdSHeroArt">${art?`<img src="${h(art)}" alt="">`:''}</span>`+
   `</div>`
   const search=`<form class="cdSetSearch" role="search"><span class="cdSIco">${cdIco.search}</span><input type="search" aria-label="この収録弾内で検索" placeholder="この収録弾内で検索... カード名・番号で検索" value="${h(query)}">${query?`<a class="cdClear" href="${h(route(13,{q:null,pg:null},true))}" aria-label="検索をクリア">×</a>`:''}</form>`
   const ctl=`<div class="cdCtl"><div class="cdView" role="group" aria-label="表示切替">`+
     `<a class="${view==='grid'?'on':''}" href="${h(route(13,{view:null,pg:null},true))}" aria-label="グリッド表示">${cdIco.grid}</a>`+
     `<a class="${view==='list'?'on':''}" href="${h(route(13,{view:'list',pg:null},true))}" aria-label="リスト表示">${cdIco.list}</a></div>`+
     `<select class="cdSort" data-key="sort" aria-label="並び替え">`+
       [['','並び替え：カード番号（昇順）'],['numd','並び替え：カード番号（降順）'],['name','並び替え：カード名順'],['rare','並び替え：レアリティ順'],['own','並び替え：所持数順']].map(([v,l])=>`<option value="${v}" ${sort===v?'selected':''}>${h(l)}</option>`).join('')+
     `</select></div>`
   const chips=`<div class="chips cdChips"><button type="button" data-key="rare" data-value="" class="${rare===''?'active':''}">すべて ${total}</button>${rarKeys.map(r=>`<button type="button" data-key="rare" data-value="${h(r)}" class="${rare===r?'active':''}">${h(r)} ${rc.get(r)}</button>`).join('')}</div>`
   const words=cdWords(query)
   let list=cards.filter(c=>(!rare||c.r===rare)&&(!words.length||cdHit(c,words)))
   if(sort==='numd')list=list.slice().reverse()
   else if(sort==='name')list=list.slice().sort((a,b)=>a.n.localeCompare(b.n,'ja')||cdNumVal(a.c)-cdNumVal(b.c))
   else if(sort==='rare')list=list.slice().sort((a,b)=>cdRarOrder(a.r)-cdRarOrder(b.r)||cdNumVal(a.c)-cdNumVal(b.c))
   else if(sort==='own')list=list.slice().sort((a,b)=>cdOwn(b.p)-cdOwn(a.p)||cdNumVal(a.c)-cdNumVal(b.c))
   const count=list.length,size=12,pages=Math.max(1,Math.ceil(count/size)),cur=Math.min(pages,Math.max(1,Number(get('pg'))||1))
   const rows=list.slice((cur-1)*size,cur*size)
   const head=`<div class="cdListHead"><h2 class="cdListH">${cdIco.layers}<span>${query?'検索結果':'カード一覧'}<small>（全${count}種）</small></span></h2><span class="cdListEn">CARD LIST<i></i></span></div>`
   const body=rows.length?(view==='list'?`<div class="cdRows">${rows.map(cdRowItem).join('')}</div>`:`<div class="cdGrid">${rows.map(cdCardTile).join('')}</div>`)+cdPager(count,cur,size,13):note('条件に合うカードがありません。')
   return hero+search+ctl+chips+head+body
 }
 function cdSameCards(st){
   const p=st.p,nm=String((st.card&&st.card.n)||p.n||'').trim()
   if(!nm)return []
   const ck=p.t+'|'+nm
   if(cdSameCache.has(ck))return cdSameCache.get(ck)
   const seen=new Set(),out=[]
   for(const c of cdTitleCards(p.t)){
     if(String(c.n||'').trim()!==nm)continue
     if(c.key===st.card?.key)continue
     const k=c.setKey+'\u0001'+c.c
     if(seen.has(k))continue
     seen.add(k);out.push(c)
   }
   out.sort((a,b)=>String(b.rel).localeCompare(String(a.rel))||cdNumVal(a.c)-cdNumVal(b.c))
   cdSameCache.set(ck,out);return out
 }
 function cdDetailState(){
   const p=master.find(x=>x.id===product)
   if(!p)return null
   const sk=cdSetKey(p),cards=cdTitleCards(p.t).filter(c=>c.setKey===sk)
   const card=cards.find(c=>c.rows.includes(p))||cards.find(c=>c.id===p.id)||null
   return {p,t:p.t,sk,cards,card}
 }
 function cdDetailPage(){
   const st=cdDetailState()
   if(!st)return note('カードが見つかりません。')+`<div class="cdClearRow"><a href="${h(route(12,{},false))}">CARD DATABASEへ戻る</a></div>`
   const p=st.p,c=st.card||{img:(p.__cdOrigImg||''),n:p.n,c:cdCodeOf(p),r:cdRar(p.r),rel:released(p),cond:''}
   const setName=cdSetLabel(st.sk),rel=c.rel||released(p)||''
   const fav=cdFavOn('product|'+p.id),own=cdOwn(p)
   const hero=`<div class="black cdDHero" data-bg="DETAIL">`+
     `<span class="cdHeroIco cdDHeroIco">${cdIco.book}</span>`+
     `<div class="cdDTop"><div class="cdDImg">${c.img?`<img src="${h(c.img)}" alt="${h(c.n)}">`:'<span class="art">画像未取得</span>'}</div>`+
     `<div class="cdDMain"><small class="cdGame">${h(cdTitleEn[p.t]||TITLES[p.t]||'')}</small>`+
       `<h2 class="cdDName">${cdNameHtml(c.n)}<i class="cdDot" aria-hidden="true"></i></h2>`+
       `<a class="cdDSetPill" href="${h(route(13,{set:st.sk,t:p.t},true))}">${cdNameHtml(setName)}</a>`+
       `<div class="cdDNumRow"><b>${h(c.c)}</b>${cdRarHtml(c.r)}</div>`+
       `${(p.category||c.cond)?`<div class="cdDType">${h([p.category,c.cond].filter(Boolean).join(' ／ '))}</div>`:''}`+
     `</div></div></div>`
   const grid=`<div class="cdDGrid">`+
     `<div><small>レアリティ</small>${c.r?cdRarHtml(c.r):'<b>未確認</b>'}</div>`+
     `<div><small>カード番号</small><b>${h(c.c)}</b></div>`+
     `<div><small>収録弾</small><a class="cdDGridSet" href="${h(route(13,{set:st.sk,t:p.t},true))}"><b>${cdNameHtml(setName)}</b><i class="cdSq sm" aria-hidden="true"></i></a></div>`+
     `<div><small>発売日</small><b>${rel?h(rel.replaceAll('-','/')):'未確認'}</b></div>`+
   `</div>`
   const stepper=`<div class="cdDOwn"><div class="cdDOwnL"><b>所持枚数</b><small>${p.masterOnly?'商品照合後に在庫登録・所持数の記録ができます':'お持ちの枚数を記録できます'}</small></div>`+
     `<div class="cdStepper"><button type="button" data-cdstep="-1" ${(own<=0||p.masterOnly)?'disabled':''} aria-label="所持数を減らす">−</button><b>${own}</b><span>枚</span><button type="button" data-cdstep="1" ${p.masterOnly?'disabled':''} aria-label="所持数を増やす">＋</button></div></div>`
   const acts=`<div class="cdDActs">`+
     `<button type="button" class="cdAct cdActFav${fav?' on':''}" data-star="product|${h(p.id)}" aria-pressed="${fav}"><span class="cdActIco">${fav?cdIco.heartOn:cdIco.heart}</span><b>${fav?'お気に入り登録済み':'お気に入り登録'}</b><i aria-hidden="true">›</i></button>`+
     `<a class="cdAct cdActDark" href="${h(route(52,{id:p.id},true))}"><span class="cdActIco">${cdIco.box}</span><b>在庫登録へ</b><i aria-hidden="true">›</i></a>`+
     `<a class="cdAct" href="${h(route(2,{id:p.id},true))}"><span class="cdActIco">${cdIco.trend}</span><b>シングル相場を見る</b><i class="cdActOut" aria-hidden="true">› ↗</i></a>`+
   `</div>`
   const allSame=cdSameCards(st)
   const showAll=get('same')==='1'
   const sameShown=showAll?allSame:allSame.slice(0,9)
   const sameTile=c=>{const o=cdOwn(c.p);return `<div class="cdSame">`+
     `<a class="cdSameLink" href="${h(route(14,{id:c.id,same:null},true))}"><span class="cdSameImg">${c.img?`<img loading="lazy" src="${h(c.img)}" alt="">`:'<span class="art">画像未取得</span>'}</span>`+
     `<b class="cdSameSet">${cdNameHtml(cdSetLabel(c.setKey))}</b>`+
     `<span class="cdSameRow"><small>${h(c.c)}</small>${cdRarHtml(c.r)}</span>`+
     `<small class="cdSameOwn">所持：${o}枚</small></a>${cdFavBtn('product|'+c.id,'cdHeart cdSameHeart')}</div>`}
   const sameBlock=`<div class="cdListHead cdSameHead"><h2 class="cdListH">${cdIco.layers}<span>同名カード・別収録弾</span></h2><span class="cdListEn">SAME CARD / OTHER SETS<i></i></span></div>`+
     (sameShown.length?`<div class="cdSameGrid">${sameShown.map(sameTile).join('')}</div>`+(allSame.length>9&&!showAll?`<div class="cdClearRow"><a href="${h(route(14,{id:p.id,same:1},true))}">同名カードをすべて表示（全${allSame.length}種）</a></div>`:''):note('同名カードの別収録弾は見つかりませんでした。'))
   const foot=`<div class="cdDNote"><span class="cdDNoteIco">${cdIco.info}</span><p>CARD DATABASEは価格を表示しません。価格情報は含みません。<br>相場は別途ご確認ください。</p></div>`
   return hero+grid+stepper+acts+sameBlock+foot
 }
 function cdAdjustOwn(p,delta){
   if(!p||p.masterOnly||!delta)return
   const PK='cm44-preview-inv-v1',LIVE='cm-inv-v1'
   const key=localStorage.getItem(PK)?PK:LIVE
   let db=null
   try{db=JSON.parse(localStorage.getItem(key)||'null')}catch{db=null}
   if(!db||db.v!==1||!db.inv)db={v:1,inv:{},lotSeq:0,planSeq:0,saleSeq:0}
   db.lotSeq=Number(db.lotSeq)||0
   const inv=db.inv[p.id]??={lots:[],plans:[],sales:[],history:[]}
   inv.lots=Array.isArray(inv.lots)?inv.lots:[];inv.plans=Array.isArray(inv.plans)?inv.plans:[];inv.sales=Array.isArray(inv.sales)?inv.sales:[];inv.history=Array.isArray(inv.history)?inv.history:[]
   if(delta>0){
     const id=++db.lotSeq
     inv.lots.push({id,seq:id,date:todayISO(),qty:1,unit:null,unitKnown:false,extra:0,src:'CARD DATABASE 所持数記録',sold:0,soldCost:0,memo:'所持数記録（原価未確認）',receipt:'',fees:{},certs:[]})
     inv.history.unshift({t:todayISO(),text:'所持数記録 #'+id+' を追加（原価未確認）'})
   }else{
     const lots=inv.lots.filter(l=>(l.qty||0)-(l.sold||0)>0).sort((a,b)=>String(b.date||'').localeCompare(String(a.date||''))||(b.seq||0)-(a.seq||0))
     const l=lots[0]
     if(!l)return
     l.qty=Math.max(l.sold||0,l.qty-1)
     if(l.qty===0&&!l.sold)inv.lots=inv.lots.filter(x=>x!==l)
     inv.history.unshift({t:todayISO(),text:'所持数を1枚減らしました'})
   }
   const out=JSON.stringify(db)
   try{localStorage.setItem(key,out);if(key!==LIVE)localStorage.setItem(LIVE,out)}catch{}
   location.replace(route(14,{id:p.id,same:null}))
 }
// ===== SELL NOW / SELL COMPARE (cm=15/16/17/18/19) : ideal design =====
const SD_SAVE_KEY='cm44-compare-saved-v1'
let sdUi={addOpen:false}
const sdIco={
  search:'<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="m15.5 15.5 5 5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>',
  bell:'<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M6 16.5V11a6 6 0 1 1 12 0v5.5l1.5 2h-15zM10 19.5a2 2 0 0 0 4 0" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round"/></svg>',
  layers:'<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M12 4l8.5 4.5L12 13 3.5 8.5z" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/><path d="M3.5 12.5 12 17l8.5-4.5M3.5 16.5 12 21l8.5-4.5" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/></svg>',
  sliders:'<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M4 8h10M18 8h2M4 16h2M10 16h10" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><circle cx="16" cy="8" r="2.2" fill="none" stroke="currentColor" stroke-width="1.8"/><circle cx="8" cy="16" r="2.2" fill="none" stroke="currentColor" stroke-width="1.8"/></svg>',
  check:'<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  shop:'<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M4 9.5 12 4l8 5.5V20H4z" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/><path d="M8 20v-5h4v5M4 9.5h16" fill="none" stroke="currentColor" stroke-width="1.6"/></svg>',
  tag:'<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M4 4h7l9 9-7 7-9-9z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><circle cx="8.5" cy="8.5" r="1.3" fill="currentColor"/></svg>',
  cal:'<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><rect x="4" y="5.5" width="16" height="14" rx="2.5" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M4 10h16M8.5 3.5v4M15.5 3.5v4" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>',
  card:'<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><rect x="3" y="6" width="18" height="12" rx="2.5" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M3 10h18M7 14.5h4" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>',
  receipt:'<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M6 3.5h12V21l-2.2-1.6L13.6 21 12 19.4 10.4 21 8.2 19.4 6 21z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><path d="M9 8h6M9 11.5h6M9 15h4" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>',
  memo:'<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><rect x="4.5" y="3.5" width="15" height="17" rx="2" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M8 8h8M8 12h8M8 16h5" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>',
  coin:'<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><circle cx="12" cy="12" r="8.5" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M8.8 8.2 12 12l3.2-3.8M12 12v5M9 12.8h6M9 15.2h6" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  pin:'<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M12 21s6.5-6 6.5-11a6.5 6.5 0 1 0-13 0C5.5 15 12 21 12 21z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><circle cx="12" cy="10" r="2.2" fill="none" stroke="currentColor" stroke-width="1.6"/></svg>',
  cart:'<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M4 5h2l2.2 10h9.3L20 8H7" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/><circle cx="10" cy="19" r="1.4" fill="currentColor"/><circle cx="17" cy="19" r="1.4" fill="currentColor"/></svg>',
  scale:'<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M12 4v16M7 20h10M5 8h14M5 8l-2.5 5h5zM19 8l-2.5 5h5z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  history:'<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M4 12a8 8 0 1 0 2.4-5.7L4 8.5M4 4v4.5h4.5M12 8v4.5l3 2" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  trash:'<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M5 7h14M9 7V4.5h6V7M7 7l1 13h8l1-13M10 10.5v6M14 10.5v6" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  plus:'<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M12 5v14M5 12h14" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
  down:'<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M12 4v12m0 0-4.5-4.5M12 16l4.5-4.5M5 20h14" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  back:'<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M9 5h5a4 4 0 0 1 0 8H8m0 0 3-3m-3 3 3 3" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  info:'<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><circle cx="12" cy="12" r="8.5" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M12 11v6" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><circle cx="12" cy="7.7" r="1" fill="currentColor"/></svg>',
  save:'<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><rect x="4.5" y="4.5" width="15" height="15" rx="2.2" fill="none" stroke="currentColor" stroke-width="1.7"/><path d="M8 12.2l2.7 2.7L16 9.5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>'
}
const sdUnitWord=p=>['single','psa','ars'].includes(p&&p.y)?'枚':'点'
const sdImgOf=p=>{const i=positions.get(p);return box36(p)?.image||p.priorityImage||(IMG[i]&&'assets/img/'+IMG[i])||''}
const sdThumb=(p,cls='')=>{const img=sdImgOf(p);return `<span class="sdThumb ${cls}">${img?`<img loading="lazy" src="${h(img)}" alt="">`:'<span class="art">画像なし</span>'}</span>`}
const sdRarCls=r=>{const v=String(r||'').toUpperCase();if(/^(SAR|MUR|MA|CSR|SSR|HR|UR|ACE)$/.test(v))return 'hi';if(v==='SR')return 'sr';if(v==='AR')return 'ar';if(/^(RR|RRR)$/.test(v))return 'rr';return ''}
const sdRarHtml=r=>r?`<em class="sdRar ${sdRarCls(r)}">${h(r)}</em>`:''
const sdCodeOf=p=>{try{return cdCodeOf(p)}catch{return String(p.c||'')}}
const sdNameHtml=p=>{const n=String(p.n||'');const m=n.match(/^(.*?)(ex)$/i);return m?h(m[1])+'<em class="sdEx">'+h(m[2])+'</em>':h(n)}
const sdTitleJa=t=>TITLES[t]||t
const sdOwnInfo=p=>{const iv=invPeek(p);const t=iv?invTotals(iv):{remain:0,unalloc:0};return {remain:Math.max(0,t.remain||0),unalloc:Math.max(0,t.unalloc||0)}}
const sdIsOwned=p=>{const iv=invPeek(p);return !!(iv&&iv.lots.length&&invTotals(iv).remain>0)}
const sdOwned=()=>P.filter(sdIsOwned)
const sdPad2=n=>String(n).padStart(2,'0')
const sdFmtDay=t=>{if(!Number.isFinite(t))return '日時未確認';const d=new Date(t);return d.toLocaleString('ja-JP',{timeZone:'Asia/Tokyo',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit'})}
const sdSigned=x=>x==null?'—':(x>0?'+':x<0?'−':'')+'¥'+Math.abs(x).toLocaleString('ja-JP')
function sdPersist(){try{sessionStorage.setItem(draftKey,JSON.stringify(draft))}catch{}}
function sdCapture(){const f=app.querySelector('form.flow');if(!f)return;try{Object.assign(draft,Object.fromEntries(new FormData(f)));sdPersist()}catch{}}
function sdRegions(){
  if(draft.regions!==undefined&&draft.regions!==null){
    const a=String(draft.regions).split(',').map(s=>s.trim()).filter(Boolean)
    if(a.length)return a
    return []
  }
  return draft.area&&['愛知','大阪','東京','その他'].includes(draft.area)?[draft.area]:['愛知']
}
const sdRegionMatch=(o,regions)=>{
  if(!regions||!regions.length)return true
  let r='未確認';try{r=R3Prices.region(o)||'未確認'}catch{}
  return regions.includes(r)||(regions.includes('その他')&&!['愛知','大阪','東京'].includes(r))
}
function sdOffersFor(p,method,regions,shopName){
  if(method==='flea'||!p)return {valid:[],refs:[]}
  let x={valid:[],refs:[]}
  try{x=R3Prices.offers(p,{method:method==='mail'?'mail':'bring'})}catch{return {valid:[],refs:[]}}
  const reg=method==='mail'?[]:regions
  const shop=String(shopName||'').trim()
  const ok=o=>(!shop||String(SHOPS[o[0]]?.[0]||'')===shop)&&sdRegionMatch(o,reg)
  return {valid:(x.valid||[]).filter(ok),refs:(x.refs||[]).filter(ok)}
}
const sdExpDefs={bring:[['travel','交通費'],['parking','駐車場代'],['other','その他経費（袋代など）']],mail:[['postage','送料'],['packing','梱包費'],['feeM','振込手数料'],['otherM','その他']]}
const sdNumOf=v=>{const s=String(v??'').trim();if(s==='')return null;const n=Number(s);return Number.isFinite(n)&&n>=0?Math.round(n):null}
function sdExpense(method){
  const defs=sdExpDefs[method==='mail'?'mail':'bring'];let total=0
  const items=defs.map(([k,label])=>{const raw=draft[k]??'';const n=sdNumOf(raw);if(n!=null)total+=n;return {k,label,raw,n}})
  return {total,items}
}
function sdDefaultDest(lines,method){
  if(method==='flea'||!lines||!lines.length)return ''
  const region=method==='mail'?[]:['愛知']
  const score=new Map()
  for(const l of lines){
    const p=byId.get(l.id);if(!p)continue
    const x=sdOffersFor(p,method,region,'')
    for(const o of x.valid){const n=SHOPS[o[0]]?.[0]||'';if(n)score.set(n,(score.get(n)||0)+1)}
  }
  return [...score].sort((a,b)=>b[1]-a[1])[0]?.[0]||''
}
function sdSuggestPrice(p,dest,method){
  const region=method==='mail'?[]:['愛知']
  const x=sdOffersFor(p,method,region,'')
  const rows=x.valid.filter(o=>!dest||(SHOPS[o[0]]?.[0]===dest))
  if(rows.length)return rows.slice().sort((a,b)=>b[2]-a[2])[0][2]
  return null
}
function sdHead(kind){
  const isCmp=kind>=18
  const n=isCmp?(kind===18?2:3):(kind-14)
  const stepLabel=kind===15?['商品選択','SELECT']:kind===16?['売却情報入力','SALE INFORMATION']:kind===17?['確認・登録','CONFIRM']:kind===18?['比較条件の設定','CONDITION SETTING']:['比較結果','RESULT']
  const h1=isCmp?'売却先比較':'すぐ売却',en=isCmp?'COMPARE':'SELL NOW'
  const sub=isCmp?'選んだカードの買取価格を店舗ごとに比較し、<br>一番得な売却先を確認できます':'実際に売却した内容をかんたんに登録できます'
  return `<header class="sdHead" data-ghost="${isCmp?'COMPARE':'SELL'}">`+
    `<div class="sdBrandRow"><a class="sdBrand" href="${h(route(1))}"><i class="sdSq" aria-hidden="true"></i><span><b>CARD MARKET</b><small>TRADING CARD PRICE &amp; INVENTORY</small></span></a>`+
    `<span class="sdTools"><a href="${h(route(56))}" aria-label="検索">${sdIco.search}</a><a href="market-alert.html" aria-label="通知">${sdIco.bell}</a></span></div>`+
    `<div class="sdHeadMain"><div class="sdHeadLeft"><h1>${h1}</h1><b class="sdHeadEn">${en}</b><p class="sdHeadSub">${sub}</p></div>`+
    `<div class="sdStepBox"><small>STEP</small><div class="sdStepNum"><b>${n}</b><span>/3</span></div><strong>${h(stepLabel[0])}</strong><em>${h(stepLabel[1])}</em></div></div>`+
    `<button type="button" class="sdHelp" data-sdhelp aria-label="ヘルプ">?</button></header>`
}
function sdSteps(cur,isCmp){
  const defs=isCmp?[['商品を選ぶ','SELECT'],['比較条件','CONDITION'],['比較結果','RESULT']]:[['商品選択','SELECT'],['売却情報入力','INPUT'],['確認・登録','CONFIRM']]
  return `<ol class="sdSteps">`+defs.map(([label,en],i)=>{
    const n=i+1,state=n<cur?'done':n===cur?'cur':'todo'
    return `<li class="sdStep ${state}"><i class="sdStepNo">${state==='done'?sdIco.check:n}</i><span class="sdStepT"><b>${h(label)}</b><small>${h(en)}</small></span></li>`+(i<defs.length-1?'<li class="sdStepArrow" aria-hidden="true">›</li>':'')
  }).join('')+`</ol>`
}
function sdCrown(i){return i===0?'<span class="sdCrown gold" aria-hidden="true">♛</span>':i===1?'<span class="sdCrown silver" aria-hidden="true">♛</span>':i===2?'<span class="sdCrown bronze" aria-hidden="true">♛</span>':''}

/* ---------- cm=15 : SELL NOW STEP 1 ---------- */
function sellS1(){
  const owned=sdOwned()
  const head=sdSteps(1,false)
  if(!owned.length)return head+`<div class="sdEmpty"><b>売却できる在庫がありません</b><p>先に在庫を登録すると、ここから売却する商品を選べます。</p><a class="sdPurpleBtn" href="${h(route(51))}">在庫を登録する</a><a class="sdLinkBtn" href="${h(route(7))}">在庫管理へ</a></div>`
  const sel=new Set()
  for(const p of owned){const v=draft['q'+p.id];if(v!==undefined&&v!==''&&+v>0)sel.add(p.id)}
  if(!sel.size&&Array.isArray(draft.lines))for(const l of draft.lines)if(owned.some(p=>p.id===l.id))sel.add(l.id)
  if(!sel.size&&product&&owned.some(p=>p.id===product)&&draft['q'+product]===undefined&&!draft.lines)sel.add(product)
  const grp=p=>p.t==='pokemon'?'pokemon':p.t==='one_piece'?'one_piece':p.t==='yu_gi_oh'?'yu_gi_oh':'other'
  const rowsHtml=owned.map((p,i)=>{
    const o=sdOwnInfo(p),on=sel.has(p.id)
    const search=[p.n,p.c,p.r,p.s,TITLES[p.t],p.cond].filter(Boolean).join(' ')
    return `<label class="sdRow${on?' on':''}" data-id="${h(p.id)}" data-grp="${h(grp(p))}" data-search="${h(search.normalize('NFKC').toLowerCase())}">`+
      `<span class="sdRank"><b>${sdPad2(i+1)}</b><i></i></span>`+
      sdThumb(p,'row')+
      `<span class="sdChkBox"><input type="checkbox" class="sdChk" ${on?'checked':''} aria-label="${h(p.n)} を選択"></span>`+
      `<span class="sdRowMain"><b class="sdRowName">${sdNameHtml(p)}</b><small class="sdRowSub"><span>${h(sdCodeOf(p))}</span>${sdRarHtml(p.r)}</small></span>`+
      `<span class="sdStock">在庫 <b>${o.remain}</b> ${sdUnitWord(p)}</span>`+
      `<input type="hidden" id="sdQ_${h(p.id)}" name="q${h(p.id)}" value="${on?'1':'0'}">`+
    `</label>`
  }).join('')
  const selectedCount=[...owned].filter(p=>sel.has(p.id)).length
  const form=`<form class="flow sdForm" id="sdForm15">`+
    `<div class="sdBanner" data-bg="SELECT"><div class="sdBannerTop"><span class="sdBannerIco">${sdIco.layers}</span><b>在庫から選択</b><span class="sdBannerStep">STEP 01 / SELECT<small>${sdPad2(owned.length)} ITEMS</small></span></div><p>在庫中のカードから、売却した商品を選んでください。</p></div>`+
    `<div class="sdSearch"><span class="sdSIco">${sdIco.search}</span><input type="search" id="sdSearch15" placeholder="カード名・番号で検索" aria-label="カード名・番号で検索"><span class="sdSIco sdScan">${sdIco.sliders}</span></div>`+
    `<div class="sdChips" role="group" aria-label="タイトル絞り込み">`+
      [['','すべて'],['pokemon','ポケモン'],['one_piece','ワンピース'],['yu_gi_oh','遊戯王'],['other','他']].map(([k,l])=>`<button type="button" class="sdChip${k===''?' active':''}" data-sdtitle="${k}">${l}</button>`).join('')+
    `</div>`+
    `<div class="sdList" id="sdList15">${rowsHtml}</div>`+
    `<div class="sdListEmpty" id="sdListEmpty" hidden>該当する在庫がありません</div>`+
    `<div class="sdDock sdDock15">`+
      `<div class="sdSelBar"><span class="sdSelCnt">${sdIco.check.replace('width="16" height="16"','width="14" height="14"')} 選択中：<b id="sdSelCount">${selectedCount}</b> 件</span><span class="sdSelDiv" aria-hidden="true"></span><a href="${h(route(7))}" class="sdSelLink">在庫一覧へ <span aria-hidden="true">↗</span></a><span class="sdSelChev" aria-hidden="true">›</span></div>`+
      `<button type="submit" class="sdCta"><span class="sdCtaMain">次へ</span><small>売却情報入力</small><span class="sdCtaChev" aria-hidden="true">›</span></button>`+
    `</div></form>`
  return head+form
}

/* ---------- cm=16 : SELL NOW STEP 2 ---------- */
function sellS2(){
  const lines=selected()
  if(!lines.length)return sdSteps(2,false)+`<div class="sdEmpty"><b>売却する商品が選択されていません</b><p>STEP1に戻って在庫から商品を選んでください。</p><a class="sdPurpleBtn" href="${h(route(15,{flow:get('flow')||started()},true))}">商品選択へ戻る</a></div>`
  const method=['bring','mail','flea'].includes(draft.method)?draft.method:'bring'
  const date=draft.date||todayISO()
  const payment=draft.payment||'未入金'
  const dest=(draft.dest!==undefined&&draft.dest!=='')?draft.dest:sdDefaultDest(lines,method)
  const exp=sdExpense('bring');const expShip=sdNumOf(draft.shipping),expFee=sdNumOf(draft.fee),expOther=sdNumOf(draft.extra)
  const expTotal=(expShip||0)+(expFee||0)+(expOther||0)+(sdNumOf(draft.travel)||0)
  const shopNames=[...new Set(SHOPS.map(s=>s[0]))].sort((a,b)=>{const ai=/愛知/.test((SHOPS.find(s=>s[0]===a)||[])[2]||'')?0:1;return ai-(/愛知/.test((SHOPS.find(s=>s[0]===b)||[])[2]||'')?0:1)||a.localeCompare(b,'ja')})
  const datalist=`<datalist id="sdShopList">${shopNames.map(n=>`<option value="${h(n)}"></option>`).join('')}</datalist>`
  let buyTotal=0
  const lineHtml=lines.map((l,i)=>{
    const p=byId.get(l.id);if(!p)return ''
    const priceRaw=draft['price'+i]!==undefined?draft['price'+i]:(l.price!==undefined?l.price:'')
    let priceStr=priceRaw===''||priceRaw==null?'':String(priceRaw)
    let auto=false
    const sg=sdSuggestPrice(p,dest,method==='flea'?'bring':method)
    if(priceStr===''&&draft['price'+i]===undefined&&sg!=null){priceStr=String(sg);auto=true}
    const price=Number(priceStr)||0;const lt=price*l.qty;buyTotal+=lt
    return `<div class="sdItem" data-line="${i}">`+
      sdThumb(p,'item')+
      `<div class="sdItemMain"><b class="sdItemName">${sdNameHtml(p)}</b><small class="sdItemSub"><span>${h(sdCodeOf(p))}</span>${sdRarHtml(p.r)}</small>`+
        `<div class="sdItemQty"><button type="button" class="sdQtyBtn" data-sdqty="${i}" data-d="-1" aria-label="数量を減らす">−</button><b class="sdQtyVal">${l.qty}</b><button type="button" class="sdQtyBtn" data-sdqty="${i}" data-d="1" aria-label="数量を増やす">＋</button></div>`+
      `</div>`+
      `<div class="sdItemPrice"><label class="sdPriceLbl">買取単価</label><div class="sdPriceBox"><span>¥</span><input type="number" name="price${i}" min="0" step="1" inputmode="numeric" required value="${h(priceStr)}" ${auto?'data-sdauto="1"':''} aria-label="${h(p.n)} 買取単価"></div><small class="sdPriceNote">${(sg!=null&&String(priceStr)===String(sg))?'確定価格を反映・変更可':'単価を入力'}</small></div>`+
      `<div class="sdItemSum"><span class="sdLineTotal" data-sdlinetotal="${i}">${money(lt)}</span></div>`+
      `<div class="sdOffer" data-offer="" data-line="${i}"></div>`+
    `</div>`
  }).join('')
  const seg=(name,cur,opts)=>opts.map(([v,label,dis])=>`<button type="button" class="sdSegBtn${cur===v?' on':''}" data-${name}="${h(v)}"${dis?' disabled aria-disabled="true"':''}>${h(label)}</button>`).join('')
  const form=`<form class="flow sdForm" id="sdForm16">`+
    `<section class="sdSec"><div class="sdSecHead"><span class="sdSecNo">01</span><div class="sdSecTtl"><small>DESTINATION / METHOD</small><b>売却先・方法</b></div><span class="sdSecEn">SALE INFORMATION</span></div>`+
    `<div class="sdPanel">`+
      `<div class="sdFieldRow"><span class="sdFieldIco">${sdIco.shop}</span><label class="sdFieldLbl" for="sdDest">売却先</label><div class="sdSelectWrap"><input id="sdDest" name="dest" list="sdShopList" value="${h(dest)}" placeholder="店舗を選択" autocomplete="off"><span class="sdChevIco" aria-hidden="true">⌄</span></div></div>`+
      `<div class="sdFieldRow"><span class="sdFieldIco">${sdIco.tag}</span><span class="sdFieldLbl">売却方法</span><div class="sdSeg" role="group" aria-label="売却方法">${seg('sdmethod',method,[['bring','店頭'],['mail','郵送'],['flea','フリマ']])}</div><input type="hidden" name="method" value="${h(method)}"></div>`+
      `<div class="sdTwoCol"><label class="sdFieldCard"><small>${sdIco.cal} 売却日</small><input type="date" name="date" required value="${h(date)}"></label>`+
      `<label class="sdFieldCard"><small>${sdIco.card} 支払方法</small><select name="paymethod"><option value="現金" ${(draft.paymethod||'現金')==='現金'?'selected':''}>現金</option><option value="振込" ${draft.paymethod==='振込'?'selected':''}>振込</option><option value="その他" ${draft.paymethod==='その他'?'selected':''}>その他</option></select></label></div>`+
      `<div class="sdFieldRow sdPayRow"><span class="sdFieldIco">${sdIco.check}</span><span class="sdFieldLbl">入金状況</span><div class="sdSeg sdSegPay" role="group" aria-label="入金状況">${['入金済み','未入金'].map(v=>`<button type="button" class="sdSegBtn${payment===v?' on':''}" data-sdpay="${v}">${v}${v==='入金済み'&&payment===v?' ✓':''}</button>`).join('')}</div><input type="hidden" name="payment" value="${h(payment)}"></div>`+
    `</div></section>`+
    `<section class="sdSec"><div class="sdSecHead"><span class="sdSecNo">02</span><div class="sdSecTtl"><small>QUANTITY / PRICE</small><b>商品・金額</b></div><span class="sdSecEn">商品合計（${sum(lines,l=>l.qty)}点）</span></div>`+
    `<div class="sdPanel sdItems">${lineHtml}</div>`+
    `<div class="sdBlack"><span>商品合計（${sum(lines,l=>l.qty)}点）</span><b id="sdBuySum16">${money(buyTotal)}</b></div></section>`+
    `<section class="sdSec"><div class="sdSecHead"><span class="sdSecNo">03</span><div class="sdSecTtl"><small>EXPENSES</small><b>経費</b></div><span class="sdSecEn">（必要なものだけ入力）</span></div>`+
    `<p class="sdNoteLine">ⓘ 未入力の項目は 0 として計算されます <button type="button" class="sdInlineLink" data-sdhelp>未入力と ¥0 を区別</button></p>`+
    `<div class="sdPanel"><div class="sdExpGrid">`+
      [['travel','交通費'],['shipping','送料'],['fee','手数料'],['extra','その他']].map(([k,l])=>`<label class="sdExpField"><small>${l}</small><input type="number" name="${k}" min="0" step="1" inputmode="numeric" placeholder="未入力" value="${h(draft[k]??'')}"></label>`).join('')+
    `</div><p class="sdExpSum">経費合計 <b id="sdExpSum16">${money(expTotal)}</b> <small>（未入力の項目は¥0として計算）</small></p></div><input type="hidden" name="expense" id="sdExpense" value="${expTotal}"></section>`+
    `<section class="sdSec"><div class="sdSecHead"><span class="sdSecNo">04</span><div class="sdSecTtl"><small>RECEIPT</small><b>領収書・査定票 <em>（任意）</em></b></div><span class="sdSecEn">RECEIPT</span></div>`+
    `<label class="sdReceipt" for="proofFile"><span class="sdReceiptIco">${sdIco.receipt}</span><span class="sdReceiptTxt"><b>追加する</b><small>${draft.proof?('添付済み：'+h(draft.proof.name)):'写真を添付できます'}</small></span><span class="sdChev" aria-hidden="true">›</span><input id="proofFile" type="file" accept="image/jpeg,image/png,image/heic,image/heif,image/webp" hidden></label>`+
    (draft.proof?`<div class="sdProofView">${proofView(draft.proof)}</div>`:'')+
    `<div class="sdMemoWrap"><div class="sdMemoLbl">${sdIco.memo} <span>メモ・タグ</span><small>MEMO</small></div>`+
    `<input type="text" name="memo" value="${h(draft.memo||'')}" placeholder="例）傷なし・美品で買取" aria-label="メモ">`+
    `<div class="sdTags"><span class="sdTagLbl">${sdIco.tag} タグ</span>${sdTagChips(method,lines)}</div></div></section>`+
    `<footer class="sdDock sdFoot"><button type="button" class="sdGhostBtn" data-sdback>‹ 戻る</button><button type="button" class="sdGhostBtn" data-sdclear>${sdIco.trash} 入力をクリア</button><button type="submit" class="sdCta sdCtaNext">次へ：確認・登録 <span aria-hidden="true">›</span></button></footer>`+
    datalist+
  `</form>`
  return sdSteps(2,false)+form
}
function sdTagChips(method,lines){
  const tags=[]
  tags.push(methods[method]||'店頭')
  const ts=[...new Set(lines.map(l=>byId.get(l.id)?.t).filter(Boolean))]
  for(const t of ts)tags.push(sdTitleJa(t))
  const rs=[...new Set(lines.map(l=>byId.get(l.id)?.r).filter(Boolean))]
  for(const r of rs)tags.push(r)
  return `<span class="sdTagList">${tags.map(t=>`<span class="sdTag">${h(t)}</span>`).join('')}<span class="sdTagAdd" aria-hidden="true">＋</span></span>`
}

/* ---------- cm=17 : SELL NOW STEP 3 ---------- */
function sellS3(){
  const lines=selected()
  if(!lines.length)return sdSteps(3,false)+`<div class="sdEmpty"><b>確認する明細がありません</b><p>STEP1からやり直してください。</p><a class="sdPurpleBtn" href="${h(route(15,{flow:started()},true))}">すぐ売却TOPへ</a></div>`
  const method=['bring','mail','flea'].includes(draft.method)?draft.method:'bring'
  const date=draft.date||todayISO()
  const payment=draft.payment||'未入金'
  const dest=draft.dest||sdDefaultDest(lines,method)||'売却先未入力'
  let total=0,expSum=0,costSum=0
  const rows=lines.map((l,i)=>{
    const p=byId.get(l.id);if(!p)return ''
    const priceRaw=draft['price'+i]!==undefined?draft['price'+i]:(l.price!==undefined?l.price:'')
    const price=priceRaw===''||priceRaw==null?null:Number(priceRaw)
    const lt=(price||0)*l.qty;total+=lt;expSum+=(l.expense||0);costSum+=(l.cost||0)
    return `<div class="sdCfmRow" data-line="${i}">`+
      sdThumb(p,'cfm')+
      `<div class="sdCfmName"><b>${sdNameHtml(p)}</b><small><span>${h(sdCodeOf(p))}</span>${sdRarHtml(p.r)}</small></div>`+
      `<div class="sdCfmQty"><button type="button" class="sdQtyBtn" data-sdqty="${i}" data-d="-1" aria-label="数量を減らす">−</button><b class="sdQtyVal">${l.qty}</b><button type="button" class="sdQtyBtn" data-sdqty="${i}" data-d="1" aria-label="数量を増やす">＋</button></div>`+
      `<div class="sdCfmPrice"><input type="number" name="price${i}" min="0" step="1" inputmode="numeric" required value="${price==null?'':price}" aria-label="${h(p.n)} 買取単価"></div>`+
      `<div class="sdCfmSum" data-sdlinetotal17="${i}">${money(lt)}</div>`+
    `</div>`
  }).join('')
  const profit=total-expSum-costSum
  const count=sum(lines,l=>l.qty)
  const confirmPanel=`<section class="sdConfirm" data-bg="CONFIRM">`+
    `<div class="sdConfSide" aria-hidden="true"><span>QUICK SELL</span><span>STEP 03</span><span>FINAL REVIEW</span></div>`+
    `<small class="sdConfKicker">CONFIRMATION <i></i></small>`+
    `<div class="sdConfBig">CONFIRM<i class="sdDot"></i></div>`+
    `<div class="sdConfBox">`+
      `<div class="sdConfRow"><span class="sdConfIco">${sdIco.shop}</span><small>売却先</small><b>${h(dest)}</b><em class="sdConfBadge">${h(methods[method]||'店頭')}</em></div>`+
      `<div class="sdConfRow"><span class="sdConfIco">${sdIco.tag}</span><small>売却方法</small><span class="sdConfSeg">${['bring','mail','flea'].map((m,i)=>`<i class="${m===method?'on':''}">${methods[m]}</i>`).join('')}</span></div>`+
      `<div class="sdConfRow"><span class="sdConfIco">${sdIco.cal}</span><small>売却日</small><b class="sdConfDate"><input type="date" name="date" required value="${h(date)}" aria-label="売却日"></b></div>`+
      `<div class="sdConfRow"><span class="sdConfIco">${sdIco.card}</span><small>支払い</small><b>${h(draft.paymethod||'現金')}</b><em class="sdConfBadge ${payment==='入金済み'?'paid':''}">${h(payment)}${payment==='入金済み'?' ✓':''}</em><input type="hidden" name="payment" value="${h(payment)}"></div>`+
    `</div>`+
    `<div class="sdConfTotal"><small>BUYBACK TOTAL</small><b id="sdT17Head">${money(total)}</b><span>買取合計（${count}件）</span></div>`+
  `</section>`
  const sumPanel=`<div class="sdS3Sum">`+
    `<div class="sdS3Buy"><span>買取合計（${count}件）</span><b id="sdT17Buy">${money(total)}</b></div>`+
    `<div class="sdS3Line"><span>経費合計</span><b id="sdT17Exp">${money(expSum)}</b></div>`+
    `<div class="sdS3Line"><span>原価合計（ロット自動） <i class="sdInfoDot" title="購入ロットから自動で算出">ⓘ</i></span><b id="sdT17Cost">${money(costSum)}</b></div>`+
    `<div class="sdProfitBox"><span>利益<small>PROFIT</small></span><b id="sdT17Profit" class="${profit>0?'gain':profit<0?'loss':''}">${sdSigned(profit)}</b></div>`+
  `</div>`
  const notes=`<section class="sdNotes"><h3>確認事項 <small>NOTES <i></i></small></h3><div class="sdNoteGrid">`+
    [['完了で在庫減少','登録完了後、在庫数が自動で減少します。'],['入金は別管理','入金状況は別画面で管理できます。'],['返品時は在庫へ戻す','返品・キャンセルの場合は在庫に戻ります。'],['原価不明は利益未確定','原価が不明な商品は利益が未確定となります。']].map(([t,d],i)=>`<div class="sdNoteItem"><span class="sdNoteIco">${[sdIco.down,sdIco.coin,sdIco.back,sdIco.info][i]}</span><div><b>${t}</b><small>${d}</small></div></div>`).join('')+
  `</div></section>`
  const memo=`<section class="sdMemoBlock"><div class="sdMemoLbl">${sdIco.memo} <span>メモ・タグ</span><small>MEMO / TAG <i></i></small></div>`+
    `<div class="sdMemoRow"><label>メモ（任意）</label><input type="text" name="memo" value="${h(draft.memo||'')}" placeholder="例）傷なし・美品で買取" aria-label="メモ"></div>`+
    `<div class="sdTags"><span class="sdTagLbl">${sdIco.tag} タグ</span>${sdTagChips(method,lines)}</div></section>`
  const form=`<form class="flow sdForm" id="sdForm17">`+
    confirmPanel+
    `<section class="sdCfmList"><div class="sdCfmHead"><span>${sdIco.layers} 売却商品</span><small>SELL ITEMS <i></i></small><b>${count}件</b></div>`+
    `<div class="sdCfmCols"><span>商品</span><span>数量</span><span>買取単価</span><span>買取金額</span></div>${rows}</section>`+
    sumPanel+notes+memo+
    `<footer class="sdDock sdFoot"><button type="button" class="sdGhostBtn" data-sdback>‹ 戻る</button><button type="button" class="sdGhostBtn" data-sdclear>${sdIco.trash} 入力をクリア</button><button type="submit" class="sdCta sdCtaNext"><span class="sdCtaCheck">${sdIco.check}</span>売却を登録（完了）</button></footer>`+
  `</form>`
  return sdSteps(3,false)+form
}

/* ---------- cm=18 : SELL COMPARE CONDITION ---------- */
function sellC1(){
  const owned=sdOwned()
  const qtyMap=new Map()
  for(const p of owned){const v=draft['q'+p.id];if(v!==undefined&&v!==''&&+v>0)qtyMap.set(p.id,+v)}
  if(!qtyMap.size){
    if(Array.isArray(draft.lines)&&draft.lines.length)for(const l of draft.lines)if(owned.some(p=>p.id===l.id))qtyMap.set(l.id,Math.max(1,+l.qty||1))
    else if(product&&owned.some(p=>p.id===product))qtyMap.set(product,1)
  }
  const method=draft.method==='mail'?'mail':'bring'
  const regions=sdRegions()
  const shopFilter=String(draft.shopName||'').trim()
  const selectedLines=[...qtyMap].map(([id,qty])=>({id,p:byId.get(id),qty}))
  const histMode=get('hist')==='1'
  const modes=`<div class="sdModes"><a href="${h(route(15,{flow:started()},true))}">${sdIco.cart}<span>すぐ売却</span></a><a href="${h(route(20,{flow:started()},true))}">${sdIco.scale}<span>複数店舗売却<small>STEP1〜6</small></span></a><a class="${histMode?'on':''}" href="${h(route(18,{flow:get('flow')||started(),hist:histMode?null:'1'},true))}">${sdIco.history}<span>比較履歴</span></a></div>`
  if(histMode){
    const saved=sdSavedLoad()
    return sdSteps(2,true)+modes+`<div class="sdHistHead"><h2>比較履歴 <small>SAVED COMPARISONS</small></h2><a class="sdInlineLink" href="${h(route(18,{flow:get('flow')||started(),hist:null},true))}">条件設定に戻る ›</a></div>`+
      (saved.length?`<div class="sdHistList">`+saved.map((s,i)=>`<div class="sdHistItem"><div class="sdHistMain"><b>${h(s.topShop||'—')} <span>${s.topNet!=null?money(s.topNet):'—'}</span></b><small>${h((s.method==='mail'?'郵送':'店頭')+'買取 ／ '+(s.regionLabel||''))}　${h(sdFmtDay(Date.parse(s.at)))}</small><small>${h((s.items||[]).map(x=>x.n+'×'+x.qty).join(' / '))}</small></div><button type="button" class="sdHistDel" data-cmpdel="${i}" aria-label="削除">${sdIco.trash}</button></div>`).join('')+`</div>`:`<div class="sdEmpty"><b>保存した比較はまだありません</b><p>比較結果の「この結果を保存」から保存できます。</p></div>`)
  }
  const ownedOptions=owned.filter(p=>!qtyMap.has(p.id))
  const addPanel=`<div class="sdAddPanel${sdUi.addOpen||!selectedLines.length?' open':''}" id="sdAddPanel">`+
    `<div class="sdAddHead"><b>在庫から商品を追加</b><span class="sdSearch sm"><span class="sdSIco">${sdIco.search}</span><input type="search" id="sdAddSearch" placeholder="カード名・番号で検索" aria-label="追加する商品を検索"></span></div>`+
    (ownedOptions.length?ownedOptions.map(p=>{const o=sdOwnInfo(p);return `<div class="sdAddRow" data-sdsearch="${h([p.n,p.c,p.r,p.s].filter(Boolean).join(' ').normalize('NFKC').toLowerCase())}">${sdThumb(p,'add')}<div class="sdAddMain"><b>${sdNameHtml(p)}</b><small>${h(sdCodeOf(p))}${p.r?' ／ '+h(p.r):''}　在庫 ${o.unalloc}${sdUnitWord(p)}</small></div><button type="button" class="sdAddBtn" data-sdadd="${h(p.id)}">＋ 追加</button></div>`}).join(''):`<p class="sdNoteLine">追加できる在庫がありません</p>`)+
  `</div>`
  const selRows=selectedLines.length?selectedLines.map(({p,qty},i)=>{
    const o=sdOwnInfo(p)
    return `<div class="sdCmpRow" data-cmprow="${h(p.id)}">`+
      `<span class="sdCmpChk on" aria-hidden="true">${sdIco.check}</span>`+
      sdThumb(p,'cmp')+
      `<div class="sdCmpName"><b>${sdNameHtml(p)}</b><small><span>${h(sdCodeOf(p))}</span>${sdRarHtml(p.r)}</small></div>`+
      `<div class="sdCmpQty"><button type="button" class="sdQtyBtn" data-sdcmqq="${h(p.id)}" data-d="-1" aria-label="数量を減らす">−</button><b>${qty}</b><button type="button" class="sdQtyBtn" data-sdcmqq="${h(p.id)}" data-d="1" aria-label="数量を増やす">＋</button></div>`+
      `<button type="button" class="sdCmpRm" data-sdrm="${h(p.id)}" aria-label="${h(p.n)} を削除">×</button>`+
    `</div>`
  }).join(''):`<p class="sdNoteLine sdCmpEmpty">比較する商品がまだありません。下の「＋ 商品を追加」から在庫を選んでください。</p>`
  const totalUnits=selectedLines.reduce((s,x)=>s+x.qty,0)
  const unitLabel=selectedLines.length&&selectedLines.every(x=>sdUnitWord(x.p)==='枚')?'枚':'点'
  // shop options for selected lines
  let shopSet=new Set()
  if(shopFilter)shopSet.add(shopFilter)
  for(const {p} of selectedLines){const x=sdOffersFor(p,method,regions,'');for(const o of [...x.valid,...x.refs]){const n=SHOPS[o[0]]?.[0];if(n)shopSet.add(n)}}
  const shopOpts=['対象地域の全店舗',...[...shopSet].sort((a,b)=>a.localeCompare(b,'ja'))]
  const exp=sdExpense(method)
  const fieldsDef=sdExpDefs[method==='mail'?'mail':'bring']
  const regionDefs=[['愛知','愛知'],['大阪','大阪'],['東京','東京'],['その他','その他']]
  const hiddenQs=owned.map(p=>`<input type="hidden" id="sdQ_${h(p.id)}" name="q${h(p.id)}" value="${qtyMap.get(p.id)||0}">`).join('')
  const body=`<form class="flow sdForm" id="sdForm18">`+
    hiddenQs+
    `<input type="hidden" name="regions" id="sdRegionsInput" value="${h(regions.join(','))}">`+
    `<input type="hidden" name="method" value="${h(method)}">`+
    `<section class="sdSec"><div class="sdSecHead"><span class="sdSecNo">01</span><div class="sdSecTtl"><small>TARGET CARDS</small><b>比較する商品</b></div><span class="sdSecEn">COMPARE LIST</span></div>`+
    `<div class="sdPanel sdCmpPanel"><button type="button" class="sdAddToggle" data-sdtoggleadd>＋ 商品を追加</button>${addPanel}`+
    `<div class="sdCmpList">${selRows}</div>`+
    `<div class="sdCmpFoot"><span class="sdCmpTotal">${sdIco.layers}<span>合計<small><b>${selectedLines.length}</b>件 / <b>${totalUnits}</b>${unitLabel}</small></span></span><button type="button" class="sdClearAll" data-sdclearall>${sdIco.trash} すべて削除</button></div>`+
    `</div></section>`+
    `<section class="sdSec"><div class="sdSecHead"><span class="sdSecNo">02</span><div class="sdSecTtl"><small>TARGET / METHOD</small><b>比較対象</b></div><span class="sdSecEn">CONDITION</span></div>`+
    `<div class="sdPanel">`+
      `<div class="sdFieldRow"><span class="sdFieldIco">${sdIco.tag}</span><span class="sdFieldLbl">売却方法</span><div class="sdSeg" role="group" aria-label="売却方法">${['bring','mail','flea'].map(m=>`<button type="button" class="sdSegBtn${method===m?' on':''}" data-sdmethod="${m}"${m==='flea'?' disabled aria-disabled="true" title="フリマは価格データ未取得のため比較対象外"':''}>${m==='bring'?sdIco.cart+' ':'mail'?sdIco.receipt+' ':''}${methods[m]}</button>`).join('')}</div></div>`+
      `<div class="sdFieldRow"><span class="sdFieldIco">${sdIco.pin}</span><span class="sdFieldLbl">対象地域</span><div class="sdRegionChecks" role="group" aria-label="対象地域">${regionDefs.map(([v,l])=>`<button type="button" class="sdRegionBtn${regions.includes(v)?' on':''}" data-sdregion="${v}" aria-pressed="${regions.includes(v)}"><i>${regions.includes(v)?sdIco.check.replace('width="16" height="16"','width="11" height="11"'):''}</i>${l}</button>`).join('')}</div></div>`+
      `<div class="sdFieldRow"><span class="sdFieldIco">${sdIco.shop}</span><span class="sdFieldLbl">対象店舗</span><div class="sdSelectWrap"><select name="shopName" aria-label="対象店舗">${shopOpts.map(o=>`<option value="${o==='対象地域の全店舗'?'':h(o)}" ${(shopFilter||'')===(o==='対象地域の全店舗'?'':o)?'selected':''}>${h(o)}</option>`).join('')}</select><span class="sdChevIco" aria-hidden="true">⌄</span></div></div>`+
    `</div></section>`+
    `<section class="sdSec"><div class="sdSecHead"><span class="sdSecNo">03</span><div class="sdSecTtl"><small>EXPENSES</small><b>経費設定</b></div><span class="sdSecEn">（任意）</span></div>`+
    `<div class="sdPanel"><div class="sdSeg sdSegWide" role="group" aria-label="経費の売却方法">${['bring','mail','flea'].map(m=>`<button type="button" class="sdSegBtn${method===m?' on':''}" data-sdmethod="${m}"${m==='flea'?' disabled aria-disabled="true"':''}>${m==='bring'?sdIco.cart+' ':m==='mail'?sdIco.receipt+' ':''}${methods[m]}</button>`).join('')}</div>`+
    `<div class="sdExpList">`+fieldsDef.map(([k,label])=>`<label class="sdExpRow"><span class="sdExpLbl">${sdExpIco(k)} ${label}</span><span class="sdExpInput"><input type="number" name="${k}" min="0" step="1" inputmode="numeric" placeholder="未入力" value="${h(draft[k]??'')}"><em>円</em></span></label>`).join('')+`</div>`+
    `<p class="sdNoteLine">ⓘ 未入力の項目は 0 として計算されます（未入力と ¥0 を区別）</p>`+
    `<div class="sdBlack sdExpBlack"><span>経費合計（${method==='mail'?'郵送':'店頭'}）</span><b id="sdExpTotal">${money(exp.total)}</b></div>`+
    `</div>`+
    `<details class="sdDetailOpt"><summary>${sdIco.sliders} 詳細条件（価格条件・表示・並び替えなど）</summary><div class="sdDetailBody">`+
      `<label class="sdOptRow"><span>並び替え</span><select name="sortby" aria-label="並び替え"><option value="net" ${(draft.sortby||'net')==='net'?'selected':''}>最終手取りが高い順</option><option value="gross" ${draft.sortby==='gross'?'selected':''}>買取合計が高い順</option></select></label>`+
      `<p class="sdNoteLine">価格条件：取得した最新買取表の価格（新しい買取表が届くまで有効。72時間を超えた価格は「MM/DD 時点」表示）。確定価格（受付・条件確認済み）と参考価格（未確認・対象外／減額可能性）を区別して表示します。5倍超の価格差は集計から除外します。</p>`+
    `</div></details></section>`+
    `<div class="sdDock sdDock18"><button type="submit" class="sdCta sdCompareCta">${sdIco.search} この条件で比較する <span aria-hidden="true">›</span></button></div>`+
  `</form>`
  return sdSteps(2,true)+modes+body
}
function sdExpIco(k){return k==='travel'?sdIco.cart:k==='parking'?sdIco.pin:k==='postage'?sdIco.receipt:k==='feeM'?sdIco.coin:sdIco.tag}

/* ---------- cm=19 : SELL COMPARE RESULT ---------- */
function sdCompareModel(){
  const lines=selected().filter(l=>byId.get(l.id))
  const method=draft.method==='mail'?'mail':'bring'
  const regions=sdRegions()
  const shopFilter=String(draft.shopName||'').trim()
  const sortby=draft.sortby==='gross'?'gross':'net'
  const exp=sdExpense(method)
  const shopMap=new Map()
  const add=(o,kind,i)=>{
    const name=SHOPS[o[0]]?.[0]||'店舗不明'
    let s=shopMap.get(name);if(!s){s={name,items:{}};shopMap.set(name,s)}
    const cur=s.items[i]
    if(!cur||(kind==='valid'&&cur.kind!=='valid')||(cur.kind===kind&&o[2]>cur.o[2]))s.items[i]={o,kind,price:o[2]}
  }
  lines.forEach((l,i)=>{
    const p=byId.get(l.id);if(!p)return
    const x=sdOffersFor(p,method,regions,shopFilter)
    x.valid.forEach(o=>add(o,'valid',i))
    x.refs.forEach(o=>add(o,'ref',i))
  })
  const rows=[...shopMap.values()].map(s=>{
    const items=s.items,keys=Object.keys(items)
    const covered=keys.length
    let total=0,refCount=0,validCount=0,cost=0,costKnown=true,limitIssue=false
    const detail=lines.map((l,i)=>{
      const it=items[i],p=byId.get(l.id)
      if(!it)return {l,p,covered:false}
      total+=it.price*l.qty
      if(it.kind==='valid')validCount++;else refCount++
      if(l.cost==null)costKnown=false;else cost+=l.cost
      const meta=meta36(it.o)||{}
      const lim=Number(meta.limit)
      if(Number.isFinite(lim)&&lim>0&&l.qty>lim)limitIssue=true
      return {l,p,covered:true,o:it.o,kind:it.kind,price:it.price,meta}
    })
    const allCovered=covered===lines.length
    const net=total-exp.total
    const profit=costKnown&&covered>0?net-cost:null
    const rate=costKnown&&cost>0&&profit!=null?profit*100/cost:null
    const warn=allCovered?(limitIssue?'一部減額あり':'全品買取可'):'一部対象外あり'
    const priceState=refCount>0?'参考価格':'確定価格'
    return {name:s.name,total,net,cost:costKnown?cost:null,profit,rate,covered,allCovered,validCount,refCount,limitIssue,warn,priceState,detail}
  })
  rows.sort((a,b)=>sortby==='gross'?(b.total-a.total||b.net-a.net||Number(b.allCovered)-Number(a.allCovered)):(b.net-a.net||b.total-a.total||Number(b.allCovered)-Number(a.allCovered)))
  return {lines,method,regions,shopFilter,sortby,exp,rows}
}
function sdMethodShopCount(method,lines,shopFilter){
  const set=new Set()
  for(const l of lines){const p=byId.get(l.id);if(!p)continue;const x=sdOffersFor(p,method,[],shopFilter);for(const o of [...x.valid,...x.refs]){const n=SHOPS[o[0]]?.[0];if(n)set.add(n)}}
  return set.size
}
function sellC2(){
  const lines=selected().filter(l=>byId.get(l.id))
  if(!lines.length)return sdSteps(3,true)+`<div class="sdEmpty"><b>比較する商品が選択されていません</b><p>条件設定から商品を追加してください。</p><a class="sdPurpleBtn" href="${h(route(18,{flow:get('flow')||started()},true))}">条件設定へ</a></div>`
  const model=sdCompareModel()
  const rows=model.rows
  const selName=(draft.selShop&&rows.some(r=>r.name===draft.selShop))?draft.selShop:(rows[0]?.name||'')
  const sel=rows.find(r=>r.name===selName)||null
  const method=model.method
  const count=sum(lines,l=>l.qty)
  const unitLabel=lines.every(l=>sdUnitWord(byId.get(l.id))==='枚')?'枚':'点'
  const justSaved=sessionStorage.getItem('cm44-cmp-saved-just')==='1'
  if(justSaved)sessionStorage.removeItem('cm44-cmp-saved-just')
  const latestOfferStamp=()=>{
    let t=0
    for(const r of rows)for(const d of r.detail){if(d.covered){const ts=Math.max(R3Prices.stamp(d.o)||0,Date.parse(d.meta?.checkedAt||d.meta?.checked||0)||0);if(ts>t)t=ts}}
    return t||Date.now()
  }
  const summary=sel?`<div class="sdResult" data-bg="RESULT">`+
    `<div class="sdResGrid">`+
      `<div class="sdResCell"><small>${sdIco.coin} 買取合計</small><b>${money(sel.total)}</b></div>`+
      `<div class="sdResCell"><small>⊖ 経費合計</small><b>${money(model.exp.total)}</b></div>`+
      `<div class="sdResCell sdResNet"><small>☺ 最終手取り（試算）</small><b>${money(sel.net)}</b></div>`+
      `<div class="sdResCell sdResProfit"><small>↗ 利益（試算）</small><b class="${(sel.profit||0)>0?'gain':(sel.profit||0)<0?'loss':''}">${sel.profit==null?'未算出':sdSigned(sel.profit)}</b><em>${sel.rate!=null?'（利益率 '+(sel.rate>0?'+':'')+sel.rate.toFixed(1)+'%）':'（原価未確定）'}</em></div>`+
    `</div></div>`:`<div class="sdResult sdResultEmpty" data-bg="RESULT"><p class="sdNoteLine">選択条件に合う確定・参考価格がありません。条件を変更してください。</p></div>`
  const mBring=sdMethodShopCount('bring',lines,model.shopFilter),mMail=sdMethodShopCount('mail',lines,model.shopFilter)
  const tabs=`<div class="sdMTabs" role="group" aria-label="売却方法別">`+
    `<button type="button" class="sdMTab${method==='bring'?' on':''}" data-cmpmethod="bring">${sdIco.shop} 店頭買取（${mBring}店）</button>`+
    `<button type="button" class="sdMTab${method==='mail'?' on':''}" data-cmpmethod="mail">${sdIco.receipt} 郵送買取（${mMail}店）</button>`+
    `<button type="button" class="sdMTab" disabled aria-disabled="true" title="フリマは公開買取価格データがないため比較対象外">${sdIco.cart} フリマ販売（対象外）</button>`+
  `</div>`
  const sortLabel=model.sortby==='gross'?'買取合計が高い順':'最終手取りが高い順'
  const rankRows=rows.length?rows.map((r,i)=>{
    const isSel=r.name===selName
    return `<button type="button" class="sdRankRow${isSel?' sel':''}${r.allCovered?'':' partial'}${r.priceState==='確定価格'?'':' ref'}" data-sdshop="${h(r.name)}" aria-pressed="${isSel}">`+
      `<span class="sdRankNo"><b>${i+1}</b>${sdCrown(i)}<i></i></span>`+
      `<span class="sdRankTop"><b class="sdRankName">${h(r.name)}</b><span class="sdRankBadges"><i class="sdBadgeWarn ${r.allCovered?'ok':'off'}">${h(r.warn)}</i><i class="sdBadgePrice ${r.priceState==='確定価格'?'ok':'ref'}">${r.priceState==='確定価格'?'✓ ':''}${h(r.priceState)}</i></span></span>`+
      `<span class="sdRankMetrics">`+
        `<span class="sdRankCell"><small>買取合計</small><b>${money(r.total)}</b></span>`+
        `<span class="sdRankCell"><small>経費</small><b>${money(model.exp.total)}</b></span>`+
        `<span class="sdRankCell sdRankNet"><small>最終手取り</small><b>${money(r.net)}</b></span>`+
        `<span class="sdRankCell sdRankProfit"><small>利益率</small><b class="${(r.profit||0)>0?'gain':(r.profit||0)<0?'loss':''}">${r.profit==null?'未算出':sdSigned(r.profit)}</b><em>${r.rate!=null?(r.rate>0?'+':'')+r.rate.toFixed(1)+'%':'—'}</em></span>`+
      `</span>`+
      `<span class="sdRankChev" aria-hidden="true">›</span>`+
    `</button>`
  }).join(''):`<p class="sdNoteLine">該当する店舗がありません。条件を変更してください。</p>`
  const detailRows=sel?sel.detail.map(d=>{
    if(!d.covered)return `<div class="sdDetailRow off"><span class="sdDetailName">${sdThumb(d.p,'detail')}<span><b>${sdNameHtml(d.p)}</b><small>${h(sdCodeOf(d.p))}${d.p.r?' ／ '+h(d.p.r):''}</small></span></span><span>${d.l.qty}</span><span>対象外</span><span>—</span></div>`
    return `<div class="sdDetailRow"><span class="sdDetailName">${sdThumb(d.p,'detail')}<span><b>${sdNameHtml(d.p)}</b><small>${h(sdCodeOf(d.p))}${d.p.r?' ／ '+h(d.p.r):''}</small></span></span><span>${d.l.qty}</span><span class="sdDetailPrice">${money(d.price)}<em class="sdPKind ${d.kind==='valid'?'ok':'ref'}">${d.kind==='valid'?'確定':'参考'}</em>${d.kind==='valid'&&R3Prices.stale(d.o)?staleTag(d.o):''}</span><span><b>${money(d.price*d.l.qty)}</b></span></div>`
  }).join(''):''
  const condBox=`<section class="sdCondBox"><h3>選択した条件</h3>`+
    `<div class="sdCondRow"><span>${sdIco.cart}</span><small>売却方法</small><b>${method==='mail'?'郵送買取':'店頭買取'}</b></div>`+
    `<div class="sdCondRow"><span>${sdIco.pin}</span><small>地域</small><b>${model.regions.length?model.regions.map(h).join('・'):'全国'}${method==='mail'?'（郵送は全国対象）':''}</b></div>`+
    `<div class="sdCondRow"><span>${sdIco.shop}</span><small>対象店舗</small><b>${rows.length?rows.map(r=>h(r.name)).join(' / '):'該当なし'}</b></div>`+
    `<div class="sdCondRow"><span>${sdIco.coin}</span><small>経費（${method==='mail'?'郵送':'店頭'}）</small><b>${model.exp.items.map(x=>`${h(x.label)}：${x.raw===''?'未入力':money(x.n)}`).join(' / ')}</b></div>`+
  `</section>`
  const disclaimer=`<div class="sdDisc"><p>※本結果は各店舗の公開情報をもとにした参考比較・試算です。<br>実際の買取価格・受付条件は店舗により変動し、買取受付の終了・価格変更・数量制限・状態による減額が発生する場合があります。<br>売却前に必ず各店舗で最新情報をご確認ください。</p><span class="sdStamp">${sdIco.cal}<span><small>価格取得日時</small><b>${sdFmtDay(latestOfferStamp())}</b></span></span></div>`
  const actions=`<div class="sdResActions"><button type="button" class="sdGhostBtn sdBackBtn" data-sdback>‹ 前の画面に戻る</button><button type="button" class="sdDarkBtn${justSaved?' saved':''}" data-cmpsave>${sdIco.save} ${justSaved?'保存しました ✓':'この結果を保存'}</button></div>`
  const topLinks=`<div class="sdTopLinks"><a href="${h(route(18,{flow:get('flow')||started(),hist:null},true))}">${sdIco.sliders} 条件を変更</a><a href="${h(route(18,{flow:get('flow')||started(),hist:'1'},true))}">${sdIco.history} 比較履歴</a></div>`
  return sdSteps(3,true)+topLinks+summary+tabs+
    `<div class="sdRankHead"><h2>売却先ランキング <small>（${sortLabel}）</small></h2><select class="sdRankSort" data-sdact="sort" aria-label="並び替え"><option value="net" ${model.sortby==='net'?'selected':''}>並び替え：最終手取りが高い順</option><option value="gross" ${model.sortby==='gross'?'selected':''}>並び替え：買取合計が高い順</option></select></div>`+
    `<div class="sdRankList">${rankRows}</div>`+
    `<div class="sdLegend"><span class="ok">✓ 確定価格</span> ＝ 受付・条件確認済み <i>|</i> <span class="ref">参考価格</span> ＝ 未確認・対象外／減額可能性</div>`+
    (sel?`<section class="sdDetailBox"><h3>商品の内訳 <small>（${count}${unitLabel}）</small></h3><div class="sdDetailCols"><span>商品名</span><span>数量</span><span>単価</span><span>小計</span></div>${detailRows}<div class="sdDetailTotal"><span>合計（${sel.covered===lines.length?count:sum(sel.detail.filter(d=>d.covered),d=>d.l.qty)}${unitLabel}）</span><b>${money(sel.total)}</b></div></section>`:'')+
    condBox+actions+disclaimer
}

function sellHead(kind){return sdHead(kind)}
function sellPage(n){
  if(n===15)return sellS1()
  if(n===16)return sellS2()
  if(n===17)return sellS3()
  if(n===18)return sellC1()
  return sellC2()
}

/* ---------- interactions ---------- */
function sdCount15(){
  const el=app.querySelector('#sdSelCount')
  if(el)el.textContent=String(app.querySelectorAll('.sdRow .sdChk:checked').length)
}
function sdFilter15(){
  const q=(app.querySelector('#sdSearch15')?.value||'').normalize('NFKC').toLowerCase().trim()
  const active=app.querySelector('.sdChip.active')?.dataset.sdtitle||''
  let shown=0
  app.querySelectorAll('#sdList15 .sdRow').forEach(row=>{
    const okQ=!q||(row.dataset.search||'').includes(q)||row.dataset.search.split(/\s+/).some(w=>w.includes(q))
    const okT=!active||row.dataset.grp===active
    row.hidden=!(okQ&&okT)
    if(!row.hidden)shown++
  })
  const empty=app.querySelector('#sdListEmpty');if(empty)empty.hidden=shown>0
}
function sdSync16(){
  const lines=selected();let total=0
  lines.forEach((l,i)=>{
    const inp=app.querySelector(`[name="price${i}"]`)
    const p=inp?Math.max(0,Number(inp.value)||0):0
    l.price=p;const lt=p*l.qty;total+=lt
    const el=app.querySelector(`[data-sdlinetotal="${i}"]`);if(el)el.textContent=money(lt)
  })
  const t=app.querySelector('#sdBuySum16');if(t)t.textContent=money(total)
  const sum=['travel','shipping','fee','extra'].reduce((s,k)=>s+(sdNumOf(app.querySelector(`[name="${k}"]`)?.value)||0),0)
  const hid=app.querySelector('#sdExpense');if(hid)hid.value=String(sum)
  const es=app.querySelector('#sdExpSum16');if(es)es.textContent=money(sum)
  draft.expense=String(sum)
}
function sdSync17(){
  const lines=selected();let total=0,exp=0,cost=0
  lines.forEach((l,i)=>{
    const inp=app.querySelector(`[name="price${i}"]`)
    const p=inp?Math.max(0,Number(inp.value)||0):(l.price||0)
    l.price=p;const lt=p*l.qty;total+=lt;exp+=(l.expense||0);cost+=(l.cost||0)
    const el=app.querySelector(`[data-sdlinetotal17="${i}"]`);if(el)el.textContent=money(lt)
  })
  const pr=total-exp-cost
  const set=(id,v)=>{const e=app.querySelector(id);if(e)e.textContent=v}
  set('#sdT17Buy',money(total));set('#sdT17Exp',money(exp));set('#sdT17Cost',money(cost));set('#sdT17Head',money(total))
  const pe=app.querySelector('#sdT17Profit');if(pe){pe.textContent=sdSigned(pr);pe.className=pr>0?'gain':pr<0?'loss':''}
}
function sdSyncC1(){
  let sum=0
  const method=app.querySelector('#sdForm18 [name="method"]')?.value==='mail'?'mail':'bring'
  sdExpDefs[method].forEach(([k])=>{const inp=app.querySelector(`#sdForm18 [name="${k}"]`);const n=sdNumOf(inp?.value);if(n!=null)sum+=n})
  const el=app.querySelector('#sdExpTotal');if(el)el.textContent=money(sum)
}
function sdSetQty(i,delta){
  const lines=selected(),l=lines[i];if(!l)return
  const p=byId.get(l.id);const inv=p&&invPeek(p);if(!inv)return
  const max=Math.max(1,invTotals(inv).unalloc)
  const next=Math.max(1,Math.min(max,l.qty+delta))
  if(next===l.qty)return
  const tmp=structuredClone(ledger)
  let alloc;try{alloc=allocation(tmp,{id:l.id,qty:next})}catch(err){alert(err.message);return}
  l.qty=next;l.cost=alloc.cost;l.breakdown=alloc.breakdown
  sdCapture();sdPersist()
  const y=scrollY;render();scrollTo(0,y)
}
function sdCmpSetQty(id,delta){
  sdCapture()
  const p=byId.get(id),inv=p&&invPeek(p);if(!p||!inv)return
  const max=Math.max(1,invTotals(inv).unalloc)
  const cur=Math.max(0,Math.floor(+draft['q'+id]||0))
  const next=Math.max(1,Math.min(max,cur+delta))
  draft['q'+id]=String(next)
  draft.lines=sdOwned().filter(x=>+draft['q'+x.id]>0).map(x=>({id:x.id,qty:Math.max(1,+draft['q'+x.id])}))
  sdPersist();const y=scrollY;render();scrollTo(0,y)
}
function sdCmpAdd(id){
  sdCapture()
  const p=byId.get(id),inv=p&&invPeek(p);if(!p||!inv)return
  const max=Math.max(1,invTotals(inv).unalloc)
  draft['q'+id]=String(Math.min(max,1))
  draft.lines=sdOwned().filter(x=>+draft['q'+x.id]>0).map(x=>({id:x.id,qty:Math.max(1,+draft['q'+x.id])}))
  sdUi.addOpen=true;sdPersist();const y=scrollY;render();scrollTo(0,y)
}
function sdCmpRemove(id){
  sdCapture();draft['q'+id]='0'
  draft.lines=sdOwned().filter(x=>+draft['q'+x.id]>0).map(x=>({id:x.id,qty:Math.max(1,+draft['q'+x.id])}))
  sdPersist();const y=scrollY;render();scrollTo(0,y)
}
function sdSavedLoad(){try{const a=JSON.parse(localStorage.getItem(SD_SAVE_KEY)||'[]');return Array.isArray(a)?a:[]}catch{return []}}
function sdSaveCurrent(){
  const model=sdCompareModel(),rows=model.rows
  if(!rows.length)return false
  const selName=(draft.selShop&&rows.some(r=>r.name===draft.selShop))?draft.selShop:rows[0].name
  const top=rows.find(r=>r.name===selName)||rows[0]
  const snap={
    at:new Date().toISOString(),
    method:model.method,
    regionLabel:model.regions.length?model.regions.join('・'):'全国',
    topShop:top.name,topNet:top.net,topTotal:top.total,
    expense:model.exp.total,
    items:model.lines.map(l=>({id:l.id,n:byId.get(l.id)?.n||'',qty:l.qty})),
    shops:rows.map(r=>({name:r.name,total:r.total,net:r.net,profit:r.profit,warn:r.warn,priceState:r.priceState}))
  }
  const a=sdSavedLoad();a.unshift(snap)
  try{localStorage.setItem(SD_SAVE_KEY,JSON.stringify(a.slice(0,30)));return true}catch{return false}
}
const sdHelpText=()=>page===15?'在庫から売却する商品を選んで「次へ」を押してください。数量は次の画面で変更できます。':page===16?'売却先・方法・単価・経費を入力してください。未入力の経費は0として計算されますが、入力済みの¥0とは区別されます。':page===17?'内容を確認して「売却を登録（完了）」を押すと、在庫が減算され売却履歴に登録されます。':page===18?'比較する商品・売却方法・地域・経費を設定して「この条件で比較する」を押してください。': '店舗をタップすると、その店舗の商品内訳と手取りに切り替わります。確定価格と参考価格を確認してください。'
app.addEventListener('click',e=>{
  if(page<15||page>19)return
  const t=e.target
  if(t.closest('[data-sdhelp]')){alert(sdHelpText());return}
  const qb=t.closest('[data-sdqty]')
  if(qb){e.preventDefault();sdSetQty(Number(qb.dataset.sdqty),Number(qb.dataset.d));return}
  const cq=t.closest('[data-sdcmqq]')
  if(cq){e.preventDefault();sdCmpSetQty(cq.dataset.sdcmqq,Number(cq.dataset.d));return}
  const add=t.closest('[data-sdadd]')
  if(add){e.preventDefault();sdCmpAdd(add.dataset.sdadd);return}
  const rm=t.closest('[data-sdrm]')
  if(rm){e.preventDefault();sdCmpRemove(rm.dataset.sdrm);return}
  const tgl=t.closest('[data-sdtoggleadd]')
  if(tgl){e.preventDefault();const el=app.querySelector('#sdAddPanel');if(el){const open=el.classList.toggle('open');sdUi.addOpen=open}return}
  const clr=t.closest('[data-sdclearall]')
  if(clr){e.preventDefault();sdCapture();sdOwned().forEach(p=>draft['q'+p.id]='0');draft.lines=[];sdPersist();const y=scrollY;render();scrollTo(0,y);return}
  const chip=t.closest('.sdChip')
  if(chip&&page===15){e.preventDefault();app.querySelectorAll('.sdChip').forEach(c=>c.classList.toggle('active',c===chip));sdFilter15();return}
  const mb=t.closest('[data-sdmethod]')
  if(mb&&!mb.disabled){
    e.preventDefault()
    const v=mb.dataset.sdmethod
    if(page===18){sdCapture();draft.method=v;sdPersist();const y=scrollY;render();scrollTo(0,y);return}
    if(page===16){sdCapture();draft.method=v;sdPersist();const hid=app.querySelector('.sdForm [name="method"]');if(hid)hid.value=v;app.querySelectorAll('.sdSegBtn[data-sdmethod]').forEach(b=>b.classList.toggle('on',b.dataset.sdmethod===v));hid&&hid.dispatchEvent(new Event('change',{bubbles:true}));return}
  }
  const pb=t.closest('[data-sdpay]')
  if(pb&&page===16){
    e.preventDefault();const v=pb.dataset.sdpay;sdCapture();draft.payment=v;sdPersist()
    const hid=app.querySelector('.sdForm [name="payment"]');if(hid)hid.value=v
    app.querySelectorAll('[data-sdpay]').forEach(b=>{b.classList.toggle('on',b.dataset.sdpay===v);b.textContent=b.dataset.sdpay+(b.dataset.sdpay==='入金済み'&&v==='入金済み'?' ✓':'')})
    return
  }
  const rb=t.closest('[data-sdregion]')
  if(rb&&page===18){
    e.preventDefault();sdCapture()
    const v=rb.dataset.sdregion,hid=app.querySelector('#sdRegionsInput')
    const cur=(hid?.value||'').split(',').filter(Boolean)
    const i=cur.indexOf(v);if(i>=0)cur.splice(i,1);else cur.push(v)
    if(hid)hid.value=cur.join(',');draft.regions=cur.join(',');sdPersist()
    const on=cur.includes(v);rb.classList.toggle('on',on);rb.setAttribute('aria-pressed',String(on))
    rb.querySelector('i').innerHTML=on?sdIco.check.replace('width="16" height="16"','width="11" height="11"'):''
    return
  }
  const cm=t.closest('[data-cmpmethod]')
  if(cm&&!cm.disabled){e.preventDefault();draft.method=cm.dataset.cmpmethod;sdPersist();const y=scrollY;render();scrollTo(0,y);return}
  const sh=t.closest('[data-sdshop]')
  if(sh&&page===19){e.preventDefault();draft.selShop=sh.dataset.sdshop;sdPersist();const y=scrollY;render();scrollTo(0,y);return}
  if(t.closest('[data-cmpsave]')){e.preventDefault();if(sdSaveCurrent()){sessionStorage.setItem('cm44-cmp-saved-just','1');const y=scrollY;render();scrollTo(0,y)}else alert('保存できる比較結果がありません');return}
  const del=t.closest('[data-cmpdel]')
  if(del){e.preventDefault();const a=sdSavedLoad();a.splice(Number(del.dataset.cmpdel),1);localStorage.setItem(SD_SAVE_KEY,JSON.stringify(a));render();return}
  const bk=t.closest('[data-sdback]')
  if(bk){e.preventDefault();if(page===16&&get('flow')){location.assign(route(15,{flow:get('flow')},true))}else if(page===17&&get('flow')){location.assign(route(16,{flow:get('flow')},true))}else if(history.length>1)history.back();else location.assign(route(page===16?15:page===17?16:18,{flow:get('flow')||started()},true));return}
  if(t.closest('[data-sdclear]')){e.preventDefault();try{sessionStorage.removeItem(draftKey)}catch{};location.assign(route(15,{flow:started()},true));return}
})
app.addEventListener('input',e=>{
  if(page<15||page>19)return
  const tg=e.target
  if(tg.id==='sdSearch15'){sdFilter15();return}
  if(tg.id==='sdAddSearch'){const q=tg.value.normalize('NFKC').toLowerCase().trim();app.querySelectorAll('.sdAddRow').forEach(r=>{r.hidden=!!q&&!(r.dataset.sdsearch||'').includes(q)});return}
  if(page===16){
    if(/^price\d+$/.test(tg.name||'')){sdSync16();return}
    if(['travel','shipping','fee','extra'].includes(tg.name)){sdSync16();return}
  }
  if(page===17&&/^price\d+$/.test(tg.name||'')){sdSync17();return}
  if(page===18&&tg.name&&['travel','parking','other','postage','packing','feeM','otherM'].includes(tg.name)){sdSyncC1();return}
})
app.addEventListener('change',e=>{
  if(page<15||page>19)return
  const tg=e.target
  if(page===15&&tg.classList&&tg.classList.contains('sdChk')){
    const row=tg.closest('.sdRow');if(!row)return
    const id=row.dataset.id,hid=app.querySelector('#sdQ_'+id),on=tg.checked
    if(hid)hid.value=on?'1':'0'
    row.classList.toggle('on',on);draft['q'+id]=on?'1':'0';sdPersist();sdCount15();return
  }
  if(page===16&&tg.name==='dest'){sdCapture();draft.dest=tg.value;sdPersist();return}
  if(page===18&&tg.name==='shopName'){sdCapture();draft.shopName=tg.value;sdPersist();return}
  if(page===18&&tg.name==='sortby'){sdCapture();draft.sortby=tg.value;sdPersist();return}
  if(page===19&&tg.dataset&&tg.dataset.sdact==='sort'){draft.sortby=tg.value;sdPersist();const y=scrollY;render();scrollTo(0,y);return}
  if(page===18&&tg.id==='proofFile')return
})
// ===== MULTI STORE SELL (cm=20..25) : ideal design =====
const MS_STEPS=[
 {h1:'複数店舗売却',en:'MULTI SELL',label:'商品選択',sEn:'SELECT',ghost:'MULTI',sub:'在庫から売却したい商品を選んで、店舗ごと<br>に振り分けできます'},
 {h1:'店舗振り分け',en:'ALLOCATION',label:'店舗振り分け',sEn:'ALLOCATE',ghost:'ALLOCATE',sub:'売却する店舗ごとに、数量を手動で振り分け<br>てください'},
 {h1:'売却ルート確認',en:'ROUTE / ALLOCATION',label:'売却ルート確認',sEn:'ROUTE',ghost:'ROUTE',sub:'自分で決めた売却先の振り分けを確認し、合<br>計と内訳を見ます'},
 {h1:'経費設定',en:'EXPENSES',label:'経費設定',sEn:'EXPENSES',ghost:'EXPENSES',sub:'売却方法ごとの経費を入力し、確定した金額<br>で利益を計算します'},
 {h1:'利益確認',en:'PROFIT MATCHING',label:'利益確認',sEn:'PROFIT',ghost:'PROFIT',sub:'振り分けプランで利益を見込み計算します'},
 {h1:'プラン比較',en:'PLAN COMPARISON',label:'プラン比較',sEn:'COMPARE',ghost:'PLAN',sub:'作成した売却プランを比較して、プランを保<br>存できます'}
]
const msPad2=n=>String(n).padStart(2,'0')
const msNum=v=>{const s=String(v??'').trim();if(s==='')return null;const n=Number(s);return Number.isFinite(n)&&n>=0?Math.round(n):null}
const msIco={
 car:'<svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true"><path d="M4 14l1.8-5.2A2 2 0 0 1 7.7 7.5h8.6a2 2 0 0 1 1.9 1.3L20 14v4h-2v-1.5H6V18H4z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><circle cx="7.5" cy="14" r="1.2" fill="currentColor"/><circle cx="16.5" cy="14" r="1.2" fill="currentColor"/></svg>',
 park:'<svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true"><rect x="4.5" y="4.5" width="15" height="15" rx="3" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M10 16.5V8h2.6a2.6 2.6 0 0 1 0 5.2H10" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>',
 mail:'<svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true"><rect x="3.5" y="5.5" width="17" height="13" rx="2.2" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="m4.5 7 7.5 6 7.5-6" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/></svg>',
 box:'<svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true"><path d="M4.5 8 12 4.5 19.5 8v8L12 19.5 4.5 16z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><path d="M4.5 8 12 11.5 19.5 8M12 11.5v8" fill="none" stroke="currentColor" stroke-width="1.5"/></svg>',
 grid:'<svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true"><rect x="5" y="5" width="14" height="14" rx="2.5" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M5 10h14M5 14h14M10 5v14M14 5v14" stroke="currentColor" stroke-width="1.1"/></svg>',
 bank:'<svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true"><path d="M4 9.5 12 5l8 4.5M5.5 10v7M10 10v7M14 10v7M18.5 10v7M4 18.5h16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>',
 shared:'<svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true"><circle cx="12" cy="6.5" r="2.2" fill="none" stroke="currentColor" stroke-width="1.6"/><circle cx="6.5" cy="16.5" r="2.2" fill="none" stroke="currentColor" stroke-width="1.6"/><circle cx="17.5" cy="16.5" r="2.2" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M12 8.8v3.4M10.7 13.4 7.8 15.2M13.3 13.4l2.9 1.8" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>'
}
const msExpIcoOf=k=>({travel:msIco.car,parking:msIco.park,other:msIco.grid,postage:msIco.mail,packing:msIco.box,feeM:msIco.bank,otherM:msIco.grid})[k]||msIco.grid
const MS_EXP={bring:[['travel','交通費','TRANSPORT'],['parking','駐車場代','PARKING'],['other','その他経費','OTHER']],mail:[['postage','送料','SHIPPING'],['packing','梱包費','PACKING'],['feeM','振込手数料','TRANSFER FEE'],['otherM','その他経費','OTHER']]}
const msBadgeCls=st=>st==='確定'?'ok':st==='参考'?'ref':st==='未入力'?'none':st==='未振り分け'?'none':st==='配分超過'?'warn':st==='未配分'?'warn':'none'
const msSigned=x=>x==null||!Number.isFinite(x)?'—':(x>0?'+':x<0?'−':'')+'¥'+Math.abs(Math.round(x)).toLocaleString('ja-JP')

/* ---------- header / steps ---------- */
function msHead(n){
  const s=MS_STEPS[n-20]||MS_STEPS[0]
  return `<header class="sdHead msHead" data-ghost="${s.ghost}">`+
    `<div class="sdBrandRow"><a class="sdBrand" href="${h(route(1))}"><i class="sdSq" aria-hidden="true"></i><span><b>CARD MARKET</b><small>TRADING CARD PRICE &amp; INVENTORY</small></span></a>`+
    `<span class="sdTools"><a href="${h(route(56))}" aria-label="検索">${sdIco.search}</a><a href="market-alert.html" aria-label="通知">${sdIco.bell}</a></span></div>`+
    `<div class="sdHeadMain"><div class="sdHeadLeft"><h1>${h(s.h1)}</h1><b class="sdHeadEn">${h(s.en)}</b><p class="sdHeadSub">${s.sub}</p></div>`+
    `<div class="sdStepBox"><small>STEP</small><div class="sdStepNum"><b>${n-19}</b><span>/6</span></div><strong>${h(s.label)}</strong><em>${h(s.sEn)}</em></div></div>`+
    `<button type="button" class="sdHelp" data-mshelp aria-label="ヘルプ">?</button></header>`
}
function msSteps(cur){
  return `<ol class="msSteps" aria-label="複数店舗売却 進行状況">`+MS_STEPS.map((s,i)=>{
    const n=i+1,state=n<cur?'done':n===cur?'cur':'todo'
    return `<li class="msStep ${state}"><i class="msStepNo">${state==='done'?sdIco.check:n}</i><span class="msStepT"><b>${h(s.label)}</b><small>${h(s.sEn)}</small></span></li>`
  }).join('')+`</ol>`
}
const msHelpText=()=>({20:'在庫から売却する商品を選ぶか、手動で追加して「次へ：店舗振り分け」を押してください。数量は商品ごとに指定できます。',21:'店舗ごとに数量を手動で振り分けてください。自動振り分けは行いません。店舗は追加できます。',22:'自分で決めた振り分けを確認します。店頭訪問ルートと郵送は分けて表示し、矢印では接続しません。確定価格と参考価格を確認してください。',23:'店舗別経費と共通経費を入力します。未入力は0円として扱わず、確定した金額だけで計算します。共通経費は配分と未配分残額を二重計上しません。',24:'買取見込合計・確定経費・ロット別原価から暫定利益を見込みます。利益率は原価基準です。買取価格が確定でも利益の確定は実売却登録後です。',25:'現在の振り分けプラン（Plan B）と1店舗にまとめた場合（Plan A）を比較します。プラン保存だけでは在庫・資金は変わりません。'}[page]||'');

/* ---------- shared helpers ---------- */
const msShopIdSet=name=>{const set=new Set();SHOPS.forEach((s,i)=>{if(s[0]===String(name||'').trim()&&name)set.add(i)});return set}
function msOffers(line,name,method){
  if(!line||line.manual)return {valid:[],refs:[]}
  const p=byId.get(line.id);if(!p)return {valid:[],refs:[]}
  const ids=msShopIdSet(name);if(!ids.size)return {valid:[],refs:[]}
  let x={valid:[],refs:[]};try{x=R3Prices.offers(p,{method:method==='mail'?'mail':'bring'})}catch{return {valid:[],refs:[]}}
  return {valid:(x.valid||[]).filter(o=>ids.has(o[0])),refs:(x.refs||[]).filter(o=>ids.has(o[0]))}
}
const msOfferStamp=o=>{if(!o)return 0;try{return Math.max(R3Prices.stamp(o)||0,Date.parse(meta36(o)?.checkedAt||meta36(o)?.checked||0)||0)}catch{return 0}}
function msPriceFor(line,name,method,raw){
  const has=raw!==undefined&&raw!==null&&String(raw).trim()!==''
  const x=msOffers(line,name,method)
  const vmax=x.valid.slice().sort((a,b)=>b[2]-a[2])[0],rmax=x.refs.slice().sort((a,b)=>b[2]-a[2])[0]
  if(!has){
    if(vmax)return {price:vmax[2],state:'確定',auto:true,o:vmax}
    if(rmax)return {price:rmax[2],state:'参考',auto:true,o:rmax}
    return {price:null,state:'未確定',auto:true,o:null}
  }
  const n=msNum(raw)
  if(n==null)return {price:null,state:'未確定',auto:false,o:null}
  const v=x.valid.find(o=>o[2]===n),r=x.refs.find(o=>o[2]===n)
  if(v)return {price:n,state:'確定',auto:false,o:v}
  if(r)return {price:n,state:'参考',auto:false,o:r}
  return {price:n,state:'参考',auto:false,o:null,manual:true}
}
function msStores(){
  const ids=Array.isArray(draft.msStoreIds)&&draft.msStoreIds.length?draft.msStoreIds:['A','B']
  return ids.map((id,i)=>({id,label:'店舗'+id,name:String(draft['msName_'+id]??'').trim(),method:draft['msMethod_'+id]==='mail'?'mail':'bring'}))
}
const msBaseLines=()=>Array.isArray(draft.original)&&draft.original.length?draft.original:selected()
const msLineName=l=>{if(l.manual)return h(l.name||'手動商品');const p=byId.get(l.id);return p?sdNameHtml(p):h(l.name||'—')}
const msLinePlain=l=>l.manual?(l.name||'手動商品'):(byId.get(l.id)?.n||'—')
const msLineThumb=(l,cls)=>{const p=l.manual?null:byId.get(l.id);return p?sdThumb(p,cls):`<span class="sdThumb ${cls}"><span class="art">手動</span></span>`}
const msLineSubHtml=l=>l.manual?'<small class="sdRowSub"><span>手動追加</span></small>':(()=>{const p=byId.get(l.id);return p?`<small class="sdRowSub"><span>${h(sdCodeOf(p))}</span>${sdRarHtml(p.r)}</small>`:''})()
const msUnitOf=(lines)=>lines.length&&lines.every(l=>{const p=byId.get(l.id);return p&&sdUnitWord(p)==='枚'})?'枚':'点'

/* ---------- STEP1 (cm=20) ---------- */
function msFilter20(){
  const q=(app.querySelector('#msSearch20')?.value||'').normalize('NFKC').toLowerCase().trim()
  const active=app.querySelector('.sdChip[data-mscat].active')?.dataset.mscat||''
  let shown=0
  app.querySelectorAll('#msList20 .msRow').forEach(row=>{
    const okQ=!q||(row.dataset.search||'').includes(q)||(row.dataset.search||'').split(/\s+/).some(w=>w.includes(q))
    const okC=!active||row.dataset.cat===active
    row.hidden=!(okQ&&okC);if(!row.hidden)shown++
  })
  const empty=app.querySelector('#msList20Empty');if(empty)empty.hidden=shown>0
}
function msSelUnitWord(){
  const owned=sdOwned(),picked=owned.filter(p=>(Number(draft['q'+p.id])||0)>0)
  const manual=Array.isArray(draft.msManual)?draft.msManual:[]
  if(!picked.length&&!manual.length)return '枚'
  const allSingle=picked.every(p=>sdUnitWord(p)==='枚')&&manual.every(m=>true)
  return allSingle?'枚':'点'
}
function msSync20(){
  const owned=sdOwned()
  let kinds=0,units=0
  app.querySelectorAll('#msList20 .msRow').forEach(row=>{
    const id=row.dataset.id,hid=row.querySelector('input[type=hidden]');if(!hid)return
    const q=Math.max(0,Number(hid.value)||0)
    const max=Number(hid.dataset.max)||1
    row.classList.toggle('on',q>0)
    const chk=row.querySelector('.msChk')
    if(chk){chk.classList.toggle('on',q>0);chk.setAttribute('aria-checked',String(q>0));chk.innerHTML=q>0?sdIco.check:''}
    const tag=row.querySelector('.msRowSelTag');if(tag)tag.textContent=q>0?'売却選択':''
    const qv=row.querySelector('[data-msqval]');if(qv)qv.textContent=String(q)
    const bar=row.querySelector('[data-msrowbar]');if(bar)bar.style.width=Math.min(100,Math.round(q*100/max))+'%'
    const txt=row.querySelector('[data-msrowtxt]');if(txt)txt.textContent=max+(sdUnitWord(byId.get(id))||'点')+'中'+q+(sdUnitWord(byId.get(id))||'点')+'選択'
    if(q>0){kinds++;units+=q}
    draft['q'+id]=String(q)
  })
  const manual=Array.isArray(draft.msManual)?draft.msManual:[]
  for(const m of manual){kinds++;units+=(Number(m.qty)||0)}
  const uword=msSelUnitWord()
  const set=(k,v)=>{app.querySelectorAll('[data-msout="'+k+'"]').forEach(e=>e.textContent=v)}
  set('kinds',String(kinds));set('units',String(units));set('unitWord',uword)
  sdPersist()
}
function msPage20(){
  const owned=sdOwned()
  const mode=draft.msMode==='manual'?'manual':'stock'
  const manual=Array.isArray(draft.msManual)?draft.msManual:[]
  const selQty=p=>Math.max(0,Number(draft['q'+p.id])||0)
  const toggles=`<div class="msToggle2">`+
    `<button type="button" class="msToggle${mode==='stock'?' on':''}" data-msact="mode" data-mode="stock"><b>▦ 在庫から選ぶ</b><small>在庫リストから選ぶ</small>${mode==='stock'?`<i class="msTick">${sdIco.check}</i>`:''}</button>`+
    `<button type="button" class="msToggle${mode==='manual'?' on':''}" data-msact="mode" data-mode="manual"><b>＋ 手動で追加</b><small>商品情報を入力する</small>${mode==='manual'?`<i class="msTick">${sdIco.check}</i>`:''}</button>`+
    `</div>`
  let stockBody=''
  if(mode==='stock'){
    if(!owned.length){
      stockBody=`<div class="msEmptyBox"><b>売却できる在庫がありません</b><p>先に在庫を登録すると、ここから売却する商品を選べます。</p><a class="sdPurpleBtn" href="${h(route(51))}">在庫を登録する</a></div>`
    }else{
      const rows=owned.map(p=>{
        const o=sdOwnInfo(p),max=Math.max(1,o.unalloc||o.remain),q=Math.min(max,selQty(p)),on=q>0
        const search=[p.n,p.c,p.r,p.s,TITLES[p.t],p.cond].filter(Boolean).join(' ')
        const cat=(p.y==='box'||p.y==='carton')?'box':p.y==='pack'?'pack':p.y==='single'?'single':(p.y==='psa'||p.y==='ars')?'graded':'other'
        const uw=sdUnitWord(p)
        const series=p.s||box36(p)?.set||''
        return `<div class="msRow${on?' on':''}" data-id="${h(p.id)}" data-cat="${cat}" data-search="${h(search.normalize('NFKC').toLowerCase())}">`+
          `<button type="button" class="msChk${on?' on':''}" data-mscheck="${h(p.id)}" role="checkbox" aria-checked="${on}" aria-label="${h(p.n)} を選択する">${on?sdIco.check:''}</button>`+
          sdThumb(p,'row')+
          `<div class="msRowMain"><div class="msRowTitle"><b class="sdRowName">${sdNameHtml(p)}</b>${sdRarHtml(p.r)}<span class="msRowSelTag">${on?'売却選択':''}</span></div>`+
            `<small class="sdRowSub"><span>${h(sdCodeOf(p))}</span></small>`+
            `<small class="sdRowSub2">${h(TITLES[p.t]||'')}${series?'／'+h(series):''}</small>`+
            `<span class="msStockBadge">▦ 在庫 ${max}${uw}</span></div>`+
          `<div class="msRowRight"><div class="msStepper"><button type="button" data-msq="${h(p.id)}" data-d="-1" aria-label="数量を減らす">−</button><b data-msqval="${h(p.id)}">${q}</b><button type="button" data-msq="${h(p.id)}" data-d="1" aria-label="数量を増やす">＋</button></div>`+
            `<div class="msBar"><i data-msrowbar="${h(p.id)}" style="width:${Math.min(100,Math.round(q*100/max))}%"></i></div>`+
            `<small data-msrowtxt="${h(p.id)}">${max}${uw}中${q}${uw}選択</small></div>`+
          `<input type="hidden" name="q${h(p.id)}" value="${q}" data-max="${max}">`+
        `</div>`
      }).join('')
      stockBody=`<div class="msSearchRow"><div class="sdSearch"><span class="sdSIco">${sdIco.search}</span><input type="search" id="msSearch20" placeholder="商品名・番号で検索" aria-label="商品名・番号で検索"></div><button type="button" class="msSearchBtn" data-msact="search20">検索</button></div>`+
        `<div class="sdChips msChips" role="group" aria-label="種別絞り込み">`+
          [['','すべて'],['box','BOX'],['pack','バラパック'],['single','シングル'],['graded','鑑定品']].map(([k,l])=>`<button type="button" class="sdChip msChipOn${k===''?' active':''}" data-mscat="${k}">${l}</button>`).join('')+
        `</div>`+
        `<div class="msList" id="msList20">${rows}</div><div class="sdListEmpty" id="msList20Empty" hidden>該当する在庫がありません</div>`
    }
  }else{
    const list=manual.length?manual.map(m=>`<div class="msManualItem">${msLineThumb(m,'row')}<div class="msManualMain"><b>${h(m.name)}</b><small>${m.qty}点 ／ 原価 ${m.cost==null?'未確定':money(m.cost)}</small></div><button type="button" class="msManualDel" data-msact="delmanual" data-id="${h(m.id)}" aria-label="削除">×</button></div>`).join(''):'<p class="sdNoteLine">手動で追加した商品はまだありません。</p>'
    stockBody=`<div class="msManualPanel"><div class="msManualForm">`+
      `<label class="msField"><span>商品名</span><input type="text" name="msManName" value="${h(draft.msManName||'')}" placeholder="例）シロナ SR"></label>`+
      `<div class="msTwoCol"><label class="msField"><span>数量</span><input type="number" name="msManQty" min="1" step="1" inputmode="numeric" value="${h(draft.msManQty??'1')}"></label>`+
      `<label class="msField"><span>原価合計（任意）</span><input type="number" name="msManCost" min="0" step="1" inputmode="numeric" value="${h(draft.msManCost??'')}" placeholder="未入力なら原価未確定"></label></div>`+
      `<button type="button" class="msAddManual" data-msact="addmanual">＋ 手動商品を追加</button>`+
      `</div><div class="msManualList">${list}</div><p class="sdNoteLine">ⓘ 手動追加の商品は在庫ロットを持たないため、原価を入力しない場合は原価未確定として利益を算出しません。</p></div>`
  }
  let k0=0,u0=0
  owned.forEach(p=>{const q=selQty(p);if(q>0){k0++;u0+=q}})
  manual.forEach(m=>{k0++;u0+=(Number(m.qty)||0)})
  const selBlack=`<div class="msSelBlack"><div class="msSelBlackTop"><div><b>選択中</b><small>在庫数量と売却選択数量は別表示</small></div>`+
    `<div class="msSelCounts"><b data-msout="kinds">${k0}</b><small>種類</small><b data-msout="units">${u0}</b><small data-msout="unitWord">${msSelUnitWord()}</small></div></div>`+
    `<div class="msSelNext"><span>引き継ぎ先</span><b>STEP2 店舗振り分け</b></div></div>`
  const form=`<form class="flow sdForm msForm" id="msForm20">`+
    `<section class="sdSec"><div class="sdSecHead"><span class="sdSecNo">01</span><div class="sdSecTtl"><small>SELECT TARGET CARDS</small><b>商品を選ぶ</b></div><span class="sdSecEn">SELECT CARDS</span></div>`+
    toggles+stockBody+`</section>`+
    selBlack+
    `<p class="msNote">※ 選択した枚数は次のSTEP2で店舗ごとに手動振り分けできます。<br>BOX・バラパック・シングル・鑑定品も同じ形式で選択できます。</p>`+
    `<footer class="sdDock sdFoot msFoot"><button type="submit" class="sdCta sdCtaNext msCtaFull">次へ：店舗振り分け <span aria-hidden="true">›</span></button></footer>`+
    `</form>`
  return msSteps(1)+form
}

/* ---------- STEP2 (cm=21) ---------- */
function msAllocModel(){
  const stores=msStores()
  const lines=msBaseLines()
  const rows=lines.map((l,i)=>{
    const allocs=stores.map(s=>{
      const q=msNum(draft['mq_'+s.id+'_'+i])||0
      const raw=draft['mp_'+s.id+'_'+i]
      const pr=msPriceFor(l,s.name,s.method,raw)
      return {sid:s.id,qty:q,price:pr.price,state:pr.state,auto:pr.auto,o:pr.o,raw}
    })
    const allocated=allocs.reduce((n,a)=>n+a.qty,0)
    return {l,i,allocs,allocated,unalloc:Math.max(0,l.qty-allocated),over:allocated>l.qty,done:allocated===l.qty}
  })
  const perStore=stores.map(s=>{
    let qty=0,anyAlloc=false,anyRef=false,maxStamp=0
    for(const r of rows){const a=r.allocs.find(x=>x.sid===s.id);if(!a)continue;if(a.qty>0){anyAlloc=true;qty+=a.qty;if(a.state!=='確定')anyRef=true;if(a.o){const st=msOfferStamp(a.o);if(st>maxStamp)maxStamp=st}}}
    return {sid:s.id,qty,state:!anyAlloc?'未振り分け':anyRef?'参考':'確定',maxStamp}
  })
  const totalUnits=rows.reduce((n,r)=>n+r.l.qty,0)
  const allocUnits=rows.reduce((n,r)=>n+r.allocated,0)
  const unalloc=rows.reduce((n,r)=>n+r.unalloc,0)
  let maxStamp=0
  for(const r of rows)for(const a of r.allocs)if(a.qty>0&&a.o){const st=msOfferStamp(a.o);if(st>maxStamp)maxStamp=st}
  if(!maxStamp)for(const r of rows)for(const a of r.allocs)if(a.o){const st=msOfferStamp(a.o);if(st>maxStamp)maxStamp=st}
  return {stores,lines,rows,perStore,totalUnits,allocUnits,unalloc,maxStamp}
}
const msBadgeHtml=(st,cls='')=>`<em class="msBadge ${msBadgeCls(st)} ${cls}">${st==='確定'?'確定':st==='参考'?'参考':h(st)}</em>`
function msPage21(){
  const m=msAllocModel()
  const stores=m.stores
  const unit=msUnitOf(m.lines)
  const storeStateOf=id=>m.perStore.find(s=>s.sid===id)?.state||'未振り分け'
  const storeCards=stores.map((s,i)=>{
    const st=storeStateOf(s.id)
    return `<div class="msStoreCard${i===0?' on':''}" data-msstorecard="${s.id}">`+
      `<span class="msStoreLbl">▦ 店舗${s.id}</span>`+
      (stores.length>2?`<button type="button" class="msDelStore" data-msact="delstore" data-sid="${s.id}" aria-label="店舗${s.id}を削除">×</button>`:'')+
      `<input class="msStoreName" type="text" name="msName_${s.id}" list="msShopList" value="${h(s.name)}" placeholder="店舗名を選択" autocomplete="off" aria-label="店舗${s.id}の店舗名">`+
      `<small class="msStoreMeta" data-msstoremeta="${s.id}">${h(s.name||'店舗未設定')}（${s.method==='mail'?'郵送':'店頭'}）・${h(st)}${st==='参考'||st==='確定'?'価格':''}</small>`+
      `<div class="msMethodSeg" role="group" aria-label="店舗${s.id}の売却方法"><button type="button" class="${s.method==='bring'?'on':''}" data-msmethod="${s.id}" data-m="bring">店頭</button><button type="button" class="${s.method==='mail'?'on':''}" data-msmethod="${s.id}" data-m="mail">郵送</button></div>`+
      `<input type="hidden" name="msMethod_${s.id}" value="${s.method}">`+
    `</div>`
  }).join('')
  const lineCards=m.rows.map(({l,i,allocs,allocated,unalloc,done})=>{
    const uw=sdUnitWord(byId.get(l.id))||'点'
    const boxes=allocs.map(a=>{
      const s=stores.find(x=>x.id===a.sid)
      const pct=l.qty?Math.round(a.qty*100/l.qty):0
      const val=(a.raw!==undefined&&String(a.raw).trim()!=='')?String(a.raw):(a.price!=null?String(a.price):'')
      const auto=(a.raw===undefined||String(a.raw).trim()==='')
      return `<div class="msAllocBox" data-line="${i}" data-store="${a.sid}">`+
        `<div class="msAllocBoxTop"><i class="msDot${s.method==='mail'?' mail':''}" data-msdot="${a.sid}_${i}"></i><span data-msboxtop="${a.sid}_${i}">店舗${a.sid}・${s.method==='mail'?'郵送':'店頭'}</span></div>`+
        `<span class="msBadge ${msBadgeCls(a.state)}" data-msbadge="${a.sid}_${i}">${h(a.state)}</span>`+
        `<div class="msPriceLbl">買取単価</div>`+
        `<div class="msPriceField"><span>¥</span><input type="number" inputmode="numeric" min="0" step="1" name="mp_${a.sid}_${i}" value="${h(val)}" placeholder="未設定" data-msauto="${auto?1:0}" aria-label="${h(msLinePlain(l))} 店舗${a.sid} 買取単価"></div>`+
        `<div class="msStepper sm"><button type="button" data-msaq="${a.sid}_${i}" data-d="-1" aria-label="店舗${a.sid}の数量を減らす">−</button><b data-msqval2="${a.sid}_${i}">${a.qty}</b><button type="button" data-msaq="${a.sid}_${i}" data-d="1" aria-label="店舗${a.sid}の数量を増やす">＋</button></div>`+
        `<div class="msBar"><i data-msallocbar="${a.sid}_${i}" style="width:${pct}%"></i></div>`+
        `<small class="msAllocTxt" data-msalloctxt="${a.sid}_${i}">${l.qty}${uw}中${a.qty}${uw}</small>`+
        `<input type="hidden" name="mq_${a.sid}_${i}" value="${a.qty}">`+
      `</div>`
    }).join('')
    return `<div class="msAllocCard${done?' done':''}" data-msline="${i}">`+
      `<div class="msAllocHead">${msLineThumb(l,'row')}<div class="msAllocName"><div class="msAllocTitle"><b class="sdRowName">${msLineName(l)}</b>${l.manual?'':sdRarHtml(byId.get(l.id)?.r)}</div>${msLineSubHtml(l)}</div>`+
      `<div class="msAllocState"><span class="msDoneTag${done?'':' off'}" data-mslinestate="${i}">${done?'✓ 振り分け完了':(allocated>l.qty?'振り分け超過':'未振り分け '+unalloc+uw)}</span><small data-mslinetxt="${i}">選択 ${l.qty}${uw}中 ${allocated}${uw}</small></div></div>`+
      `<div class="msAllocGrid" style="grid-template-columns:repeat(${stores.length},minmax(0,1fr))">${boxes}</div>`+
    `</div>`
  }).join('')
  const sumCols=stores.map(s=>{const ps=m.perStore.find(x=>x.sid===s.id);return `<div class="msSumCol"><small>▦ 店舗${s.id} <em class="msBadge tiny ${msBadgeCls(ps.state)}" data-mssumbadge="${s.id}">${h(ps.state)}</em></small><b data-mssum="${s.id}">${ps.qty}</b><span>${unit}</span></div>`}).join('')
  const pctAlloc=m.totalUnits?Math.round(m.allocUnits*100/m.totalUnits):0
  const rowsNote=m.lines.length?lineCards:`<p class="sdNoteLine">選択された商品がありません。STEP1に戻って商品を選んでください。</p>`
  const form=`<form class="flow sdForm msForm" id="msForm21">`+
    `<section class="sdSec"><div class="sdSecHead"><span class="sdSecNo">01</span><div class="sdSecTtl"><small>STORE ALLOCATION</small><b>振り分け先</b></div><span class="sdSecEn">MANUAL ONLY</span></div>`+
    `<div class="msStores" style="grid-template-columns:repeat(${Math.min(stores.length,2)},minmax(0,1fr))">${storeCards}</div>`+
    `<div class="msInfoBar"><span>ⓘ 自動振り分けは行いません。数量は手動で調整してください</span><button type="button" class="msAddStore" data-msact="addstore">＋ 店舗を追加</button></div></section>`+
    `<section class="sdSec"><div class="sdSecHead"><span class="sdSecNo">02</span><div class="sdSecTtl"><small>QUANTITY / ALLOCATION</small><b>商品・振り分け</b></div><span class="sdSecEn">合計 <b data-msout="totalUnits">${m.totalUnits}</b>${unit}</span></div>`+
    rowsNote+`</section>`+
    `<section class="sdSec"><div class="sdSecHead"><span class="sdSecNo">03</span><div class="sdSecTtl"><small>SUMMARY</small><b>振り分けサマリー</b></div><span class="sdSecEn">MANUAL</span></div>`+
    `<div class="msSummaryCard"><div class="msSumCols" style="grid-template-columns:repeat(${stores.length+1},minmax(0,1fr))">${sumCols}<div class="msSumCol total"><small>合計</small><b data-msout="allocTotal">${m.allocUnits}</b><span>${unit}</span></div></div>`+
    `<div class="msSumBar"><i data-msoutbar="alloc" style="width:${pctAlloc}%"></i></div>`+
    `<div class="msUnalloc${m.unalloc===0&&m.lines.length?' done':''}" data-msunallocwrap><span>▤ 未振り分け</span><b><span data-msout="unalloc">${m.unalloc}</span>${unit}</b><em data-msout="unallocMsg">${m.unalloc===0&&m.lines.length?'すべて振り分け済み':'未振り分けがあります'}</em></div></div></section>`+
    `<p class="msNote">店舗は2店舗固定ではなく追加できます。選択数量を超える振り分けはできず、未振り分け商品は売却金額に含めません。</p>`+
    `<div data-msstampwrap>${msStampBar(m.maxStamp)}</div>`+
    `<footer class="sdDock sdFoot"><button type="button" class="sdGhostBtn" data-msback>‹ 戻る</button><button type="submit" class="sdCta sdCtaNext">次へ：売却ルート確認 <span aria-hidden="true">›</span></button></footer>`+
    `<datalist id="msShopList">${msShopListHtml()}</datalist>`+
    `</form>`
  return msSteps(2)+form
}
let msShopListCache=null
function msShopListHtml(){
  if(!msShopListCache)msShopListCache=[...new Set(SHOPS.map(s=>s[0]))].sort((a,b)=>a.localeCompare(b,'ja')).map(n=>`<option value="${h(n)}"></option>`).join('')
  return msShopListCache
}
function msStampBar(ts){
  const stale=!!ts&&ts<=Date.now()&&Date.now()-ts>=259200000
  const d=ts?new Date(ts+32400000):null,md=d?pad2(d.getUTCMonth()+1)+'/'+pad2(d.getUTCDate()):''
  return `<div class="msStampBar"><span class="msStampMain">${sdIco.cal}<small>価格取得</small><b>${ts?sdFmtDay(ts):'未取得'}</b></span><span class="msFresh${stale?' warn':''}">${ts?(stale?`${md} 時点・72時間超`:'取得日時点・有効（72時間以内）'):'価格未取得'}</span></div>`
}
function msCapture21(){
  const f=app.querySelector('#msForm21');if(!f)return
  Object.assign(draft,Object.fromEntries(new FormData(f)));sdPersist()
}
function msResetAutoPrices(sid){
  const m=msAllocModel()
  const s=m.stores.find(x=>x.id===sid);if(!s)return
  m.rows.forEach(({l,i})=>{
    const inp=app.querySelector('#msForm21 [name="mp_'+sid+'_'+i+'"]');if(!inp||inp.dataset.msauto!=='1')return
    const pr=msPriceFor(l,s.name,s.method,undefined)
    inp.value=pr.price!=null?String(pr.price):''
  })
}
function msSync21(){
  const m=msAllocModel()
  const stores=m.stores
  const unit=msUnitOf(m.lines)
  m.rows.forEach(({l,i,allocated,unalloc,done})=>{
    const st=app.querySelector('[data-mslinestate="'+i+'"]')
    if(st){st.textContent=done?'✓ 振り分け完了':(allocated>l.qty?'振り分け超過':'未振り分け '+unalloc+unit);st.classList.toggle('off',!done)}
    const lt=app.querySelector('[data-mslinetxt="'+i+'"]');if(lt)lt.textContent='選択 '+l.qty+unit+'中 '+allocated+unit
    const uw=sdUnitWord(byId.get(l.id))||'点'
    m.stores.forEach(s=>{
      const a=m.rows[i].allocs.find(x=>x.sid===s.id)
      const qv=app.querySelector('[data-msqval2="'+s.id+'_'+i+'"]');if(qv)qv.textContent=String(a.qty)
      const bar=app.querySelector('[data-msallocbar="'+s.id+'_'+i+'"]');if(bar)bar.style.width=Math.min(100,l.qty?Math.round(a.qty*100/l.qty):0)+'%'
      const tx=app.querySelector('[data-msalloctxt="'+s.id+'_'+i+'"]');if(tx)tx.textContent=l.qty+uw+'中'+a.qty+uw
      const bg=app.querySelector('[data-msbadge="'+s.id+'_'+i+'"]');if(bg){bg.textContent=a.state;bg.className='msBadge '+msBadgeCls(a.state)}
      const bt=app.querySelector('[data-msboxtop="'+s.id+'_'+i+'"]');if(bt)bt.textContent='店舗'+s.id+'・'+(s.method==='mail'?'郵送':'店頭')
      const dt=app.querySelector('[data-msdot="'+s.id+'_'+i+'"]');if(dt)dt.className='msDot'+(s.method==='mail'?' mail':'')
    })
  })
  stores.forEach(s=>{
    const ps=m.perStore.find(x=>x.sid===s.id)
    const sm=app.querySelector('[data-mssum="'+s.id+'"]');if(sm)sm.textContent=String(ps.qty)
    const sb=app.querySelector('[data-mssumbadge="'+s.id+'"]');if(sb){sb.textContent=ps.state;sb.className='msBadge tiny '+msBadgeCls(ps.state)}
    const meta=app.querySelector('[data-msstoremeta="'+s.id+'"]');if(meta)meta.textContent=(s.name||'店舗未設定')+'（'+(s.method==='mail'?'郵送':'店頭')+'）・'+ps.state+(ps.state==='参考'||ps.state==='確定'?'価格':'')
  })
  const set=(k,v)=>{app.querySelectorAll('[data-msout="'+k+'"]').forEach(e=>e.textContent=v)}
  set('allocTotal',String(m.allocUnits));set('unalloc',String(m.unalloc));set('totalUnits',String(m.totalUnits))
  const msg=app.querySelector('[data-msout="unallocMsg"]');if(msg)msg.textContent=m.unalloc===0&&m.lines.length?'すべて振り分け済み':'未振り分けがあります'
  const bar=app.querySelector('[data-msoutbar="alloc"]');if(bar)bar.style.width=(m.totalUnits?Math.round(m.allocUnits*100/m.totalUnits):0)+'%'
  const unf=app.querySelector('[data-msunallocwrap]');if(unf)unf.classList.toggle('done',m.unalloc===0&&m.lines.length>0)
  const sw=app.querySelector('[data-msstampwrap]');if(sw)sw.innerHTML=msStampBar(m.maxStamp)
}
function msDistributeCost(l,allocs){
  const out=new Map();allocs.forEach(a=>out.set(a.sid,{cost:0,breakdown:[]}))
  if(l.cost==null||!Number.isFinite(l.cost)){allocs.forEach(a=>{out.get(a.sid).cost=null});return out}
  const bd=Array.isArray(l.breakdown)?l.breakdown:[]
  if(!bd.length){
    let used=0,prev=0
    for(const a of allocs){
      used+=a.qty
      const share=a.qty===0?0:Math.round(l.cost*used/l.qty);const cost=share-prev;prev=share
      const o=out.get(a.sid);o.cost+=cost;o.breakdown.push({lotId:null,qty:a.qty,cost})
    }
    return out
  }
  const st=bd.map(b=>({lotId:b.lotId,totalQty:b.qty,totalCost:b.cost,taken:0,takenCost:0}))
  let bi=0
  for(const a of allocs){
    let need=a.qty;const o=out.get(a.sid)
    while(need>0){
      const s=st[bi]
      if(!s||s.taken>=s.totalQty){bi++;continue}
      const take=Math.min(need,s.totalQty-s.taken)
      const share=(s.taken+take===s.totalQty)?s.totalCost-s.takenCost:Math.round(s.totalCost*(s.taken+take)/s.totalQty)-s.takenCost
      s.taken+=take;s.takenCost+=share
      o.cost+=share;o.breakdown.push({lotId:s.lotId,qty:take,cost:share})
      need-=take
    }
  }
  return out
}
function msSubmit21(d,tmp){
  const stores=msStores()
  const base=Array.isArray(d.original)&&d.original.length?d.original:selected()
  check(base.length,'振り分ける商品がありません。STEP1からやり直してください')
  const rows=base.map((l,i)=>{
    const picks=stores.map(s=>({s,q:msNum(d['mq_'+s.id+'_'+i])||0})).filter(x=>x.q>0)
    check(picks.length,'「'+msLinePlain(l)+'」の振り分け数量を入力してください')
    check(picks.every(p=>p.s.name),'振り分け先の店舗名を入力してください')
    check(sum(picks,p=>p.q)===l.qty,'商品の振り分け数量を確認してください（'+msLinePlain(l)+'）')
    return {l,picks}
  })
  d.original=base
  const out=[]
  rows.forEach(({l,picks},i)=>{
    const shares=msDistributeCost(l,picks.map(p=>({sid:p.s.id,qty:p.q})))
    picks.forEach(p=>{
      const pr=msPriceFor(l,p.s.name,p.s.method,d['mp_'+p.s.id+'_'+i])
      const sh=shares.get(p.s.id)||{cost:null,breakdown:[]}
      out.push({id:l.id,manual:!!l.manual,name:l.name,qty:p.q,dest:p.s.name,destKey:p.s.id,key:p.s.id,method:p.s.method,price:pr.price,priceState:pr.state,cost:sh.cost,breakdown:sh.breakdown})
    })
  })
  d.lines=out;d.msDone=true
  step(22)
}

/* ---------- expense / plan model ---------- */
function msExpOf(sid,method){
  const defs=MS_EXP[method==='mail'?'mail':'bring']
  const items=defs.map(([k,label,en])=>{const raw=draft['me_'+sid+'_'+k]??'';const n=msNum(raw);return {k,label,en,raw:String(raw),n,blank:String(raw).trim()===''}})
  const total=items.reduce((s,x)=>s+(x.n!=null?x.n:0),0)
  const blank=items.filter(x=>x.blank).map(x=>x.label)
  return {items,total,blank,complete:blank.length===0}
}
function msSharedModel(activeStores){
  const totalRaw=draft.msSharedTotal??''
  const total=msNum(totalRaw)
  const map={};let allocSum=0,anyBlank=false,allBlank=true
  for(const s of activeStores){
    const raw=draft['msShared_'+s.id]??''
    const n=msNum(raw)
    map[s.id]=n||0
    if(n!=null){allocSum+=n;allBlank=false}else anyBlank=true
  }
  const unalloc=total!=null?total-allocSum:null
  return {total,totalBlank:String(totalRaw).trim()==='',map,allocSum,anyBlank,allBlank,unalloc,over:unalloc!=null&&unalloc<0}
}
function msPlanModel(lines){
  lines=lines||selected()
  const stores=msStores()
  const active=stores.filter(s=>lines.some(l=>l.key===s.id))
  const shared=msSharedModel(active)
  const storeRows=stores.map(s=>{
    const ls=lines.filter(l=>l.key===s.id)
    if(!ls.length)return null
    let buy=0,confBuy=0,refBuy=0,unpriced=0,hasRef=false
    for(const l of ls){
      if(l.price==null||!Number.isFinite(l.price)){unpriced+=l.qty;continue}
      const amt=l.price*l.qty;buy+=amt
      if(l.priceState==='確定')confBuy+=amt;else{refBuy+=amt;hasRef=true}
    }
    const exp=msExpOf(s.id,s.method)
    const sharedAlloc=shared.map[s.id]||0
    let cost=0,costKnown=true
    for(const l of ls){if(l.cost==null||!Number.isFinite(l.cost))costKnown=false;else cost+=l.cost}
    const expKnown=exp.total+sharedAlloc
    const profit=costKnown?buy-expKnown-cost:null
    let stamp=0
    for(const l of ls){for(const o of [...msOffers(l,s.name,s.method).valid,...msOffers(l,s.name,s.method).refs]){if(o[2]===l.price){const t=msOfferStamp(o);if(t>stamp)stamp=t}}}
    return {sid:s.id,label:s.label,name:s.name||('店舗'+s.id),method:s.method,qty:sum(ls,l=>l.qty),lines:ls,buy,confBuy,refBuy,unpriced,hasRef,exp,sharedAlloc,expKnown,expComplete:exp.complete,cost:costKnown?cost:cost,costKnown,profit,stamp,
      priceState:unpriced>0?'未確定':hasRef?'参考':'確定'}
  }).filter(Boolean)
  const buyTotal=sum(storeRows,s=>s.buy)
  const confTotal=sum(storeRows,s=>s.confBuy)
  const refTotal=sum(storeRows,s=>s.refBuy)
  const unpriced=sum(storeRows,s=>s.unpriced)
  const costKnown=storeRows.length>0&&storeRows.every(s=>s.costKnown)
  const costTotal=sum(storeRows,s=>sum(s.lines,l=>l.cost!=null&&Number.isFinite(l.cost)?l.cost:0))
  const storeExpConfirmed=sum(storeRows,s=>s.exp.total)
  const expConfirmed=storeExpConfirmed+(shared.total!=null?shared.total:0)
  const expUncertain=storeRows.some(s=>!s.exp.complete)||shared.totalBlank||shared.over
  const expBlankLabels=[...new Set(storeRows.flatMap(s=>s.exp.blank))]
  const net=buyTotal-expConfirmed
  const profit=costKnown?net-costTotal:null
  const rate=costKnown&&costTotal>0?profit*100/costTotal:null
  const uncertain=unpriced>0||refTotal>0||expUncertain||!costKnown
  const maxStamp=storeRows.reduce((t,s)=>Math.max(t,s.stamp||0),0)
  return {lines,stores:storeRows,allStores:stores,shared,buyTotal,confTotal,refTotal,unpriced,costKnown,costTotal,expConfirmed,expUncertain,expBlankLabels,net,profit,rate,uncertain,qty:sum(lines,l=>l.qty),maxStamp}
}
const msStoreBuyText=s=>s.unpriced>0?(s.buy?money(s.buy)+' + 未確定 '+s.unpriced:'未確定'):money(s.buy)
const msExpTotalText=(total,complete)=>complete?money(total):(total>0?money(total):'¥0')+' + 未確定'

/* ---------- STEP3 (cm=22) ---------- */
function msPage22(){
  const lines=selected()
  const model=msPlanModel(lines)
  const unit=msUnitOf(lines)
  const bring=model.stores.filter(s=>s.method==='bring')
  const mail=model.stores.filter(s=>s.method==='mail')
  const routeStops=bring.length?bring.map((s,i)=>`<div class="msRouteStop"><span class="msRouteNo">${i+1}</span><div class="msRouteMain"><b>${h(s.name)}（店頭）</b><small>${s.qty}${unit}を持ち込み売却</small></div><span class="msBadge ${s.priceState==='確定'?'ok':'ref'}">${s.priceState} ${msStoreBuyText(s)}</span>${bring.length>1?`<span class="msOrd"><button type="button" data-msact="ordmove" data-sid="${s.sid}" data-d="-1" aria-label="上へ">↑</button><button type="button" data-msact="ordmove" data-sid="${s.sid}" data-d="1" aria-label="下へ">↓</button></span>`:''}</div>`).join(''):`<div class="msRouteStop empty"><span class="msRouteNo">—</span><div class="msRouteMain"><b>店頭訪問なし</b><small>すべて郵送のため店頭訪問ルートはありません</small></div></div>`
  const routeNote=bring.length===1?`店頭訪問は${h(bring[0].name)}のみ`:bring.length>1?`店頭訪問は${bring.length}店舗（上から順に訪問）`:'店頭訪問ルートなし'
  const mailStops=mail.length?mail.map(s=>`<div class="msMailStop"><div class="msRouteMain"><b>✉ ${h(s.name)}（郵送）</b><small>${s.qty}${unit}を郵送売却／店頭訪問ルート外（矢印では接続しません）</small></div><span class="msBadge ${s.priceState==='確定'?'ok':'ref'}">${s.priceState} ${msStoreBuyText(s)}</span></div>`).join(''):''
  const breakCards=model.stores.map(s=>{
    const rows=s.lines.map(l=>`<div class="msBreakRow">${msLineThumb(l,'item')}<div class="msBreakName"><b>${msLineName(l)}</b>${msLineSubHtml(l)}</div><div class="msBreakCalc"><b>${l.qty} × ${l.price!=null?money(l.price):'未設定'}<br>= ${l.price!=null?money(l.price*l.qty):'未確定'}</b><em class="msBadge tiny ${l.priceState==='確定'?'ok':'ref'}">${l.priceState==='確定'?'確定':'参考'}</em></div></div>`).join('')
    const st=s.priceState==='確定'?'確定価格':s.priceState==='参考'?'参考価格':'未確定'
    const cls=s.priceState==='確定'?'ok':s.priceState==='参考'?'ref':'none'
    return `<div class="msBreakCard${s.method==='mail'?' mail':''}"><div class="msBreakHead"><span class="msBreakShop">${s.method==='mail'?'✉':'▦'} ${h(s.name)}・${s.method==='mail'?'郵送買取':'店頭買取'}</span><button type="button" class="msChangeLink" data-msact="to21">変更</button><em class="msBadge ${cls}">${s.priceState==='確定'?'✓ ':''}${st}</em></div>`+
      rows+`<div class="msBreakSub"><span>${h(s.name)} 小計（${s.qty}${unit}）</span><b>${msStoreBuyText(s)}</b></div></div>`
  }).join('')
  const form=`<form class="flow sdForm msForm" id="msForm22">`+
    `<section class="sdSec"><div class="sdSecHead"><span class="sdSecNo">01</span><div class="sdSecTtl"><small>YOUR ROUTE</small><b>売却ルート</b></div><span class="sdSecEn">${model.stores.length} STORES / ${model.qty} CARDS</span></div>`+
    `<div class="msRouteCard"><div class="msRouteHead"><span>▦ 店頭訪問ルート</span>${bring.length>1?'<span class="msRouteHint">⇅ 訪問順序を変更</span>':''}</div>`+
    routeStops+`<div class="msRouteNote">${routeNote}</div>`+mailStops+`</div></section>`+
    `<section class="sdSec"><div class="sdSecHead"><span class="sdSecNo">02</span><div class="sdSecTtl"><small>STORE BREAKDOWN</small><b>店舗別内訳</b></div><span class="sdSecEn">店舗別買取</span></div>${breakCards}</section>`+
    `<div class="msGrand"><div class="msGrandRow"><span>確定価格合計</span><b>${money(model.confTotal)}</b></div><div class="msGrandRow"><span>参考価格合計</span><b>${money(model.refTotal)}</b></div><div class="msGrandTotal"><span>割振り合計（${model.qty}${unit}）<small>GRAND TOTAL</small></span><b>${money(model.buyTotal)}${model.unpriced?`<small>+ 未確定 ${model.unpriced}${unit}</small>`:''}</b></div></div>`+
    `<div class="sdLegend msLegend"><span class="ok">✓ 確定価格</span> ＝ 受付・条件確認済み <i>|</i> <span class="ref">参考価格</span> ＝ 未確認・減額可能性あり</div>`+
    msStampBar(model.maxStamp)+
    `<p class="msNote">STEP2で設定した店舗・数量・売却方法をそのまま反映しています。自動で売却先や振り分けは変更しません。確定価格でも、利益の確定は実売却登録後です。</p>`+
    `<footer class="sdDock sdFoot"><button type="button" class="sdGhostBtn" data-msback>‹ 戻る</button><button type="submit" class="sdCta sdCtaNext">次へ：経費設定 <span aria-hidden="true">›</span></button></footer>`+
    `</form>`
  return msSteps(3)+form
}

/* ---------- STEP4 (cm=23) ---------- */
function msExpRowHtml(s,it){
  return `<div class="msExpRow"><span class="msExpIco">${msExpIcoOf(it.k)}</span><div class="msExpLbl"><b>${h(it.label)}</b><small>${h(it.en)}</small></div>`+
    `<div class="msExpField"><input type="number" inputmode="numeric" min="0" step="1" name="me_${s.sid}_${it.k}" value="${h(it.raw)}" placeholder="未入力" aria-label="${h(s.name)} ${h(it.label)}"></div>`+
    `<em class="msBadge ${it.blank?'none':'ok'}" data-ms4fb="${s.sid}_${it.k}">${it.blank?'未入力':'✓ 確定'}</em></div>`
}
function msPage23(){
  const lines=selected()
  const model=msPlanModel(lines)
  const shared=model.shared
  const stores=model.stores
  const tabs=stores.map(s=>`<button type="button" class="msExpTab${s.exp.blank.length?' warn':''}" data-msact="expjump" data-sid="${s.sid}"><b>${s.label} ${h(s.name)}</b><small>${s.method==='mail'?'BY MAIL ／ 郵送':'IN STORE ／ 店頭'}</small><em class="msTabState${s.exp.complete?' ok':' warn'}" data-ms4tabstate="${s.sid}">${s.exp.complete?(s.exp.total>0?'✓ 確定済み':'✓ 確定（¥0）'):'！未確定経費あり'}</em></button>`).join('')
  const sections=stores.map((s,i)=>{
    const exp=s.exp
    const stateCls=exp.complete?'ok':'warn'
    return `<section class="sdSec" id="msExp_${s.sid}" data-msexp="${s.sid}"><div class="sdSecHead"><span class="sdSecNo">${msPad2(i+1)}</span><div class="sdSecTtl"><small>EXPENSE BREAKDOWN</small><b>経費内訳</b></div><span class="sdSecEn">${s.label}・${s.method==='mail'?'郵送':'店頭'}</span></div>`+
      `<div class="sdPanel msExpPanel">${exp.items.map(it=>msExpRowHtml(s,it)).join('')}`+
      `<div class="msExpTotalBox"><div><b>${s.label}${s.method==='mail'?' 郵送':' 店頭'} 合計</b><small data-ms4sub="${s.sid}">${exp.complete?'確定済み':'未入力分は含みません'}</small></div>`+
      `<div class="msExpTotalVal"><b data-ms4total="${s.sid}">${money(exp.total)}</b><em class="msBadge ${stateCls}" data-ms4state="${s.sid}">${exp.complete?'確定':(exp.total>0?'+ 未確定':'未確定')}</em></div></div></div></section>`
  }).join('')
  const sharedRows=stores.map(s=>{
    const raw=draft['msShared_'+s.sid]??'';const blank=String(raw).trim()===''
    return `<div class="msExpRow"><span class="msExpIco">${s.method==='mail'?msIco.mail:msIco.grid}</span><div class="msExpLbl"><b>${s.label}へ配分</b><small>STORE ${s.sid}</small></div>`+
      `<div class="msExpField"><input type="number" inputmode="numeric" min="0" step="1" name="msShared_${s.sid}" value="${h(String(raw))}" placeholder="未入力" aria-label="${s.label}へ配分"></div>`+
      `<em class="msBadge ${blank?'none':'ok'}" data-ms4sb="${s.sid}">${blank?'未入力':'✓ 確定'}</em></div>`
  }).join('')
  const totalRaw=draft.msSharedTotal??'';const totalBlank=String(totalRaw).trim()===''
  const commonSection=`<section class="sdSec" id="msExpShared"><div class="sdSecHead"><span class="sdSecNo">${msPad2(stores.length+1)}</span><div class="sdSecTtl"><small>COMMON EXPENSES</small><b>共通経費</b></div><span class="sdSecEn" data-ms4sharedhead>${totalBlank?'未入力':'配分 '+(shared.unalloc===0?'完了':'未配分 '+money(shared.unalloc||0))}</span></div>`+
    `<div class="sdPanel msExpPanel"><div class="msExpRow"><span class="msExpIco">${msIco.shared}</span><div class="msExpLbl"><b>共通経費合計</b><small>TOTAL</small></div>`+
    `<div class="msExpField"><input type="number" inputmode="numeric" min="0" step="1" name="msSharedTotal" value="${h(String(totalRaw))}" placeholder="未入力" aria-label="共通経費合計"></div>`+
    `<em class="msBadge ${totalBlank?'none':'ok'}" data-ms4sb="total">${totalBlank?'未入力':'✓ 確定'}</em></div>`+
    sharedRows+
    `<div class="msExpRow"><span class="msExpIco">${msIco.grid}</span><div class="msExpLbl"><b>未配分残額</b><small>UNALLOCATED</small></div>`+
    `<div class="msExpStatic" data-ms4unalloc>${totalBlank?'未入力':money(shared.unalloc??0)}</div>`+
    `<em class="msBadge ${totalBlank?'none':shared.over?'warn':(shared.unalloc>0?'warn':'ok')}" data-ms4sstate>${totalBlank?'未入力':shared.over?'配分超過':(shared.unalloc>0?'未配分':'✓ 確定')}</em></div></div>`+
    `<p class="sdNoteLine">ⓘ 共通経費は店舗への配分と未配分残額を分けて表示し、店舗別経費と二重計上しません。</p></section>`
  const bottomCols=stores.map(s=>`<div class="msExpBottomCol"><small>${s.method==='mail'?'✉':'▦'} ${s.label} ${h(s.name)}</small><b data-ms4sum="${s.sid}">${money(s.exp.total)}</b><em class="msExpSumState${s.exp.complete?'':' warn'}" data-ms4sumstate="${s.sid}">${s.exp.complete?'✓ 確定':'+ 未確定'}</em></div>`).join('')
  const bottomTotal=`<div class="msExpBottomTotal"><small>確定済み経費</small><b data-ms4expconf>${money(model.expConfirmed)}</b><small data-ms4expnote>${model.expBlankLabels.length?h(model.expBlankLabels.join('・'))+'は未確定':'すべて確定済み'}${shared.unalloc>0?' ／ 未配分 '+money(shared.unalloc):''}</small></div>`
  const noteBox=`<div class="msExpNote"><b>ⓘ 未入力と0円の違い</b><div><em class="msBadge none">未入力</em><span>未確定のため合計に含めず、0円として仮計算しません。</span></div><div><em class="msBadge ok">¥0</em><span>確定した金額として計算します。店舗別経費と共通経費は分け、二重計上を防止します。</span></div></div>`
  const form=`<form class="flow sdForm msForm" id="msForm23">`+
    `<div class="msExpTabs" style="grid-template-columns:repeat(${Math.min(stores.length,2)},minmax(0,1fr))">${tabs}</div>`+
    sections+commonSection+noteBox+
    `<div class="msExpBottom"><div class="msExpBottomCols" style="grid-template-columns:repeat(${stores.length},minmax(0,1fr))">${bottomCols}</div>${bottomTotal}</div>`+
    `<footer class="sdDock sdFoot"><button type="button" class="sdGhostBtn" data-msback>‹ 戻る</button><button type="submit" class="sdCta sdCtaNext">次へ：利益確認 <span aria-hidden="true">›</span></button></footer>`+
    `</form>`
  return msSteps(4)+form
}
function msCalc4(){
  const f=app.querySelector('#msForm23');if(!f)return
  Object.assign(draft,Object.fromEntries(new FormData(f)));sdPersist()
  const lines=selected();const model=msPlanModel(lines);const stores=model.stores
  for(const s of stores){
    const exp=s.exp
    stores.forEach(()=>{})
    const set=(sel,txt)=>{const e=app.querySelector(sel);if(e)e.textContent=txt}
    set('[data-ms4total="'+s.sid+'"]',money(exp.total))
    const st=app.querySelector('[data-ms4state="'+s.sid+'"]');if(st){st.textContent=exp.complete?'確定':(exp.total>0?'+ 未確定':'未確定');st.className='msBadge '+(exp.complete?'ok':'warn')}
    set('[data-ms4sub="'+s.sid+'"]',exp.complete?'確定済み':'未入力分は含みません')
    set('[data-ms4sum="'+s.sid+'"]',money(exp.total))
    const ss=app.querySelector('[data-ms4sumstate="'+s.sid+'"]');if(ss){ss.textContent=exp.complete?'✓ 確定':'+ 未確定';ss.className='msExpSumState'+(exp.complete?'':' warn')}
    const tab=app.querySelector('[data-ms4tabstate="'+s.sid+'"]');if(tab){tab.textContent=exp.complete?(exp.total>0?'✓ 確定済み':'✓ 確定（¥0）'):'！未確定経費あり';tab.className='msTabState'+(exp.complete?' ok':' warn')}
    for(const it of exp.items){const fb=app.querySelector('[data-ms4fb="'+s.sid+'_'+it.k+'"]');if(fb){fb.textContent=it.blank?'未入力':'✓ 確定';fb.className='msBadge '+(it.blank?'none':'ok')}}
  }
  const shared=model.shared
  const su=app.querySelector('[data-ms4unalloc]');if(su)su.textContent=shared.totalBlank?'未入力':money(shared.unalloc??0)
  const ss=app.querySelector('[data-ms4sstate]');if(ss){ss.textContent=shared.totalBlank?'未入力':shared.over?'配分超過':(shared.unalloc>0?'未配分':'✓ 確定');ss.className='msBadge '+(shared.totalBlank?'none':(shared.over||shared.unalloc>0)?'warn':'ok')}
  const stm=app.querySelector('[data-ms4sb="total"]');if(stm){stm.textContent=shared.totalBlank?'未入力':'✓ 確定';stm.className='msBadge '+(shared.totalBlank?'none':'ok')}
  for(const s of model.allStores){const raw=draft['msShared_'+s.id]??'';const sr=app.querySelector('[data-ms4sb="'+s.id+'"]');if(sr){const b=String(raw).trim()==='';sr.textContent=b?'未入力':'✓ 確定';sr.className='msBadge '+(b?'none':'ok')}}
  const head=app.querySelector('[data-ms4sharedhead]');if(head)head.textContent=shared.totalBlank?'未入力':'配分 '+(shared.unalloc===0?'完了':'未配分 '+money(shared.unalloc||0))
  const ec=app.querySelector('[data-ms4expconf]');if(ec)ec.textContent=money(model.expConfirmed)
  const en=app.querySelector('[data-ms4expnote]');if(en)en.textContent=(model.expBlankLabels.length?model.expBlankLabels.join('・')+'は未確定':'すべて確定済み')+(shared.unalloc>0?' ／ 未配分 '+money(shared.unalloc):'')
}
function msSubmit23(d){
  const stores=msStores()
  const lines=selected()
  const shared=msSharedModel(stores.filter(s=>lines.some(l=>l.key===s.id)))
  check(!shared.over,'共通経費の配分額が共通経費合計を超えています')
  step(24)
}

/* ---------- STEP5 (cm=24) ---------- */
function msPage24(){
  const lines=selected()
  const model=msPlanModel(lines)
  const unit=msUnitOf(lines)
  const hero=`<div class="msProfitHero"><div class="msHeroGrid">`+
    `<div class="msHeroCell"><small>◎ 買取見込合計</small><b>${money(model.buyTotal)}${model.unpriced?`<i class="msPlus"> + 未確定</i>`:''}</b><em>${model.stores.map(s=>s.label+' '+money(s.buy)).join(' + ')||'—'}</em></div>`+
    `<div class="msHeroCell"><small>⊖ 経費合計（確定分）</small><b>${money(model.expConfirmed)}${model.expUncertain?'<i class="msPlus"> + 未確定</i>':''}</b><em>${model.expBlankLabels.length?h(model.expBlankLabels.join('・'))+'は未入力':'すべて確定'}</em></div>`+
    `<div class="msHeroCell"><small>✋ 手取り暫定見込み</small><b class="msNetVal">${money(model.net)}</b><em>未確定経費を除く暫定値</em></div>`+
    `<div class="msHeroCell"><small>▤ 原価合計（ロット別）</small><b>${money(model.costTotal)}${model.costKnown?'':'<i class="msPlus"> + 未確定</i>'}</b><em>平均単価には置き換えません</em></div>`+
    `</div><div class="msHeroProfit"><div><small>↗ 暫定利益見込み</small><small>利益率 ${model.rate!=null?model.rate.toFixed(1)+'%（原価基準）':'—'}${model.uncertain?'・未確定':''}</small></div>`+
    `<b class="${(model.profit||0)>0?'gain':(model.profit||0)<0?'loss':''}">${model.profit!=null?msSigned(model.profit):'未確定'}</b></div></div>`
  const storeRows=model.stores.map((s,i)=>{
    const mark=s.priceState==='確定'?'確定':'参考'
    const expKnown=s.exp.total+s.sharedAlloc
    const profit=s.costKnown?s.buy-expKnown-s.cost:null
    const tentative=mark!=='確定'||!s.exp.complete||!s.costKnown
    return `<div class="msSpRow"><div class="msSpMain"><b><span class="msSpLetter">${s.sid}</span> ${s.label} ${h(s.name)}（${s.method==='mail'?'郵送':'店頭'}）</b><em class="msBadge ${mark==='確定'?'ok':'ref'}">${mark}</em>`+
      `<small>買取 ${money(s.buy)}${s.unpriced?` + 未確定 ${s.unpriced}${unit}`:''} − 経費 ${money(expKnown)}${s.exp.complete?'':' + 未確定'} − 原価 ${s.costKnown?money(s.cost):'未確定'}</small></div>`+
      `<div class="msSpAmt"><b class="${(profit||0)>0?'gain':(profit||0)<0?'loss':''}">${profit!=null?msSigned(profit):'未確定'}</b>${tentative?'<small>暫定</small>':''}</div></div>`
  }).join('')
  const finalProfit=`<div class="msFinalProfit"><span>最終利益</span><b>${model.uncertain?'未確定（参考価格・未確定経費を含む）':(model.profit!=null?msSigned(model.profit):'未確定')}</b></div>`
  const chunks=[]
  for(const s of model.stores){
    for(const l of s.lines){
      const p=l.manual?null:byId.get(l.id)
      if(l.cost==null){chunks.push(`<div class="msLotRow">${msLineThumb(l,'row')}<div class="msLotMain"><b>${msLineName(l)}</b><small>${msLineSubHtml(l)}</small><small class="msLotSub">原価未確定 ／ ${h(s.name)} ／ ${l.qty}${unit}</small></div><div class="msLotAmt"><b>未確定</b></div></div>`);continue}
      const bd=Array.isArray(l.breakdown)&&l.breakdown.length?l.breakdown:[{lotId:null,qty:l.qty,cost:l.cost}]
      for(const b of bd){
        const lot=p&&b.lotId!=null?invPeek(p)?.lots.find(x=>x.id===b.lotId):null
        const u=sdUnitWord(p||{})||'点'
        const unitPrice=lot&&lot.qty>0?Math.round(lotCost(lot)/lot.qty):null
        const lotTxt=lot?`ロット#${lot.id} ${b.qty}${u} × ${unitPrice!=null?money(unitPrice):'単価未確認'} → ${h(s.name)}`:`${b.lotId==null?'手動費用 '+b.qty+'点':'ロット#'+b.lotId+' '+b.qty+'点'} → ${h(s.name)}`
        chunks.push(`<div class="msLotRow">${msLineThumb(l,'row')}<div class="msLotMain"><b>${msLineName(l)}${p&&p.r?` <em class="sdRar ${sdRarCls(p.r)}">${h(p.r)}</em>`:''}</b><small>${p?`${h(sdCodeOf(p))}・`:''}${lotTxt}</small></div><div class="msLotAmt"><b>${money(b.cost)}</b></div></div>`)
      }
    }
  }
  const lotFoot=model.stores.map(s=>`${s.label} ${s.costKnown?money(s.cost):money(s.cost)+' + 未確定'}`).join(' ／ ')
  const confirmBox=`<div class="msConfirmNote"><b>確認事項</b><p>試算段階では在庫・資金は変動しません。買取価格が「確定」でも、利益の確定は実際の売却登録後です。利益率は原価基準（利益 ÷ 原価）です。</p></div>`
  const form=`<form class="flow sdForm msForm" id="msForm24">`+
    `<section class="sdSec"><div class="sdSecHead"><span class="sdSecNo">01</span><div class="sdSecTtl"><small>PROFIT SUMMARY</small><b>利益サマリー</b></div><span class="sdSecEn">STEP 05</span></div>${hero}</section>`+
    `<section class="sdSec"><div class="sdSecHead"><span class="sdSecNo">02</span><div class="sdSecTtl"><small>STORE PROFIT</small><b>店舗別・確定／参考</b></div><span class="sdSecEn">${model.stores.length}件</span></div>`+
    `<div class="msStoreProfit">${storeRows}${finalProfit}</div></section>`+
    `<section class="sdSec"><div class="sdSecHead"><span class="sdSecNo">03</span><div class="sdSecTtl"><small>LOT / STORE COST</small><b>購入ロットと店舗原価</b></div><span class="sdSecEn">FIFO自動割当</span></div>`+
    `<div class="msLotCard">${chunks.join('')}<div class="msLotFoot"><span>店舗別原価</span><b>${lotFoot}</b></div><div class="msLotFoot total"><span>合計</span><b>${model.costKnown?money(model.costTotal):money(model.costTotal)+' + 未確定'}</b></div></div></section>`+
    confirmBox+msStampBar(model.maxStamp)+
    `<footer class="sdDock sdFoot"><button type="button" class="sdGhostBtn" data-msback>‹ 戻る</button><button type="submit" class="sdCta sdCtaNext">次へ：プラン比較 <span aria-hidden="true">›</span></button></footer>`+
    `</form>`
  return msSteps(5)+form
}

/* ---------- STEP6 (cm=25) ---------- */
function msPlanA(lines){
  const prods=new Map()
  for(const l of lines){
    if(l.manual)continue
    const p=byId.get(l.id);if(!p)continue
    let e=prods.get(l.id);if(!e){e={p,qty:0,costKnown:true,cost:0,breakdown:[]};prods.set(l.id,e)}
    e.qty+=l.qty
    if(l.cost==null||!Number.isFinite(l.cost))e.costKnown=false;else e.cost+=l.cost
    for(const b of (l.breakdown||[]))e.breakdown.push(b)
  }
  if(!prods.size)return null
  const manualCostUnknown=lines.some(l=>l.manual&&(l.cost==null))
  const cands=new Map()
  for(const {p,qty,costKnown,cost,breakdown} of prods.values()){
    for(const mth of ['bring','mail']){
      let x={valid:[],refs:[]};try{x=R3Prices.offers(p,{method:mth})}catch{}
      const best=new Map()
      for(const o of x.valid){const n=SHOPS[o[0]]?.[0];if(!n)continue;const cur=best.get(n);if(!cur||o[2]>cur.price)best.set(n,{price:o[2],kind:'確定',o})}
      for(const o of x.refs){const n=SHOPS[o[0]]?.[0];if(!n||best.has(n))continue;const cur=best.get(n);if(!cur||o[2]>cur.price)best.set(n,{price:o[2],kind:'参考',o})}
      for(const [name,b] of best){
        const key=name+'|'+mth
        let c=cands.get(key);if(!c){c={name,method:mth,buy:0,confBuy:0,refBuy:0,hasRef:false,covered:new Set(),lines:[],stamp:0};cands.set(key,c)}
        c.covered.add(p.id);c.buy+=b.price*qty
        if(b.kind==='確定')c.confBuy+=b.price*qty;else{c.refBuy+=b.price*qty;c.hasRef=true}
        c.lines.push({id:p.id,qty,price:b.price,priceState:b.kind,cost:costKnown?cost:null,costKnown,breakdown})
        c.stamp=Math.max(c.stamp,msOfferStamp(b.o))
      }
    }
  }
  const prodCount=prods.size
  const list=[...cands.values()].map(c=>{
    const uncovered=[...prods.values()].filter(({p})=>!c.covered.has(p.id)).map(e=>({name:e.p.n,qty:e.qty}))
    const costKnown=c.lines.every(l=>l.costKnown)&&!manualCostUnknown
    const cost=c.lines.reduce((n,l)=>n+(l.cost!=null?l.cost:0),0)
    const st=msStores().find(s=>s.name===c.name&&s.method===c.method&&selected().some(l=>l.key===s.id))
    let exp
    if(st){const e=msExpOf(st.id,st.method);const sh=msNum(draft['msShared_'+st.id])||0;exp={total:e.total+sh,complete:e.complete,blank:e.blank,fromPlan:true}}
    else exp={total:0,complete:false,blank:['経費未入力'],fromPlan:false}
    const qty=c.lines.reduce((n,l)=>n+l.qty,0)
    const net=c.buy-exp.total
    const profit=costKnown?net-cost:null
    const rate=costKnown&&cost>0?profit*100/cost:null
    const uncertain=c.hasRef||!exp.complete||!costKnown||uncovered.length>0
    return {...c,uncovered,cost,costKnown,exp,net,profit,rate,uncertain,qty,full:uncovered.length===0,prodCount}
  })
  list.sort((a,b)=>Number(b.full)-Number(a.full)||b.confBuy-a.confBuy||b.buy-a.buy||b.covered.size-a.covered.size)
  return list[0]||null
}
function msPlanAForSave(A){
  if(!A)return []
  const exps=A.lines.map(l=>({qty:l.qty,expense:0}))
  if(A.exp.total>0&&exps.length){try{distribute(exps,A.exp.total)}catch{}}
  return A.lines.map((l,i)=>({id:l.id,qty:l.qty,dest:A.name,method:A.method,price:l.price,cost:l.cost!=null?l.cost:0,key:'A',expense:exps[i]?.expense||0,breakdown:l.breakdown||[]}))
}
function msPlanBForSave(){
  const lines=selected();const model=msPlanModel(lines)
  const share=new Map()
  for(const s of model.stores){
    const total=s.exp.total+s.sharedAlloc
    const ls=s.lines.map(l=>({qty:l.qty,expense:0}))
    if(total>0&&ls.length){try{distribute(ls,total)}catch{}}
    s.lines.forEach((l,k)=>share.set(l,ls[k]?.expense||0))
  }
  const out=[]
  for(const s of model.stores)for(const l of s.lines){
    if(l.manual)continue
    out.push({id:l.id,qty:l.qty,dest:l.dest||s.name,method:l.method||s.method,price:l.price??0,priceState:l.priceState,cost:l.cost??0,key:l.key,expense:share.get(l)||0,breakdown:l.breakdown||[]})
  }
  return out
}
async function msSavePlanLines(lines){
  if(!lines.length)return null
  const write=()=>{
    const raw=localStorage.getItem(preview)||localStorage.getItem('cm-inv-v1')||'{"v":1,"inv":{}}'
    const db=JSON.parse(raw);db.savedPlans??=[];db.operations??=[];db.v??=1;db.inv??={}
    const idx=db.savedPlans.push(lines)-1
    localStorage.setItem(preview,JSON.stringify(db));return idx
  }
  if(navigator.locks&&'request'in navigator.locks)return await navigator.locks.request(preview,write)
  return write()
}
async function msDeletePlan(i){
  const del=()=>{const raw=localStorage.getItem(preview)||localStorage.getItem('cm-inv-v1');if(!raw)return;const db=JSON.parse(raw);if(Array.isArray(db.savedPlans))db.savedPlans.splice(i,1);localStorage.setItem(preview,JSON.stringify(db))}
  if(navigator.locks&&'request'in navigator.locks){await navigator.locks.request(preview,del)}else del()
  location.replace(route(25,{flow:get('flow'),msSaved:null},true))
}
async function msGoSellNow(){
  const lines=msPlanBForSave()
  if(!lines.length){alert('在庫商品のないプランはすぐ売却に引き継げません');return}
  await msSavePlanLines(lines)
  const nf=crypto.randomUUID()
  const qty={}
  for(const l of lines)qty[l.id]=(qty[l.id]||0)+l.qty
  const nd={}
  for(const [id,q] of Object.entries(qty))nd['q'+id]=String(q)
  try{sessionStorage.setItem('cm44-flow-'+nf,JSON.stringify(nd))}catch{}
  location.assign(route(15,{flow:nf},true))
}
async function msSubmit25(d){await msGoSellNow()}
function msPage25(){
  const lines=selected()
  const model=msPlanModel(lines)
  const A=msPlanA(lines)
  const flash=get('msSaved')
  const unit=msUnitOf(lines)
  const planCardB=(()=>{
    const storesTxt=model.stores.map(s=>s.label+'（'+(s.method==='mail'?'郵送':'店頭')+'）').join(' + ')
    const warn=model.uncertain
    return `<div class="msPlanCard b"><div class="msPlanTop"><span class="msPlanLet b">B</span><b>PLAN B</b></div>`+
      `<div class="msPlanStore"><span>▦ ${h(storesTxt)}</span><em class="msBadge tiny ok">${model.stores.length}店舗</em></div>`+
      `<small class="msPlanStoreSub">${h(model.stores.map(s=>s.name).join(' + '))}</small>`+
      (warn?'<div class="msPlanWarn">参考価格・未確定経費含む</div>':'<div class="msPlanWarn none">全品・確定価格／確定経費</div>')+
      `<div class="msPlanRow"><span>◎ 買取見込み</span><b>${money(model.buyTotal)}${model.unpriced?'<em class="msPlanPlus">+未確定</em>':''}</b></div>`+
      `<div class="msPlanRow"><span>⊖ 経費合計</span><b>${money(model.expConfirmed)}${model.expUncertain?'<em class="msBadge tiny warn">+未確定</em>':''}</b></div>`+
      `<div class="msPlanRow net"><span>✋ 手取り${warn?'暫定':''}</span><b>${money(model.net)}</b></div>`+
      `<div class="msPlanRow"><span>▤ 原価合計</span><b>${money(model.costTotal)}${model.costKnown?'':'<em class="msPlanPlus">+未確定</em>'}</b></div>`+
      `<div class="msPlanProfit"><small>${warn?'暫定利益見込み':'利益'}</small><b class="${(model.profit||0)>0?'gain':(model.profit||0)<0?'loss':''}">${model.profit!=null?msSigned(model.profit):'未確定'}</b><em>利益率 ${model.rate!=null?model.rate.toFixed(1)+'%（原価基準）':'—'}${model.uncertain?'・未確定':''}</em></div></div>`
  })()
  const planCardA=A?(()=>{
    const warn=A.uncertain
    const storeLine=`▦ ${h(A.name)}（${A.method==='mail'?'郵送':'店頭'}）`
    return `<div class="msPlanCard a"><div class="msPlanTop"><span class="msPlanLet">A</span><b>PLAN A</b></div>`+
      `<div class="msPlanStore"><span>${storeLine}</span><em class="msBadge tiny ok">1店舗</em></div>`+
      `<small class="msPlanStoreSub">${A.full?`全${A.qty}${unit}`:`一部対象外（${h(A.uncovered.map(u=>u.name+'×'+u.qty).join('・'))}）`}</small>`+
      (warn?'<div class="msPlanWarn">参考価格・未確定経費含む</div>':'<div class="msPlanWarn none">全品・確定価格</div>')+
      `<div class="msPlanRow"><span>◎ 買取合計</span><b>${money(A.buy)}${A.hasRef?'<em class="msPlanPlus">参考</em>':''}</b></div>`+
      `<div class="msPlanRow"><span>⊖ 経費合計</span><b>${A.exp.complete?money(A.exp.total):(A.exp.total>0?money(A.exp.total)+' <em class="msBadge tiny warn">+未確定</em>':'未入力')}</b></div>`+
      `<div class="msPlanRow net"><span>✋ 最終手取り</span><b>${money(A.net)}</b></div>`+
      `<div class="msPlanRow"><span>▤ 原価合計</span><b>${A.costKnown?money(A.cost):money(A.cost)+' +未確定'}</b></div>`+
      `<div class="msPlanProfit"><small>${warn?'暫定利益見込み':'利益'}</small><b class="${(A.profit||0)>0?'gain':(A.profit||0)<0?'loss':''}">${A.profit!=null?msSigned(A.profit):'未確定'}</b><em>利益率 ${A.rate!=null?A.rate.toFixed(1)+'%（原価基準）':'—'}${A.uncertain?'・未確定':''}</em></div></div>`
  })():`<div class="msPlanCard a"><div class="msPlanTop"><span class="msPlanLet">A</span><b>PLAN A</b></div><p class="sdNoteLine">比較できる1店舗プランがありません。</p></div>`
  const diffProfit=A&&model.profit!=null&&A.profit!=null?model.profit-A.profit:null
  const diffNet=A?model.net-A.net:null
  const Awin=diffProfit!=null&&diffProfit<0
  const label=diffProfit==null?'比較不可':Math.abs(diffProfit)<1?'同額':(Awin?'Plan Aが有利':(A.uncertain||model.uncertain?'参考上有利':'有利'))
  const diffPill=`<div class="msVsDiff"><small>${A&&model.uncertain?'差額（暫定）':'差額'}</small><b>${diffProfit!=null?msSigned(diffProfit):'—'}</b><em class="${Awin?'':''}">${label}</em></div>`
  const dt=(lab,a,b,fmt)=>{const dv=(a!=null&&b!=null)?b-a:null;return `<div class="msDtRow"><span>${lab}</span><b>${a!=null?fmt(a):'—'}</b><b>${b!=null?fmt(b):'—'}</b><b class="diff">${dv!=null?msSigned(dv):'—'}</b></div>`}
  const diffTable=`<div class="msDiffTable"><div class="msDtRow head"><span></span><b>Plan A<br><small>1店舗</small></b><b>Plan B<br><small>${model.stores.length}店舗</small></b><b>差額</b></div>`+
    dt('買取合計',A?A.buy:null,model.buyTotal,money)+
    `<div class="msDtRow"><span>経費合計</span><b>${A?(A.exp.complete?money(A.exp.total):(A.exp.total>0?money(A.exp.total):'未入力')):'—'}${A&&!A.exp.complete?'<em class="msBadge tiny warn">+未確定</em>':''}</b><b>${money(model.expConfirmed)}${model.expUncertain?'<em class="msBadge tiny warn">+未確定</em>':''}</b><b class="diff">${A?(model.expConfirmed-A.exp.total>=0?'+':'−')+'¥'+Math.abs(model.expConfirmed-A.exp.total).toLocaleString('ja-JP'):'—'}${model.expUncertain||(A&&!A.exp.complete)?'<em class="msBadge tiny warn">+未確定</em>':''}</b></div>`+
    `<div class="msDtRow net"><span>最終手取り</span><b>${A?money(A.net):'—'}</b><b>${money(model.net)}${model.uncertain?'（暫定）':''}</b><b class="diff">${diffNet!=null?msSigned(diffNet)+(model.uncertain?'（暫定）':''):'—'}</b></div>`+
    dt('原価合計',A&&A.costKnown?A.cost:null,model.costTotal,money)+
    `<div class="msDtRow profit"><span>利益</span><b>${A&&A.profit!=null?msSigned(A.profit):'—'}</b><b>${model.profit!=null?msSigned(model.profit):'—'}${model.uncertain?'（暫定）':''}</b><b class="diff">${diffProfit!=null?msSigned(diffProfit)+(model.uncertain?'（暫定）':''):'—'}</b></div></div>`
  const savedList=ledger.savedPlans.length?`<div class="msSavedList"><h3>保存済みプラン <small>SAVED PLANS</small></h3>`+ledger.savedPlans.map((a,i)=>{
    const arr=Array.isArray(a)?a:[]
    const amt=arr.reduce((n,l)=>n+(Number(l.price)||0)*(Number(l.qty)||0),0)
    const exp=arr.reduce((n,l)=>n+(Number(l.expense)||0),0)
    const dests=[...new Set(arr.map(l=>l.dest).filter(Boolean))]
    return `<div class="msSavedRow"><div><b>プラン ${i+1} <small>${arr.length}明細 ／ ${dests.length}店舗</small></b><small>${h(dests.join(' / ')||'—')}　買取 ${money(amt)} ／ 経費 ${money(exp)} ／ 手取り ${money(amt-exp)}</small></div><button type="button" class="msPlanDel" data-msact="delplan" data-i="${i}">${sdIco.trash}</button></div>`
  }).join('')+`</div>`:''
  const form=`<form class="flow sdForm msForm" id="msForm25">`+
    `<section class="sdSec"><div class="sdSecHead"><span class="sdSecNo">01</span><div class="sdSecTtl"><small>PLAN COMPARISON</small><b>プラン比較</b></div><span class="sdSecEn">COMPARE</span></div>`+
    `<div class="msVs">${planCardA}<div class="msVsMid"><span class="msVsCircle">VS</span>${diffPill}</div>${planCardB}</div></section>`+
    `<section class="sdSec"><div class="sdSecHead"><span class="sdSecNo">02</span><div class="sdSecTtl"><small>DIFFERENCE</small><b>比較の内訳</b></div><span class="sdSecEn">DIFFERENCE</span></div>${diffTable}</section>`+
    `<div class="msSaveBtns"><button type="button" class="msSaveBtn a${flash==='A'?' done':''}" data-msact="saveA">${sdIco.save} ${flash==='A'?'Plan Aを保存しました ✓':'Plan Aを保存'}</button><button type="button" class="msSaveBtn b${flash==='B'?' done':''}" data-msact="saveB">${sdIco.save} ${flash==='B'?'Plan Bを保存しました ✓':'Plan Bを保存'}</button></div>`+
    `<div class="msSellBox"><p>ⓘ 保存は在庫・資金に影響しません。<br>参考価格・未確定経費を含むPlan Bは確定したおすすめではありません。実際の売却は「すぐ売却」から登録し、その時点で利益が確定します。</p><button type="button" data-msact="sellnow">すぐ売却<br><small>SELL NOW ›</small></button></div>`+
    msStampBar(Math.max(model.maxStamp,A?.stamp||0))+
    savedList+
    `<footer class="sdDock sdFoot"><button type="button" class="sdGhostBtn" data-msback>‹ 前の画面に戻る</button><button type="submit" class="sdCta sdCtaNext">このプランですぐ売却へ <span aria-hidden="true">›</span></button></footer>`+
    `</form>`
  return msSteps(6)+form
}
function msPage(n){
  const cur=n-19
  if(n===20)return msPage20()
  const lines=selected()
  if(!lines.length){
    return msSteps(cur)+`<div class="sdEmpty"><b>振り分けプランがありません</b><p>STEP1で在庫から売却する商品を選んで、店舗への振り分けを作成してください。</p><a class="sdPurpleBtn" href="${h(route(20,{flow:started()},true))}">複数店舗売却 STEP1へ</a></div>`
  }
  if(n===21)return msPage21()
  if(n===22)return msPage22()
  if(n===23)return msPage23()
  if(n===24)return msPage24()
  return msPage25()
}

/* ---------- interactions (cm=20..25) ---------- */
app.addEventListener('click',async e=>{
  if(page<20||page>25)return
  const t=e.target
  if(t.closest('[data-mshelp]')){alert(msHelpText());return}
  const chip=t.closest('.sdChip[data-mscat]')
  if(chip&&page===20){e.preventDefault();app.querySelectorAll('.sdChip[data-mscat]').forEach(c=>c.classList.remove('active'));chip.classList.add('active');msFilter20();return}
  const act=t.closest('[data-msact]')
  if(act){
    e.preventDefault()
    const a=act.dataset.msact
    if(a==='search20'){msFilter20();return}
    if(a==='mode'){draft.msMode=act.dataset.mode==='manual'?'manual':'stock';sdPersist();const y=scrollY;render();scrollTo(0,y);return}
    if(a==='addmanual'){
      const f=app.querySelector('#msForm20');if(f){Object.assign(draft,Object.fromEntries(new FormData(f)));sdPersist()}
      const name=String(draft.msManName||'').trim();const qty=msNum(draft.msManQty)
      if(!name){alert('商品名を入力してください');return}
      if(qty==null||qty<1){alert('数量を1以上で入力してください');return}
      const rawCost=String(draft.msManCost??'').trim()
      const cost=rawCost===''?null:msNum(rawCost)
      draft.msManual=Array.isArray(draft.msManual)?draft.msManual:[]
      draft.msManual.push({id:'m'+Date.now().toString(36),name,qty,cost})
      delete draft.msManName;delete draft.msManQty;delete draft.msManCost
      sdPersist();const y=scrollY;render();scrollTo(0,y);return
    }
    if(a==='delmanual'){draft.msManual=(Array.isArray(draft.msManual)?draft.msManual:[]).filter(m=>m.id!==act.dataset.id);sdPersist();const y=scrollY;render();scrollTo(0,y);return}
    if(a==='addstore'){
      msCapture21();const ids=msStores().map(s=>s.id)
      let code='';for(let c=65;c<90;c++){const L=String.fromCharCode(c);if(!ids.includes(L)){code=L;break}}
      if(!code){alert('これ以上店舗を追加できません');return}
      ids.push(code);draft.msStoreIds=ids;sdPersist();const y=scrollY;render();scrollTo(0,y);return
    }
    if(a==='delstore'){
      msCapture21();let ids=msStores().map(s=>s.id)
      if(ids.length<=2){alert('店舗は最低2店舗必要です');return}
      ids=ids.filter(id=>id!==act.dataset.sid);draft.msStoreIds=ids;sdPersist();const y=scrollY;render();scrollTo(0,y);return
    }
    if(a==='to21'){location.assign(route(21,{flow:get('flow')},true));return}
    if(a==='expjump'){const el=app.querySelector('#msExp_'+act.dataset.sid);if(el)el.scrollIntoView({behavior:'smooth',block:'start'});return}
    if(a==='ordmove'){
      const ids=msStores().map(s=>s.id);const i=ids.indexOf(act.dataset.sid),j=i+Number(act.dataset.d)
      if(i<0||j<0||j>=ids.length)return
      ;[ids[i],ids[j]]=[ids[j],ids[i]];draft.msStoreIds=ids;sdPersist();const y=scrollY;render();scrollTo(0,y);return
    }
    if(a==='saveA'){
      const A=msPlanA(selected());if(!A){alert('保存できるプランがありません');return}
      await msSavePlanLines(msPlanAForSave(A));location.replace(route(25,{flow:get('flow'),msSaved:'A'},true));return
    }
    if(a==='saveB'){
      const pl=msPlanBForSave();if(!pl.length){alert('保存できるプランがありません');return}
      await msSavePlanLines(pl);location.replace(route(25,{flow:get('flow'),msSaved:'B'},true));return
    }
    if(a==='sellnow'){await msGoSellNow();return}
    if(a==='delplan'){await msDeletePlan(Number(act.dataset.i));return}
    return
  }
  const chk=t.closest('[data-mscheck]')
  if(chk&&page===20){
    const id=chk.dataset.mscheck;const hid=app.querySelector('#msForm20 input[name="q'+id+'"]');if(!hid)return
    const cur=Number(hid.value)||0;const next=cur>0?0:1
    hid.value=String(next);draft['q'+id]=String(next);sdPersist();msSync20();return
  }
  const q1=t.closest('[data-msq]')
  if(q1&&page===20){
    const id=q1.dataset.msq;const hid=app.querySelector('#msForm20 input[name="q'+id+'"]');if(!hid)return
    const cur=Number(hid.value)||0,max=Number(hid.dataset.max)||1
    const next=Math.max(0,Math.min(max,cur+Number(q1.dataset.d)))
    hid.value=String(next);draft['q'+id]=String(next);sdPersist();msSync20();return
  }
  const aq=t.closest('[data-msaq]')
  if(aq&&page===21){
    msCapture21()
    const [sid,i]=aq.dataset.msaq.split('_')
    const lines=msBaseLines();const l=lines[Number(i)];if(!l)return
    const key='mq_'+sid+'_'+i
    const cur=msNum(draft[key])||0
    const other=msStores().reduce((n,s)=>n+(s.id===sid?0:(msNum(draft['mq_'+s.id+'_'+i])||0)),0)
    const max=Math.max(0,l.qty-other)
    const next=Math.max(0,Math.min(max,cur+Number(aq.dataset.d)))
    draft[key]=String(next)
    const inp=app.querySelector('#msForm21 input[name="'+key+'"]');if(inp)inp.value=String(next)
    sdPersist();msSync21();return
  }
  const mm=t.closest('[data-msmethod]')
  if(mm&&page===21){
    msCapture21()
    const sid=mm.dataset.msmethod,m=mm.dataset.m==='mail'?'mail':'bring'
    draft['msMethod_'+sid]=m
    const hid=app.querySelector('#msForm21 input[name="msMethod_'+sid+'"]');if(hid)hid.value=m
    app.querySelectorAll('[data-msmethod="'+sid+'"]').forEach(b=>b.classList.toggle('on',b.dataset.m===m))
    msResetAutoPrices(sid);msCapture21();sdPersist();msSync21();return
  }
  const bk=t.closest('[data-msback]')
  if(bk){
    e.preventDefault()
    if(page===20){if(history.length>1)history.back();else location.assign(route(50,{},true));return}
    if(page===25&&get('msSaved')==='1'){location.replace(route(25,{flow:get('flow')},true));return}
    if(page>20){location.assign(route(page-1,{flow:get('flow')},true));return}
    return
  }
})
app.addEventListener('input',e=>{
  if(page<20||page>25)return
  const t=e.target
  if(page===20&&t.id==='msSearch20'){msFilter20();return}
  if(page===21){
    if(t.name&&/^mp_/.test(t.name)){t.dataset.msauto='0';msCapture21();msSync21();return}
    if(t.name&&/^mq_/.test(t.name)){msCapture21();msSync21();return}
    if(t.name&&/^msName_/.test(t.name)){msCapture21();return}
  }
  if(page===23&&t.name&&(/^me_/.test(t.name)||/^msShared/.test(t.name))){msCalc4();return}
})
app.addEventListener('change',e=>{
  if(page<20||page>25)return
  const t=e.target
  if(page===21&&t.name&&/^msName_/.test(t.name)){
    msCapture21();const sid=t.name.slice(7);msResetAutoPrices(sid);msCapture21();sdPersist();msSync21();return
  }
  if(page===21&&t.name&&/^mp_/.test(t.name)){t.dataset.msauto='0';msCapture21();msSync21();return}
})
// ===== LOTTERY & RESERVATION (cm=32..40) : ideal design =====
const LT_MONTHS=['JANUARY','FEBRUARY','MARCH','APRIL','MAY','JUNE','JULY','AUGUST','SEPTEMBER','OCTOBER','NOVEMBER','DECEMBER']
const ltPad=n=>String(n).padStart(2,'0')
const ltToday=()=>todayISO()
const ltDate=d=>{const m=String(d||'').match(/^(\d{4})-(\d{2})-(\d{2})/);return m?m[1]+'/'+m[2]+'/'+m[3]:String(d||'')}
const ltMD=d=>{const m=String(d||'').match(/^\d{4}-(\d{2})-(\d{2})/);return m?Number(m[1])+'/'+Number(m[2]):(d||'未定')}
const ltMDay=d=>{const m=String(d||'').match(/^(\d{4})-(\d{2})-(\d{2})/);return m?m[1]+'/'+m[2]+'/'+m[3]:String(d||'未確認')}
const ltJpMD=d=>{const m=String(d||'').match(/^(\d{4})-(\d{2})-(\d{2})/);return m?Number(m[2])+'月'+Number(m[3])+'日':String(d||'')}
const ltTime=s=>{const m=String(s||'').match(/[T ](\d{2}):(\d{2})/);return m?m[1]+':'+m[2]:''}
const ltWD=['日','月','火','水','木','金','土']
const ltW=d=>{const t=Date.parse(String(d||'').slice(0,10)+'T00:00:00Z');return Number.isFinite(t)?ltWD[new Date(t).getUTCDay()]:''}
const ltDateTime=s=>{const m=String(s||'').match(/^(\d{4}-\d{2}-\d{2})[T ](\d{2}:\d{2})/);return m?m[1]+' '+m[2]:String(s||'')}
const ltNum=v=>{if(v==null||v==='')return null;const n=Number(v);return Number.isFinite(n)?n:null}
const ltResList=()=>Array.isArray(ledger.reservations)?ledger.reservations:[]
const ltResByKey=k=>ltResList().find(r=>r.key===k)
const ltSettings=()=>ledger.settings||{}
const ltProd=r=>{if(!r)return null;const p=byId.get(r.product);if(p)return p;if(r.product&&String(r.product).startsWith('event:'))return {id:r.product,n:r.name||'商品名未確認',t:r.title||'pokemon',y:r.productY||'box',masterOnly:false,virtual:true};return null}
const ltTotal=r=>Number(r.qty||0)*Number(r.unit||0)
const ltBalance=r=>Math.max(0,ltTotal(r)-Number(r.paid||0))
const ltIsWaiting=r=>r.status==='抽選待ち'
const ltIsActive=r=>['予約済み','当選','抽選待ち'].includes(r.status)
const ltIsLottery=r=>r.method==='抽選応募'||['抽選待ち','当選','落選','未応募'].includes(r.status)||r.kind==='lottery'
const ltName=r=>{const p=ltProd(r);return r.name||p?.n||'商品名未確認'}
const ltTitleLabel=r=>{const p=ltProd(r);return TITLES[p?.t||r.title]||''}
const ltUnitWord=r=>{if(r.unitLabel)return r.unitLabel;const p=ltProd(r);return p&&p.y==='box'?'BOX':(p?sdUnitWord(p):'点')}
const ltPayState=r=>{const t=ltTotal(r),paid=Number(r.paid||0);if(paid<=0)return {key:'unpaid',label:'未払い',cls:'unpaid'};if(paid<t)return {key:'partial',label:'一部支払済み',cls:'partial'};return {key:'paid',label:'支払済み',cls:'paid'}}
const ltProgLabel=r=>{
  if(r.status==='抽選待ち')return '応募済み・結果待ち'
  if(r.status==='当選')return '当選・購入待ち'
  if(r.status==='落選')return '落選'
  if(r.status==='未応募')return '未応募'
  if(r.status==='予約済み')return '予約済み・受取待ち'
  if(r.status==='購入完了')return '購入・受取完了'
  if(r.status==='キャンセル')return 'キャンセル'
  return r.status||'状態未確認'
}
const ltProgTone=r=>r.status==='抽選待ち'?'wait':r.status==='当選'?'win':r.status==='落選'||r.status==='キャンセル'||r.status==='未応募'?'off':r.status==='購入完了'?'done':'reserved'
const ltThumb=(p,cls='')=>p?sdThumb(p,'ltTh '+cls):`<span class="sdThumb ltTh ${cls}"><span class="art">画像なし</span></span>`

const ltFeed=()=>Array.isArray(window.cmReservationFeed)?window.cmReservationFeed:[]
const ltFeedStatus=f=>{
  const from=Date.parse(f.start),end=Date.parse(f.end),now=Date.now()
  if(!f.start||!f.end||!(end>from))return '未確認'
  return now<from?'開始前':now>=end?'受付終了':'受付中'
}
const ltSoon=f=>{const end=Date.parse(f.end);return ltFeedStatus(f)==='受付中'&&Number.isFinite(end)&&end>Date.now()&&end-Date.now()<=48*3600000}
const ltFeedOfficial=f=>f.verified===true&&/^https:\/\//.test(f.url||'')
const ltFeedKind=f=>f.kind||(/抽選|応募|lottery/i.test(f.name||'')?'lottery':'reserve')
const ltFeedRegion=f=>f.region||f.area||''
const ltFeedPrice=f=>{const v=f.price??f.salePrice;return Number.isSafeInteger(v)?money(v):'未確認'}
const ltTile=(f,cls='')=>{const t=TITLES[f.title]||'抽選';return `<span class="ltTile ${cls}"><b>${h(t)}</b><small>${h(f.category||'商品情報')}</small></span>`}
const ltFeedBadge=f=>{
  const st=ltFeedStatus(f),soon=ltSoon(f),kind=ltFeedKind(f)
  const label=st==='受付中'?(kind==='lottery'?(soon?'抽選受付中・締切間近':'抽選受付中'):(soon?'予約受付中・締切間近':'予約受付中')):st==='開始前'?'受付開始前':st==='受付終了'?'受付終了':'受付状況未確認'
  const tone=st==='受付中'?(soon?'soon':kind==='lottery'?'open':'res'):st==='開始前'?'before':'off'
  return `<span class="ltBadge t-${tone}">${h(label)}</span>`
}

/* ---- lottery dismiss (受けない) & applied (応募済み) ---- */
const ltDismissKey='cm-lt-dismissed-v1'
let ltDisCache=null
const ltDismissed=()=>{
  if(ltDisCache)return ltDisCache
  try{const a=JSON.parse(localStorage.getItem(ltDismissKey)||'[]');ltDisCache=new Set(Array.isArray(a)?a.filter(x=>typeof x==='string'):[])}catch{ltDisCache=new Set()}
  return ltDisCache
}
const ltDismissSave=ids=>{ltDisCache=new Set(ids);try{localStorage.setItem(ltDismissKey,JSON.stringify([...ltDisCache]))}catch{}}
const ltIsDismissed=f=>!!f&&ltDismissed().has(f.id)
const ltAppliedLabel=f=>ltFeedKind(f)==='lottery'?'応募済み':'予約済み'
function ltAppliedRes(f){
  if(!f)return null
  const active=ltResList().filter(ltIsActive)
  if(!active.length)return null
  const direct=active.find(r=>r.eventId&&r.eventId===f.id)
  if(direct)return direct
  const store=String(f.store||'').trim()
  if(!store)return null
  const same=active.filter(r=>String(r.store||'').trim()===store)
  if(!same.length)return null
  const pid=f.product||(ltFeedProductCached(f)?.id||'')
  const fn=ltNoSpace(f.name||'')
  return same.find(r=>{
    if(pid&&r.product===pid)return true
    const rn=ltNoSpace(r.name||ltName(r))
    return !!(fn&&rn&&(fn===rn||fn.includes(rn)||rn.includes(fn)))
  })||null
}

function ltHead(kind){
  const feed=ltFeed(),today=ltToday()
  const day=/^\d{4}-\d{2}-\d{2}$/.test(get('day'))?get('day'):today
  const ym=day.slice(0,7)
  const list=ltResList(),pending=list.filter(ltIsActive)
  const fixed=pending.filter(r=>!ltIsWaiting(r))
  const cur=ltResByKey(get('rid'))
  const map={
    32:{h1:'抽選・予約',en:'LOTTERY &\nRESERVATION',sub:'抽選・予約の受付情報を確認できます',top:'LOTTERY',side:'抽選',mid:'締切間近 '+feed.filter(ltSoon).length+'件',bottom:'RESERVE',ghost:'RESERVE'},
    33:{h1:'抽選・予約 詳細',en:'LOTTERY DETAIL',sub:'公式の応募条件と期限を確認できます',top:'LOTTERY',side:'抽選',mid:'公式情報',bottom:'RESERVE',ghost:'DETAIL'},
    34:{h1:'自分の抽選・予約',en:'MY RESERVATIONS',sub:'応募・予約の進行状況を管理します',top:'LOTTERY',side:'抽選',mid:'管理',bottom:'RESERVE',ghost:'MY'},
    35:{h1:'手動登録',en:'MANUAL RESERVATION',sub:'店頭・電話・オンライン予約を登録します',top:'LOTTERY',side:'抽選',mid:'新規登録',bottom:'RESERVE',ghost:'ENTRY'},
    36:{h1:'予約詳細',en:'MY RESERVATION DETAIL',sub:'自身の予約・内金・残額を確認できます',top:'LOTTERY',side:'抽選',mid:cur?ltPayState(cur).label:'予約詳細',bottom:'RESERVE',ghost:'DETAIL'},
    37:{h1:'支払予定',en:'PAYMENT SCHEDULE',sub:'確定支払予定と抽選待ちを分けて管理',top:'LOTTERY',side:'抽選',mid:'確定 '+money(sum(fixed,ltBalance)),bottom:'RESERVE',ghost:'PAYMENT'},
    38:{h1:'カレンダー',en:'LOTTERY & RESERVATION CALENDAR',sub:'受付・締切・発表・支払・受取期限を月間で確認',top:'LOTTERY',side:'抽選',mid:Number(ym.slice(0,4))+'年'+Number(ym.slice(5,7))+'月',bottom:'RESERVE',ghost:'CALENDAR'},
    39:{h1:'購入・受取',en:'PURCHASE & RECEIPT',sub:'受取数量と在庫登録を選択します',top:'LOTTERY',side:'抽選',mid:'一部受取',bottom:'RESERVE',ghost:'RECEIPT'},
    40:{h1:'抽選・予約設定',en:'RESERVATION SETTINGS',sub:'お気に入り・通知・連携を設定します',top:'LOTTERY',side:'抽選',mid:'一般公開版',bottom:'RESERVE',ghost:'SETTINGS'}
  }
  const c=map[kind]||map[32]
  const enHtml=String(c.en).split('\n').map(x=>h(x)).join('<br>')
  return `<header class="ltHead" data-ghost="${h(c.ghost)}">`+
    `<div class="ltBrandRow"><a class="ltBrand" href="${h(route(1))}"><i class="ltSq" aria-hidden="true"></i><span><b>CARD MARKET</b><small>TRADING CARD PRICE &amp; INVENTORY</small></span></a>`+
    `<span class="ltTools"><a href="${h(route(56))}" aria-label="検索">${sdIco.search}</a><a href="market-alert.html" aria-label="通知">${sdIco.bell}</a></span></div>`+
    `<div class="ltHeadMain"><div class="ltHeadLeft"><h1>${h(c.h1)}</h1><b class="ltHeadEn">${enHtml}</b><p class="ltHeadSub">${h(c.sub)}</p></div>`+
    `<div class="ltSide"><small>${h(c.top)}</small><strong>${h(c.side)}</strong><em>${h(c.mid)}</em><span>${h(c.bottom)}</span></div></div></header>`
}
const ltSec=(no,title,en,right)=>`<div class="ltSecHead"><span class="ltSecNo">${sdPad2(no)}</span><div class="ltSecMid"><b>${h(title)}</b><small>${h(en)}</small></div>${right?`<span class="ltSecRight">${right}</span>`:''}</div>`
const ltTabs=active=>`<div class="ltTabs" role="tablist"><a class="${active===32?'on':''}" role="tab" aria-selected="${active===32}" href="${h(route(32))}">抽選・予約情報</a><a class="${active===34?'on':''}" role="tab" aria-selected="${active===34}" href="${h(route(34))}">自分の管理</a></div>`
const ltInfo=x=>`<div class="ltInfo"><i aria-hidden="true">i</i><span>${x}</span></div>`
const ltNote=x=>`<p class="ltNoteP">${x}</p>`
const ltDock=(back,cta)=>`<footer class="ltDock">${back||''}${cta||''}</footer>`
const ltRow2=(k,v)=>`<div class="ltRow2"><span>${k}</span><b>${v}</b></div>`
const ltInp=(name,label,type,init,opts={})=>{
  const v=draft[name]!==undefined?draft[name]:init
  const extra=(type==='number'?` min="${opts.min??0}" step="1" inputmode="numeric"`:'')+(opts.max!=null?` max="${opts.max}"`:'')
  return `<input class="ltIn${opts.cls?' '+opts.cls:''}" name="${name}" type="${type}" aria-label="${h(label)}" value="${h(v)}" ${opts.req?'required':''} ${opts.placeholder?`placeholder="${h(opts.placeholder)}"`:''}${extra}>`
}
const ltSelOpts=(name,label,options,val)=>`<select class="ltSel" name="${name}" aria-label="${h(label)}">${Object.entries(options).map(([k,v])=>`<option value="${h(k)}" ${k===val?'selected':''}>${h(v)}</option>`).join('')}</select>`

/* ---------- cm=32 : LOTTERY & RESERVATION TOP ---------- */
function ltFeedCard(f,{dismissedView=false}={}){
  const p=f.product?(byId.get(f.product)||ltFeedProductCached(f)):ltFeedProductCached(f)
  const soon=ltSoon(f)
  const applied=ltAppliedRes(f),isDis=ltIsDismissed(f)
  const meta=f.category||TITLES[f.title]||f.title||''
  const store=`<span class="ltStoreChip">${h(f.store||'店舗未確認')}${ltFeedRegion(f)?'・'+h(ltFeedRegion(f)):''}${f.methodLabel?'／'+h(f.methodLabel):''}</span>`
  const period=f.start&&f.end?`受付 ${ltMD(f.start)}${ltTime(f.start)?' '+ltTime(f.start):''} 〜 ${ltMD(f.end)}${ltTime(f.end)?' '+ltTime(f.end):''}`:(f.published?`掲載 ${h(f.published)}`:'受付期間 未確認')
  let soonTxt=''
  if(soon){const sameDay=ltToday()===(f.end||'').slice(0,10);soonTxt=`<div class="ltSoonLine">⏰ ${sameDay?'本日':'まもなく'}${ltTime(f.end)||''}締切${sameDay?'':'（あと'+Math.max(1,Math.ceil((Date.parse(f.end)-Date.now())/86400000))+'日）'}</div>`}
  const off=ltFeedOfficial(f)?'<span class="ltOffBadge ok">公式</span>':'<span class="ltOffBadge">未確認</span>'
  const disBtn=dismissedView
    ?`<button type="button" class="ltDismissBtn undo" data-ltundismiss="${h(f.id)}">元に戻す（再表示）</button>`
    :`<button type="button" class="ltDismissBtn" data-ltdismiss="${h(f.id)}" aria-label="この受付情報を一覧から除外">× 受けない</button>`
  return `<div class="ltFeedCard${applied?' isApplied':''}${isDis?' isDismissed':''}" data-ltcard="${h(f.id)}">`+
    `<a class="ltFeedLink" href="${h(route(33,{event:f.id}))}">`+
    (p?ltThumb(p,'ltFeedTh'):ltTile(f,'ltFeedTh'))+
    `<span class="ltFeedMain"><span class="ltFeedBadgeRow">${ltFeedBadge(f)}${applied?`<span class="ltBadge t-applied">✓ ${h(ltAppliedLabel(f))}</span>`:''}${isDis?'<span class="ltBadge t-off">除外中</span>':''}${off}</span><b class="ltFeedName">${h(f.name||'名称未確認')}</b>`+
    `<small class="ltFeedMeta">${h(meta)}</small>${store}<small class="ltFeedPeriod">${period}</small>${soonTxt}</span>`+
    `<span class="ltFeedPrice"><b>${ltFeedPrice(f)}</b><small>販売価格</small><em class="ltChev" aria-hidden="true">›</em></span></a>`+
    `<span class="ltFeedFoot">${disBtn}</span></div>`
}

function ltTopPage(){
  const feed=ltFeed()
  const area=ltSettings().area||'愛知'
  const dis=ltDismissed()
  const showDis=get('ltview')==='dismissed'
  const hideAp=get('lthide')==='1'
  const titleBase=feed.filter(f=>!title||f.title===title)
  const disBase=titleBase.filter(f=>dis.has(f.id))
  const liveBase=titleBase.filter(f=>!dis.has(f.id))
  const appliedMap=new Map()
  for(const f of liveBase){const r=ltAppliedRes(f);if(r)appliedMap.set(f.id,r)}
  const isAp=f=>appliedMap.has(f.id)
  const appliedCount=liveBase.filter(isAp).length
  const source=showDis?disBase:liveBase
  let hits=source.filter(f=>(!get('region')||(ltFeedRegion(f)||'')===get('region'))&&(!get('store')||f.store===get('store'))&&(!get('status')||ltFeedStatus(f)===get('status'))&&[f.name,f.store,f.product||''].join(' ').normalize('NFKC').toLowerCase().includes(query.normalize('NFKC').toLowerCase()))
  if(!showDis&&hideAp)hits=hits.filter(f=>!isAp(f))
  const rank=f=>{const st=ltFeedStatus(f);return ltSoon(f)?0:st==='受付中'?1:st==='開始前'?2:3}
  hits.sort((a,b)=>(showDis?0:(Number(isAp(a))-Number(isAp(b))))||((ltFeedRegion(a)===area)?0:1)-((ltFeedRegion(b)===area)?0:1)||rank(a)-rank(b)||(Date.parse(a.end||a.start||a.published)||9e15)-(Date.parse(b.end||b.start||b.published)||9e15))
  const cnt={
    lottery:liveBase.filter(f=>ltFeedStatus(f)==='受付中'&&ltFeedKind(f)==='lottery').length,
    reserve:liveBase.filter(f=>ltFeedStatus(f)==='受付中'&&ltFeedKind(f)!=='lottery').length,
    before:liveBase.filter(f=>ltFeedStatus(f)==='開始前').length,
    soon:liveBase.filter(ltSoon).length,
    unknown:liveBase.filter(f=>ltFeedStatus(f)==='未確認').length
  }
  const regions=[...new Set(feed.map(ltFeedRegion).filter(Boolean))]
  const search=ltSearchBox('商品名・店舗名で検索')
  const regionChips=regions.length?`<div class="ltChipsRow">${chips('region',{'':'地域：すべて',...Object.fromEntries(regions.map(x=>[x,x]))})}</div>`:''
  const storeSel=`<div class="ltSelectRow">${select('store','店舗',feed.map(f=>f.store).filter(Boolean))}</div>`
  const toggleRow=`<div class="ltTogRow">`+
    `<button type="button" class="ltTogBtn${hideAp?' on':''}" data-lthideap="${hideAp?'0':'1'}">${hideAp?`応募済みも表示（${appliedCount}件）`:`応募済みを隠す（${appliedCount}件）`}</button>`+
    `<button type="button" class="ltTogBtn${showDis?' on':''}" data-ltshowdis="${showDis?'0':'1'}">除外済み（${disBase.length}件）</button>`+
    `</div>`
  const band=`<div class="ltBand" data-bg="LOTTERY"><div class="ltBandGrid"><div><small>抽選受付中</small><b>${cnt.lottery}件</b></div><div><small>予約受付中</small><b>${cnt.reserve}件</b></div><div><small>開始前</small><b>${cnt.before}件</b></div><div><small>締切間近</small><b class="soon">${cnt.soon}件</b></div></div>${cnt.unknown?`<p class="ltBandSub">受付状況未確認 ${cnt.unknown}件を含みます</p>`:''}</div>`
  const listHtml=hits.length?`<div class="ltCard ltFeedList">${hits.map(f=>ltFeedCard(f,{dismissedView:showDis})).join('')}</div>`:`<div class="ltEmpty">${showDis?'除外した受付情報はありません':'該当する受付情報はありません'}</div>`
  const officialTarget=liveBase.find(f=>ltFeedOfficial(f))||feed.find(f=>f.verified&&/^https:\/\//.test(f.url||''))
  const officialHref=officialTarget?(officialTarget.url||officialTarget.index||route(32)):route(32)
  const grid=`<div class="ltLinkGrid"><a href="${h(officialHref)}"${officialTarget&&/^https:/.test(officialHref)?' target="_blank" rel="noopener"':''}>公式情報を見る</a><a href="${h(route(34))}">自分の応募・予約管理</a><a href="${h(go(40))}">お気に入り店舗・地域設定</a><a href="${h(go(40))}">抽選・予約設定</a></div>`
  return ltTabs(32)+search+
    `<div class="ltChipsRow">${chips('t',{'':'すべて',...TITLES})}</div>`+
    regionChips+`<div class="ltChipsRow">${chips('status',{'':'受付状況','受付中':'受付中','開始前':'開始前','受付終了':'受付終了','未確認':'未確認'})}</div>`+storeSel+
    toggleRow+
    band+ltSec(1,showDis?'除外済みの受付情報':'締切間近・受付中',showDis?'DISMISSED':'NOW OPEN',h(area)+'店頭優先')+listHtml+
    ltNote(showDis?'「元に戻す（再表示）」で一覧へ戻せます。除外した情報は件数（抽選受付中・締切間近など）に含めません。':'締切間近は受付中件数の内数です。公式情報には「公式」、未確認情報には「未確認」を表示します。応募済みの情報は一覧の下に表示します。')+
    grid+
    ltInfo('公式情報のみ「公式」として表示し、未確認情報は区別します。受付終了は受付中として表示しません。自動応募・自動購入は行いません。')+
    ltDock('',`<a class="sdCta" href="${h(route(34))}">自分の管理を見る ›</a>`)
}

/* ---------- cm=33 : LOTTERY & RESERVATION DETAIL ---------- */
function ltDetailPage(){
  const f=ltFeed().find(x=>x.id===get('event'))
  if(!f)return ltNote('情報未取得')+ltDock(`<a class="sdGhostBtn" href="${h(route(32))}">‹ 一覧へ戻る</a>`,'')
  const p=f.product?(byId.get(f.product)||ltFeedProduct(f)):ltFeedProduct(f)
  const off=ltFeedOfficial(f),st=ltFeedStatus(f),kind=ltFeedKind(f)
  const price=ltFeedPrice(f)
  const applied=ltAppliedRes(f),dis=ltIsDismissed(f)
  const meta=f.category||TITLES[f.title]||''
  const statusLabel=st==='受付中'?(ltSoon(f)?(kind==='lottery'?'抽選受付中・本日締切':'予約受付中・本日締切'):(kind==='lottery'?'抽選受付中':'予約受付中')):st==='開始前'?'受付開始前':st==='受付終了'?'受付終了':'受付状況未確認'
  const tone=st==='受付中'?(ltSoon(f)?'soon':kind==='lottery'?'open':'res'):st==='開始前'?'before':'off'
  const period=f.start&&f.end?`${ltMD(f.start)}${ltTime(f.start)?' '+ltTime(f.start):''} 〜 ${ltMD(f.end)}${ltTime(f.end)?' '+ltTime(f.end):''}`:'未確認'
  const cond=[
    ['受付期間',h(period)],
    ['応募条件',h(f.conditions||'未確認')],
    ['当選発表',f.result?h(ltMDay(f.result)):'未確認'],
    ['購入・受取期間',h(f.pickup||'未確認')],
    ['受取方法',h(f.receive||f.receiveMethod||'未確認')],
    ['本人確認',h(f.identity||'未確認')],
    ['購入上限',h(f.limit!=null&&f.limit!==''?String(f.limit):'未確認')],
    ['送料',h(f.shipping||'未確認')]
  ]
  const hero=`<div class="ltProdCard">${p?ltThumb(p,'ltProdTh'):ltTile(f,'ltFeedTh')}<div class="ltProdMain"><b class="ltProdName">${h(f.name||'名称未確認')}</b><small class="ltProdSub">${h(meta||'商品情報')}</small>`+
    `<small class="ltProdSub">発売日 ${h(f.release?ltMDay(f.release):'未確認')}</small>`+
    `<div class="ltRow2 ltRowTop"><span>販売価格</span><b>${price}</b></div>`+
    `<span class="ltStoreChip">${h(f.store||'店舗未確認')}${ltFeedRegion(f)?'・'+h(ltFeedRegion(f)):''}${f.methodLabel?'／'+h(f.methodLabel):''}</span>`+
    `<div class="ltBadges"><span class="ltBadge t-${tone}">${h(statusLabel)}</span>${applied?`<span class="ltBadge t-applied">✓ ${h(ltAppliedLabel(f))}</span>`:''}${dis?'<span class="ltBadge t-off">除外中</span>':''}${off?'<span class="ltOffBadge ok">公式</span>':'<span class="ltOffBadge">未確認</span>'}</div></div></div>`
  const condCard=`<div class="ltCard ltPad">${cond.map(([k,v])=>ltRow2(k,v)).join('')}</div>`
  const srcCard=`<div class="ltCard ltPad">${ltRow2('情報取得日時',h(f.observed?ltDateTime(f.observed):(f.fetchedAt?ltDateTime(f.fetchedAt):'未確認')))}${ltRow2('取得元',off?'公式応募ページ':h(f.source||'未確認'))}</div>`
  const hasUrl=/^https:\/\//.test(f.url||'')
  const regHref=route(35,{flow:started(),id:p&&!p.masterOnly?p.id:null,event:f.id})
  const btnRow=`<div class="ltBtnRow">${hasUrl?`<a class="ltBtn primary" href="${h(f.url)}" target="_blank" rel="noopener">公式応募ページを開く</a>`:'<span class="ltBtn primary dis">公式応募ページを開く</span>'}<a class="ltBtn" href="${h(regHref)}">管理へ登録</a></div>`
  const appliedNote=applied?`<div class="ltAppliedNote"><b>✓ ${h(ltAppliedLabel(f))}</b><span>「${h(ltName(applied))}」として管理に登録されています</span><a href="${h(route(36,{rid:applied.key,flow:started()}))}">登録内容を見る ›</a></div>`:''
  const dismissBtn=`<button type="button" class="ltBtnDismissWide${dis?' on':''}" ${dis?`data-ltundismiss="${h(f.id)}"`:`data-ltdismiss="${h(f.id)}"`}>${dis?'除外を解除して一覧に戻す':'× 受けない（一覧から除外する）'}</button>`
  const bo=p&&!p.masterOnly&&offers(p).valid.length?offers(p).valid[0]:null
  const buy=`<div class="ltCard ltPad"><div class="ltRow2 ltRowTop"><span>買取価格</span><b>${bo?money(bo[2]):'未発表'}</b></div><p class="ltSmallNote">将来価格の予測・推定は行いません。発表済み価格も売却時の金額を保証しません。</p></div>`
  return ltSec(1,'商品情報','PRODUCT',off?'公式情報':'未確認情報')+hero+
    ltSec(2,'応募・購入条件','CONDITIONS')+condCard+srcCard+appliedNote+btnRow+dismissBtn+
    ltSec(3,'買取価格','BUYBACK')+buy+
    ltInfo('応募は公式ページで本人が行います。管理へ登録すると、この受付情報は応募済みとして一覧の下に表示されます。登録だけでは在庫・会計は変動しません。実際の購入登録時のみ在庫・会計へ連携します。締切はMARKET ALERTで通知できます。')+
    ltDock(`<a class="sdGhostBtn" href="${h(route(32))}">‹ 一覧へ戻る</a>`,`<a class="sdCta" href="${h(regHref)}">管理へ登録 ›</a>`)
}

/* ---------- cm=34 : MY RESERVATIONS ---------- */
function ltMyRow(r){
  const p=ltProd(r),tone=ltProgTone(r),pay=ltPayState(r),u=ltUnitWord(r),lottery=ltIsLottery(r)
  const tl=ltTitleLabel(r)
  const sub1=`${tl?h(tl)+'／':''}${lottery?'抽選':'予約'}`
  const sub2=`${h(r.store||'店舗未記入')}${r.area?'・'+h(r.area):''}／${h(r.method||(lottery?'抽選応募':'店頭予約'))}`
  let l3='',l4='',amt=0,cap='購入予定金額'
  if(r.status==='抽選待ち'||r.status==='未応募'){
    l3=`締切 ${r.deadline?ltMD(r.deadline):'未定'} ／ 発表 ${r.result?ltMD(r.result):'未定'}${r.release?'・発売 '+ltMD(r.release):''}`
    amt=ltTotal(r)
  }else if(r.status==='落選'||r.status==='キャンセル'){
    l3=r.status==='落選'?`発表 ${r.result?ltMDay(r.result):'未確認'}`:`${r.date?ltMDay(r.date)+' ':''}キャンセル済み`
    amt=0;cap='購入予定金額'
  }else if(r.status==='購入完了'){
    const actual=sum(r.receipts||[],x=>Number(x.cost)||0)
    l3=`実際の購入金額`;l4=`${r.pickup?'受取期限 '+ltMD(r.pickup)+'・':''}${r.receipts?.length?'受取済み':'完了'}`;amt=actual;cap='実際の購入金額'
  }else{
    l3=`${r.qty}${u} × ${money(r.unit)} / 支払済み ${money(r.paid)}・残り ${money(ltBalance(r))}`
    l4=r.status==='当選'?`${r.pickup?'受取期限 '+ltMD(r.pickup)+'・':''}${pay.label}`:`${r.release?'発売日 '+ltMD(r.release)+'／':''}受取期限 ${r.pickup?ltMD(r.pickup):'未定'}・${pay.label}`
    amt=ltTotal(r)
  }
  return `<a class="ltMyRow" href="${h(route(36,{rid:r.key,flow:started()}))}">`+
    ltThumb(p,'ltRowTh')+
    `<span class="ltMyMain"><span class="ltMyBadges"><span class="ltBadge t-${tone}">${h(ltProgLabel(r))}</span></span>`+
    `<b class="ltMyName">${h(ltName(r))}</b><small class="ltMySub">${sub1}</small><small class="ltMySub">${sub2}</small><small class="ltMyLine">${l3}</small>${l4?`<small class="ltMyLine">${l4}</small>`:''}</span>`+
    `<span class="ltMyAmt"><b>${money(amt)}</b><small>${cap}</small><em aria-hidden="true">›</em></span></a>`
}

function ltMyPage(){
  const list=ltResList().filter(r=>{const p=ltProd(r);return !title||p?.t===title||r.title===title})
  const lottery=list.filter(ltIsLottery)
  const normal=list.filter(r=>!ltIsLottery(r))
  const pending=list.filter(ltIsActive)
  const waiting=pending.filter(ltIsWaiting)
  const fixed=pending.filter(r=>!ltIsWaiting(r))
  const pc={unpaid:0,partial:0,paid:0}
  for(const r of fixed)pc[ltPayState(r).key]++
  const pcLabel={unpaid:'未払い',partial:'一部支払済み',paid:'支払済み'}
  const payTxt=['unpaid','partial','paid'].filter(k=>pc[k]>0).map(k=>pcLabel[k]+pc[k]+'件').join('・')||'支払い対象なし'
  const payCard=`<div class="ltCard ltPaySummary">`+
    `<div class="ltRow2"><span>支払い状況<span class="ltTiny">（進行状況とは別管理）</span></span><b>${h(payTxt)}</b></div>`+
    `<div class="ltRow2"><span>確定残り支払予定</span><b>${money(sum(fixed,ltBalance))}</b></div>`+
    `<div class="ltRow2"><span>抽選結果待ち<span class="ltTiny">（別表示・未確定）</span></span><b class="orange">${money(sum(waiting,ltBalance))}</b></div></div>`
  const links=`<div class="ltLinkGrid"><a href="${h(go(35))}">＋ 手動登録</a><a href="${h(route(37,{flow:started()}))}">支払予定</a><a href="${h(route(38,{flow:started()}))}">カレンダー</a><a href="${h(go(40))}">抽選・予約設定</a></div>`
  return ltTabs(34)+
    ltSec(1,'抽選の進行状況','LOTTERY STATUS','応募≠当選')+
    (lottery.length?`<div class="ltCard ltRows">${lottery.map(ltMyRow).join('')}</div>`:'<div class="ltEmpty">抽選の応募・予約はありません</div>')+
    ltSec(2,'予約の進行状況','RESERVATION STATUS','予約≠購入完了')+
    (normal.length?`<div class="ltCard ltRows">${normal.map(ltMyRow).join('')}</div>`:'<div class="ltEmpty">店頭・電話・オンラインの予約はありません</div>')+
    payCard+links+
    ltNote('各行タップで予約詳細へ進みます。未応募・落選・キャンセル・購入完了は支払予定額に含めません。')+
    ltInfo('同一商品でも店舗ごとに個別管理します。購入予定金額と実際の支払金額は区別し、応募・予約登録だけでは在庫・会計は変動しません。')+
    ltDock(`<a class="sdGhostBtn" href="${h(route(32))}">‹ 情報一覧へ戻る</a>`,`<a class="sdCta" href="${h(go(35))}">手動登録 ›</a>`)
}

/* ---------- cm=35 : MANUAL RESERVATION ---------- */
function ltMethodButtons(sel){
  return `<div class="ltMethRow" role="group" aria-label="予約方法">${['店頭予約','電話予約','オンライン予約','抽選応募','その他'].map(m=>`<button type="button" class="ltMethChip${m===sel?' on':''}" data-ltmethod="${h(m)}" aria-pressed="${m===sel}">${h(m)}</button>`).join('')}</div>`
}
/* ---- lottery/reservation feed → cm=35 auto-fill helpers ---- */
const ltDateTokens=v=>{
  const s=String(v??'').normalize('NFKC')
  const out=[],today=todayISO(),cur=Number(today.slice(0,4)),lim=Date.parse(today+'T00:00:00Z')-180*86400000
  const re=/(\d{4})\s*[-\/.年]\s*(\d{1,2})\s*[-\/.月]\s*(\d{1,2})\s*日?|(\d{1,2})\s*[\/月]\s*(\d{1,2})\s*日?/g
  let m
  while((m=re.exec(s))){
    let y,mo,da
    if(m[1]){y=Number(m[1]);mo=Number(m[2]);da=Number(m[3])}
    else{y=cur;mo=Number(m[4]);da=Number(m[5])}
    if(!(mo>=1&&mo<=12&&da>=1&&da<=31))continue
    if(!m[1]){const t=Date.UTC(y,mo-1,da);if(t<lim)y+=1}
    const d=new Date(Date.UTC(y,mo-1,da))
    if(d.getUTCMonth()!==mo-1||d.getUTCDate()!==da)continue
    out.push(y+'-'+String(mo).padStart(2,'0')+'-'+String(da).padStart(2,'0'))
  }
  return out
}
const ltDateFirst=v=>{const a=ltDateTokens(v);return a.length?a[0]:''}
const ltDateLast=v=>{const a=ltDateTokens(v);return a.length?a[a.length-1]:''}
const ltFeedAreaOf=f=>{const r=String(ltFeedRegion(f)||'');if(r==='愛知')return '愛知';if(/大阪|関西/.test(r))return '大阪';if(/東京|関東/.test(r))return '東京';return 'その他'}
const ltFeedMethodOf=f=>{
  if(ltFeedKind(f)==='lottery')return '抽選応募'
  const s=String(f.methodLabel||f.method||'')
  if(/抽選|応募|くじ/.test(s))return '抽選応募'
  if(/電話/.test(s))return '電話予約'
  if(/web|オンライン|ネット|通販|公式|アプリ|base|楽天/i.test(s))return 'オンライン予約'
  if(/店頭|店舗/.test(s))return '店頭予約'
  return 'その他'
}
const ltFeedUnit=f=>{
  if(!f)return null
  const raw=f.price??f.salePrice
  let n=typeof raw==='number'?raw:Number(String(raw??'').replace(/[^\d]/g,''))
  if(!Number.isSafeInteger(n)||n<=0){const m=String(f.name||'').normalize('NFKC').match(/(\d[\d,]*)\s*円/);n=m?Number(m[1].replace(/,/g,'')):null}
  return Number.isSafeInteger(n)&&n>0?n:null
}
const ltNorm=s=>String(s||'').normalize('NFKC').toLowerCase()
const ltNoSpace=s=>ltNorm(s).replace(/[\s　・\-–—/／()（）【】\[\]「」『』、,。.!！?？+＋×*※〜~]/g,'')
const LT_MATCH_GENERIC=new Set(['one','piece','box','card','game','the','and','pack','set','vol','edition','version','pokemon','yu','gi','oh','union','arena','dragon','ball','collection','vmax','vstar','ex','カードゲーム','ポケモンカードゲーム','ワンピースカードゲーム','拡張パック','ブースターパック','エクストラブースター','強化拡張パック','ハイクラスパック','構築デッキ','プレミアム','カード','パック','ボックス','セット','販売','抽選','限定','記念','予約','受付','バージョン'])
function ltFeedMatchScore(f,p){
  if(!f||!p)return 0
  if(f.product&&f.product===p.id)return 100
  if(f.title&&f.title!==p.t)return 0
  const nf=String(f.name||'').normalize('NFKC'),fn=ltNoSpace(nf)
  let sc=0
  const codes=new Set()
  for(const m of nf.matchAll(/【\s*([A-Za-z]{1,4}-?\d{1,3})\s*】/g))codes.add(m[1].toUpperCase())
  for(const m of nf.matchAll(/\b(OP-\d{2}|EB-\d{2}|PRB-\d{2}|SB-?\d{2}|FB\d{2})\b/g))codes.add(m[1].toUpperCase())
  const pc=String(p.c||'').trim().toUpperCase().replace(/\s+/g,'')
  if(pc&&/^[A-Z0-9\-]{2,12}$/.test(pc)&&codes.has(pc))sc+=20
  const pn=ltNoSpace(p.n)
  if(pn.length>=3&&fn.includes(pn))sc+=8+Math.min(pn.length,10)
  const toks=ltNorm(p.n).match(/[a-z]{3,}|[\u3040-\u30ff]{3,}|[\u4e00-\u9fff]{2,}/g)||[]
  for(const t of new Set(toks)){
    if(t.length<2||LT_MATCH_GENERIC.has(t)||/カードゲーム|拡張パック|ブースター/.test(t))continue
    if(fn.includes(t))sc+=4
  }
  if(p.y==='box')sc+=2
  if(p.y==='carton')sc+=3
  return sc
}
const ltFeedProduct=f=>{
  if(!f)return null
  if(f.product&&byId.has(f.product))return byId.get(f.product)
  let best=null,bs=0
  for(const p of P){
    if(p.masterOnly)continue
    if(f.title&&p.t!==f.title)continue
    if(!['box','carton','pack'].includes(kind(p)))continue
    const s=ltFeedMatchScore(f,p)
    if(s>bs||(s===bs&&s>0&&best&&released(p)>released(best))){best=p;bs=s}
  }
  return bs>=12?best:null
}
const ltFeedProdCache=new Map()
const ltFeedProductCached=f=>{if(!f)return null;if(!ltFeedProdCache.has(f.id))ltFeedProdCache.set(f.id,ltFeedProduct(f));return ltFeedProdCache.get(f.id)}
/* ---- マスター未登録の新弾・予約イベントを仮想商品として登録（cm=35） ---- */
const ltVirtualPick=ev=>{
  if(!ev)return null
  const raw=String(ev.name||'').normalize('NFKC')
  const n=raw.replace(/[（(][^）)]*(?:税込|税抜|円|送料|おひとり様|お一人様|発送|送付)[^）)]*[）)]/g,'').replace(/【(?:抽選販売|抽選|予約|受注|販売|限定|送料無料)】/g,'').replace(/\s+/g,' ').trim()||raw.trim()||'商品名未確認'
  const nm=String(ev.name||'')
  const y=/カートン|carton/i.test(nm)?'carton':(/パック|pack/i.test(nm)&&!/BOX/i.test(nm))?'pack':'box'
  return {id:'event:'+ev.id,n,t:ev.title||title||'pokemon',y,masterOnly:false,virtual:true}
}
const ltFeedQuery=f=>{
  const nm=String((f&&f.name)||'')
  const q=nm.match(/[「『]([^」』]{2,})[」』]/)
  if(q)return q[1].replace(/【[^】]*】/g,'').trim()
  return nm.replace(/[（(].*$/,'').replace(/(ONE PIECE|ポケモン)カードゲーム/g,'').replace(/(MEGA|強化拡張パック|拡張パック|ブースターパック|エクストラブースター|ハイクラスパック|構築デッキ|1BOX|BOX)/g,' ').replace(/\s+/g,' ').trim()
}
const ltAutoKey=()=>draftKey+'#ltAuto'
const ltAutoGet=()=>{try{return sessionStorage.getItem(ltAutoKey())||''}catch{return ''}}
const ltAutoSet=id=>{try{id?sessionStorage.setItem(ltAutoKey(),id):sessionStorage.removeItem(ltAutoKey())}catch{}}
const ltOverKey=()=>draftKey+'#ltOver'
const ltOverGet=()=>{try{return sessionStorage.getItem(ltOverKey())||''}catch{return ''}}
const ltOverSet=id=>{try{id?sessionStorage.setItem(ltOverKey(),id):sessionStorage.removeItem(ltOverKey())}catch{}}
function ltApplyFeedToDraft(ev,{force=false}={}){
  if(!ev)return false
  if(!force&&ltAutoGet()===ev.id)return false
  if(ev.store)draft.store=String(ev.store)
  draft.area=ltFeedAreaOf(ev)
  draft.method=ltFeedMethodOf(ev)
  for(const k of ['deadline','result','release','pickup','due','unit'])delete draft[k]
  const dl=ltDateFirst(ev.deadline)||ltDateFirst(ev.end);if(dl)draft.deadline=dl
  const rs=ltDateFirst(ev.result);if(rs)draft.result=rs
  const rl=ltDateFirst(ev.release);if(rl)draft.release=rl
  const pk=ltDateLast(ev.pickup);if(pk)draft.pickup=pk
  const due=ltDateFirst(ev.due);if(due)draft.due=due
  const pr=ltFeedUnit(ev);if(pr)draft.unit=String(pr)
  if(draft.qty===undefined||draft.qty==='')draft.qty='1'
  if(draft.paid===undefined||draft.paid==='')draft.paid='0'
  ltAutoSet(ev.id)
  try{sessionStorage.setItem(draftKey,JSON.stringify(draft))}catch{}
  return true
}
function ltPickFeedCandidates(p){
  const now=Date.now()
  return ltFeed().filter(f=>{
    if(ltIsDismissed(f)||ltAppliedRes(f))return false
    if(f.title&&f.title!==p.t)return false
    const st=ltFeedStatus(f)
    if(st==='未確認')return false
    if(st==='受付終了'){const end=Date.parse(f.end);return Number.isFinite(end)&&now-end<=30*86400000}
    return true
  }).map(f=>({f,sc:ltFeedMatchScore(f,p),st:ltFeedStatus(f),soon:ltSoon(f)}))
   .sort((a,b)=>(b.sc-a.sc)||(Number(b.soon)-Number(a.soon))||((a.st==='受付中'?0:a.st==='開始前'?1:2)-(b.st==='受付中'?0:b.st==='開始前'?1:2))||((Date.parse(a.f.end||a.f.start||a.f.published)||9e15)-(Date.parse(b.f.end||b.f.start||b.f.published)||9e15)))
   .slice(0,4).map(x=>x.f)
}
function ltAutoRow(f,{mode='link'}={}){
  const period=f.start&&f.end?`受付 ${ltMD(f.start)}${ltTime(f.start)?' '+ltTime(f.start):''} 〜 ${ltMD(f.end)}${ltTime(f.end)?' '+ltTime(f.end):''}`:(f.published?`掲載 ${h(f.published)}`:'受付期間 未確認')
  const meta=[f.store||'店舗未確認',ltFeedRegion(f),f.methodLabel].filter(Boolean).join('・')
  const pr=ltFeedUnit(f)
  const extra=[f.result?`発表 ${ltMD(ltDateFirst(f.result))}`:'',f.release?`発売 ${ltMD(ltDateFirst(f.release))}`:'',pr?`単価 ${money(pr)}`:''].filter(Boolean).join(' ／ ')
  let prodLine='',act=''
  if(mode==='apply'){
    const on=ltAutoGet()===f.id
    act=`<button type="button" class="ltAutoBtn${on?' on':''}" data-ltapply="${h(f.id)}">${on?'入力済み・再適用':'この内容を自動入力'}</button>`
  }else{
    const prod=ltFeedProduct(f),flowNow=get('flow')||started(),vp=prod?null:ltVirtualPick(f)
    prodLine=prod?`<small class="ltAutoProd">対象商品：${h(prod.n)}（${h(TITLES[prod.t]||'')}）</small>`:(vp?`<small class="ltAutoProd">マスター未登録：新弾・予約品として登録（${h(TITLES[vp.t]||'')}）</small>`:'')
    const href=prod?route(35,{id:prod.id,event:f.id,flow:flowNow},true):route(35,{event:f.id,flow:flowNow},true)
    act=`<a class="ltAutoBtn" href="${h(href)}">自動入力して登録</a>`
  }
  return `<div class="ltAutoRow${ltAutoGet()===f.id?' on':''}"><div class="ltAutoMain"><span class="ltFeedBadgeRow">${ltFeedBadge(f)}</span><span class="ltAutoName">${h(f.name||'名称未確認')}</span><small class="ltAutoMeta">${h(meta)}</small><small class="ltAutoPeriod">${h(period)}</small>${extra?`<small class="ltAutoExtra">${h(extra)}</small>`:''}${prodLine}</div>${act}</div>`
}
const ltSearchBox=ph=>`<form class="ltSearchForm" role="search"><span class="ltSIco" aria-hidden="true">${sdIco.search}</span><input type="search" name="q" aria-label="${h(ph)}" placeholder="${h(ph)}" value="${h(query)}" enterkeyhint="search" inputmode="search" autocomplete="off" autocorrect="off" autocapitalize="none" spellcheck="false">${query?`<button type="button" class="ltSearchClear" data-ltclear aria-label="検索語をクリア">×</button>`:''}<button type="submit" class="ltSearchSubmit">検索</button></form>`
function ltManualPage(){
  const evUrl=ltFeed().find(f=>f.id===get('event'))
  if(!pick&&evUrl&&get('pick')!=='0'){
    const ap=ltFeedProduct(evUrl)
    if(ap&&!ap.masterOnly){location.replace(route(35,{id:ap.id},true));return ''}
  }
  const virtualPick=!pick&&evUrl&&get('pick')!=='0'?ltVirtualPick(evUrl):null
  const curPick=pick||virtualPick
  if(curPick&&evUrl&&ltAutoGet()!==evUrl.id&&ltOverGet()!==evUrl.id)ltApplyFeedToDraft(evUrl)
  const sel=draft.method||(evUrl?ltFeedMethodOf(evUrl):'店頭予約')
  if(!curPick){
    const hits=P.filter(match)
    hits.sort(recentFirst)
    const rows=hits.slice(0,limit).map(p=>`<a class="ltMyRow ltPickRow" href="${h(route(35,{id:p.id},true))}">${ltThumb(p,'ltRowTh')}<span class="ltMyMain"><b class="ltMyName">${h(p.n)}</b><small class="ltMySub">${h(([p.c,p.r,p.cond].filter(Boolean).join(' / ')||'商品マスター')+(released(p)?' ／ 発売 '+released(p):''))}</small></span><span class="ltMyAmt"><em aria-hidden="true">›</em></span></a>`).join('')
    const quick=ltFeed().filter(f=>!ltIsDismissed(f)&&!ltAppliedRes(f)&&(!f.title||!title||f.title===title)).map(f=>({f,st:ltFeedStatus(f),soon:ltSoon(f)}))
      .filter(x=>x.st==='受付中'||x.st==='開始前')
      .map(x=>({...x,prod:!!ltFeedProduct(x.f)}))
      .sort((a,b)=>(Number(!b.prod)-Number(!a.prod))||(Number(b.soon)-Number(a.soon))||((a.st==='受付中'?0:1)-(b.st==='受付中'?0:1))||((Date.parse(a.f.end||a.f.start)||9e15)-(Date.parse(b.f.end||b.f.start)||9e15)))
      .slice(0,4).map(x=>x.f)
    const quickHtml=quick.length?`<div class="ltQuick"><div class="ltQuickHead"><span aria-hidden="true">⚡</span><div><b>受付中の抽選・予約から自動入力（1タップ）</b><small>店舗・地域・方法・締切・発表日・発売日・単価をフォームへ反映します</small></div></div>${quick.map(f=>ltAutoRow(f,{mode:'link'})).join('')}</div>`:''
    const evBanner=evUrl?`<div class="ltEventBanner"><b>「${h(evUrl.name||'名称未確認')}」から登録</b><span>${h([evUrl.store,ltFeedRegion(evUrl),evUrl.methodLabel].filter(Boolean).join('・'))}／商品を選ぶと店舗・地域・方法・日付・単価を自動入力します</span><br><a href="${h(route(33,{event:evUrl.id},true))}">抽選・予約詳細を見る ›</a></div>`:''
    const filterNote=[(title&&TITLES[title])||'すべてのタイトル',(get('type')&&(types[get('type')]||get('type')))||'すべての種別'].join(' ／ ')
    return ltSec(1,'予約方法','RESERVATION TYPE')+ltMethodButtons(sel)+
      ltSec(2,'予約内容','RESERVATION')+
      evBanner+ltSearchBox('商品名・カード番号で検索')+
      quickHtml+
      `<div class="ltChipsRow">${chips('t',{'':'すべて',...TITLES})}</div>`+
      `<div class="ltChipsRow">${chips('type',{'':'すべての種別',...types})}</div>`+
      `<div class="ltPickCount">${h(filterNote)}・発売日新しい順・${hits.length}件</div>`+
      `<p class="ltSmallNote">管理登録する商品を選択してください。商品はマスターから選択します。</p>`+
      (hits.length?`<div class="ltCard ltRows">${rows}</div>`:'<div class="ltEmpty">該当する商品がありません。タイトル・種別・検索語を変えてお試しください。</div>')+more(hits.length)+
      ltInfo('商品検索でマスターから選択し、未登録商品は手動入力できます。店舗はお気に入り店舗から選択できます。各項目は編集可能なフォームです。同一予約の重複登録を防止します。登録だけでは在庫・会計は変動しません。')+
      ltDock(`<a class="sdGhostBtn" href="${h(route(34))}">‹ 戻る</a>`,'')
  }
  const p=curPick,u=p.y==='box'?'BOX':sdUnitWord(p)
  const ev=evUrl
  const storeInit=draft.store??(ev?.store||'')
  const titleLine=`${h(TITLES[p.t]||'')}／${h(p.y==='box'?'未開封BOX':(types[p.y]||'商品'))}`
  const prodCard=`<div class="ltProdCard">${ltThumb(p,'ltProdTh')}<div class="ltProdMain"><b class="ltProdName">${h(p.n)}</b><small class="ltProdSub">${titleLine}</small><small class="ltProdSub">${h(draft.store||storeInit||'店舗未記入')}・${h(draft.area||ltSettings().area||'愛知')}／${h(sel)}</small></div></div>`
  const appliedEv=ltFeed().find(f=>f.id===ltAutoGet())
  const applyChips=[]
  if(appliedEv){
    if(draft.store)applyChips.push('店舗 '+draft.store)
    if(draft.area)applyChips.push('地域 '+draft.area)
    if(draft.method)applyChips.push('方法 '+draft.method)
    if(draft.deadline)applyChips.push('締切 '+ltMD(draft.deadline))
    if(draft.result)applyChips.push('発表 '+ltMD(draft.result))
    if(draft.release)applyChips.push('発売 '+ltMD(draft.release))
    if(draft.pickup)applyChips.push('受取期限 '+ltMD(draft.pickup))
    if(draft.due)applyChips.push('支払予定 '+ltMD(draft.due))
    if(draft.unit)applyChips.push('単価 '+money(Number(draft.unit)))
  }
  const appliedHtml=appliedEv?`<div class="ltApplied"><b>抽選・予約情報から自動入力しました</b><span>${h(appliedEv.name||'名称未確認')}</span><div class="ltApplyList">${applyChips.map(x=>`<span>${h(x)}</span>`).join('')}</div><a href="${h(route(33,{event:appliedEv.id},true))}">抽選・予約詳細を見る ›</a></div>`:''
  const cands=ltPickFeedCandidates(p)
  const candHtml=cands.length?`<div class="ltAutoSec"><div class="ltQuickHead"><span aria-hidden="true">⚡</span><div><b>この商品の抽選・予約情報から自動入力</b><small>タップで店舗・地域・方法・締切・発表日・発売日・受取期限・単価をフォームへ反映します</small></div></div><div class="ltAutoList">${cands.map(f=>ltAutoRow(f,{mode:'apply'})).join('')}</div></div>`:''
  const row=(lbl,html)=>`<div class="ltFRow"><span class="ltFLbl">${lbl}</span><span class="ltFVals">${html}</span></div>`
  const virtualHtml=virtualPick?`<div class="ltVirtualNote"><p>マスター未登録の新弾・予約品として登録します（あとから商品マスターと紐付け可能／別の商品を選び直す場合は『‹ 戻る』）</p><a href="${h(route(35,{id:null,pick:'0'},true))}">商品を選び直す ›</a></div>`:''
  const formHtml=`<form class="flow ltManualForm">`+virtualHtml+
    ltSec(1,'予約方法','RESERVATION TYPE')+ltMethodButtons(sel)+`<input type="hidden" name="method" value="${h(sel)}">`+
    `<label class="ltDrop" for="proofFile"><span class="ltDropIco" aria-hidden="true">▦</span><b>予約票・レシートを取り込む</b><small>撮影または画像添付で抽出します。原本画像を保存し、抽出内容は確認・修正できます。読めない項目は未確認とします</small><span class="ltDropFile">${draft.proof?'添付済み：'+h(draft.proof.name||'原本')+'（登録時に保存）':'タップして画像を選択（任意）'}</span><input id="proofFile" type="file" accept="image/jpeg,image/png,image/heic,image/heif,image/webp" hidden></label>`+
    ltSec(2,'予約内容','RESERVATION')+prodCard+appliedHtml+candHtml+
    `<div class="ltCard ltForm">`+
    row('店舗 / 地域',ltInp('store','店舗','text',storeInit,{req:true,placeholder:'店舗名',cls:'ltInWide ltInStore'})+ltSelOpts('area','地域',{'愛知':'愛知','大阪':'大阪','東京':'東京','その他':'その他'},draft.area||(ltSettings().area||'愛知')))+
    row('予約日 / 予約番号',ltInp('date','予約日','date',todayISO(),{req:true})+ltInp('number','予約番号','text','',{placeholder:'R-2026-001',cls:'ltInNum'}))+
    row('予約数量 × 予約単価',ltInp('qty','予約数量','number',1,{min:1,req:true})+`<span class="ltInNote">${u} ×</span>`+ltInp('unit','予約単価','number','',{min:1,req:true,placeholder:'円'}))+
    row('予約総額（自動計算）',`<span class="ltCalcBig" id="ltTotal">未入力</span>`)+
    row('前払い金・内金',ltInp('paid','前払い金・内金','number',0,{min:0,req:true,placeholder:'円'}))+
    row('残り支払額（自動計算）',`<span class="ltCalcBig purple" id="ltRest">未入力</span>`)+
    row('発売日 / 受取期限',ltInp('release','発売日','date','')+ltInp('pickup','受取期限','date',''))+
    row('支払期限 / 支払方法',ltInp('deadline','支払期限','date','')+ltSelOpts('paymethod','支払方法',{'受取時':'受取時','現金':'現金','振込':'振込','カード':'カード','その他':'その他'},draft.paymethod||'受取時'))+
    row('当選発表日 / 支払予定日',ltInp('result','当選発表日','date','')+ltInp('due','支払予定日','date',''))+
    row('内金の指定方法',ltSelOpts('creditScope','内金の指定方法',{'予約全体の内金':'予約全体の内金','商品単位の内金':'商品単位の内金'},draft.creditScope||'予約全体の内金'))+
    row('支払済額 / 支払日',`<span class="ltCalc" id="ltPaidInfo">${money(ltNum(draft.paid)||0)} / ${draft.date?ltMD(draft.date):ltMD(todayISO())}</span>`)+
    row('メモ',ltInp('memo','メモ','text','',{placeholder:'予約票の内容など',cls:'ltInWide'}))+
    `</div>`+
    ltInfo('商品検索でマスターから選択し、未登録商品は手動入力できます。店舗はお気に入り店舗から選択できます。各項目は編集可能なフォームです。同一予約の重複登録を防止します。登録だけでは在庫・会計は変動しません。')+
    ltDock(`<button type="button" class="sdGhostBtn" data-ltback>‹ 戻る</button>`,`<button type="submit" class="sdCta">登録する ›</button>`)+
    `</form>`
  return formHtml
}

/* ---------- cm=36 : MY RESERVATION DETAIL ---------- */
function ltResPage(){
  const r=ltResByKey(get('rid'))
  if(!r)return ltNote('予約がありません')+ltDock(`<a class="sdGhostBtn" href="${h(route(34))}">‹ 管理へ戻る</a>`,'')
  const p=ltProd(r),pay=ltPayState(r),u=ltUnitWord(r),active=ltIsActive(r)
  const act=get('act')||''
  const flow=get('flow')||started()
  const linkAct=k=>route(36,{rid:r.key,act:act===k?null:k,flow},true)
  const log=r.log&&r.log.length?r.log:[]
  const last=log.length?log[log.length-1]:null
  const hero=`<div class="ltProdCard">${ltThumb(p,'ltProdTh')}<div class="ltProdMain"><b class="ltProdName">${h(ltName(r))}</b>`+
    `<small class="ltProdSub">${h(r.store||'店舗未記入')}${r.area?'・'+h(r.area):''}／${h(r.method||(ltIsLottery(r)?'抽選応募':'店頭予約'))}</small>`+
    `<small class="ltProdSub">予約番号 ${h(r.number||'未記入')}</small>`+
    `<small class="ltProdSub">発売日 ${r.release?h(ltMDay(r.release)):'未定'} ／ 受取期限 ${r.pickup?h(ltMDay(r.pickup)):'未定'}</small>`+
    `<div class="ltBadges"><span class="ltBadge t-${ltProgTone(r)}">${h(ltProgLabel(r))}</span><span class="ltBadge t-pay-${pay.cls}">${h(pay.label)}</span></div></div></div>`
  const bal=active?ltBalance(r):0
  const black=`<div class="ltBlack ltPayBlack">`+
    `<div class="ltPayRow"><span>予約総額（${r.qty}${u} × ${money(r.unit)}）</span><b>${money(ltTotal(r))}</b></div>`+
    `<div class="ltPayRow"><span>内金・支払済み</span><b>${money(r.paid)}</b></div>`+
    `<div class="ltPayRow ltBig"><span>残り支払額</span><b>${money(bal)}</b></div></div>`
  const payMethod=r.paymethod||(Number(r.paid)>=ltTotal(r)&&ltTotal(r)>0?'全額支払い':Number(r.paid)>0?'一部前払い＋受取時払い':'受取時払い')
  const proofLine=r.proof?`添付済み・原本保存<div class="ltProofWrap">${proofView(r.proof)}</div>`:'未添付'
  const detailCard=`<div class="ltCard ltPad">`+
    ltRow2('支払い履歴',last?`${ltMDay(last.date)} ${h(last.text)}`:'記録なし')+
    (log.length>1?`<details class="ltHistBox" id="ltHistory"><summary>支払い履歴をすべて見る（${log.length}件）</summary><div class="ltHistList">${log.slice().reverse().map(x=>`<div><span>${h(x.date?ltMDay(x.date):'')}</span><span>${h(x.text||'')}</span></div>`).join('')}</div></details>`:(log.length?`<div id="ltHistory"></div>`:''))+
    ltRow2('支払方法',h(payMethod))+
    ltRow2('予約票画像',proofLine)+
    `</div>`+ (r.memo?`<div class="ltMemoCard">メモ：${h(r.memo)}</div>`:'')
  const btn=(k,label,cls='')=>`<a class="ltGridBtn${act===k?' on':''}${cls?' '+cls:''}" href="${h(linkAct(k))}">${label}</a>`
  const hasReceipts=Array.isArray(r.receipts)&&r.receipts.length>0
  const delBtn=hasReceipts?'':btn('delete','この登録を削除','danger ltSpan2')
  let actions=''
  if(active&&r.status==='抽選待ち'){
    actions=`<div class="ltGridBtns">`+
      `<form class="flow ltMiniForm"><input type="hidden" name="action" value="当選"><button type="submit" class="ltGridBtn primary">当選にする</button></form>`+
      `<form class="flow ltMiniForm"><input type="hidden" name="action" value="落選"><button type="submit" class="ltGridBtn">落選にする</button></form>`+
      btn('edit','予約内容編集')+btn('cancel','全キャンセル','danger')+delBtn+`</div>`
  }else if(active){
    actions=`<div class="ltGridBtns">`+
      btn('pay','＋ 追加支払い登録')+
      `<button type="button" class="ltGridBtn" data-ltscroll="ltHistory">支払い履歴</button>`+
      (r.proof?`<button type="button" class="ltGridBtn" data-proof="${h(r.proof.key)}">予約票・原本閲覧</button>`:`<span class="ltGridBtn off">予約票 原本なし</span>`)+
      btn('edit','✎ 予約内容編集')+
      btn('resize','数量変更／一部キャンセル')+
      btn('cancel','全キャンセル／返金登録','danger')+delBtn+`</div>`
  }else{
    actions=`<div class="ltGridBtns">`+(hasReceipts?`<span class="ltGridBtn off ltSpan2">この登録を削除（在庫へ引き継ぎ済み）</span>`:btn('delete','この登録を削除','danger ltSpan2'))+`</div>`+(hasReceipts?`<p class="ltActHelp">在庫へ引き継ぎ済みの受取履歴があるため削除できません。</p>`:'')
  }
  let panel=''
  if(active&&act==='pay')panel=`<form class="flow ltActForm"><input type="hidden" name="action" value="pay"><label>追加支払額（残り ${money(ltBalance(r))}）<input name="value" type="number" min="1" max="${ltBalance(r)}" step="1" inputmode="numeric" value="${ltBalance(r)}" required></label><button type="submit">追加支払いを登録</button></form>`
  if(active&&act==='resize')panel=`<form class="flow ltActForm"><input type="hidden" name="action" value="resize"><label>変更後の残り数量（現在 ${r.qty}${u}）<input name="value" type="number" min="1" step="1" inputmode="numeric" value="${r.qty}" required></label><p class="ltActHelp">内金が新しい総額を超える場合は返金予定として記録されます。</p><button type="submit">数量を変更する</button></form>`
  if(active&&act==='cancel')panel=`<form class="flow ltActForm ltDangerForm"><input type="hidden" name="action" value="cancel"><p class="ltActHelp">全キャンセルします。支払済みの内金は返金予定として記録されます。</p><button type="submit">全キャンセルを実行</button></form>`
  if(active&&act==='edit')panel=`<form class="flow ltActForm"><input type="hidden" name="action" value="edit"><div class="ltEditGrid">`+
    `<label>店舗<input name="store" type="text" value="${h(r.store||'')}"></label>`+
    `<label>予約番号<input name="number" type="text" value="${h(r.number||'')}"></label>`+
    `<label>予約単価<input name="unit" type="number" min="1" step="1" inputmode="numeric" value="${Number(r.unit)||0}" required></label>`+
    `<label>予約日<input name="date" type="date" value="${h(r.date||'')}"></label>`+
    `<label>発売日<input name="release" type="date" value="${h(r.release||'')}"></label>`+
    `<label>受取期限<input name="pickup" type="date" value="${h(r.pickup||'')}"></label>`+
    `<label>支払期限<input name="deadline" type="date" value="${h(r.deadline||'')}"></label>`+
    `<label>支払予定日<input name="due" type="date" value="${h(r.due||'')}"></label>`+
    `<label>当選発表日<input name="result" type="date" value="${h(r.result||'')}"></label>`+
    `<label>支払方法<select name="paymethod">${['受取時','現金','振込','カード','その他'].map(x=>`<option ${x===r.paymethod?'selected':''}>${x}</option>`).join('')}</select></label>`+
    `<label>内金の指定方法<select name="creditScope">${['予約全体の内金','商品単位の内金'].map(x=>`<option ${x===(r.creditScope||'予約全体の内金')?'selected':''}>${x}</option>`).join('')}</select></label>`+
    `<label>メモ<input name="memo" type="text" value="${h(r.memo||'')}"></label>`+
    `</div><button type="submit">予約内容を保存</button></form>`
  if(act==='delete'&&!hasReceipts)panel=`<form class="flow ltActForm ltDangerForm"><input type="hidden" name="action" value="delete"><p class="ltActHelp">「${h(ltName(r))}」（${h(r.store||'店舗未記入')}）の抽選・予約の登録を完全に削除しますか？（元に戻せません）</p>`+(r.refundDue>0?`<p class="ltActHelp">未記録の返金予定 ${money(r.refundDue)} もあわせて削除されます。</p>`:'')+`<button type="submit">完全に削除する</button></form>`
  if(act!=='delete'&&r.refundDue>0)panel+=`<form class="flow ltActForm"><input type="hidden" name="action" value="refund"><label>返金予定 ${money(r.refundDue)} ／ 返金額<input name="value" type="number" min="1" max="${r.refundDue}" step="1" inputmode="numeric" value="${r.refundDue}" required></label><button type="submit">返金を記録（返金完了）</button></form>`
  const cta=active&&r.status!=='抽選待ち'?`<a class="sdCta" href="${h(route(39,{rid:r.key,flow:started()}))}">受取処理へ ›</a>`:`<a class="sdCta" href="${h(route(34))}">管理へ戻る ›</a>`
  return ltSec(1,'予約詳細','MY RESERVATION',ltIsLottery(r)?'抽選予約':'通常予約')+hero+
    ltSec(2,'金額・支払い','PAYMENT','進行と支払いは別管理')+black+detailCard+actions+panel+
    ltInfo('追加支払いを登録すると支払済額と残り支払額を再計算します。一部キャンセル・数量変更・価格変更・返金に対応し、キャンセル時は返金状況を管理します。')+
    ltDock(`<a class="sdGhostBtn" href="${h(route(34))}">‹ 一覧へ戻る</a>`,cta)
}

/* ---------- cm=37 : PAYMENT SCHEDULE ---------- */
function ltBuckets(span,ym){
  const pending=ltResList().filter(ltIsActive)
  const out=[]
  const add=(r,kind,date,dateType)=>{
    let key,sort,week=null
    if(!date){key=kind==='waiting'?'wait_undated':'undated';sort='9999'}
    else if(span==='day'){key=date+'|'+kind;sort=date}
    else if(span==='month'){key=date.slice(0,7)+'|'+kind;sort=date.slice(0,7)}
    else{
      const d=new Date(Date.parse(date+'T00:00:00Z')),off=(d.getUTCDay()+6)%7
      const s=new Date(+d-off*86400000),e=new Date(+s+6*86400000)
      key=s.toISOString().slice(0,10)+'~'+e.toISOString().slice(0,10)+'|'+kind
      sort=s.toISOString().slice(0,10);week=[s,e]
    }
    let b=out.find(x=>x.key===key)
    if(!b){b={key,sort,kind,dateType,date:date||'',rows:[],week};out.push(b)}
    b.rows.push(r)
  }
  for(const r of pending){
    if(ltIsWaiting(r)){
      const date=(r.result||'').slice(0,10)
      if(date&&ym&&date.slice(0,7)!==ym)continue
      add(r,'waiting',date||null,'当選発表日')
    }else{
      const date=(r.due||r.deadline||'').slice(0,10)
      const type=r.due?'支払予定日':'支払期限'
      if(date&&ym&&date.slice(0,7)!==ym)continue
      add(r,'fixed',date||null,type)
    }
  }
  const order={fixed:0,waiting:1}
  out.sort((a,b)=>a.sort.localeCompare(b.sort)||order[a.kind]-order[b.kind])
  return out
}
function ltBucketTitle(b,span){
  if(!b.date)return b.kind==='waiting'?'抽選結果待ち（日付未定）':'支払日未定'
  const tail=b.kind==='waiting'?'（抽選当選時・最大・未確定）':'（確定）'
  if(span==='day')return `${ltMDay(b.date)}（${ltW(b.date)}）・${b.dateType}${tail}`
  if(span==='month')return `${Number(b.date.slice(0,4))}年${Number(b.date.slice(5,7))}月・${b.dateType}${tail}`
  return `${ltMD(b.week[0].toISOString())}〜${ltMD(b.week[1].toISOString())}週${tail}`
}
function ltSchedRow(r){
  const bits=[]
  if(ltIsWaiting(r)){
    bits.push(`当選発表日 ${r.result?ltMD(r.result):'未定'}（支払予定日ではありません）`)
  }else{
    if(r.due)bits.push(`支払予定日 ${ltMD(r.due)}`)
    if(r.deadline)bits.push(`支払期限 ${ltMD(r.deadline)}`)
    if(r.pickup)bits.push(`受取期限 ${ltMD(r.pickup)}`)
    if(!r.due&&!r.deadline)bits.push('支払日未定')
  }
  const sub=bits.join('／')
  return `<a class="ltSchedRow" href="${h(route(36,{rid:r.key,flow:started()}))}"><span class="ltSchedMain"><b>${h(ltName(r))}${ltIsWaiting(r)?' '+r.qty+ltUnitWord(r):''}</b><small>${sub}</small></span><em class="ltSchedAmt ${ltIsWaiting(r)?'wait':'fixed'}">${money(ltBalance(r))}</em></a>`
}
function ltPayPage(){
  const pending=ltResList().filter(ltIsActive)
  const waiting=pending.filter(ltIsWaiting),fixed=pending.filter(r=>!ltIsWaiting(r))
  const totalMax=sum(pending,ltTotal),paidFixed=sum(fixed,r=>Number(r.paid)||0)
  const fixedTotal=sum(fixed,ltTotal),fixedBal=sum(fixed,ltBalance),waitBal=sum(waiting,ltBalance)
  const span=['day','week','month'].includes(get('span'))?get('span'):'week'
  const today=ltToday()
  const ym=get('ym')||today.slice(0,7)
  const ymDate=new Date(Date.parse(ym+'-01T00:00:00Z'))
  const shiftYm=i=>{const d=new Date(Date.UTC(ymDate.getUTCFullYear(),ymDate.getUTCMonth()+i,1));return d.toISOString().slice(0,7)}
  const prevYm=shiftYm(-1),nextYm=shiftYm(1)
  const buckets=ltBuckets(span,ym)
  const dated=buckets.filter(b=>b.date)
  const undated=buckets.filter(b=>!b.date)
  const inMonth=[...dated.filter(b=>b.kind==='fixed').flatMap(b=>b.rows),...dated.filter(b=>b.kind==='waiting').flatMap(b=>b.rows)]
  const periodMax=sum(inMonth,ltBalance)
  const undatedRows=[...undated.filter(b=>b.kind==='fixed').flatMap(b=>b.rows),...undated.filter(b=>b.kind==='waiting').flatMap(b=>b.rows)]
  const sumGrid=`<div class="ltSumGrid">`+
    `<div class="ltSumCard"><small>最大購入予定総額（抽選待ち含む）</small><b>${money(totalMax)}</b></div>`+
    `<div class="ltSumCard"><small>支払済み総額</small><b>${money(paidFixed)}</b></div>`+
    `<div class="ltSumCard"><small>確定購入予定総額 ${money(fixedTotal)} ／ 確定残り支払予定</small><b class="purple">${money(fixedBal)}</b></div>`+
    `<div class="ltSumCard"><small>抽選結果待ち・最大支払予定</small><b class="orange">${money(waitBal)}</b></div></div>`
  const spanSeg=`<div class="ltSpanSeg" role="tablist">${[['day','日別'],['week','週別'],['month','月別']].map(([k,l])=>`<button type="button" class="${span===k?'on':''}" data-key="span" data-value="${k}" role="tab" aria-selected="${span===k}">${l}</button>`).join('')}</div>`
  const bucketCard=b=>`<div class="ltCard ltSchedCard"><div class="ltSchedHead"><span>${h(ltBucketTitle(b,span))}</span><small>${b.rows.length}件</small></div>${b.rows.map(ltSchedRow).join('')}</div>`
  const datedCard=dated.length?dated.map(bucketCard).join(''):`<div class="ltEmpty">この期間（${Number(ym.slice(0,4))}年${Number(ym.slice(5,7))}月）の支払予定はありません</div>`
  const undatedCard=undated.length?undated.map(bucketCard).join(''):''
  const periodCard=`<div class="ltCard ltPeriodCard"><div class="ltPeriodRow ltPeriodNav"><span>集計対象期間</span><span><a href="${h(route(37,{ym:prevYm,span,flow:get('flow')||started()},true))}" aria-label="前の期間">‹</a> <b>${Number(ym.slice(0,4))}年${Number(ym.slice(5,7))}月</b> <a href="${h(route(37,{ym:nextYm,span,flow:get('flow')||started()},true))}" aria-label="次の期間">›</a></span></div>`+
    `<div class="ltPeriodRow"><span>最大残り支払予定</span><b>${money(periodMax)}</b></div>`+
    `<div class="ltPeriodRow"><span>支払日未定枠</span><b>${undatedRows.length}件・${money(sum(undatedRows,ltBalance))}<small class="ltTiny">特定日に自動割当しません</small></b></div>`+
    `<p class="ltSmallNote" style="margin:8px 0 4px">支払予定日と支払期限は区別して表示します</p></div>`
  return ltSec(1,'支払予定サマリー','PAYMENT SCHEDULE','確定と抽選待ちを分離')+sumGrid+
    ltSec(2,'期間別集計','BY PERIOD')+spanSeg+datedCard+undatedCard+periodCard+
    ltInfo('確定した支払予定と、抽選に当選した場合の支払予定は分離して表示します。本人専用の資金・口座管理は一般公開版に表示しません。')+
    ltDock(`<a class="sdGhostBtn" href="${h(route(34))}">‹ 管理へ戻る</a>`,'')
}

/* ---------- cm=38 : RESERVATION CALENDAR ---------- */
const ltDotColor={start:'#7c3aed',end:'#e5484d',result:'#f59e0b',release:'#14111b',pickup:'#10b981',due:'#2563eb',deadline:'#b45309'}
const ltTypeRank={end:0,deadline:1,due:2,result:3,start:4,release:5,pickup:6}
function ltCalEntries(){
  const feed=ltFeed(),list=ltResList()
  const mine=get('mine')==='1',store=get('store')
  const out=[]
  if(!mine)for(const f of feed){
    if(title&&f.title!==title)continue
    if(store&&f.store!==store)continue
    const base={name:f.name||'名称未確認',store:f.store||'',area:ltFeedRegion(f)||'',ref:f,feed:true,status:ltFeedStatus(f)}
    if(f.start)out.push({...base,date:String(f.start).slice(0,10),time:ltTime(f.start),type:'start',badge:'受付開始',amount:null})
    if(f.end)out.push({...base,date:String(f.end).slice(0,10),time:ltTime(f.end),type:'end',badge:'抽選・締切',amount:null})
    if(f.result)out.push({...base,date:String(f.result).slice(0,10),time:ltTime(f.result),type:'result',badge:'当選発表',amount:null})
  }
  for(const r of list){
    if(!ltIsActive(r))continue
    const p=ltProd(r)
    if(title&&p?.t!==title&&r.title!==title)continue
    if(store&&r.store!==store)continue
    const base={name:ltName(r),store:r.store||'',area:r.area||'',ref:r,res:true,status:ltProgLabel(r)}
    const act=ltIsActive(r),wait=ltIsWaiting(r)
    if(r.release)out.push({...base,date:String(r.release).slice(0,10),time:'',type:'release',badge:'発売日',amount:act&&!wait?ltBalance(r):null})
    if(r.pickup)out.push({...base,date:String(r.pickup).slice(0,10),time:'',type:'pickup',badge:'購入・受取期限',amount:null})
    if(r.due)out.push({...base,date:String(r.due).slice(0,10),time:'',type:'due',badge:'支払予定日',amount:act&&!wait?ltBalance(r):null})
    if(r.deadline)out.push({...base,date:String(r.deadline).slice(0,10),time:'',type:'deadline',badge:'支払期限',amount:null})
    if(r.result)out.push({...base,date:String(r.result).slice(0,10),time:'',type:'result',badge:'当選発表',amount:wait?ltBalance(r):null})
  }
  return out
}
function ltCalPage(){
  const today=ltToday()
  const dayRaw=get('day')||today
  const day=/^\d{4}-\d{2}-\d{2}$/.test(dayRaw)?dayRaw:today
  const ym=day.slice(0,7)
  const y=Number(ym.slice(0,4)),m=Number(ym.slice(5,7))
  const entries=ltCalEntries()
  const byDate=new Map()
  for(const e of entries){if(!byDate.has(e.date))byDate.set(e.date,[]);byDate.get(e.date).push(e)}
  const dayEntries=(byDate.get(day)||[]).slice().sort((a,b)=>ltTypeRank[a.type]-ltTypeRank[b.type])
  const first=new Date(Date.parse(ym+'-01T00:00:00Z'))
  const offset=(first.getUTCDay()+6)%7
  const daysInMonth=new Date(Date.UTC(y,m,0)).getUTCDate()
  const cells=[]
  for(let i=offset;i>0;i--){const d=new Date(Date.UTC(y,m-1,1-i));cells.push({date:d.toISOString().slice(0,10),out:true,n:d.getUTCDate()})}
  for(let i=1;i<=daysInMonth;i++)cells.push({date:ym+'-'+ltPad(i),out:false,n:i})
  let tail=1
  while(cells.length%7)cells.push({date:new Date(Date.UTC(y,m-1,daysInMonth+tail++)).toISOString().slice(0,10),out:true,n:tail-1})
  const cellsHtml=cells.map(c=>{
    const es=byDate.get(c.date)||[]
    const dots=[...new Set(es.map(e=>e.type))].slice(0,4).map(t=>`<i style="background:${ltDotColor[t]||'#999'}"></i>`).join('')
    return `<a class="ltDay${c.out?' out':''}${c.date===day?' sel':''}${c.date===today?' today':''}" href="${h(route(38,{day:c.date},true))}" aria-label="${c.date}"><span>${c.n}</span><span class="ltDots">${dots}</span></a>`
  }).join('')
  const typesPresent=[...new Set(entries.map(e=>e.type))]
  const legendDefs=[['start','受付開始'],['end','応募締切'],['result','当選発表'],['release','発売日'],['pickup','購入・受取期限'],['due','支払予定日'],['deadline','支払期限']]
  const legend=legendDefs.filter(([t])=>t==='start'||t==='end'||t==='result'||t==='release'||t==='pickup'||typesPresent.includes(t)).map(([t,l])=>`<span><i style="background:${ltDotColor[t]}"></i>${l}</span>`).join('')
  const mk=i=>{const d=new Date(Date.UTC(y,m-1+i,1));return d.toISOString().slice(0,10)}
  const dayRows=dayEntries.length?`<div class="ltCard ltCalRows">${dayEntries.map(e=>{
    const isToday=e.date===today
    const badge=e.type==='end'?'抽選・締切':e.type==='start'?'受付開始':e.type==='due'?'支払予定':e.type==='deadline'?'支払期限':e.badge
    const sub=`${h(e.store||'店舗未確認')}${e.area?'・'+h(e.area):''}${e.time?'・'+h(e.time)+(e.type==='start'?'開始':'締切'):''}${e.res?'・'+h(e.status):(e.feed&&e.status==='受付中'?'・受付中':'')}`
    return `<div class="ltCalRow"><span class="ltCalBadge t-${e.type}">${h(badge)}</span><div class="ltCalMain"><b>${h(e.name)}</b><small>${sub}</small></div>${e.amount!=null?`<b class="ltCalAmt">${money(e.amount)}</b>`:''}${isToday&&(e.type==='end'||e.type==='deadline')?'<em class="ltToday">本日</em>':''}</div>`
  }).join('')}</div>`:`<div class="ltEmpty">この日の予定はありません</div>`
  const fixedDay=sum(ltResList().filter(r=>ltIsActive(r)&&!ltIsWaiting(r)&&r.due===day),ltBalance)
  const payDay=`<div class="ltPayDayCard"><span>選択日（${ltMD(day)}）の支払予定額<small class="ltTiny">${fixedDay?'確定支払予定（支払予定日ベース）':'締切のみ・購入予定日とは別'}</small></span><b>${money(fixedDay)}</b></div>`
  const stores=[...new Set([...ltFeed().map(f=>f.store),...ltResList().map(r=>r.store)].filter(Boolean))]
  const scopeChips=`<div class="ltChipsRow">${[['','すべて'],['1','自分の予約のみ']].map(([v,l])=>`<button type="button" class="${(get('mine')||'')===v?'active':''}" data-key="mine" data-value="${v}">${l}</button>`).join('')}</div>`
  return `<div class="ltChipsRow">${chips('t',{'':'タイトル：すべて',...TITLES})}</div>`+scopeChips+
    `<div class="ltSelectRow">${select('store','店舗',stores)}</div>`+
    ltSec(1,y+'年'+m+'月','DECEMBER '+y,'月間カレンダー')+
    `<div class="ltCard ltCalCard"><div class="ltCalHead"><b>${y}年${m}月</b><small>${LT_MONTHS[m-1]} ${y}</small></div>`+
    `<div class="ltCalGrid">${['月','火','水','木','金','土','日'].map(x=>`<span class="ltCalWd">${x}</span>`).join('')}${cellsHtml}</div>`+
    `<div class="ltLegend">${legend}</div></div>`+
    ltSec(2,ltJpMD(day)+'（'+ltW(day)+'）の予定','SELECTED DAY',dayEntries.length+'件')+dayRows+
    `<div class="ltBtnRow"><a class="ltBtn" href="${h(route(38,{day:mk(-1)},true))}">‹ 前月</a><a class="ltBtn" href="${h(route(38,{day:today},true))}">本日</a><a class="ltBtn" href="${h(route(38,{day:mk(1)},true))}">翌月 ›</a></div>`+
    payDay+
    `<div class="ltBtnRow"><button type="button" class="ltBtn" data-ltcal="iphone">iPhoneカレンダー登録</button><button type="button" class="ltBtn" data-ltcal="google">Googleカレンダー登録</button></div>`+
    `<p class="ltSmallNote">外部カレンダー登録はユーザーの選択・許可を前提とします。</p>`+
    ltInfo('期限が重なる日は色ドットを複数表示し、選択日の予定一覧で抽選・予約・購入予定を区別します。重要な締切はMARKET ALERTと連携して通知できます。')+
    ltDock(`<a class="sdGhostBtn" href="${h(route(34))}">‹ 管理へ戻る</a>`,'')
}
function ltCalAction(kind){
  if(!ltSettings().integrations?.calendar){alert('外部カレンダー連携は未連携です。抽選・予約設定（cm=40）の連携設定から許可してください。');return}
  const day=get('day')||ltToday()
  const entries=ltCalEntries().filter(e=>e.date===day)
  if(!entries.length){alert('この日の予定はありません');return}
  const compact=day.replace(/-/g,'')
  if(kind==='iphone'){
    const lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//CARD MARKET//LOTTERY//JA']
    entries.forEach((e,i)=>{lines.push('BEGIN:VEVENT','UID:cm-'+compact+'-'+i+'@cardmarket','DTSTART;VALUE=DATE:'+compact,'DTEND;VALUE=DATE:'+compact,'SUMMARY:'+String(e.name+' '+e.badge).replace(/[,;]/g,' '),'DESCRIPTION:'+String((e.store||'')+' '+(e.area||'')).replace(/[,;]/g,' '),'END:VEVENT')})
    lines.push('END:VCALENDAR')
    const url=URL.createObjectURL(new Blob([lines.join('\r\n')],{type:'text/calendar'}))
    const a=document.createElement('a');a.href=url;a.download='card-market-'+day+'.ics';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);return
  }
  const first=entries[0]
  const q=new URLSearchParams({action:'TEMPLATE',text:first.name+' '+first.badge,dates:compact+'/'+compact,details:entries.map(x=>x.name+' '+x.badge).join('\n')})
  window.open('https://calendar.google.com/calendar/render?'+q.toString(),'_blank','noopener')
}

/* ---------- cm=39 : PURCHASE & RECEIPT ---------- */
function ltReceivePage(){
  const r=ltResByKey(get('rid'))
  if(!r)return ltNote('予約がありません')+ltDock(`<a class="sdGhostBtn" href="${h(route(34))}">‹ 管理へ戻る</a>`,'')
  if(!ltIsActive(r)||r.status==='抽選待ち')return ltNote('この予約は受取処理の対象ではありません（抽選待ち・処理済み）。')+ltDock(`<a class="sdGhostBtn" href="${h(route(36,{rid:r.key,flow:started()}))}">‹ 予約詳細に戻る</a>`,'')
  const p=ltProd(r),u=ltUnitWord(r)
  const hasMaster=!!byId.get(r.product)
  const dq=draft.qty!==undefined?draft.qty:r.qty
  const defCredit=Math.min(Number(r.paid)||0,Number(r.qty)*Number(r.unit))
  const mode=!hasMaster||draft.mode==='record'?'record':'stock'
  const hero=`<div class="ltProdCard">${ltThumb(p,'ltProdTh')}<div class="ltProdMain"><b class="ltProdName">${h(ltName(r))}</b>`+
    `<small class="ltProdSub">${h(r.store||'店舗未記入')}${r.area?'・'+h(r.area):''}／予約 ${h(r.number||'番号未記入')}</small>`+
    `<small class="ltProdSub">予約 ${r.qty}${u} × ${money(r.unit)}</small>`+
    `<div class="ltBadges"><span class="ltBadge t-reserved">受取待ち</span><span class="ltBadge t-pay-${ltPayState(r).cls}">${h(ltPayState(r).label)}</span></div></div></div>`
  const row=(lbl,html)=>`<div class="ltFRow"><span class="ltFLbl">${lbl}</span><span class="ltFVals">${html}</span></div>`
  const formHtml=`<form class="flow ltReceiveForm">`+
    ltSec(1,'購入・受取処理','PURCHASE & RECEIPT','一部受取対応')+hero+
    `<div class="ltCard ltForm">`+
    row('今回の受取数量',ltInp('qty','今回の受取数量','number',dq,{min:1,max:r.qty,req:true})+`<span class="ltInNote" id="ltPartialNote">${Number(dq)<Number(r.qty)?'一部受取':'全数受取'}</span>`)+
    row('実際の購入単価',ltInp('unit','実際の購入単価','number',r.unit,{min:1,req:true,placeholder:'円'}))+
    row('今回受取分の原価（数量 × 単価）',`<span class="ltCalc" id="ltCost">—</span>`)+
    row('内金充当額（確認・変更可）',ltInp('credit','内金充当額','number',defCredit,{min:0,max:Number(r.paid)||0,req:true,placeholder:'円'}))+
    row('今回支払額（自動計算）',`<output id="ltPay" class="ltCalcBig purple">—</output>`)+
    row('残り予約',`<span class="ltCalc" id="ltRemain">—</span>`)+
    `</div>`+
    ltSec(2,'受取後の扱い','AFTER RECEIPT','どちらか選択')+
    `<label class="ltRadioCard${hasMaster?'':' dis'}"><input type="radio" name="mode" value="stock" ${hasMaster?'':'disabled'} ${mode==='stock'?'checked':''}><span class="ltRadioMark" aria-hidden="true"></span><span class="ltRadioBody"><b>A. 在庫として登録する</b><small>${hasMaster?'購入口ットを作成し、実際の数量・取得原価（内金込み）を在庫管理と差益レーダーへ連携します':'商品マスター未登録の新弾・予約品のため選択できません（購入記録のみ残せます）'}</small></span></label>`+
    `<label class="ltRadioCard"><input type="radio" name="mode" value="record" ${mode==='record'?'checked':''}><span class="ltRadioMark" aria-hidden="true"></span><span class="ltRadioBody"><b>B. 購入記録のみ残す</b><small>開封・プレゼント用など。在庫には追加せず、購入・予約履歴に残します</small></span></label>`+
    (!hasMaster?ltNote('商品マスター未登録の新弾・予約品は「B. 購入記録のみ残す」で受取を記録できます。在庫として登録できるのは商品マスター登録済みの商品のみです。'):'')+
    ltInfo('受取数量・実際の購入単価・内金充当額は入力でき、今回支払額と残り数量・残額を自動計算します。内金は今回受取分へ充当します。支払済み金額の二重計上と在庫二重登録を防止します。確定後は受取済み・未受取数量、支払済額、残額を更新します。支払い・受取・在庫登録の状態は区別します。')+
    ltDock(`<a class="sdGhostBtn" href="${h(route(36,{rid:r.key,flow:get('flow')||started()}))}">‹ 予約詳細に戻る</a>`,`<button type="submit" class="sdCta">受取を確定 ›</button>`)+
    `</form>`
  return formHtml
}

/* ---------- cm=40 : RESERVATION SETTINGS ---------- */
function ltSettingsPage(){
  const s=ltSettings()||{}
  const notify=(s.notify&&typeof s.notify==='object')?s.notify:{}
  const integ=(s.integrations&&typeof s.integrations==='object')?s.integrations:{}
  const row=(lbl,html)=>`<div class="ltFRow"><span class="ltFLbl">${lbl}</span><span class="ltFVals">${html}</span></div>`
  const intRow=(id,title,desc,on)=>`<div class="ltIntegRow"><div class="ltIntegMain"><b>${title}</b><small>${desc}</small></div><div class="ltIntegSide"><span class="ltIntegState${on?' on':''}">${on?'許可済み（未接続）':'未連携'}</span><label class="ltCheck"><input type="checkbox" name="${id}" ${on?'checked':''}><span>${on?'許可を解除':'連携開始'}</span></label></div></div>`
  const saved=get('saved')==='1'?'<div class="ltSaved">設定を保存しました</div>':''
  const formHtml=`<form class="flow ltSettingsForm">`+
    saved+
    ltSec(1,'お気に入り・地域','FAVORITES / REGION')+
    `<div class="ltCard ltForm">`+
    row('優先表示する地域',`<select class="ltSel ltSelRight" name="area" aria-label="優先表示する地域">${['愛知','大阪','東京','全国'].map(a=>`<option ${a===(s.area||'愛知')?'selected':''}>${a}</option>`).join('')}</select>`)+
    row('お気に入り店舗',`<input class="ltIn ltInWide" name="stores" type="text" value="${h(s.stores||'')}" placeholder="店舗名（カンマ区切り）" aria-label="お気に入り店舗">`)+
    row('お気に入りタイトル',`<input class="ltIn ltInWide" name="titles" type="text" value="${h(s.titles||'')}" placeholder="例：ポケモン, 遊戯王" aria-label="お気に入りタイトル">`)+
    `</div>`+
    ltSec(2,'通知設定','NOTIFICATIONS','MARKET ALERT連携')+
    `<div class="ltCard ltForm">`+
    row('通知の有効・無効',ltSelOpts('notifyOn','通知の有効・無効',{on:'有効',off:'無効'},notify.on===false?'off':'on'))+
    row('受付開始',ltSelOpts('notifyStart','受付開始の通知',{atstart:'開始時',prev:'前日',none:'なし'},notify.start||'atstart'))+
    row('応募締切',ltSelOpts('notifyEnd','応募締切の通知',{prev1h:'前日・1時間前',prev:'前日',h1:'1時間前',none:'なし'},notify.end||'prev1h'))+
    row('当落発表',ltSelOpts('notifyResult','当落発表の通知',{both:'発表予定時刻・結果取得時',at:'発表予定時刻',res:'結果取得時',none:'なし'},notify.result||'both'))+
    row('発売日',ltSelOpts('notifyRelease','発売日の通知',{both:'前日・当日',prev:'前日',day:'当日',none:'なし'},notify.release||'both'))+
    row('支払期限／受取期限',ltSelOpts('notifyLimit','支払期限・受取期限の通知',{three:'3日前・前日・当日',twod:'前日・当日',day:'当日',none:'なし'},notify.limit||'three'))+
    row('予約内容変更・キャンセル／返金',ltSelOpts('notifyChange','予約変更・キャンセル・返金の通知',{on:'情報取得時',off:'なし'},notify.change||'on'))+
    `</div>`+
    ltSec(3,'連携設定','INTEGRATIONS','許可制')+
    `<div class="ltCard ltForm">`+
    intRow('intGmail','Gmail連携','応募完了・当落・予約確認・支払い・発送・受取・返金通知のみ',integ.gmail===true)+
    intRow('intIcloud','iCloudメール連携','関係のないメールは取得対象外',integ.icloud===true)+
    intRow('intCalendar','外部カレンダー','iPhone／Googleカレンダーへ期限を登録',integ.calendar===true)+
    `<p class="ltSmallNote" style="margin:8px 0 4px">外部連携の実現方法・動作可否は実装時に検証します。デザインは接続の成功を示すものではありません。</p>`+
    `</div>`+
    ltInfo('メール連携はユーザーの許可が前提です。同一予約の複数メールは重複登録せず既存予約へ紐付けます。通知はMARKET ALERTと連携し重複を防止します。外部連携はデザイン上の仕様で、実際の接続成功を示すものではありません。連携済みの場合は解除操作を表示します。')+
    ltDock(`<a class="sdGhostBtn" href="${h(route(34))}">‹ 戻る</a>`,`<button type="submit" class="sdCta">設定を保存 ›</button>`)+
    `</form>`
  return formHtml
}

function lottery(n){
  setTimeout(()=>{try{ltRecalc()}catch{}},0)
  if(n===32)return ltTopPage()
  if(n===33)return ltDetailPage()
  if(n===34)return ltMyPage()
  if(n===35)return ltManualPage()
  if(n===36)return ltResPage()
  if(n===37)return ltPayPage()
  if(n===38)return ltCalPage()
  if(n===39)return ltReceivePage()
  if(n===40)return ltSettingsPage()
  return ltTopPage()
}

function ltRecalc(){
  if(page===35){
    const f=app.querySelector('form.flow');if(!f)return
    const d=Object.fromEntries(new FormData(f))
    const q=ltNum(d.qty),u=ltNum(d.unit),paid=ltNum(d.paid)||0
    const total=(q!=null&&u!=null)?q*u:null
    const et=app.querySelector('#ltTotal');if(et)et.textContent=total!=null?money(total):'未入力'
    const rest=total!=null?Math.max(0,total-paid):null
    const er=app.querySelector('#ltRest');if(er)er.textContent=rest!=null?money(rest):'未入力'
    const ep=app.querySelector('#ltPaidInfo');if(ep)ep.textContent=money(paid)+' / '+(d.date?ltMD(d.date):ltMD(todayISO()))
  }
  if(page===39){
    const f=app.querySelector('form.flow');if(!f)return
    const d=Object.fromEntries(new FormData(f))
    const q=ltNum(d.qty),u=ltNum(d.unit),cr=ltNum(d.credit)||0
    const cost=(q!=null&&u!=null)?q*u:null
    const pay=cost!=null?Math.max(0,cost-cr):null
    const set=(id,val)=>{const el=app.querySelector('#'+id);if(el)el.textContent=val}
    set('ltCost',cost!=null?money(cost):'—')
    set('ltPay',pay!=null?money(pay):'—')
    const r=ltResByKey(get('rid'))
    if(r){
      const rq=Number(r.qty)-(q||0)
      const remainPaid=Number(r.paid)-cr
      const rem=rq>=0?Math.max(0,rq*Number(r.unit)-remainPaid):0
      set('ltRemain',(rq>=0?rq:'—')+' '+ltUnitWord(r)+' ・ 残額 '+(rq>=0?money(rem):'—'))
      set('ltPartialNote',q!=null&&q<Number(r.qty)?'一部受取':'全数受取')
    }
  }
}

app.addEventListener('input',e=>{if(page>=32&&page<=40)ltRecalc()})
app.addEventListener('change',e=>{if(page>=32&&page<=40)ltRecalc()})
app.addEventListener('click',e=>{
  if(page<32||page>40)return
  const dm=e.target.closest('[data-ltdismiss]')
  if(dm){
    e.preventDefault();e.stopPropagation()
    const s=ltDismissed();s.add(dm.dataset.ltdismiss);ltDismissSave(s)
    const y=scrollY;render();scrollTo(0,y);return
  }
  const ud=e.target.closest('[data-ltundismiss]')
  if(ud){
    e.preventDefault();e.stopPropagation()
    const s=ltDismissed();s.delete(ud.dataset.ltundismiss);ltDismissSave(s)
    const y=scrollY;render();scrollTo(0,y);return
  }
  const ha=e.target.closest('[data-lthideap]')
  if(ha){e.preventDefault();location.href=route(32,{lthide:ha.dataset.lthideap==='1'?'1':null},true);return}
  const sd=e.target.closest('[data-ltshowdis]')
  if(sd){e.preventDefault();location.href=route(32,{ltview:sd.dataset.ltshowdis==='1'?'dismissed':null},true);return}
  const cl=e.target.closest('[data-ltclear]')
  if(cl){e.preventDefault();location.href=route(page,{q:null},true);return}
  const ap=e.target.closest('[data-ltapply]')
  if(ap){
    e.preventDefault()
    const ff=app.querySelector('form.flow');if(ff)Object.assign(draft,Object.fromEntries(new FormData(ff)))
    const ev=ltFeed().find(f=>f.id===ap.dataset.ltapply)
    if(ev){
      ltApplyFeedToDraft(ev,{force:true})
      const ue=get('event')||''
      ltOverSet(ue&&ue!==ev.id?ue:'')
      const y=scrollY;render();scrollTo(0,y)
    }
    return
  }
  const mb=e.target.closest('[data-ltmethod]')
  if(mb){
    e.preventDefault()
    draft.method=mb.dataset.ltmethod
    try{sessionStorage.setItem(draftKey,JSON.stringify(draft))}catch{}
    const qi=app.querySelector('form.ltSearchForm input[type=search]')
    const typed=qi?qi.value.trim():''
    if(page===35&&!pick&&typed!==query){location.href=route(35,{q:typed||null},true);return}
    const y=scrollY;render();scrollTo(0,y);return
  }
  const bk=e.target.closest('[data-ltback]')
  if(bk){
    e.preventDefault()
    if(page===35&&(get('id')||(get('event')&&get('pick')!=='0'))){ltOverSet('');location.href=route(35,{id:null,pick:'0'},true)}
    else if(history.length>1)history.back()
    else location.href=route(34)
    return
  }
  const sc=e.target.closest('[data-ltscroll]')
  if(sc){
    e.preventDefault()
    const el=app.querySelector('#'+sc.dataset.ltscroll)
    if(el){if(el.tagName==='DETAILS')el.open=true;el.scrollIntoView({behavior:'smooth',block:'start'})}
    return
  }
  const cb=e.target.closest('[data-ltcal]')
  if(cb){e.preventDefault();ltCalAction(cb.dataset.ltcal);return}
})
// ===== STOCK INDIVIDUAL REGISTER (cm=51..53) : ideal design =====
let stSubmitting=false
const ST_STEPS={51:{label:'商品選択',en:'SELECT PRODUCT',right:'CARD DATABASE共通',head:'STEP 1'},52:{label:'購入情報・状態入力',en:'PURCHASE INFO',right:'購入ロットとして登録',head:'STEP 2'},53:{label:'登録内容確認',en:'CONFIRM',right:'登録確定前は在庫を変更しません',head:'STEP 3'}}
const ST_GRADES={PSA:['PSA10','PSA9','PSA8'],ARS:['ARS10+','ARS10','ARS9']}
const ST_GRADE_ORDER=['PSA10','PSA9','ARS10+','ARS10','PSA8','ARS9']
const ST_GRADED=y=>y==='psa'||y==='ars'
function stHead(n){
  const c=ST_STEPS[n]||ST_STEPS[51],num=n-50
  return `<header class="sdHead stHead" data-ghost="REGISTER">`+
    `<div class="sdBrandRow"><a class="sdBrand" href="${h(route(1))}"><i class="sdSq" aria-hidden="true"></i><span><b>CARD MARKET</b><small>TRADING CARD PRICE &amp; INVENTORY</small></span></a>`+
    `<span class="sdTools"><a href="${h(route(56))}" aria-label="検索">${sdIco.search}</a><a href="market-alert.html" aria-label="通知">${sdIco.bell}</a></span></div>`+
    `<div class="sdHeadMain"><div class="sdHeadLeft"><h1>在庫個別登録</h1><b class="sdHeadEn stEn">INVENTORY REGISTRATION</b><p class="sdHeadSub">STEP${num} ${h(c.label)}</p></div>`+
    `<div class="stSide"><small>STOCK</small><strong>登録</strong><em>STEP ${num}/3</em><span>REGISTER</span></div></div></header>`
}
function stSecHead(n){
  const c=ST_STEPS[n]||ST_STEPS[51]
  return `<div class="stSecHead"><span class="stSecBig">${h(c.head)}</span><div class="stSecT"><b>${h(c.label)}</b><small>${h(c.en)}</small></div><span class="stSecRight">${h(c.right)}</span></div>`
}
const stTypeLabel=p=>types[kind(p)]||''
const stNumKey=c=>String(c||'').trim().split(/\s+/).pop().toLowerCase()
const stCodeOf=p=>{const c=String(p.c||'');const sc=String(p.setCode||'');return [sc,sc&&c.toUpperCase().startsWith(sc.toUpperCase()+' ')?c.slice(sc.length+1):c].filter(Boolean).join(' ')}
const stSub=p=>{
  const code=stCodeOf(p),type=stTypeLabel(p)
  if(!code&&!p.s)return [TITLES[p.t]||'',type].filter(Boolean).join('／')
  return [code,p.s].filter(Boolean).join('／')+(type?'・'+type:'')
}
const stSubGraded=(p,grade)=>{const code=stCodeOf(p);return [code,p.s].filter(Boolean).join('／')+(grade?'・'+grade:'')}
let stBaseCache=null
function stBaseIdx(){
  if(stBaseCache)return stBaseCache
  stBaseCache=new Map()
  for(const x of P){
    if(x.y!=='single'||!x.n)continue
    const k=x.t+'|'+x.n+'|'+stNumKey(x.c)
    let a=stBaseCache.get(k)
    if(!a){a={r:'',img:'',amb:false};stBaseCache.set(k,a)}
    if(x.r&&!a.r)a.r=x.r
    const im=sdImgOf(x)
    if(im){if(!a.img)a.img=im;else if(a.img!==im)a.amb=true}
  }
  return stBaseCache
}
function stBaseOf(p){return ST_GRADED(p.y)?stBaseIdx().get(p.t+'|'+p.n+'|'+stNumKey(p.c))||null:null}
function stImgOf(p){const own=sdImgOf(p);if(own)return own;const b=stBaseOf(p);return b&&!b.amb?b.img:''}
function stRarOf(p){if(p.r)return p.r;const b=stBaseOf(p);return b?b.r:''}
function stImgHtml(p,cls=''){
  const img=stImgOf(p)
  if(img)return `<span class="stThumb ${cls}"><img loading="lazy" src="${h(img)}" alt=""></span>`
  const short=String(p.n||'商品').replace(/[（(].*$/,'').slice(0,9)
  return `<span class="stThumb ${cls}"><span class="stArt"><b>${h(short)}</b><small>${h(stTypeLabel(p))}</small></span></span>`
}
function stProdCard(p,s,sub,note){
  const rar=stRarOf(p)
  return `<div class="stProdCard"><div class="stProdImg">${s&&s.graded&&s.grade?`<span class="stGradeBadge">${h(s.grade)}</span>`:''}${stImgHtml(p)}</div>`+
    `<div class="stProdMain"><div class="stProdNameRow"><b class="stProdName">${h(p.n)}</b>${rar?`<em class="stRar">${h(rar)}</em>`:''}</div>`+
    `<small class="stProdSub">${h(sub)}</small>${note?`<small class="stProdSub stProdNote">${h(note)}</small>`:''}</div></div>`
}
function stDefaultGrade(p){
  const comp=p.y==='ars'?'ARS':'PSA'
  const g=String(p.g||'').trim().replace('＋','+').toUpperCase()
  if(!g)return ''
  const label=comp+g
  return (ST_GRADES[comp]||[]).includes(label)?label:label
}
function stCondOpts(p){
  const k=kind(p)
  if(k==='box'||k==='carton')return ['未開封（シュリンクあり）','未開封（シュリンクなし）','開封済み','未確認']
  if(k==='pack')return ['未開封','開封済み','未確認']
  return ['美品','微傷','傷あり','未確認']
}
function stState(){
  const p=pick
  const graded=!!p&&ST_GRADED(p.y)
  const comp=ST_GRADES[draft.stCompany]?draft.stCompany:(p&&p.y==='ars'?'ARS':'PSA')
  let grade=draft.stGrade||''
  if(!grade&&graded)grade=stDefaultGrade(p)||''
  if(graded&&grade&&!String(grade).startsWith(comp)){const def=stDefaultGrade(p);grade=def&&def.startsWith(comp)?def:ST_GRADES[comp][0]}
  if(!graded)grade=''
  const buy=['bought','self'].includes(draft.stBuy)?draft.stBuy:'bought'
  const condOpts=p?stCondOpts(p):['未確認']
  const cond=condOpts.includes(draft.stCond)?draft.stCond:'未確認'
  const caseOpts=['良好','微傷','傷あり','未確認']
  const stCase=caseOpts.includes(draft.stCase)?draft.stCase:'良好'
  const rid=!!(get('rid')&&draft.receiptKey)
  return {graded,comp,grade,buy,cond,condOpts,caseOpts,stCase,rid,costUnknown:!rid&&draft.costUnknown===true,expenseUnknown:!rid&&draft.expenseUnknown===true}
}
function stCalcFrom(d){
  const rid=!!(get('rid')&&(d.receiptKey||draft.receiptKey))
  const costUnknown=d.costUnknown===true&&!rid
  const expUnknown=d.expenseUnknown===true&&!rid
  const qty=Number(d.qty)
  const rawUnit=d.unit
  const unitN=Number(rawUnit)
  const unitOk=rawUnit!==''&&rawUnit!=null&&Number.isFinite(unitN)
  const amountOk=!costUnknown&&unitOk&&Number.isFinite(qty)&&qty>0
  const feesOk=fees.every(k=>d[k]!==''&&d[k]!=null&&Number.isFinite(Number(d[k]))&&Number(d[k])>=0)
  const feesSum=feesOk?fees.reduce((n,k)=>n+Number(d[k]),0):null
  const amount=amountOk?qty*unitN:null
  const total=(amountOk&&feesOk&&!expUnknown)?amount+feesSum:null
  const unitCost=(amountOk&&feesOk&&!expUnknown&&qty>0)?(amount+feesSum)/qty:null
  return {costUnknown,expUnknown,qty,unitOk,amountOk,feesOk,feesSum,amount,total,unitCost}
}
function stDisplay(d){
  const c=stCalcFrom(d)
  const amount=c.amountOk?money(c.amount):(c.costUnknown?'原価未確認':'—')
  let total='—'
  if(c.costUnknown)total='原価未確認'
  else if(c.amountOk&&c.expUnknown)total=money(c.amount)+(c.feesSum&&c.feesSum>0?'＋'+money(c.feesSum):'')+'＋未確認経費'
  else if(c.amountOk&&c.total!=null)total=money(c.total)
  let unitCost='—'
  if(c.costUnknown)unitCost='原価未確認'
  else if(c.amountOk&&c.expUnknown)unitCost='経費未確認のため未算出'
  else if(c.unitCost!=null)unitCost=money(Math.round(c.unitCost))
  return {amount,total,unitCost,extraState:c.expUnknown?'（未確認）':'（確定）'}
}
function stRecalc(){
  if(page!==52)return
  const f=app.querySelector('form.flow');if(!f)return
  const live=Object.fromEntries(new FormData(f))
  const disp=stDisplay({...live,costUnknown:draft.costUnknown===true,expenseUnknown:draft.expenseUnknown===true})
  for(const el of app.querySelectorAll('[data-stcalc]')){
    const k=el.dataset.stcalc
    if(k in disp)el.textContent=disp[k]
  }
}
function stPersist(){try{sessionStorage.setItem(draftKey,JSON.stringify(draft))}catch{}}
function stCapture(){const f=app.querySelector('form.flow');if(!f)return;try{Object.assign(draft,Object.fromEntries(new FormData(f)));stPersist()}catch{}}
function stEnsureFlow(next,params){
  const flow=get('flow')
  if(flow&&flow!==String(page)){step(next,params);return}
  const nf=crypto.randomUUID(),oldKey=draftKey
  try{sessionStorage.setItem('cm44-flow-'+nf,JSON.stringify(draft));if(oldKey!=='cm44-flow-'+nf)sessionStorage.removeItem(oldKey)}catch{}
  location.assign(route(next,{...params,flow:nf},true))
}
function stMissing(){return note('商品未照合・登録保留')+`<div class="stBackWrap"><a class="sdPurpleBtn" href="${h(route(51))}">商品選択へ戻る</a></div>`}
function stSrcDatalist(){
  const base=['店舗A','店舗B','ポケモンセンター','メルカリ','ヤフオク','フリマ','楽天','Amazon',...SHOPS.map(s=>s[0])]
  return `<datalist id="stSrcList">${[...new Set(base)].map(s=>`<option value="${h(s)}"></option>`).join('')}</datalist>`
}
/* ---------- cm=51 : STEP1 商品選択 ---------- */
/* 重複整理: 買取表/X由来の略称・表記ゆれ（step1-alias-map.js）は正規商品IDへ寄せる。価格データ・履歴・在庫IDは変更しない */
const stAliasMap=window.CM_STEP1_ALIAS||{}
const stCanonId=id=>{let x=id,seen=null;while(x&&stAliasMap[x]&&stAliasMap[x]!==x){if(!seen)seen=new Set();if(seen.has(x))break;seen.add(x);x=stAliasMap[x]}return x}
function stockReg1(){
  const seenId=new Set(),seenKey=new Set(),hits=[]
  for(const p0 of P.filter(match)){
    const p=byId.get(stCanonId(p0.id))||p0
    if(get('type')&&kind(p)!==get('type'))continue
    const nk=p.y+'|'+String(p.n||'').replace(/\s+/g,'')+'|'+stNumKey(p.c)
    if(seenId.has(p.id)||seenKey.has(nk))continue
    seenId.add(p.id);seenKey.add(nk);hits.push(p)
  }
  hits.sort(recentFirst)
  const selRaw0=draft.selId&&byId.has(draft.selId)?draft.selId:(product&&byId.has(product)?product:'')
  const selCanon=stCanonId(selRaw0)
  const selId=hits.some(p=>p.id===selCanon)?selCanon:''
  const rows=hits.slice(0,limit).map(p=>{
    const on=p.id===selId,rar=stRarOf(p)
    return `<button type="button" class="stItem${on?' on':''}" data-stsel="${h(p.id)}" aria-pressed="${on}">`+
      stImgHtml(p)+
      `<span class="stItemMain"><span class="stNameRow"><b class="stName">${h(p.n)}</b>${on?'<span class="stSelPill">選択中 ✓</span>':''}${rar?`<em class="stRar">${h(rar)}</em>`:''}</span><small class="stSub">${h(stSub(p))}</small></span>`+
      `<span class="stChev" aria-hidden="true">›</span></button>`
  }).join('')||`<div class="stEmpty">該当する商品がありません</div>`
  const moreBtn=hits.length>limit?`<button type="button" id="more" class="stMore">さらに表示（残り${hits.length-limit}件）</button>`:''
  const manual=`<details class="stManualWrap"><summary class="stManual">商品が見つからない場合は手動登録</summary>`+
    `<div class="stManualBody"><p>商品マスターに未登録の商品は、個別登録では在庫に追加できません（別商品の画像・商品IDで代用しません）。カード名・カード番号・収録弾名で検索するか、CARD DATABASEから該当商品を選んでください。収録弾のカードをまとめて登録する場合は、収録弾一括登録を使用します。</p><div class="stManualLinks"><a href="${h(route(12))}">CARD DATABASE</a><a href="${h(route(56))}">共通検索</a><a href="${h(route(9))}">収録弾から一括登録</a></div></div></details>`
  const info=`<div class="stInfo"><i aria-hidden="true">i</i><span>CARD DATABASEの商品情報・画像を利用します。未特定の商品に別商品の画像は使用しません。収録弾一括登録は既存画面を使用します。商品未選択時は次へ進めません。</span></div>`
  return `<form class="stSearch" role="search"><input type="search" name="q" aria-label="商品名・カード番号・収録弾で検索" placeholder="商品名・カード番号・収録弾で検索" value="${h(query)}"><button type="submit">検索</button></form>`+
    chips('t',{'':'全タイトル',...TITLES})+
    chips('type',{'':'全種別',...types})+
    stSecHead(51)+
    `<form class="flow sdForm stForm" id="stForm51">`+
      `<div class="stList" role="group" aria-label="商品一覧">${rows}</div>`+
      moreBtn+manual+info+
      `<input type="hidden" name="selId" value="${h(selId)}">`+
      `<footer class="sdDock stDock">${selId?`<button type="button" class="stClear" data-stclear aria-label="選択を解除">選択解除</button>`:''}<button type="submit" class="sdCta" ${selId?'':'disabled'}>購入情報入力へ <span aria-hidden="true">›</span></button></footer>`+
    `</form>`
}
/* ---------- cm=52 : STEP2 購入情報・状態入力 ---------- */
function stockReg2(){
  if(!pick)return stMissing()
  if(get('rid')&&!draft.receiptKey)return note('予約詳細から受取手続きを開始してください')+`<div class="stBackWrap"><a class="sdGhostBtn" href="${h(route(32))}">‹ 抽選・予約へ戻る</a></div>`
  const s=stState()
  const d=draft
  const val=(k,def)=>d[k]===undefined?def:d[k]
  const qtyV=val('qty','1'),unitV=val('unit',''),dateV=val('date',todayISO()),srcV=val('src','')
  const feeV=k=>val(k,'0')
  const ro=s.rid?' readonly aria-readonly="true"':''
  const disp=stDisplay(d)
  const uw=sdUnitWord(pick)
  const graded=s.graded
  const sub=graded?[stCodeOf(pick),pick.s].filter(Boolean).join('／'):stSub(pick)
  const prod=stProdCard(pick,s,sub,graded?'画像は素体画像です（実際の鑑定品画像ではありません）':'')
  let condHtml=''
  if(graded){
    condHtml=`<div class="stFieldLabel">商品状態（種別に応じて必要な項目のみ表示）</div>`+
      `<div class="stPills"><button type="button" class="stPill${s.buy==='bought'?' on':''}" data-stset="buy" data-stval="bought" aria-pressed="${s.buy==='bought'}">鑑定済みを購入</button><button type="button" class="stPill${s.buy==='self'?' on':''}" data-stset="buy" data-stval="self" aria-pressed="${s.buy==='self'}">自分で鑑定に出した</button></div>`+
      `<div class="stPills scroll">`+['PSA','ARS'].map(c=>`<button type="button" class="stPill${s.comp===c?' on':''}" data-stset="company" data-stval="${c}" aria-pressed="${s.comp===c}">${c}</button>`).join('')+ST_GRADE_ORDER.map(g=>`<button type="button" class="stPill${s.grade===g?' on':''}" data-stset="grade" data-stval="${h(g)}" aria-pressed="${s.grade===g}">${h(g)}</button>`).join('')+`</div>`+
      `<input type="hidden" name="stBuy" value="${h(s.buy)}"><input type="hidden" name="stCompany" value="${h(s.comp)}"><input type="hidden" name="stGrade" value="${h(s.grade)}">`
  }else{
    condHtml=`<div class="stFieldLabel">商品状態（種別に応じて必要な項目のみ表示）</div>`+
      `<div class="stPills">${s.condOpts.map(c=>`<button type="button" class="stPill${s.cond===c?' on':''}" data-stset="cond" data-stval="${h(c)}" aria-pressed="${s.cond===c}">${h(c)}</button>`).join('')}</div>`+
      `<input type="hidden" name="stCond" value="${h(s.cond)}">`
  }
  const gradedFields=graded?`<label class="stField"><small>鑑定番号（個体ごとに任意）</small><input name="cert" type="text" autocomplete="off" placeholder="未入力" value="${h(d.cert||'')}"></label>`+
    `<label class="stField"><small>ケース状態</small><select name="stCase">${s.caseOpts.map(c=>`<option ${s.stCase===c?'selected':''}>${h(c)}</option>`).join('')}</select></label>`:''
  const fields=`<div class="stGrid2">`+gradedFields+
    `<label class="stField"><small>購入日</small><input name="date" type="date" value="${h(dateV)}" required${ro}></label>`+
    `<label class="stField"><small>購入先</small><input name="src" type="text" list="stSrcList" placeholder="例：店舗A" value="${h(srcV)}" required${ro}></label>`+
    `<label class="stField"><small>購入数量</small><span class="stYen"><input name="qty" type="number" inputmode="numeric" min="1" step="1" value="${h(qtyV)}" required${ro}><i>${h(uw)}</i></span></label>`+
    `<label class="stField"><small>購入単価</small><span class="stYen"><i>¥</i><input name="unit" type="number" inputmode="numeric" min="0" step="1" placeholder="未入力" value="${h(unitV)}"${s.rid?' required':''}${ro}></span></label>`+
    `<div class="stField"><small>購入金額</small><b data-stcalc="amount">${disp.amount}</b></div>`+
    `<label class="stField"><small>送料</small><span class="stYen"><i>¥</i><input name="shipping" type="number" inputmode="numeric" min="0" step="1" value="${h(feeV('shipping'))}"></span></label>`+
    `<label class="stField"><small>購入手数料</small><span class="stYen"><i>¥</i><input name="fee" type="number" inputmode="numeric" min="0" step="1" value="${h(feeV('fee'))}"></span></label>`+
    `<label class="stField"><small>鑑定費用</small><span class="stYen"><i>¥</i><input name="grading" type="number" inputmode="numeric" min="0" step="1" value="${h(feeV('grading'))}"></span></label>`+
    `<label class="stField"><small>その他取得経費</small><span class="stYen"><i>¥</i><input name="extra" type="number" inputmode="numeric" min="0" step="1" value="${h(feeV('extra'))}"><i class="stFeeState" data-stcalc="extraState">${disp.extraState}</i></span></label>`+
    `<div class="stField"><small>原価合計（自動計算）</small><b data-stcalc="total">${disp.total}</b></div>`+
    `<div class="stField full"><small>1点あたりの原価（自動計算）</small><b data-stcalc="unitCost">${disp.unitCost}</b></div>`+
    `</div>`
  const toggles=s.rid
    ?`<div class="stInfo stRidNote"><i aria-hidden="true">i</i><span>受取内容を引き継ぎました。購入日・購入先・購入数量・購入単価は予約内容で固定です。経費がない項目には0を入力してください。登録確定時に受取と在庫を同時に保存します。</span></div>`
    :`<div class="stToggleRow"><button type="button" class="stToggle${s.costUnknown?' on':''}" data-sttoggle="costUnknown" aria-pressed="${s.costUnknown}">原価未確認として登録</button><button type="button" class="stToggle${s.expenseUnknown?' on':''}" data-sttoggle="expenseUnknown" aria-pressed="${s.expenseUnknown}">経費未確認あり</button></div>`
  const memo=`<label class="stMemo"><small>メモ</small><textarea name="memo" rows="1" placeholder="任意入力">${h(d.memo||'')}</textarea></label>`
  const proof=`<label class="stProofLbl" for="proofFile">${d.proof?'添付済み：'+h(d.proof.name)+'（変更）':'レシート・納品書を添付（任意）'}</label><input id="proofFile" type="file" accept="image/jpeg,image/png,image/heic,image/heif,image/webp" hidden>`+(d.proof?`<div class="stProofView">${proofView(d.proof)}</div>`:'')
  const info=`<div class="stInfo"><i aria-hidden="true">i</i><span>異なる日付・価格の購入は別の購入ロットとして管理し、既存在庫の平均単価へ強制統合しません。原価不明の場合は未確認として登録でき、0円原価として扱いません。未確認の経費と確定済み0円を区別します。既存在庫を鑑定品へ変更する場合は素体と鑑定品の二重在庫登録を防止します。購入金額・原価合計・1点あたり原価は自動計算します。</span></div>`
  return `<form class="flow sdForm stForm" id="stForm52">`+stSecHead(52)+prod+condHtml+fields+toggles+memo+proof+info+stSrcDatalist()+
    `<footer class="sdDock stDock"><a class="sdGhostBtn" href="${h(route(51,{},true))}">‹ 商品選択に戻る</a><button type="submit" class="sdCta">登録内容確認へ ›</button></footer>`+
    `</form>`
}
/* ---------- cm=53 : STEP3 登録内容確認 ---------- */
function stockReg3(){
  if(!pick)return stMissing()
  if(!draft.qty)return note('登録済み、または入力情報がありません')+`<div class="stBackWrap"><a class="sdPurpleBtn" href="${h(route(51))}">商品選択へ戻る</a></div>`
  const d=draft,s=stState(),c=stCalcFrom(d)
  const qty=Number(d.qty)||0,uw=sdUnitWord(pick)
  const dateTxt=String(d.date||'').replaceAll('-','/')||'購入日未入力'
  const srcTxt=String(d.src||'').trim()||'購入先未入力'
  const stateLabel=s.graded?'商品状態／ケース状態':'商品状態'
  const stateVal=s.graded?[s.grade||'グレード未選択',s.stCase].filter(Boolean).join('／'):s.cond
  const disp=stDisplay(d)
  const feesLine=fees.map((k,i)=>['送料','手数料','鑑定','その他'][i]+(d[k]===''||d[k]==null?'未入力':money(Number(d[k])))).join('・')
  const feeTotalTxt=c.expUnknown?'未確認（入力済み '+(c.feesOk?money(c.feesSum):'未入力')+'）':(c.feesOk?money(c.feesSum):'—')
  const unitTxt=c.costUnknown?'原価未確認':(c.unitOk?money(Number(d.unit)):'—')
  const sub=s.graded?stSubGraded(pick,s.grade):stSub(pick)
  const prod=stProdCard(pick,s,sub,'')
  const row=(k,v)=>`<div class="stCrow"><span>${k}</span><b>${v}</b></div>`
  const logo=`<div class="stMarketHead"><span class="stMarketNo">04</span><div class="stMarketT"><h2>現在相場・参考利益</h2><small>MARKET / TRIAL</small></div><span class="stMarketRight">取得した最新買取表の確定価格</span></div>`
  const best=invBest(pick),o=best.vb||null,refO=o?null:best.rb
  const totalCost=c.total,unitCost=c.unitCost
  const gainTotal=(o&&totalCost!=null&&qty>0)?o[2]*qty-totalCost:null
  const gainUnit=gainTotal!=null?gainTotal/qty:null
  const rate=(gainUnit!=null&&unitCost&&unitCost>0)?gainUnit*100/unitCost:null
  const signed=v=>v==null?'—':`<span class="${v>0?'stGain':v<0?'loss':''}">${v>0?'+':v<0?'−':''}¥${Math.abs(Math.round(v)).toLocaleString('ja-JP')}</span>`
  const priceHtml=o?`${money(o[2])}<small class="stShopTag">（${h(SHOPS[o[0]][0])}）</small>${R3Prices.stale(o)?staleTag(o):''}`:refO?`参考 ${money(refO[2])}<small class="stShopTag">（${h(SHOPS[refO[0]][0])}）</small>`:'未取得'
  const timeHtml=o?fmtMDHM(time(o)):refO?fmtMDHM(time(refO))+'（参考）':'未取得'
  const totalCostTxt=totalCost!=null?money(Math.round(totalCost)):(c.costUnknown?'原価未確認':c.expUnknown?'経費未確認':'—')
  const market=`<div class="stCard stMarketCard">`+
    row('現在の最高確定買取価格',priceHtml)+
    row('価格取得日時',timeHtml)+
    row('購入原価（1点）',unitCost!=null?money(Math.round(unitCost)):'—')+
    row('参考利益（1点）',signed(gainUnit))+
    row('参考利益率（原価基準）',rate!=null?`<span class="${rate>=0?'stGain':''}">約${rate.toFixed(1)}%</span>`:'—')+
    row('登録数量全体（'+qty+h(uw)+'）',`<span class="stWhole">原価 ${totalCostTxt}／参考買取総額 ${o?money(o[2]*qty):'相場未取得'}</span>`)+
    row('参考利益（'+qty+h(uw)+'合計）',signed(gainTotal))+
    `</div>`
  const refNote=refO&&!o?`<div class="stInfo"><i aria-hidden="true">i</i><span>確定価格を取得できていないため、参考価格 ${money(refO[2])}（${h(SHOPS[refO[0]][0])}）は表示しますが参考利益は算出しません。</span></div>`:''
  const warn=`<div class="stWarn"><i aria-hidden="true">⚠</i><span>売却経費が未確定のため参考利益です。実現利益とは区別します。相場未取得・原価未確認の場合は利益を算出しません。買取上限数量が未確認の場合、全数量の売却を保証しません。画像は素体画像を使用しています。</span></div>`
  const confirm=`<div class="stCard stConfirmCard"><div class="stCrow head"><span>購入ロット</span><b>${h(dateTxt+'・'+srcTxt)}</b></div>`+
    row('数量',qty+' '+h(uw))+
    row('購入単価',unitTxt)+
    row(stateLabel,h(stateVal))+
    (s.graded&&s.buy==='self'?row('取得区分','自分で鑑定に出した'):'')+
    row('取得経費内訳',feesLine)+
    row('取得経費合計',feeTotalTxt)+
    row('原価合計',disp.total)+
    row('1点あたり原価',disp.unitCost)+
    `</div>`
  return `<form class="flow sdForm stForm" id="stForm53">`+stSecHead(53)+prod+confirm+logo+market+refNote+warn+
    `<footer class="sdDock stDock"><a class="sdGhostBtn" href="${h(route(52,{},true))}">‹ 入力に戻る</a><button type="submit" class="sdCta">この内容で登録する ›</button></footer>`+
    `</form>`
}
function stockReg(n){return n===51?stockReg1():n===52?stockReg2():stockReg3()}
app.addEventListener('click',e=>{
  if(page<51||page>53)return
  const selRow=e.target.closest('[data-stsel]')
  if(page===51&&selRow){
    e.preventDefault()
    const id=selRow.dataset.stsel
    const off=draft.selId===id
    draft.selId=off?'':id;stPersist()
    for(const el of app.querySelectorAll('[data-stsel]')){
      const on=!off&&el.dataset.stsel===id
      el.classList.toggle('on',on);el.setAttribute('aria-pressed',String(on))
      el.querySelectorAll('.stSelPill').forEach(x=>x.remove())
      if(on){const nr=el.querySelector('.stNameRow');const b=document.createElement('span');b.className='stSelPill';b.textContent='選択中 ✓';const rar=nr.querySelector('.stRar');nr.insertBefore(b,rar||null)}
    }
    const hid=app.querySelector('input[name="selId"]');if(hid)hid.value=draft.selId
    const cta=app.querySelector('.stDock .sdCta');if(cta)cta.disabled=!draft.selId
    const clr=app.querySelector('.stDock .stClear');
    if(draft.selId){if(!clr){const ft=app.querySelector('.stDock');if(ft){ft.insertAdjacentHTML('afterbegin','<button type="button" class="stClear" data-stclear aria-label="選択を解除">選択解除</button>')}}else clr.hidden=false}
    else if(clr)clr.remove()
    return
  }
  const clrBtn=e.target.closest('[data-stclear]')
  if(page===51&&clrBtn){
    e.preventDefault()
    draft.selId='';stPersist()
    for(const el of app.querySelectorAll('[data-stsel]')){el.classList.remove('on');el.setAttribute('aria-pressed','false');el.querySelectorAll('.stSelPill').forEach(x=>x.remove())}
    const hid=app.querySelector('input[name="selId"]');if(hid)hid.value=''
    const cta=app.querySelector('.stDock .sdCta');if(cta)cta.disabled=true
    clrBtn.remove()
    return
  }
  const tg=e.target.closest('[data-sttoggle]')
  if(page===52&&tg){
    e.preventDefault();stCapture()
    const key=tg.dataset.sttoggle
    draft[key]=!stState()[key]
    stPersist();const y=scrollY;render();scrollTo(0,y);return
  }
  const bs=e.target.closest('[data-stset]')
  if(page===52&&bs){
    e.preventDefault();stCapture()
    const key=bs.dataset.stset,v=bs.dataset.stval
    if(key==='buy')draft.stBuy=v
    else if(key==='cond')draft.stCond=v
    else if(key==='company'){draft.stCompany=v;draft.stGrade=stState().grade}
    else if(key==='grade'){draft.stGrade=v;draft.stCompany=String(v).startsWith('ARS')?'ARS':'PSA'}
    stPersist();const y=scrollY;render();scrollTo(0,y);return
  }
})
app.addEventListener('input',e=>{if(page===52)stRecalc()})
app.addEventListener('change',e=>{if(page===52)stRecalc()})
// ===== FINAL 7 SCREENS (cm=42/44/46/47/48/56/57) : ideal design =====
const F7_PAGES=[42,44,46,47,48,56,57]
const f7Pad=n=>String(n).padStart(2,'0')
const f7HeadState={}
const f7Svg=(d,size=18)=>`<svg viewBox="0 0 24 24" width="${size}" height="${size}" aria-hidden="true"><path d="${d}" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>`
const f7Ico={
  heart:f7Svg('M12 20.5S4 15.3 4 9.4A4.4 4.4 0 0 1 12 6.6a4.4 4.4 0 0 1 8 2.8c0 5.9-8 11.1-8 11.1z',21),
  pin:f7Svg('M12 21s6.5-6 6.5-11a6.5 6.5 0 1 0-13 0C5.5 15 12 21 12 21z',16),
  info:'<svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true"><circle cx="12" cy="12" r="8.5" fill="none" stroke="currentColor" stroke-width="1.7"/><path d="M12 11v6" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/><circle cx="12" cy="7.6" r="1.1" fill="currentColor"/></svg>'
}
const f7HeadMap={
  42:{h1:'BOX相場',en:'BOX MARKET',sub:'未開封BOX・パック・カートンの買取相場',top:'BOX',side:'相場',mid:'愛知優先',bottom:'MARKET',ghost:'MARKET'},
  44:{h1:'PSA・ARS相場',en:'PSA & ARS MARKET',sub:'鑑定品の買取相場をグレード別に比較',top:'PSA・ARS',side:'鑑定',mid:'愛知優先',bottom:'GRADED',ghost:'GRADED'},
  46:{h1:'店舗比較',en:'SHOP COMPARE',sub:'買取価格・取扱・条件を店舗から比較',top:'SHOP',side:'比較',mid:'愛知優先',bottom:'COMPARE',ghost:'COMPARE'},
  47:{h1:'店舗詳細',en:'SHOP DETAIL',sub:'買取情報・保証・郵送条件を確認',top:'SHOP',side:'比較',mid:'愛知優先',bottom:'COMPARE',ghost:'DETAIL'},
  48:{h1:'PRICE RADAR',en:'PRICE RADAR TOP',sub:'価格の変動を確認する',top:'PRICE',side:'RADAR',mid:'愛知優先',bottom:'RADAR',ghost:'RADAR'},
  56:{h1:'共通検索',en:'GLOBAL SEARCH',sub:'全タイトル・全商品を横断検索',top:'GLOBAL',side:'検索',mid:'愛知優先',bottom:'SEARCH',ghost:'SEARCH'},
  57:{h1:'共通検索 結果',en:'SEARCH RESULTS',sub:'検索結果',top:'GLOBAL',side:'検索',mid:'検索結果',bottom:'SEARCH',ghost:'RESULTS'}
}
function f7Head(n){
  const c=f7HeadMap[n]||f7HeadMap[42],st=f7HeadState[n]||{}
  const sub=n===57?('「'+(query||'すべて')+'」の検索結果'):c.sub
  const mid=st.mid||c.mid
  return `<header class="f7Head" data-ghost="${h(c.ghost)}">`+
    `<div class="f7BrandRow"><a class="f7Brand" href="${h(route(1))}"><i class="f7Sq" aria-hidden="true"></i><span><b>CARD MARKET</b><small>TRADING CARD PRICE &amp; INVENTORY</small></span></a>`+
    `<span class="f7Tools"><a href="${h(route(56))}" aria-label="検索">${sdIco.search}</a><a href="${h(route(46))}" aria-label="店舗比較">${f7Ico.heart}</a><a href="market-alert.html" aria-label="通知">${sdIco.bell}</a></span></div>`+
    `<div class="f7HeadMain"><div class="f7HeadLeft"><h1>${h(c.h1)}</h1><b class="f7HeadEn">${h(c.en)}</b><p class="f7HeadSub">${h(sub)}</p></div>`+
    `<div class="f7Side"><small>${h(c.top)}</small><strong>${h(c.side)}</strong><em>${h(mid)}</em><span>${h(c.bottom)}</span></div></div></header>`
}
const f7SearchForm=ph=>`<form class="f7Search" role="search"><span class="f7SIco">${sdIco.search}</span><input type="search" aria-label="検索" placeholder="${h(ph)}" value="${h(query)}"><button type="submit">検索</button></form>`
const f7Note=x=>`<div class="f7Note"><i aria-hidden="true">${f7Ico.info}</i><p>${x}</p></div>`
const f7Sec=(no,title,en,right='')=>`<div class="f7SecHead"><span class="f7SecNo">${f7Pad(no)}</span><div class="f7SecMid"><b>${title}</b><small>${h(en)}</small></div>${right?`<span class="f7SecRight">${right}</span>`:''}</div>`
const f7Sel=(key,label,pairs)=>`<select class="f7Select" aria-label="${h(label)}" data-key="${h(key)}">${pairs.map(([v,t])=>`<option value="${h(v)}" ${get(key)===v?'selected':''}>${h(t)}</option>`).join('')}</select>`
const f7Graded=p=>['psa','ars'].includes(p.y)
const f7TypeWord=p=>types[kind(p)]||'商品'
const f7GradeLabel=p=>f7Graded(p)?((types[p.y]||'')+(p.g||'')):''
const f7CondLabel=p=>{
  const c=String(p.cond||'')
  if(['box','pack','carton'].includes(kind(p))){
    const parts=[]
    if(/シュリンク有/.test(c))parts.push('シュリンク付き')
    if(/シュリンク無/.test(c))parts.push('シュリンクなし')
    if(/テープ付/.test(c))parts.push('テープ付き')
    if(/テープ\s*カット(?!\s*不可)/.test(c))parts.push('テープカット')
    if(/開封済/.test(c))parts.push('開封済')
    if(parts.length)return parts.join('・')
    if(c&&!/^(未明記|その他|未確認)$/.test(c))return c
    return f7TypeWord(p)
  }
  if(c&&!/^(未確認|未明記|明記なし|状態未記載|未記載)$/.test(c))return c
  return f7TypeWord(p)
}
const f7UnitWord=p=>{const u=kind(p);return u==='pack'?'1パック':u==='carton'?'1カートン':['single','psa','ars'].includes(u)?'1枚':(p&&['single'].includes(p.y)?'1枚':'1BOX')}
const f7UnitLabel=(p,o)=>meta36(o)?.unit||f7UnitWord(p)
const f7ImgOf=p=>{const own=sdImgOf(p);if(own)return own;if(f7Graded(p)){try{const b=stBaseOf(p);if(b&&!b.amb&&b.img)return b.img}catch{}}return ''}
const f7ImgHtml=p=>{const img=f7ImgOf(p);return img?`<img loading="lazy" src="${h(img)}" alt="">`:`<span class="art">${h(f7TypeWord(p))}</span>`}
const f7DeltaHtml=(d,fmt=money)=>{if(d==null)return '';if(d>0)return `<span class="f7Delta up">▲ +${fmt(d)}</span>`;if(d<0)return `<span class="f7Delta down">▼ −${fmt(-d)}</span>`;return `<span class="f7Delta flat">±¥0</span>`}
const f7TimeText=(o,conf=true)=>{const st=conf&&R3Prices.stale(o);return `取得 ${fmtMDHM(offerChecked(o))}・${conf?'確定価格（取得日時点）':'参考価格（確定価格なし）'}${st?staleTag(o):''}`}
const f7StateOf=x=>x.valid.length?'確定':x.refs.length?'参考':(x.other||[]).some(v=>v.state==='期限切れ')?'期限切れ':'未確認'
const f7AcceptText=o=>{const r=meta36(o);const a=(r&&(r.acceptance||r.accept))||'';return a==='accepting'||o[4]===1?'受付中':a==='ended'||a==='closed'||o[4]===2?'受付終了':'受付未確認'}
const f7MethodText=o=>['店頭','郵送','店頭・郵送'][o[1]]||'方法未確認'

function f7GradeMatch(p,g){
  if(!g)return true
  if(!f7Graded(p))return false
  const co=(types[p.y]||'').toUpperCase(),grade=String(p.g||'')
  if(g==='PSA'||g==='ARS')return co===g
  if(g==='PSA10')return co==='PSA'&&grade==='10'
  if(g==='PSA9')return co==='PSA'&&grade==='9'
  if(g==='PSA8以下')return co==='PSA'&&grade!==''&&Number(grade)<=8
  if(g==='ARS10+'||g==='ARS10')return co==='ARS'&&(grade==='10+'||grade==='10')
  if(g==='ARS9以下')return co==='ARS'&&grade!==''&&Number(grade)<=9
  return (co+grade)===g
}
function f7Match(p,skipWords=false){
  const k=kind(p)
  if(title&&title!==p.t||get('type')&&get('type')!==k||get('set')&&setOf(p)!==get('set')||get('rare')&&get('rare')!==p.r)return false
  if(page===42&&!['box','pack','carton'].includes(k))return false
  if(page===44&&!['ars','psa'].includes(k))return false
  const cond=get('cond')
  if(cond){
    const c=String(p.cond||'')
    if(cond==='shrink'){if(!/シュリンク有/.test(c))return false}
    else if(cond==='noshrink'){if(!/シュリンク無/.test(c))return false}
    else if(cond==='tape'){if(!/テープ付/.test(c))return false}
    else if(cond==='open'){if(!/開封済/.test(c))return false}
    else if(c!==cond)return false
  }
  const grade=get('grade')
  if(grade&&!f7GradeMatch(p,grade))return false
  if(skipWords)return true
  if(!exCaseOk([p.n,p.c,p.s,p.r,setOf(p)].filter(Boolean).join(' '),query))return false
  const words=query.normalize('NFKC').toLowerCase().trim().split(/\s+/).filter(Boolean)
  return words.every(w=>Object.hasOwn(aliases,w)?aliases[w]===p.t:searchHit(p,w)||p.setCode?.toLowerCase()===w||[k,types[k],TITLES[p.t]].some(v=>v?.toLowerCase().includes(w)))
}
function f7ApplyState(data,includeUnpriced=false){
  const st=get('state')
  if(!st){if(!includeUnpriced)data=data.filter(x=>x.valid.length||x.refs.length)}
  else if(st==='all'){}
  else if(st==='confirmed')data=data.filter(x=>x.valid.length)
  else if(st==='reference')data=data.filter(x=>x.refs.length)
  else if(st==='none')data=data.filter(x=>!x.valid.length&&!x.refs.length&&!x.other.length)
  else if(st==='unknown')data=data.filter(x=>x.other.some(v=>v.state!=='期限切れ'))
  else if(st==='expired')data=data.filter(x=>x.other.some(v=>v.state==='期限切れ'))
  return data
}
function f7SortList(data,pg){
  const sk=get('sort')||''
  const price=x=>(get('state')==='reference'?x.refs[0]:x.valid[0])?.[2]??-1
  if(['up','down'].includes(sk))return data.map(x=>({...x,m:movement(x.p,x.valid[0])})).filter(x=>x.m&&(sk==='up'?x.m.delta>0:x.m.delta<0)).sort((a,b)=>Math.abs(b.m.delta)-Math.abs(a.m.delta))
  if(pg===42&&!sk)data.sort((a,b)=>recentFirst(a.p,b.p))
  if(pg===44&&!sk)data.sort((a,b)=>recentFirst(a.p,b.p)||price(b)-price(a))
  if(sk==='profit')data.sort((a,b)=>gain(b)-gain(a))
  if(sk==='price')data.sort((a,b)=>price(b)-price(a))
  if(sk==='time'){const newest=x=>Math.max(0,...x.valid.concat(x.refs).map(time));data.sort((a,b)=>newest(b)-newest(a))}
  if(sk==='name')data.sort((a,b)=>a.p.n.localeCompare(b.p.n,'ja'))
  if(pg===57&&!sk)data.sort((a,b)=>(query?Number(b.p.n===query)-Number(a.p.n===query):0)||recentFirst(a.p,b.p))
  if(pg===57&&sk==='match'&&query)data.sort((a,b)=>Number(b.p.n===query)-Number(a.p.n===query))
  return data
}
function f7Dest(p){
  const target=p.masterOnly?14:page===7?8:page===3?4:['psa','ars'].includes(p.y)?45:['single'].includes(kind(p))?2:43
  const keepMethod=(target===43||target===45)&&!u.has('method')?{method:''}:{}
  return route(target,{id:p.id,...keepMethod},true)
}
function f7Foot(){
  return `<div class="spFoot">${historyEntrance()}<div id="syncInfo" role="status">${h(scopeInfo())}</div></div>`
}
function f7Dock(ctaHtml,backHtml=''){return `<footer class="sdDock f7Dock"><div class="sdFoot">${backHtml}${ctaHtml}</div></footer>`}

/* ---------- market cards (42 / 44 / 57) ---------- */
const f7BoxBadge=p=>{
  const c=String(p.cond||''),op=title==='one_piece'
  const tape=/テープ付/.test(c),cut=/テープ\s*カット(?!\s*不可)/.test(c)
  const sh=/シュリンク有/.test(c),noSh=/シュリンク無/.test(c),opened=/開封済/.test(c)
  if(opened)return '開封済'
  if(cut)return 'テープカット'
  if(tape)return 'テープ付'
  if(sh&&noSh)return op?'状態2種':''
  if(sh)return '未開封'
  if(noSh)return 'シュリンク無'
  return f7TypeWord(p)
}
function f7MarketCard(x,pg){
  const p=x.p,valid=x.valid,refs=x.refs,varTop=valid[0]||refs[0]||null
  const dest=f7Dest(p)
  const graded=f7Graded(p)
  let badge='',tags=''
  if(pg===57){
    const st=f7StateOf(x)
    badge=graded?f7GradeLabel(p):(st==='確定'?f7CondLabel(p):st==='参考'?f7CondLabel(p)+'・参考価格のみ':'価格未取得')
  }else if(pg===44){
    badge=f7GradeLabel(p)||'鑑定品'
    if(!p.priorityImage&&!box36(p)?.image)tags=`<span class="f7TagDashed">素体画像（CARD DATABASE共通）</span>`
    if(!valid.length&&refs.length)tags+=`<span class="f7TagDashed ref">参考価格</span>`
  }else{
    if(pg===42){
      const sh=shrinkFilter()
      badge=sh?(title==='one_piece'?{with:'テープ付',without:'テープカット'}:{with:'シュリンク付き',without:'シュリンクなし'})[sh]:f7BoxBadge(p)
    }else badge=f7CondLabel(p)
  }
  const sub=graded
    ?[p.c,p.s||setOf(p)].filter(Boolean).join('／')||TITLES[p.t]||''
    :pg===42?`${TITLES[p.t]||''}／${f7TypeWord(p)}`:`${[p.c,p.s||setOf(p)].filter(Boolean).join('／')}${p.c||p.s?'・':''}${f7TypeWord(p)}`
  const rar=p.r&&p.r!=='未確認'?sdRarHtml(p.r):''
  let priceBlock='',metaBlock=''
  if(varTop){
    const conf=!!valid.length
    const mv=conf?movement(p,varTop,1):null
    const lbl=pg===42?(conf?'確定買取':'参考買取'):(conf?'最高確定買取':'最高参考買取'+(pg===57?'（確定価格なし）':''))
    priceBlock=`<b class="f7Price${conf?'':' ref'}">${money(varTop[2])}</b><small class="f7PriceLbl">${lbl}</small>`+(conf?f7DeltaHtml(mv?mv.delta:null):'')
    metaBlock=`<span class="f7BestPill">${pg===42?'':`最高 `}${shopLabel(varTop)}</span><small class="f7Time">${pg===42?(conf?`${fmtMDHM(offerChecked(varTop))} 取得`:`${fmtMDHM(offerChecked(varTop))} 取得・参考価格`):f7TimeText(varTop,conf)}</small>${pg===42&&conf&&R3Prices.stale(varTop)?staleTag(varTop):''}`
  }else{
    const st=(x.other||[]).find(v=>v.state!=='期限切れ')?.state||'価格未取得'
    priceBlock=`<b class="f7Price off">¥—</b><small class="f7PriceLbl">${h(st)}</small>`
    metaBlock=`<span class="f7BestPill">${pg===42?'—':'最高 —'}</span><small class="f7Time">価格はまだ取得できていません</small>`
  }
  return `<a class="f7Card f7RowCard" href="${h(dest)}">`+
    `<span class="f7Thumb">${f7ImgHtml(p)}${graded?`<em class="f7GradeTag">${h(f7GradeLabel(p)||'鑑定')}</em>`:''}</span>`+
    `<span class="f7Info">${badge||tags?`<span class="f7BadgeRow">${badge?`<span class="f7Badge${varTop&&!valid.length?' ref':''}">${h(badge)}</span>`:''}${tags}</span>`:''}`+
      `<b class="f7Name">${sdNameHtml(p)}${rar}</b><small class="f7Sub">${h(sub)}</small></span>`+
    `<span class="f7Chev" aria-hidden="true">›</span>`+
    `<span class="f7MetaBox">${metaBlock}</span><span class="f7PriceCol">${priceBlock}</span></a>`
}

/* ---------- cm=42 BOX MARKET / cm=44 GRADED MARKET ---------- */
function f7Market(n){
  const is44=n===44
  let data=master.filter(p=>f7Match(p)).map(p=>({p,...offers(p)}))
  const pr=x=>(get('state')==='reference'?x.refs[0]:x.valid[0])?.[2]??-1
  data.sort((a,b)=>Number(!!b.valid.length)-Number(!!a.valid.length)||Number(!!b.refs.length)-Number(!!a.refs.length)||Number(R3Prices.local(b.valid[0]||b.refs[0]))-Number(R3Prices.local(a.valid[0]||a.refs[0])))
  data=f7ApplyState(data)
  data=f7SortList(data,n)
  const sorts=is44?{'':'発売日順',price:'価格順',time:'更新順',up:'上昇順',down:'下落順',name:'商品名順'}:{'':'発売日順',price:'価格順',time:'更新順',up:'上昇順',down:'下落順',name:'商品名順',profit:'利益順'}
  const setPairs=[['','収録弾：すべて'],...[...new Set(master.map(setOf).filter(Boolean))].sort().map(s=>[s,s])]
  const regionPairs=[['','地域：全国'],['愛知','地域：愛知'],['大阪','地域：大阪'],['東京','地域：東京'],['未確認','郵送・全国']]
  let filters=`<div class="f7SearchWrap">${f7SearchForm(is44?'カード名・カード番号で検索':'商品名で検索')}</div>`+
    chips('t',{'':'全タイトル',...TITLES})
  if(is44){
    filters+=`<div class="f7FilterLabel">収録弾・鑑定会社</div><div class="f7SelRow">${f7Sel('set','収録弾：すべて',setPairs)}${chips('type',{'':'鑑定会社：すべて',psa:'PSA',ars:'ARS'})}</div>`+
      `<div class="f7FilterLabel">鑑定グレード <small>（PSA8以下・ARS9以下は絞り込み分類、価格は個別管理）</small></div>`+
      chips('grade',{'':'グレード：すべて',PSA10:'PSA10',PSA9:'PSA9','PSA8以下':'PSA8以下','ARS10+':'ARS10+'})+
      `<div class="f7FilterLabel">地域：愛知／大阪／東京／郵送／全国／未確認 ・ 買取方法</div>`+
      `<div class="f7SelRow">${f7Sel('region','地域：全国',regionPairs)}${chips('method',{'':'店頭＋郵送',bring:'店頭のみ',mail:'郵送のみ',unknown:'方法未確認'})}</div>`+
      chips('sort',sorts)
  }else{
    const opTape=title==='one_piece'
    const foldLbl={'':'発売日順',price:'価格順',time:'更新順',up:'上昇順',down:'下落順',name:'商品名順',profit:'利益順'}
    const act=[]
    const shF=shrinkFilter()
    if(shF)act.push(opTape?({with:'テープ付',without:'テープカット'})[shF]:({with:'シュリ有',without:'シュリ無'})[shF])
    if(get('type'))act.push(types[get('type')]||get('type'))
    if(get('set'))act.push(get('set'))
    const rg=get('region')
    if(rg)act.push(rg==='未確認'?'郵送・全国':rg)
    const mt=get('method')
    if(mt)act.push({bring:'店頭のみ',mail:'郵送のみ',unknown:'方法未確認'}[mt]||mt)
    const stt=get('state')
    if(stt)act.push({all:'未取得も含む',confirmed:'確定価格あり',reference:'参考価格あり',unknown:'未確認・受付終了',expired:'期限切れ',none:'価格未取得'}[stt]||'')
    const condSum=act.filter(Boolean).join('・')||'条件なし'
    let foldOpen=false
    try{foldOpen=sessionStorage.getItem('cm42-fold-open')==='1'}catch{}
    filters+=`<details class="f7Fold"${foldOpen?' open':''}><summary><span class="f7Pill"><b>絞り込み</b><i>${h(condSum)}<em aria-hidden="true">▾</em></i></span><span class="f7Pill"><b>並び替え</b><i>${h(foldLbl[get('sort')||'']||'発売日順')}<em aria-hidden="true">▾</em></i></span></summary>`+
      `<div class="f7FoldBody">`+
      `<div class="f7FilterLabel">${opTape?'テープ付／テープカット':'シュリ有／無'} <small>（選んだ状態のオファーのみで価格・店舗を集計）</small></div>`+
      chips('shrink',opTape?{'':'すべて',with:'テープ付',without:'テープカット'}:{'':'すべて',with:'シュリ有',without:'シュリ無'})+
      `<div class="f7FilterLabel">収録弾</div>${f7Sel('set','収録弾：すべて',setPairs)}`+
      `<div class="f7FilterLabel">地域</div>${f7Sel('region','地域：全国',regionPairs)}`+
      `<div class="f7FilterLabel">商品種別</div>`+chips('type',{'':'すべて',box:'BOX',carton:'カートン',pack:'バラパック'})+
      `<div class="f7FilterLabel">売却方法</div>`+chips('method',{'':'店頭＋郵送',bring:'店頭のみ',mail:'郵送のみ',unknown:'方法未確認'})+
      `<div class="f7FilterLabel">並び替え</div>`+chips('sort',sorts)+
      `<div class="f7FilterLabel">価格状態</div>`+chips('state',{'':'価格ありのみ',all:'未取得も含む',confirmed:'確定価格あり',reference:'参考価格あり',unknown:'未確認・受付終了',expired:'期限切れ',none:'価格未取得'})+
      `</div></details>`
  }
  if(is44)filters+=chips('state',{'':'価格ありのみ',all:'未取得も含む',confirmed:'確定価格あり',reference:'参考価格あり',unknown:'未確認・受付終了',expired:'期限切れ',none:'価格未取得'})
  const heading=is44?'PSA・ARS相場':'BOX相場一覧',en=is44?'GRADED MARKET':'BOX MARKET'
  const sk=get('sort')||''
  const sortLbl42={'':'発売日順・新着優先',price:'価格順',time:'更新順',up:'上昇順',down:'下落順',name:'商品名順',profit:'利益順'}
  const sortLbl44={'':'発売日順',price:'価格順',time:'更新順',up:'上昇順',down:'下落順',name:'商品名順',profit:'利益順'}
  const right=`全${data.length}件・${(is44?sortLbl44:sortLbl42)[sk]||'発売日順'}`
  let headMid='愛知優先'
  if(is44){
    const psa10=data.filter(x=>x.p.y==='psa'&&String(x.p.g)==='10'&&x.valid.length)
    const top=psa10.length?Math.max(...psa10.map(x=>x.valid[0][2])):null
    if(top!=null)headMid='PSA10 '+money(top)
  }
  f7HeadState[n]={mid:headMid}
  const list=data.slice(0,limit).map(x=>f7MarketCard(x,n)).join('')
  const note=is44
    ?'同一カードでも鑑定会社・グレードが異なれば別商品として管理します。'+bestRule(title)+'、参考価格は分離します。鑑定品画像が未取得の場合は素体画像と明示します。'
    :'価格表示ルール　'+bestRule(title)+'。参考価格は分離し、状態未確認は初期表示から除外します。未取得・更新なし・買取停止・取得失敗は区別して表示します。将来価格の予測は行いません。詳細へ遷移する際は、商品種別・商品状態・地域・買取方法を引き継ぎます。'
  const first=data.find(x=>x.valid.length||x.refs.length)||null
  const cta=first?`<a class="sdCta" href="${h(route(is44?45:43,{id:first.p.id},true))}">詳細を見る ›</a>`:''
  return filters+f7Sec(1,heading,en,h(right))+
    `<div class="f7List">${list||'<div class="f7Empty">該当するカードがありません</div>'}</div>`+more(data.length)+f7Note(note)+f7Foot()+
    (is44&&cta?f7Dock(cta):'')
}

/* ---------- cm=46 SHOP COMPARE ---------- */
const f7ShopBase=s=>String(s||'').normalize('NFKC').toLowerCase()
const f7ShopTight=s=>f7ShopBase(s).replace(/晴レルヤ/g,'晴れる屋').replace(/ハレツー/g,'').replace(/[\s　・･、,.\/／\-―–—_]+/g,'')
const f7ShopNoParen=s=>f7ShopTight(s).replace(/[（(][^）)]*[）)]/g,'')
function f7HistStoreOf(name){
  const list=Object.values(window.CM_HISTORY?.stores||{})
  const n=String(name||'').normalize('NFKC')
  const nt=f7ShopTight(name),nn=f7ShopNoParen(name)
  if(!nt)return null
  const tightEq=list.find(s=>s.name&&(f7ShopTight(s.name)===nt||f7ShopNoParen(s.name)===nn))
  if(tightEq)return tightEq
  const legacy=list.find(s=>s.name&&(s.name.normalize('NFKC')===n||n.includes(s.name.normalize('NFKC'))||s.name.normalize('NFKC').includes(n)))
  if(legacy)return legacy
  if(nn.length>=5)return list.find(s=>{
    if(!s.name)return false
    if(/郵送/.test(s.name)&&/店$/.test(n)&&!/郵送|宅配/.test(n))return false
    const sn=f7ShopNoParen(s.name)
    return sn.length>=5&&(nn.includes(sn)||sn.includes(nn))
  })||null
  return null
}
function f7DirOf(name){
  const list=window.storeRows?.directory||[]
  const n=String(name||'').normalize('NFKC')
  const nt=f7ShopTight(name)
  if(!nt)return null
  return list.find(d=>{
    const f=d.formal_shop_name
    if(!f||f==='未確認')return false
    const ft=f7ShopTight(f)
    return ft===nt||n.includes(f.normalize('NFKC'))||f.normalize('NFKC').includes(n)||(ft.length>=5&&(nt.includes(ft)||ft.includes(nt)))
  })||null
}
/* ---------- cm=47 verified shop facts (CM_HISTORY / directory / official sources; added 2026-12-20) ---------- */
const F7_SHOP_FACTS=[
  {re:/^トップカード\s*名古屋大須店$/,site:'https://top-card.jp/'},
  {re:/^晴(?:れる屋|レルヤ)2/,site:'https://www.hareruya2.com/pages/store_osu'},
  {re:/GIRAFULL\s*名古屋大須店/i,site:'https://girafull.co.jp/'},
  {re:/^トレカキャンプ.*大須/,site:'https://torecacamp-pokemon.com/pages/osu-shop'},
  {re:/^買取EXPO\s*大須/,address:'名古屋市中区大須1-22-26 名古屋スカイビル 2F',site:'https://kaitori-expo.com/'},
  {re:/^Wonder\s*Liz\s*大須本店$/i,address:'名古屋市中区大須3-31-22 A C ForestⅡ 2F',hours:'平日 12:00-20:00 / 土日 10:00-20:00',x:'wonderliz_tcg',site:'https://wonderliz.theshop.jp/'},
  {re:/^Wonder\s*Liz\s*大須2号店$/i,address:'名古屋市中区大須3-19-2',hours:'平日 12:00-21:00 / 土日 10:00-21:00',x:'wonderliz_2nd',site:'https://wonderliz.theshop.jp/'},
  {re:/^AMTAF.*大阪日本橋/i,address:'大阪府大阪市浪速区日本橋4-15-1（オタロード）',hours:'毎日 12:00-21:00',site:'https://kaitori-amtaf.com/'}
]
function f7ShopFacts(name){const n=String(name||'').normalize('NFKC').trim();return F7_SHOP_FACTS.find(f=>f.re.test(n))||null}
/* JST now & opening-hours status (cm=47 badge) */
function f7JstClock(){const d=new Date(Date.now()+9*3600000);return{wd:d.getUTCDay(),min:d.getUTCHours()*60+d.getUTCMinutes()}}
function f7ShopHoursStatus(raw){
  const none={status:'unknown',todayText:''}
  const s=String(raw||'').normalize('NFKC').replace(/[〜～~–—‐−]/g,'-').replace(/：/g,':').trim()
  if(!s||s==='未確認')return none
  const wdMap={'日':0,'月':1,'火':2,'水':3,'木':4,'金':5,'土':6}
  const closed=new Set()
  const closeRe=/((?:日|月|火|水|木|金|土)曜日?[・\/、,と]?)+定休/g
  let m
  while((m=closeRe.exec(s))){for(const ch of m[0])if(wdMap[ch]!=null)closed.add(wdMap[ch])}
  const flat=s.replace(/[（(][^）)]*[）)]/g,' ')
  const segs=flat.split(/[\/／]+/).map(x=>x.trim()).filter(Boolean)
  const days={}
  let rangeCount=0,amb=false
  for(const seg of segs){
    const ranges=[...seg.matchAll(/(\d{1,2}):(\d{2})\s*-\s*(\d{1,2}):(\d{2})/g)]
    if(!ranges.length)continue
    if(ranges.length>1){amb=true;continue}
    const r=ranges[0]
    const qual=seg.slice(0,r.index).replace(/[（(].*$/,'').trim()
    if(/店$/.test(qual)){amb=true;continue}
    const start=Number(r[1])*60+Number(r[2]),end=Number(r[3])*60+Number(r[4])
    let wds=null
    if(/平日/.test(qual))wds=[1,2,3,4,5]
    else if(/土日祝|土日/.test(qual))wds=[6,0]
    else if(/毎日|年中無休/.test(qual))wds=[0,1,2,3,4,5,6]
    else{
      const rm=qual.match(/([日月火水木金土])\s*-\s*([日月火水木金土])/)
      if(rm){const a=wdMap[rm[1]],b=wdMap[rm[2]];wds=[];for(let i=a;;i=(i+1)%7){wds.push(i);if(i===b)break}}
      else{
        const single=[...qual.matchAll(/([日月火水木金土])曜/g)].map(x=>wdMap[x[1]])
        if(single.length)wds=[...new Set(single)]
      }
    }
    if(!wds||!wds.length)wds=[0,1,2,3,4,5,6]
    for(const w of wds)days[w]={start,end}
    rangeCount++
  }
  if(amb)return {status:'unknown',todayText:'店舗により異なる'}
  if(!rangeCount)return none
  const now=f7JstClock()
  const lateM=s.match(/月曜は\s*(\d{1,2}):(\d{2})\s*開店/)
  if(now.wd===1&&lateM&&days[1])days[1]={...days[1],start:Number(lateM[1])*60+Number(lateM[2])}
  if(closed.has(now.wd))return {status:'holiday',todayText:'定休日'}
  const today=days[now.wd]
  if(!today)return {status:'holiday',todayText:'定休日'}
  const fmt=v=>String(Math.floor(v/60)).padStart(2,'0')+':'+String(v%60).padStart(2,'0')
  const todayText=fmt(today.start)+'〜'+fmt(today.end)
  if(now.min>=today.start&&now.min<today.end)return {status:'open',todayText}
  return {status:'closed',todayText}
}
function f7StoreStats(data){
  const stores=new Map()
  for(const x of data)for(const o of x.all){
    const id=o[0]
    if(!stores.has(id))stores.set(id,{id,valid:new Set(),refs:new Set(),other:new Set(),expired:new Set(),rises:new Set(),falls:new Set(),last:null,types:new Set(),titles:new Set(),methods:new Set()})
    const s=stores.get(id)
    if(!s.last||time(o)>time(s.last))s.last=o
    s.methods.add(o[1])
    if(x.valid.includes(o)){
      s.valid.add(x.p.id);s.types.add(kind(x.p));s.titles.add(x.p.t)
      const m=movement(x.p,o,1,true)
      if(m?.delta>0)s.rises.add(x.p.id)
      if(m?.delta<0)s.falls.add(x.p.id)
    }
    if((x.other||[]).some(v=>v.o===o)){(x.other.find(v=>v.o===o).state==='期限切れ'?s.expired:s.other).add(x.p.id);s.types.add(kind(x.p));s.titles.add(x.p.t)}
    if(x.refs.includes(o)){s.refs.add(x.p.id);s.types.add(kind(x.p));s.titles.add(x.p.t)}
  }
  return stores
}
function f7ShopLetter(name){const m=String(name||'').replace(/^[（(\s]+/,'').match(/[A-Za-z0-9\u3040-\u30ff\u4e00-\u9fff]/);return m?m[0].toUpperCase():'店'}
/* ---------- shop logos: official X avatars / official site icons stored locally in assets/shops/ ---------- */
const SHOP_LOGO_RULES=[
  [/Wonder\s*Liz\s*大須\s*2号店/i,'wonderliz_2.png'],
  [/Wonder\s*Liz\s*大須本店/i,'wonderliz_1.png'],
  [/晴(?:れる屋|レルヤ)2/,'hareruya2.jpg'],
  [/プレイズ\s*名駅/,'playze_meieki.png'],
  [/プレイズ\s*堀田/,'playze_horita.jpg'],
  [/プレイズ\s*大須/,'playze_osu.jpg'],
  [/GIRAFULL\s*名古屋大須店/i,'girafull.jpg'],
  [/トップカード\s*名古屋大須店/,'topcard.jpg'],
  [/トレカキャンプ/,'torecamp.jpg'],
  [/トレカマスター大須万松寺通店/,'toremasu.jpg'],
  [/カードラボ\s*名古屋大須店/,'clabo_osu.jpg'],
  [/カードラボ\s*豊橋店/,'clabo_toyohashi.jpg'],
  [/三洋堂トレカ館\s*大須店/,'sanyodo_osu.jpg'],
  [/宝島\s*師勝店/,'takarajima.png'],
  [/KoDuckYa\s*大須店/i,'koduckya.jpg'],
  [/リプレイ名古屋大須店/,'replay.jpg'],
  [/PDG\s*Collector'?s?\s*Shop/i,'pdg.jpg'],
  [/ラントゥ/,'runto.jpg'],
  [/買取サムライ/,'samurai.jpg'],
  [/買取ひよこ/,'hiyoko.jpg'],
  [/シンソク/,'shinsoku.png'],
  [/トレカバンク/,'torecabank.png'],
  [/買取EXPO/,'expo.jpg'],
  [/買取番長/,'bancho.jpg'],
  [/買取ホムラ/,'homura.jpg'],
  [/カードショップらいおん/,'raion.jpg'],
  [/AMTAF/i,'amtaf.jpg'],
  [/海峡通信|モバイル一番/,'mobile_ichiban.png'],
  [/遊々亭/,'yuyutei.png'],
  [/Vault.*名古屋/i,'vault.jpg'],
  [/^トレカリミテッド/,'torecalimited.jpg'],
  [/NJY/i,'njy.jpg'],
  [/magi\s*名古屋/i,'magi_nagoya.jpg'],
  [/バズーカ.*名古屋/,'bazuka_nagoya.jpg'],
  [/バズーカ\s*豊田店/,'bazuka_toyota.jpg'],
  [/いえろーきゃっと大曽根店/,'kinekoozone.jpg'],
  [/トレカセラー/,'tcgseller.jpg'],
  [/Bee本舗\s*名古屋大須店/,'bee_osu.jpg'],
  [/トレカミライ\s*名古屋大須本店/,'torekamirai.jpg'],
  [/Rendezvous|ランデヴー/i,'rendezvous.jpg'],
  [/aNueNuE|アヌエ/i,'anuenue.jpg'],
  [/大須アメ横店/,'torepla55.jpg'],
  [/竜星の嵐\s*名古屋店/,'arashi.jpg'],
  [/フルアヘッド/,'fullahead.jpg'],
  [/Blue Rocket（ブルロケ）|Blue Rocket\s*秋葉原/i,'bluerocket.jpg'],
  [/TCG\s*DELTA/i,'tcgdelta.jpg'],
  [/ネクストジェン/,'nextgen.jpg'],
  [/おたちゅう/,'otachu.jpg'],
  [/森森買取/,'morimori.jpg'],
  [/買取ルデヤ/,'rudeya.jpg']
]
function f7ShopLogo(name){const n=String(name||'').normalize('NFKC');for(const [re,file] of SHOP_LOGO_RULES){if(re.test(n))return 'assets/shops/'+file}return ''}
function f7ShopIconHtml(name,cls,size){const src=f7ShopLogo(name);if(!src)return `<span class="${cls}" aria-hidden="true">${h(f7ShopLetter(name))}</span>`;return `<span class="${cls} has-logo" aria-hidden="true"><img src="${h(src)}" alt="" width="${size}" height="${size}" loading="lazy" decoding="async"></span>`}
function dshopIconHtml(name){const src=f7ShopLogo(name);return src?`<span class="dshopIcon" aria-hidden="true"><img src="${h(src)}" alt="" width="18" height="18" loading="lazy" decoding="async"></span>`:''}
function f7ShopChannel(s,shop){
  const hist=f7HistStoreOf(shop[0]),dir=f7DirOf(shop[0])
  const ch=dir?.channel||''
  if(/店頭\+郵送|店頭・郵送|店頭＋郵送/.test(ch))return '店頭＋郵送'
  if(ch==='店頭')return '店頭'
  if(ch==='郵送')return '郵送'
  if(hist&&hist.area&&/郵送/.test(hist.area))return /店頭/.test(hist.area)?'店頭＋郵送':'郵送'
  const hasBring=s.methods.has(0)||s.methods.has(2),hasMail=s.methods.has(1)||s.methods.has(2)
  return hasBring&&hasMail?'店頭＋郵送':hasBring?'店頭':hasMail?'郵送':'方法未確認'
}
function f7ShopMetaLine(sid,s,shop){
  const hist=f7HistStoreOf(shop[0]),dir=f7DirOf(shop[0])
  const reg=(s.last&&area(s.last))||'未確認'
  const loc=hist?.area||dir?.region||''
  const ch=f7ShopChannel(s,shop)
  return [reg,loc,ch].filter(Boolean).join('・')
}
function f7ShopMetricBadges(valid,refs,rises,falls){
  const nf=v=>Number(v||0).toLocaleString('ja-JP')
  let out=`<span class="f7MetricMain"><small>確定</small><b>${nf(valid)}件</b></span>`
  if(refs)out+=`<span class="f7MetricTag ref"><small>参考</small><b>${nf(refs)}件</b></span>`
  if(rises)out+=`<span class="f7MetricTag up"><i class="f7Up">▲</i><small>値上がり</small><b>${nf(rises)}件</b></span>`
  if(falls)out+=`<span class="f7MetricTag down"><i class="f7Down">▼</i><small>値下がり</small><b>${nf(falls)}件</b></span>`
  return out
}
function f7StoreCard(id,s){
  const shop=SHOPS[id]
  if(!shop)return ''
  const fav=favorites().has(shopKey(id))
  const titles=[...s.titles].map(t=>TITLES[t]||t)
  const typesTxt=[...s.types].map(k=>types[k]||k).join('・')||'未確認'
  const status=s.valid.size?'買取受付中':s.refs.size?'参考価格のみ':'受付情報なし'
  const metrics=f7ShopMetricBadges(s.valid.size,s.refs.size,s.rises.size,s.falls.size)
  const href=route(47,{shop:id,q:''},true)
  return `<div class="f7Card f7ShopCard">`+
    `<a class="f7ShopLink" href="${h(href)}" aria-label="${h(shop[0])} 店舗詳細"></a>`+
    f7ShopIconHtml(shop[0],'f7ShopLetter',60)+
    `<span class="f7ShopHead"><span class="f7ShopNameRow"><b>${h(shop[0])}</b><em class="f7MiniPill">${h(area(s.last)||'地域未確認')}</em></span>`+
      `<small class="f7ShopLine">${h(f7ShopMetaLine(id,s,shop))}</small>`+
      `<small class="f7ShopLine">取扱：${h(titles.slice(0,3).join('／')||'未確認')}${titles.length>3?' 他'+titles.length+'タイトル':''}</small>`+
      `<small class="f7ShopLine">${h(typesTxt)}</small></span>`+
    `<button type="button" class="heart f7Heart" aria-label="お気に入り" aria-pressed="${fav}" data-star="${h(shopKey(id))}">${fav?'♥':'♡'}</button>`+
    `<span class="f7Metrics">${metrics}</span>`+
    `<span class="f7ShopFoot"><span class="f7StatusPill">${h(status)}</span><span>最終取得 ${h(s.last?fmtMDHM(time(s.last)):'未取得')} <a class="f7Inline" href="${h(href)}">店舗詳細 ›</a></span></span>`+
  `</div>`
}
function f7CmpSection(data){
  const id=get('id')
  let p=(id&&byId.get(id)&&!byId.get(id).masterOnly)?byId.get(id):null
  if(!p){
    const pool=data.filter(x=>x.valid.length||x.refs.length)
    pool.sort((a,b)=>b.valid.length-a.valid.length||b.refs.length-a.refs.length||Number(R3Prices.local(b.valid[0]||b.refs[0]))-Number(R3Prices.local(a.valid[0]||a.refs[0])))
    p=pool[0]?.p||null
  }
  if(!p)return ''
  const x=offers(p)
  const top=x.valid[0]||x.refs[0]||null
  if(!top)return ''
  const cond=meta36(top)?.condition||p.cond||''
  const unit=meta36(top)?.unit||''
  let rows=[...x.valid.map(o=>({o,conf:true})),...x.refs.map(o=>({o,conf:false}))]
  const nc=v=>String(v||'').normalize('NFKC').trim().toLowerCase()
  if(cond)rows=rows.filter(r=>{const c=meta36(r.o)?.condition||'';return !c||nc(c)===nc(cond)})
  if(unit)rows=rows.filter(r=>{const u=meta36(r.o)?.unit||'';return !u||nc(u)===nc(unit)})
  if(!rows.length)rows=[...x.valid.map(o=>({o,conf:true})),...x.refs.map(o=>({o,conf:false}))]
  rows.sort((a,b)=>get('cmpsort')==='time'?offerChecked(b.o)-offerChecked(a.o):b.o[2]-a.o[2]||offerChecked(b.o)-offerChecked(a.o))
  const unitTxt=f7UnitLabel(p,top)
  const list=rows.slice(0,20).map(({o,conf})=>{
    const r=meta36(o)||{}
    const cmpShopName=SHOPS[o[0]]?.[0]||'店舗不明'
    return `<div class="f7CmpRow"><div class="f7CmpL"><div class="f7CmpShop">${dshopIconHtml(cmpShopName)}<b>${h(cmpShopName)}</b></div> <span>${h(area(o))}／${h(f7MethodText(o))}・${conf?'確定':'参考'}・${h(f7AcceptText(o))}</span>`+
      `<small>${h(p.n)}${cond?' '+h(cond):''}・上限 ${h(r.limit||'未確認')}・取得 ${h(fmtMDHM(offerChecked(o)))}${conf&&R3Prices.stale(o)?staleTag(o):''}</small></div>`+
      `<div class="f7CmpR"><b>${money(o[2])}／${h(unitTxt)}</b></div></div>`
  }).join('')
  const topValid=x.valid[0]
  const best=topValid?`最高確定買取価格　<b>${money(topValid[2])}（${h(SHOPS[topValid[0]]?.[0]||'店舗不明')}）</b>`:`確定価格なし　<b>参考 ${money(x.refs[0][2])}</b>`
  return f7Sec(2,'商品指定時の店舗別比較','PRODUCT COMPARE','同一商品・同一状態・同一単位')+
    `<div class="f7CmpProduct"><b>${sdNameHtml(p)}</b>${p.r&&p.r!=='未確認'?sdRarHtml(p.r):''}<small>${h([p.c,p.s||setOf(p),f7CondLabel(p)].filter(Boolean).join('／'))}</small><a class="f7Inline" href="${h(f7Dest(p))}">商品詳細 ›</a></div>`+
    chips('cmpsort',{'':'価格順',time:'更新順'})+
    `<div class="f7Card f7CmpCard">${list}<div class="f7CmpBest">${best}</div></div>`
}
/* ---------- 年始営業スケジュール（cm=46 店舗一覧の上部に1行の折りたたみバー／2027-01-07以降は自動非表示） ---------- */
const f7NyHoursEnd='2027-01-07'
const f7NyHours=[{"date":"通常営業","open":true,"items":["葛飾北斎"]},{"k":"01-01","date":"1/1（金）〜","items":[{"n":"買取サムライ","note":"確認済み"},{"n":"晴れる屋2 大須店","note":"1/1は買取停止"},{"n":"トレカキャンプ大須店","note":"1/1は9〜18時・買取停止"},{"n":"トレカマスター大須万松寺通店","note":"1/1買取表あり"},{"n":"Wonder Liz 大須本店","note":"1/1買取表あり"},{"n":"Wonder Liz 大須2号店","note":"1/1買取表あり"},{"n":"トップカード名古屋大須店","note":"1/1買取表あり"},{"n":"カードラボ 4店（名古屋大須・名古屋駅前・豊橋・大阪日本橋）","c":4,"note":"豊橋は1/1買取表あり"},{"n":"ホビーステーション 3店（名古屋大須本店・大須万松寺通店・名駅店）","c":3,"note":"大須2店は1/2まで販売のみ"},{"n":"プレイズ 8店（大須・名駅・半田・堀田・安城・西尾シャオ・イオンタウン刈谷・ららぽーと安城）","c":8,"note":"大須は1/1買取表あり"},{"n":"ネクストプロ名古屋大須店","note":"1/1は買取停止"},{"n":"ネクストプロ大須2号店","note":"1/1は買取停止"},{"n":"トレカっち名古屋店","note":"1/1は8〜14時"},{"n":"カードショップらいおん"},{"n":"トレカリミテッド","note":"1/1買取表あり"},{"n":"竜星の嵐 名古屋店"},{"n":"三洋堂トレカ館 7店（大須・新開橋・清洲・鳥居松・ららぽーと愛知東郷・梅坪・乙川）","c":7},{"n":"お宝創庫 17店","c":17,"note":"豊田・堀田・安城・中村・鳴海・大府・西尾・刈谷・半田・名古屋みなと ほか"},{"n":"宝島 師勝店","note":"1/1買取表あり"},{"n":"宝島 長久手店","note":"1/1買取表あり"},{"n":"トレカプラザ55 大須アメ横店"},{"n":"トレカプラザ55 大須店"},{"n":"トレカプラザ55 上前津店"},{"n":"おたちゅう秋葉原5号店"},{"n":"シンソク"},{"n":"トレカバンク","note":"1/1買取表あり"},{"n":"フルアヘッド大須1号店","note":"1/1・2は販売のみ、1/3休"},{"n":"フルアヘッド大須2号店","note":"1/1・2は販売のみ、1/3休"},{"n":"トレカライン オタロード店"},{"n":"TCGshop193大須店"}]},{"k":"01-02","date":"1/2（土）〜","items":[{"n":"買取番長"},{"n":"KoDuckYa大須店"},{"n":"GIRAFULL名古屋大須店"},{"n":"GIRAFULLなんば店"},{"n":"トレカショップ バズーカ豊田店"},{"n":"トレカショップ バズーカ名古屋店"},{"n":"ドラゴンスター オタロード中央店"},{"n":"AMTAF大阪日本橋店"},{"n":"リプレイ名古屋大須店"}]},{"k":"01-03","date":"1/3（日）〜","items":["買取ひよこ"]},{"k":"01-04","date":"1/4（月）〜","items":[{"n":"買取ホムラ 名古屋店","note":"郵送は受付中"},{"n":"ネクストジェン"},{"n":"ラントゥ"},{"n":"海峡通信"},{"n":"フルアヘッド（郵送買取）"},{"n":"Vault名古屋"},{"n":"ローリエ本舗 AKIHABARA本店"},{"n":"買取ルデヤ"}]},{"k":"01-05","date":"1/5（火）〜","items":[{"n":"買取EXPO"},{"n":"買取アリーナ"},{"n":"買取大吉 ロピア名古屋滝ノ水"},{"n":"PDG Collector's Shop 名古屋駅前店"}]},{"k":"01-06","date":"1/6（水）〜","items":["アムタフ"]}]
const f7NyCount=f7NyHours.reduce((a,r)=>a+r.items.reduce((b,it)=>b+(typeof it==='object'&&it.c?it.c:1),0),0)
function f7NyHoursBar(){
  const today=jstDay(Date.now())
  if(today>=f7NyHoursEnd)return ''
  const rows=f7NyHours.map(r=>{
    const started=r.open||(r.k&&('2027-'+r.k)<=today)
    const items=r.items.map((it,i)=>{
      const o=typeof it==='string'?{n:it}:it
      return `<span class="nySt">${h(o.n)}${o.note?`<small>（${h(o.note)}）</small>`:''}${i<r.items.length-1?'<span class="nySl">／</span>':''}</span>`
    }).join('')
    return `<div class="nyRow"><span class="nyDate">${h(r.date)}</span><span class="nyStores">${items}${started&&!r.open?'<b class="nyNow">営業中</b>':''}</span></div>`
  }).join('')
  return `<details class="nyBar"><summary><span class="nyIco" aria-hidden="true">🗓️</span><span class="nyTitle">年始営業スケジュール（${f7NyCount}店）</span><i class="nyCaret" aria-hidden="true">▾</i></summary><div class="nyBody">${rows}</div></details>`
}

function f7StoreTop(){
  f7HeadState[46]={mid:'愛知優先'}
  const shopMatches=query?new Set(SHOPS.flatMap((s,i)=>s[0].normalize('NFKC').toLowerCase().includes(query.normalize('NFKC').toLowerCase())?[i]:[])):new Set()
  let data=master.filter(p=>f7Match(p,shopMatches.size>0)).map(p=>({p,...offers(p)}))
  data=f7ApplyState(data,true)
  const stores=f7StoreStats(data)
  const fav=favorites()
  const favMode=get('fav')==='1'
  let list=[...stores.values()]
  if(get('state'))list=list.filter(s=>get('state')==='none'?!(s.valid.size+s.refs.size+s.other.size+s.expired.size):get('state')==='expired'?s.expired.size:get('state')==='unknown'?s.other.size:get('state')==='reference'?s.refs.size:get('state')==='confirmed'?s.valid.size:true)
  list.sort((a,b)=>(favMode?Number(fav.has(shopKey(b.id))||favorites().has(shopKey(b.id)))-Number(fav.has(shopKey(a.id))||favorites().has(shopKey(a.id))):0)||b.valid.size-a.valid.size||b.refs.size-a.refs.size||time(b.last)-time(a.last))
  let filters=f7SearchForm('店舗名・商品名・カード番号で検索')+chips('t',{'':'全タイトル',...TITLES})+
    chips('type',{'':'全種別',box:'BOX',carton:'カートン',pack:'バラパック',single:'シングル',psa:'PSA',ars:'ARS'})+
    `<div class="f7FilterLabel">地域／買取方法／受付状況（分離）・件数は選択条件と連動</div>`+
    chips('region',{'':'地域：全国',愛知:'愛知',大阪:'大阪',東京:'東京',未確認:'郵送・全国'})+
    chips('fav',{'':'お気に入り優先',1:'お気に入りを先頭'})+
    chips('method',{'':'店頭＋郵送',bring:'店頭のみ',mail:'郵送のみ',unknown:'方法未確認'})+
    chips('state',{'':'価格ありのみ',all:'未取得も含む',confirmed:'確定価格あり',reference:'参考価格あり',unknown:'未確認・受付終了',expired:'期限切れ',none:'価格未取得'})
  const cards=list.slice(0,limit).map(s=>f7StoreCard(s.id,s)).join('')
  const cmp=f7CmpSection(data)
  const firstStore=list[0]
  const cta=firstStore?`<a class="sdCta" href="${h(route(47,{shop:firstStore.id,q:''},true))}">店舗詳細を見る ›</a>`:''
  return f7NyHoursBar()+`<div class="f7SearchWrap">${''}</div>`+filters+
    f7Sec(1,'店舗比較','SHOP COMPARE',`全${list.length}店舗・愛知優先表示可`)+
    `<div class="f7List">${cards||'<div class="f7Empty">該当店舗なし</div>'}</div>`+more(list.length)+
    cmp+
    f7Note('商品を指定して検索すると、同一商品・同一状態・同一単位の店舗別買取価格を比較できます。最高買取価格と、送料・手数料を差し引いた最終手取りは区別します。確定価格は取得した最新買取表の価格（72時間を超えたものは「MM/DD 時点」表示）を集計し、受付中・停止・休業・更新なし・取得失敗・未確認を区別します。')+
    `<div class="spFoot">${menu(route(46,{sources:1,region:get('region'),method:get('method')}),'店舗・取得経路・巡回履歴 ›')}${historyEntrance()}<div id="syncInfo" role="status">${h(scopeInfo())}</div></div>`+
    (cta?f7Dock(cta):'')
}

/* ---------- cm=47 SHOP DETAIL ---------- */
const f7ShopCache={}
function f7AllStoresRank(){
  if(f7ShopCache.rank)return f7ShopCache.rank
  const data=master.map(p=>({p,...offers(p)}))
  const stores=f7StoreStats(data)
  f7ShopCache.rank=[...stores.values()].sort((a,b)=>b.valid.size-a.valid.size||b.refs.size-a.refs.size||time(b.last)-time(a.last))
  return f7ShopCache.rank
}
function f7ShopDetail(){
  let sid=get('shop')
  if(sid===''||!SHOPS[sid]){const top=f7AllStoresRank()[0];sid=top?top.id:0}
  const shop=SHOPS[sid]
  const name=shop?shop[0]:'店舗未照合'
  f7HeadState[47]={mid:name.length>8?name.slice(0,8)+'…':name}
  if(!shop)return f7Note('店舗未照合')+f7Foot()
  const offersFor=p=>R3Prices.offers(p,{shop:String(sid)})
  const all=master.map(p=>({p,x:offersFor(p)})).filter(d=>d.x.all.length>0)
  const listData=all.filter(d=>f7Match(d.p)).sort((a,b)=>recentFirst(a.p,b.p)||b.x.valid.length-a.x.valid.length||b.x.refs.length-a.x.refs.length||Math.max(0,...b.x.valid.concat(b.x.refs).map(time))-Math.max(0,...a.x.valid.concat(a.x.refs).map(time)))
  const validCnt=all.filter(d=>d.x.valid.length).length,refCnt=all.filter(d=>d.x.refs.length).length
  let rises=0,falls=0,latest=0
  for(const d of all){
    for(const o of d.x.valid){const m=movement(d.p,o,1,true);if(m?.delta>0)rises++;if(m?.delta<0)falls++;latest=Math.max(latest,offerChecked(o))}
    for(const o of d.x.refs)latest=Math.max(latest,offerChecked(o))
  }
  const hist=f7HistStoreOf(name),dir=f7DirOf(name),facts=f7ShopFacts(name)
  const metas=all.flatMap(d=>[...d.x.valid,...d.x.refs,...(d.x.other||[]).map(v=>v.o)]).map(meta36).filter(Boolean)
  const textSamples=metas.flatMap(r=>[r.hours,r.terms,r.limit,r.application,r.advance,r.note].filter(Boolean))
  const pickText=re=>{for(const t of textSamples){const m=String(t).match(re);if(m)return m[0].trim()};return ''}
  const hours=(facts&&facts.hours)||hist?.hours||metas.map(r=>r.hours).find(Boolean)||'未確認'
  const holiday=(String(hours).match(/（([^）]*(?:定休|休)[^）]*)）/)||[])[1]||pickText(/([月火水木金土日祝]+)定休|定休日?[：:][^　。、]*/)||'未確認'
  const buyHours=pickText(/買取(?:受付)?[^、。]{0,16}\d{1,2}:\d{2}[^、。]{0,16}/)||'未確認'
  const addr=(facts&&facts.address)||hist?.address||(dir&&dir.region&&dir.region!=='未確認'?dir.region:'')||'未確認'
  const siteUrl=(facts&&facts.site)||(dir&&/^https?:\/\//.test(dir.official_website||'')?dir.official_website:'')||metas.map(r=>r.url).find(u=>/^https?:\/\//.test(u||'')&&!/^https?:\/\/(?:x|twitter)\.com\//i.test(u))||''
  const xHandle=((facts&&facts.x)||hist?.x||(dir?.official_x_handle&&dir.official_x_handle!=='未確認'?String(dir.official_x_handle).replace(/^@/,''):''))||''
  const xUrl=xHandle?'https://x.com/'+xHandle:''
  const mapUrl=/(店舗なし|実店舗なし|店舗がありません)/.test(addr)?'':`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(addr!=='未確認'?name+' '+addr:name)}`
  const applyUrl=siteUrl||((dir&&/^https?:\/\//.test(dir.source_url||'')?dir.source_url:'')||'')
  const phone=(facts&&facts.phone)||hist?.phone||(dir&&dir.phone&&dir.phone!=='未確認'?dir.phone:'')||''
  const hs=f7ShopHoursStatus(hours)
  const badgeCls=hs.status==='open'?'open':hs.status==='closed'?'closed':hs.status==='holiday'?'holiday':'unknown'
  const badgeTxt=hs.status==='open'?'営業中':hs.status==='closed'?'営業時間外':hs.status==='holiday'?'定休日':'営業時間未確認'
  const heroArea=(all[0]&&all[0].x.all[0]?area(all[0].x.all[0]):'')||'地域未確認'
  const heroMeta=f7ShopMetaLine(sid,{last:all[0]?.x.all[0]||null,methods:new Set(all.flatMap(d=>d.x.all).map(o=>o[1])),titles:new Set(),types:new Set(),valid:new Set(),refs:new Set(),rises:new Set(),falls:new Set()},shop)
  const favNow=favorites().has(shopKey(sid))
  const actBtns=[
    mapUrl?`<a class="f7ActBtn" href="${h(mapUrl)}" target="_blank" rel="noopener">地図を開く</a>`:'',
    applyUrl?`<a class="f7ActBtn primary" href="${h(applyUrl)}" target="_blank" rel="noopener">買取申込</a>`:'',
    xUrl?`<a class="f7ActBtn" href="${h(xUrl)}" target="_blank" rel="noopener">公式X</a>`:'',
    (siteUrl&&siteUrl!==applyUrl&&siteUrl!==xUrl)?`<a class="f7ActBtn" href="${h(siteUrl)}" target="_blank" rel="noopener">公式</a>`:''
  ].filter(Boolean)
  const holidayShown=holiday&&holiday!=='未確認'&&!(hours&&hours!=='未確認'&&String(hours).includes(holiday))
  const factLines=[
    (hours&&hours!=='未確認')?`<span><small>営業時間</small>${h(hours)}</span>`:'',
    (buyHours&&buyHours!=='未確認')?`<span><small>買取受付</small>${h(buyHours)}</span>`:'',
    holidayShown?`<span><small>定休日</small>${h(holiday)}</span>`:'',
    phone?`<span><small>電話</small>${h(phone)}</span>`:''
  ].filter(Boolean)
  /* 上部カードに住所・営業時間・地図/買取申込/公式X/公式ボタンを集約。下の重複カードは出さない */
  const heroCard=`<div class="f7Card f7ShopHero">`+
    `<div class="f7ShopHeroTop">${f7ShopIconHtml(name,'f7ShopLetter',52)}`+
      `<div class="f7ShopHeroTitle"><b>${h(name)}</b><em class="f7MiniPill">${h(heroArea)}</em></div>`+
      `<button type="button" class="heart f7Heart" aria-label="お気に入り" aria-pressed="${favNow}" data-star="${h(shopKey(sid))}">${favNow?'♥':'♡'}</button></div>`+
    `<small class="f7ShopHeroMeta">${h(heroMeta)}</small>`+
    `<div class="f7ShopHeroBox"><div class="f7ShopHeroInfo">`+
      `<div class="f7OpenRow"><span class="f7OpenBadge ${badgeCls}"><i aria-hidden="true"></i>${badgeTxt}</span>${hs.todayText?`<span class="f7ShopToday">本日: <b>${h(hs.todayText)}</b></span>`:''}</div>`+
      `<p class="f7ShopAddr">${addr!=='未確認'?h(addr):'住所 未確認'}</p>`+
      (factLines.length?`<div class="f7ShopFacts">${factLines.join('')}</div>`:'')+
    `</div></div>`+
    (actBtns.length?`<div class="f7ShopActs">${actBtns.join('')}</div>`:'')+
  `</div>`
  const titleChips=chips('t',{'':'すべて',...TITLES})
  const typeChips=chips('type',{'':'すべて',box:'BOX',single:'シングル',psa:'PSA',ars:'ARS',carton:'カートン',pack:'バラパック'})
  const condShort=c=>String(c||'').normalize('NFKC').replace(/シュリンク\s*(有|付き?|あり)/,'シュリ有').replace(/シュリンク\s*(無|なし?)/,'シュリ無').replace(/未開封BOX.*/,'未開封').replace(/通常/,'').trim()||'標準'
  const itemCard=d=>{
    const {p,x}=d,top=x.valid[0]||x.refs[0],conf=!!x.valid.length
    if(!top)return ''
    const mv=conf?movement(p,top,1,true):null
    const r=meta36(top)||{}
    const condPool=conf?x.valid:x.refs
    const condRows=(()=>{const m=new Map();for(const o of condPool){const c=String(meta36(o)?.condition||'').normalize('NFKC').trim();if(!m.has(c))m.set(c,o)}return [...m.entries()]})()
    const multiCond=condRows.length>1
    const singleCondTxt=String(meta36(top)?.condition||'').normalize('NFKC').trim()
    const badge=multiCond?(conf?'確定':'参考'):`${f7CondLabel(singleCondTxt?{...p,cond:singleCondTxt}:p)}・${conf?'確定':'参考'}`
    const seriesTxt=String(p.s||setOf(p)||'').trim()
    const sub=[p.c,(seriesTxt&&!(String(p.c||'').normalize('NFKC').includes(seriesTxt.normalize('NFKC'))))?seriesTxt:''].filter(Boolean).join('／')+((r.limit&&r.limit!=='未確認')?`・上限 ${h(r.limit)}`:'')
    /* 同じ店舗でシュリンク有・無など複数状態の価格がある場合は、状態ごとの金額を並べて誤解を防ぐ */
    const priceHtml=multiCond
      ? condRows.map(([c,o],i)=>`<span class="f7CondLine${i?' sub':''}"><small>${h(c?condShort(c):f7UnitLabel(p,o))}</small><b>${money(o[2])}</b>${R3Prices.stale(o)?staleTag(o):''}</span>`).join('')
      : `<b class="f7Price${conf?'':' ref'}">${money(top[2])}</b><small class="f7PriceLbl">買取価格／${h(f7UnitLabel(p,top))}</small>${conf?f7DeltaHtml(mv?mv.delta:null):''}${conf&&R3Prices.stale(top)?staleTag(top):''}`
    return `<a class="f7Card f7RowCard" href="${h(f7Dest(p))}">`+
      `<span class="f7Thumb">${f7ImgHtml(p)}${f7Graded(p)?`<em class="f7GradeTag">${h(f7GradeLabel(p)||'鑑定')}</em>`:''}</span>`+
      `<span class="f7Info"><span class="f7BadgeRow"><span class="f7Badge${conf?'':' ref'}">${h(badge)}</span></span><b class="f7Name">${sdNameHtml(p)}${p.r&&p.r!=='未確認'?sdRarHtml(p.r):''}</b><small class="f7Sub">${h(sub)}</small></span>`+
      `<span class="f7Chev" aria-hidden="true">›</span>`+
      `<span class="f7MetaBox"><small class="f7Time">取得 ${h(fmtMDHM(offerChecked(top)))}</small>${conf&&R3Prices.stale(top)?staleTag(top):''}</span>`+
      `<span class="f7PriceCol">${priceHtml}</span></a>`
  }
  const items=listData.slice(0,limit).map(itemCard).join('')
  const gs=(window.CM_HISTORY?.guarantees||[]).filter(g=>hist&&g.storeId===hist.id)
  const bulkRows=(window.storeRows?.bulk||[]).filter(r=>{const rn=String(r.shop||'').normalize('NFKC');const nn=name.normalize('NFKC');return nn.includes(rn.replace(/（.*$/,''))||rn.includes(nn.replace(/\s.*$/,''))})
  const guarRows=[...gs.map(g=>[`${g.label}${g.game==='pokeca'?'（ポケモン）':''}`,g.amount!=null?`${money(g.amount)}／枚`:'未確認',g.sourceUrl]),...bulkRows.map(r=>[`${r.series_regulation?r.series_regulation+' ':''}${r.category||'まとめ買取'}`,r.unit_price_yen?`¥${Number(r.unit_price_yen).toLocaleString('ja-JP')}／${r.unit||'単位未確認'}`:'未確認',r.source_url])].slice(0,10)
  const guarHtml=guarRows.length?guarRows.map(([l,v,u])=>`<div class="f7FieldRow"><span>${h(l)}</span><span class="f7FieldVal">${u?`<a class="f7ValLink" href="${h(u)}" target="_blank" rel="noopener">${h(v)} ›</a>`:h(v)}</span></div>`).join(''):`<div class="f7FieldRow"><span>買取保証・特殊買取の登録</span><span class="f7FieldVal"><span class="f7Unconf">未確認</span></span></div>`
  const mailTerms=[['送料負担',pickText(/送料[^、。]{0,14}(?:負担|無料|着払|[^\s、。]{0,6}円)/)||pickText(/送料[^、。]{0,14}/)],['振込手数料',pickText(/振込(?:手数料)?[^、。]{0,14}/)],['最低申込金額・数量',pickText(/最低[^、。]{0,18}/)],['価格保証条件',pickText(/保証[^、。]{0,18}/)||pickText(/当日[^、。]{0,18}/)],['査定期間・入金目安',pickText(/査定[^、。]{0,18}/)||pickText(/入金[^、。]{0,18}/)],['キャンセル・返送料',pickText(/キャンセル[^、。]{0,14}/)||pickText(/返送[^、。]{0,14}/)]]
  const mailHtml=mailTerms.map(([l,v])=>`<div class="f7FieldRow"><span>${l}</span><span class="f7FieldVal">${v?h(v):'<span class="f7Unconf">未確認</span>'}</span></div>`).join('')+
    `<div class="f7FieldRow"><span>申込ページ</span><span class="f7FieldVal">${applyUrl?`<a class="f7ValLink" href="${h(applyUrl)}" target="_blank" rel="noopener">開く ›</a>`:'<span class="f7Unconf">未確認</span>'}</span></div>`
  const guarLatest=gs.map(g=>g.asOf).filter(Boolean).sort().at(-1)
  const historyRows=[
    `${fmtMDHM(latest)} 価格更新・確定${validCnt}件・値上がり${rises}件`,
    `最終確認 ${latest?fmtMDHM(latest):'未確認'}（取得元 ${new Set(metas.map(r=>r.officialSource||r.source).filter(Boolean)).size||0}種）`,
    `保証条件変更 ${guarLatest?'確認済み '+h(guarLatest):'なし'}`
  ]
  const links=[['BOX相場',route(42)],['シングル相場',route(2)],['PSA・ARS相場',route(44)],['PRICE RADAR',route(48)],['需要レーダー',route(3)],['差益レーダー',route(5)],['売却先比較',route(18)],['複数店舗売却',route(20)]]
  const dockBack=`<a class="sdGhostBtn" href="${h(route(46,{shop:null},true))}">‹ 一覧に戻る</a>`
  const dockCta=`<a class="sdCta" href="market-alert.html?shop=${encodeURIComponent(name)}">MARKET ALERT登録 ›</a>`
  return f7Sec(1,'店舗基本情報','SHOP INFO')+heroCard+
    f7Sec(2,`買取価格（${(validCnt||listData.length).toLocaleString('ja-JP')}件）`,'BUYBACK PRICES',`最終取得 ${latest?h(fmtMDHM(latest)):'未取得'}`)+
    f7SearchForm('店舗内の商品を検索')+titleChips+typeChips+
    `<div class="f7List">${items||'<div class="f7Empty">該当する商品がありません</div>'}</div>`+more(listData.length)+
    f7Sec(3,'買取保証・特殊買取','GUARANTEE','通常買取表と分離')+`<div class="f7Card f7FieldCard">${guarHtml}</div>`+f7Note('対象外商品・単位・数量制限は店舗ごとに管理します。情報がない場合は未確認とし、受付不可とは区別します。')+
    f7Sec(4,'郵送買取条件','MAIL-IN TERMS','不明費用は未確認')+`<div class="f7Card f7FieldCard">${mailHtml}</div>`+
    f7Sec(5,'買取情報の更新履歴','UPDATE HISTORY','確認済み情報のみ')+
    `<div class="f7Card f7FieldCard">${historyRows.map(r=>`<div class="f7FieldRow"><span>${r}</span><span class="f7FieldVal">確認済み</span></div>`).join('')}</div>`+
    `<div class="f7Links">${links.map(([l,u])=>`<a href="${h(u)}">${h(l)}</a>`).join('')}</div>`+
    `<a class="f7AlertBtn" href="market-alert.html?shop=${encodeURIComponent(name)}">MARKET ALERT登録</a>`+
    f7Foot()+f7Dock(dockCta,dockBack)
}

/* ---------- cm=48 PRICE RADAR ---------- */
function f7Radar(){
  const period=Number(get('days'))||1
  const before=jstDay(Date.now()-period*86400000)
  let changes=[]
  for(const p of P.filter(p=>f7Match(p))){
    const x=offers(p),o=x.valid[0]
    if(!o||jstDay(time(o))<=before)continue
    const previous=historyFor(p,o,period,false)
    if(previous&&time(previous)<time(o)){
      if(previous[0]!==o[0]&&(o[2]>previous[2]*5||previous[2]>o[2]*5))continue
      changes.push({p,o,previous,x,d:o[2]-previous[2],pct:(o[2]-previous[2])*100/previous[2]})
    }
  }
  const pr=get('priceRange')
  if(pr==='low')changes=changes.filter(c=>c.o[2]<=5000)
  if(pr==='mid')changes=changes.filter(c=>c.o[2]>5000&&c.o[2]<=20000)
  if(pr==='high')changes=changes.filter(c=>c.o[2]>20000)
  const counts=[1,-1,0].map(k=>changes.filter(c=>Math.sign(c.d)===k).length)
  let shown=changes
  if(get('direction'))shown=shown.filter(c=>Math.sign(c.d)===Number(get('direction')))
  const order=get('order')||''
  shown.sort((a,b)=>order==='time'?time(b.o)-time(a.o):order==='rate'?Math.abs(b.pct)-Math.abs(a.pct):order==='amount'?Math.abs(b.d)-Math.abs(a.d):recentFirst(a.p,b.p)||Math.abs(b.d)-Math.abs(a.d))
  f7HeadState[48]={mid:`▲${counts[0]} ▼${counts[1]}`}
  const setPairs=[['','収録弾：すべて'],...[...new Set(master.map(setOf).filter(Boolean))].sort().map(s=>[s,s])]
  const filters=f7SearchForm('商品名・カード番号で検索')+chips('t',{'':'全タイトル',...TITLES})+
    `<div class="f7SelRow f7SelRowWide">${f7Sel('set','収録弾：すべて',setPairs)}</div>`+
    chips('type',{'':'全種別',box:'BOX',carton:'カートン',pack:'バラパック',single:'シングル',psa:'PSA',ars:'ARS'})+
    chips('region',{'':'地域：全国',愛知:'愛知',大阪:'大阪',東京:'東京'})+
    chips('method',{'':'店頭＋郵送',bring:'店頭のみ',mail:'郵送のみ'})+
    chips('days',{'':'当日',7:'7日間',30:'30日間'})+
    chips('direction',{'':'すべて','1':'値上がり','-1':'値下がり','0':'変動なし'})+
    chips('priceRange',{'':'全価格帯',low:'〜¥5,000',mid:'¥5,000〜2万',high:'¥2万〜'})+
    chips('order',{'':'発売日順',amount:'変動金額順',rate:'変動率順',time:'更新順'})
  const stats=`<div class="f7StatGrid"><div class="f7Stat up"><b><i>▲</i>${counts[0]}件</b><small>値上がり</small></div><div class="f7Stat down"><b><i>▼</i>${counts[1]}件</b><small>値下がり</small></div><div class="f7Stat flat"><b>± ${counts[2]}件</b><small>変動なし</small></div></div>`
  const periodLabel=period===7?'7日間':period===30?'30日間':'当日'
  const orderLabel=order==='rate'?'変動率順':order==='time'?'更新順':order==='amount'?'変動金額順':'発売日順'
  const prevWord=period===7?'7日前':period===30?'30日前':'前日'
  const cards=shown.slice(0,limit).map(c=>{
    const {p,o,previous,x,d,pct}=c
    const graded=f7Graded(p)
    const badge=`${graded?f7GradeLabel(p):f7CondLabel(p)}・確定`
    const sub=graded?[p.c,p.s||setOf(p)].filter(Boolean).join('／'):`${TITLES[p.t]||''}／${f7TypeWord(p)}`
    let upShops=0,downShops=0
    for(const oo of x.valid){const m=movement(p,oo,period,true);if(m?.delta>0)upShops++;if(m?.delta<0)downShops++}
    const prevLabel=previous[5]&&/^\d{4}-\d{2}-\d{2}$/.test(previous[5])?`${Number(previous[5].slice(5,7))}/${Number(previous[5].slice(8,10))}（${prevWord}）`:prevWord
    return `<a class="f7Card f7RowCard f7RadarCard" href="${h(route(49,{id:p.id},true))}">`+
      `<span class="f7Thumb">${f7ImgHtml(p)}${graded?`<em class="f7GradeTag">${h(f7GradeLabel(p)||'鑑定')}</em>`:''}</span>`+
      `<span class="f7Info"><span class="f7BadgeRow"><span class="f7Badge">${h(badge)}</span></span><b class="f7Name">${sdNameHtml(p)}${p.r&&p.r!=='未確認'?sdRarHtml(p.r):''}</b><small class="f7Sub">${h(sub)}</small>`+
        `<small class="f7CmpLine">比較基準 ${money(previous[2])}（${h(prevLabel)}） → 現在 ${money(o[2])}・最高 ${shopLabel(o)}</small>`+
        `<small class="f7CmpLine">値上がり${upShops}店舗・値下がり${downShops}店舗</small></span>`+
      `<span class="f7Chev" aria-hidden="true">›</span>`+
      `<span class="f7MetaBox"><small class="f7Time">${f7TimeText(o,true)}</small></span>`+
      `<span class="f7PriceCol">${f7DeltaHtml(d)}<small class="f7PriceLbl">変動金額／変動率</small><b class="f7Pct ${d>0?'up':d<0?'down':'flat'}">${d>0?'+':''}${pct.toFixed(1)}%</b></span></a>`
  }).join('')
  const note='当日は前日、7日間は7日前、30日間は30日前の同一商品・同一状態・同一単位・同一地域・同一売却方法の確定価格と比較します。比較元と現在価格の取得日時は詳細で確認できます。比較基準がない場合は「比較不可」、新規取得は値上がりに含めません。買取停止・休業・更新なし・取得失敗・価格未確認は区別し、値下がりとして扱いません。72時間を超えた価格は消さずに「MM/DD 時点」表示で残し、新しい買取表が取得されるまで現在価格として扱います。'
  const first=shown[0]
  const cta=first?`<a class="sdCta" href="${h(route(49,{id:first.p.id},true))}">詳細を見る ›</a>`:''
  return filters+stats+f7Sec(1,'価格変動一覧','PRICE MOVEMENTS',`${periodLabel}・${orderLabel}・全${shown.length}件`)+
    `<div class="f7List">${cards||'<div class="f7Empty">該当する価格変動がありません</div>'}</div>`+more(shown.length)+f7Note(note)+f7Foot()+(cta?f7Dock(cta):'')
}

/* ---------- cm=56 GLOBAL SEARCH TOP ---------- */
function f7SearchTop(){
  f7HeadState[56]={mid:'愛知優先'}
  const setPairs=[['','収録弾：すべて'],...[...new Set(master.map(setOf).filter(Boolean))].sort().map(s=>[s,s])]
  const condPairs=[['','状態：すべて'],['shrink','シュリンク付き'],['noshrink','シュリンクなし'],['tape','テープ付き'],['open','開封済'],['状態A','状態A'],['美品','美品'],['プレイ用','プレイ用']]
  const gradePairs=[['','鑑定会社・グレード：すべて'],['PSA','PSA'],['ARS','ARS'],['PSA10','PSA10'],['PSA9','PSA9'],['PSA8以下','PSA8以下'],['ARS10+','ARS10+'],['ARS9以下','ARS9以下']]
  const regionPairs=[['','地域：すべて'],['愛知','愛知'],['大阪','大阪'],['東京','東京'],['未確認','郵送・全国']]
  const filters=f7SearchForm('商品名・カード番号・収録弾・レアリティで検索')+
    chips('t',{'':'全タイトル',...TITLES})+
    chips('type',{'':'全種別',box:'BOX',carton:'カートン',pack:'バラパック',single:'シングル',psa:'PSA',ars:'ARS'})+
    `<div class="f7SelGrid">${f7Sel('set','収録弾：すべて',setPairs)}${f7Sel('cond','状態：すべて',condPairs)}${f7Sel('grade','鑑定会社・グレード：すべて',gradePairs)}${f7Sel('region','地域：すべて',regionPairs)}</div>`
  const hist=recent()
  const recentHtml=hist.length?hist.map((x,i)=>`<div class="f7RecentRow"><button type="button" class="f7RecentQ" data-search="${i}"><span class="f7RIco">${sdIco.search}</span><span>${h(x)}</span></button><button type="button" class="f7RecentX" aria-label="検索履歴を削除" data-delete="${i}">×</button></div>`).join('')+`<div class="f7RecentFoot"><button type="button" class="f7LinkBtn" data-delete="all">検索履歴をすべて削除</button></div>`:`<div class="f7Empty">検索履歴はまだありません</div>`
  return filters+f7Sec(1,'最近の検索','RECENT SEARCHES','ユーザーごとに管理')+
    `<div class="f7Card f7RecentCard">${recentHtml}</div>`+
    f7Note('全タイトル・全6商品種別を横断検索できます。略称・表記揺れ・カード番号・収録弾に対応し、価格未取得の商品も検索できます。検索履歴はユーザーごとに端末内へ保存します。')+
    f7Dock(`<button type="button" class="sdCta" id="submit">検索する ›</button>`)
}

/* ---------- cm=57 GLOBAL SEARCH RESULTS ---------- */
function f7SearchResults(){
  const includeUnpriced=!!query
  let data=master.filter(p=>f7Match(p)).map(p=>({p,...offers(p)}))
  data.sort((a,b)=>Number(!!b.valid.length)-Number(!!a.valid.length)||Number(!!b.refs.length)-Number(!!a.refs.length)||Number(R3Prices.local(b.valid[0]||b.refs[0]))-Number(R3Prices.local(a.valid[0]||a.refs[0])))
  if(!get('region'))data.sort((a,b)=>Number(b.valid.some(o=>area(o)==='愛知'&&o[1]!==1))-Number(a.valid.some(o=>area(o)==='愛知'&&o[1]!==1)))
  data=f7ApplyState(data,includeUnpriced)
  data=f7SortList(data,57)
  f7HeadState[57]={mid:`${data.length}件`}
  const setPairs=[['','収録弾：すべて'],...[...new Set(master.map(setOf).filter(Boolean))].sort().map(s=>[s,s])]
  const condPairs=[['','状態：すべて'],['shrink','シュリンク付き'],['noshrink','シュリンクなし'],['tape','テープ付き'],['open','開封済'],['状態A','状態A'],['美品','美品'],['プレイ用','プレイ用']]
  const gradePairs=[['','鑑定会社・グレード：すべて'],['PSA','PSA'],['ARS','ARS'],['PSA10','PSA10'],['PSA9','PSA9'],['PSA8以下','PSA8以下'],['ARS10+','ARS10+'],['ARS9以下','ARS9以下']]
  const regionPairs=[['','地域：すべて'],['愛知','愛知'],['大阪','大阪'],['東京','東京'],['未確認','郵送・全国']]
  const filters=f7SearchForm('商品名・カード番号・収録弾・レアリティで検索')+
    chips('t',{'':'全タイトル',...TITLES})+
    chips('type',{'':'全種別',box:'BOX',carton:'カートン',pack:'バラパック',single:'シングル',psa:'PSA',ars:'ARS'})+
    `<div class="f7SelGrid">${f7Sel('set','収録弾：すべて',setPairs)}${f7Sel('cond','状態：すべて',condPairs)}${f7Sel('grade','鑑定会社・グレード：すべて',gradePairs)}${f7Sel('region','地域：すべて',regionPairs)}</div>`+
    chips('sort',{'':'発売日順',match:'検索一致度順',price:get('state')==='reference'?'参考価格順':'最高確定買取価格順',time:'価格更新日時順',up:'上昇順',down:'下落順',name:'商品名順',profit:'利益順'})+
    chips('state',{'':'価格取得済み優先',all:'未取得も含む',confirmed:'確定価格あり',reference:'参考価格あり',unknown:'未確認・受付終了',expired:'期限切れ',none:'価格未取得'})
  const cards=data.slice(0,limit).map(x=>f7MarketCard(x,57)).join('')
  const note=bestRule(title)+'、参考価格は分離します。結果なし・読み込み中・取得失敗はそれぞれ専用表示を出します。商品カードをタップすると該当詳細へ直接遷移し、戻る際はキーワード・絞り込み・並び替え・スクロール位置を保持します。検索履歴タップで再検索できます。'
  const empty=`<div class="f7Empty">${query?`「${h(query)}」に一致する商品がありません`:'検索キーワードを入力してください'}<br><a class="f7Inline" href="${h(route(56,{},true))}">共通検索TOPへ戻る ›</a></div>`
  return filters+f7Sec(1,'検索結果','RESULTS',`${data.length}件`)+
    `<div class="f7List">${cards||empty}</div>`+more(data.length)+f7Note(note)+f7Foot()
}
 function workflow(n){
   if(n===42||n===44)return f7Market(n)
   if(n===46)return f7StoreTop()
   if(n===47)return f7ShopDetail()
   if(n===48)return f7Radar()
   if(n===56)return f7SearchTop()
   if(n===57)return f7SearchResults()
   if(n===2&&product)return detail()
   if(n===5||n===6)return margins(n)
   if(n>=32&&n<=40)return lottery(n)
   if(n===48||n===49)return n===49&&!pick?alertPage():radar(n)
   if(n===9)return bulkStep1()
   if(n===10)return bulkStep2()
   if(n===11)return bulkStep3()
   if(n>=51&&n<=53)return stockReg(n)
   if(n===8&&!pick)return note('商品未照合・登録保留')
   if(n===8)return inventoryDetail(pick)
   if([15,16,17,18,19].includes(n))return sellPage(n)
   if([20,21,22,23,24,25].includes(n))return n===25&&get('plan')?selling(n):msPage(n)
   if([26,27,28,50].includes(n))return selling(n)
 }


// ===== SELL MANAGEMENT (cm=50) / SELL HISTORY (cm=26/27/28) : ideal design =====
const SH_MONTHS=['JANUARY','FEBRUARY','MARCH','APRIL','MAY','JUNE','JULY','AUGUST','SEPTEMBER','OCTOBER','NOVEMBER','DECEMBER']
const shToday=()=>todayISO()
const shPad=n=>String(n).padStart(2,'0')
const shPayState=s=>s.payment==='入金済み'?'paid':s.payment==='未入金'?'unpaid':s.payment==='査定待ち'?'assess':'unknown'
const shTxKeyOf=(p,s)=>s.transaction||[p.id,s.id].join('/')
const shDateISO=items=>String(items[0]?.s.date||items[0]?.s.when||'').slice(0,10)
const shDateSlash=d=>{const m=String(d||'').match(/^(\d{4})-(\d{2})-(\d{2})/);return m?m[1]+'/'+m[2]+'/'+m[3]:'日付未確認'}
const shUnitFor=items=>items.length&&items.every(x=>x.p&&sdUnitWord(x.p)==='枚')?'枚':'点'
const shCatOf=p=>{const k=kind(p);return (k==='box'||k==='carton')?'box':k==='pack'?'pack':k==='single'?'single':(k==='psa'||k==='ars')?'graded':k}
function shTxItemsOf(p,s){
  if(s&&s.transaction){const all=sales.filter(x=>x.s.transaction===s.transaction);if(all.length)return all}
  return [{p,s}]
}
function shTxCalc(items){
  const qty=sum(items,x=>Number(x.s.qty)||0)
  const amounts=items.map(x=>x.s.amount==null?null:Number(x.s.amount))
  const exps=items.map(x=>x.s.expense==null?0:Number(x.s.expense))
  const costs=items.map(x=>x.s.cost==null?null:Number(x.s.cost))
  const amountKnown=amounts.every(v=>v!=null&&Number.isFinite(v))
  const amount=amountKnown?sum(amounts,v=>v):null
  const expense=sum(exps,v=>Number.isFinite(v)?v:0)
  const costKnown=costs.every(v=>v!=null&&Number.isFinite(v))
  const cost=costKnown?sum(costs,v=>v):null
  const net=amount!=null?amount-expense:null
  const realized=net!=null&&costKnown?net-cost:null
  return {qty,amount,amountKnown,expense,cost,costKnown,net,realized,known:costKnown&&net!=null}
}
function shTxState(items){
  const st=items.map(x=>shPayState(x.s))
  if(st.every(v=>v==='paid'))return {key:'paid',label:'入金完了',short:'入金済み',cls:'paid'}
  if(st.every(v=>v==='assess'))return {key:'assess',label:'査定待ち',short:'査定待ち',cls:'assess'}
  if(st.some(v=>v==='unpaid')&&st.some(v=>v==='paid'))return {key:'partial',label:'一部入金待ち',short:'一部入金待ち',cls:'partial'}
  if(st.some(v=>v==='unpaid'))return {key:'unpaid',label:'入金待ち',short:'入金待ち',cls:'unpaid'}
  if(st.some(v=>v==='paid'))return {key:'partial',label:'一部入金待ち',short:'一部入金待ち',cls:'partial'}
  if(st.some(v=>v==='assess'))return {key:'assess',label:'査定待ち',short:'査定待ち',cls:'assess'}
  return {key:'unknown',label:'入金状況未確認',short:'未確認',cls:'unknown'}
}
const shTopLabel=st=>st.key==='paid'?'入金完了':st.key==='unpaid'?'売却成立・入金待ち':st.key==='partial'?'一部入金待ち':st.key==='assess'?'査定待ち':'入金状況未確認'
function shShopState(its){
  const st=its.map(x=>shPayState(x.s))
  if(st.every(v=>v==='paid'))return {key:'paid',label:'入金済み',cls:'paid'}
  if(st.every(v=>v==='assess'))return {key:'assess',label:'査定待ち',cls:'assess'}
  if(st.some(v=>v==='unpaid')&&st.some(v=>v==='paid'))return {key:'partial',label:'一部入金待ち',cls:'partial'}
  if(st.some(v=>v==='unpaid'))return {key:'unpaid',label:'入金待ち',cls:'unpaid'}
  if(st.some(v=>v==='assess'))return {key:'assess',label:'査定待ち',cls:'assess'}
  return {key:'unknown',label:'入金状況未確認',cls:'unknown'}
}
const shProductDistinct=items=>{const seen=new Set(),out=[];for(const x of items){if(!x.p||seen.has(x.p.id))continue;seen.add(x.p.id);out.push(x.p)}return out}
const shMixSummary=items=>{
  const ps=shProductDistinct(items)
  if(!ps.length)return ''
  const first=ps[0],rar=first.r?' '+first.r:''
  return ps.length>1?first.n+rar+' ほか全'+ps.length+'種類':first.n+rar
}
const shPayBadge=st=>'<span class="shPayBadge '+st.cls+'">'+h(st.label)+'</span>'
function shSavedPlanInfo(a){
  const arr=Array.isArray(a)?a:[]
  let amount=0,expense=0,cost=0,costKnown=true
  const byProd=new Map(),dests=[],units=[]
  for(const l of arr){
    const q=Number(l.qty)||0
    const p=l.manual?null:byId.get(l.id)
    const name=p?p.n:(l.name||'手動商品')
    const unit=p?sdUnitWord(p):'点'
    amount+=(Number(l.price)||0)*q
    expense+=Number(l.expense)||0
    if(l.cost==null||!Number.isFinite(Number(l.cost)))costKnown=false;else cost+=Number(l.cost)
    const key=p?p.id:'m:'+name
    if(!byProd.has(key))byProd.set(key,{p,name,unit,qty:0})
    byProd.get(key).qty+=q
    if(l.dest&&!dests.includes(l.dest))dests.push(l.dest)
    units.push(unit)
  }
  const prods=[...byProd.values()]
  const unit=units.length&&units.every(u=>u==='枚')?'枚':'点'
  const qty=sum(arr,l=>Number(l.qty)||0)
  const firstName=prods[0]?.name||'保存済みプラン'
  const title=prods.length>1?firstName+' ほか全'+prods.length+'種類':firstName
  const comp=prods.map(x=>x.name+x.qty+x.unit).join('＋')
  return {arr,amount,expense,cost:costKnown?cost:null,costKnown,qty,unit,prods,title,comp,dests,thumb:prods[0]?.p||null}
}
function shPlanPrice(p,pl){
  if(pl.price!=null&&Number.isFinite(Number(pl.price)))return Number(pl.price)
  const dest=String(pl.dest||'').trim()
  if(!dest)return null
  const mth=(pl.method==='mail'||pl.method==='郵送')?'mail':'bring'
  const ids=new Set();SHOPS.forEach((s,i)=>{if(s[0]===dest)ids.add(i)})
  if(!ids.size)return null
  try{const x=R3Prices.offers(p,{method:mth});const v=(x.valid||[]).filter(o=>ids.has(o[0])).sort((a,b)=>b[2]-a[2])[0];return v?v[2]:null}catch{return null}
}
function shActivePlans(){
  const out=[]
  for(const [pid,inv] of Object.entries(ledger.inv||{})){
    const p=byId.get(pid);if(!p||!Array.isArray(inv.plans))continue
    for(const pl of inv.plans.filter(x=>x.status==='active')){
      const rem=Math.max(0,(Number(pl.qty)||0)-(Number(pl.soldQty)||0));if(!rem)continue
      const price=shPlanPrice(p,pl)
      out.push({p,pl,rem,price,amount:price!=null?price*rem:null})
    }
  }
  return out
}
function shManageModel(){
  const plans=shActivePlans()
  const saved=ledger.savedPlans||[]
  const txs=transactions(sales).map(items=>{
    const first=items[0],shops=new Map()
    for(const it of items){const k=it.s.dest||'店舗未記入';if(!shops.has(k))shops.set(k,[]);shops.get(k).push(it)}
    return {items,first,shops,info:shTxCalc(items),state:shTxState(items),date:shDateISO(items)}
  })
  const inProgress=txs.filter(t=>t.state.key!=='paid')
  const assess=inProgress.filter(t=>t.state.key==='assess')
  const unpaid=inProgress.filter(t=>['unpaid','partial','unknown'].includes(t.state.key))
  const paid=txs.filter(t=>t.state.key==='paid')
  const planUnknownQty=sum(plans.filter(p=>p.amount==null),p=>p.rem)
  const planAmount=sum(plans.filter(p=>p.amount!=null),p=>p.amount)
  const assessAmount=sum(assess,t=>t.info.amount!=null?t.info.amount:0)
  const provisional=planAmount+assessAmount
  const unpaidLines=unpaid.flatMap(t=>t.items.filter(x=>shPayState(x.s)!=='paid'&&shPayState(x.s)!=='assess'))
  const unpaidNet=sum(unpaidLines,x=>{const n=totalNet(x.s);return n!=null&&Number.isFinite(n)?n:0})
  const unpaidHasMissing=unpaidLines.some(x=>totalNet(x.s)==null)
  const destSet=new Map()
  for(const x of unpaidLines){const k=(x.s.dest||'店舗未記入')+'|'+(x.s.method||'');if(!destSet.has(k))destSet.set(k,{dest:x.s.dest||'店舗未記入',method:x.s.method||''})}
  const uD=[...destSet.values()]
  const unpaidSub=uD.length?uD.slice(0,2).map(d=>d.dest+' '+(d.method==='郵送'?'振込予定':'入金待ち')).join('・')+(uD.length>2?' 他'+(uD.length-2):''):'入金待ちなし'
  const ym=todayISO().slice(0,7)
  const monthTx=txs.filter(t=>t.date.startsWith(ym)&&t.state.key!=='assess')
  const monthKnown=monthTx.filter(t=>t.info.realized!=null)
  const monthProfit=sum(monthKnown,t=>t.info.realized)
  const monthUnknown=monthTx.length-monthKnown.length
  return {plans,saved,txs,inProgress,assess,unpaid,paid,planUnknownQty,provisional,unpaidNet,unpaidHasMissing,unpaidSub,monthProfit,monthUnknown,count:plans.length+inProgress.length}
}
function shHead(kind){
  const m=shManageModel()
  const span=['day','month','year'].includes(get('span'))?get('span'):'month'
  const map={
    50:{h1:'売却管理',en:'SELL MANAGEMENT',sub:'売却の予定・進行・実績を管理する',top:'SELL',side:'管理',mid:'予定'+m.count+'件',bottom:'MANAGE',ghost:'SELL'},
    26:{h1:'売却履歴',en:'SELL HISTORY',sub:'実際に売却した取引の履歴を確認できます',top:'SELL',side:'履歴',mid:'実売却のみ',bottom:'ARCHIVE',ghost:'HISTORY'},
    27:{h1:'売却履歴 詳細',en:'SELL HISTORY DETAIL',sub:'選択した実売却取引の詳細情報です',top:'SELL',side:'履歴',mid:'確定利益',bottom:'ARCHIVE',ghost:'DETAIL'},
    28:{h1:'売却履歴 集計',en:'SELL HISTORY SUMMARY',enHtml:'SELL HISTORY<br>SUMMARY',sub:'売却実績を日別・月別・年間で集計できます',top:'SELL',side:'履歴',mid:span==='day'?'日別集計':span==='year'?'年間集計':'月別集計',bottom:'ARCHIVE',ghost:'SUMMARY'}
  }
  const c=map[kind]||map[50]
  return '<header class="sdHead shHead" data-ghost="'+h(c.ghost)+'">'+
    '<div class="sdBrandRow"><a class="sdBrand" href="'+h(route(1))+'"><i class="sdSq" aria-hidden="true"></i><span><b>CARD MARKET</b><small>TRADING CARD PRICE &amp; INVENTORY</small></span></a>'+
    '<span class="sdTools"><a href="'+h(route(56))+'" aria-label="検索">'+sdIco.search+'</a><a href="market-alert.html" aria-label="通知">'+sdIco.bell+'</a></span></div>'+
    '<div class="sdHeadMain"><div class="sdHeadLeft"><h1>'+h(c.h1)+'</h1><b class="sdHeadEn">'+(c.enHtml||h(c.en))+'</b><p class="sdHeadSub">'+h(c.sub)+'</p></div>'+
    '<div class="shSide"><small>'+h(c.top)+'</small><strong>'+h(c.side)+'</strong><em>'+h(c.mid)+'</em><span>'+h(c.bottom)+'</span></div></div>'+
    '</header>'
}
const shSecHead=(no,title,en,right)=>'<div class="shSecHead"><span class="shSecNo">'+sdPad2(no)+'</span><div class="shSecMid"><b>'+h(title)+'</b><small>'+h(en)+'</small></div>'+(right?'<span class="shSecRight">'+h(right)+'</span>':'')+'</div>'
const shTabs=active=>'<div class="shTabs" role="tablist"><a class="'+(active===26?'on':'')+'" role="tab" aria-selected="'+(active===26)+'" href="'+h(route(26))+'">一覧</a><a class="'+(active===28?'on':'')+'" role="tab" aria-selected="'+(active===28)+'" href="'+h(route(28))+'">集計</a></div>'

/* ---------- cm=50 : SELL MANAGEMENT TOP ---------- */
function sellManagePage(){
  const m=shManageModel()
  const sum='<div class="shSumGrid">'+
    '<div class="shSumCard"><small>売却予定・進行中取引</small><b>'+m.count+'件</b><em>保存済みプラン'+m.saved.length+'件は別集計</em></div>'+
    '<div class="shSumCard"><small>売却予定金額（暫定）</small><b>'+money(m.provisional)+'</b><em>集計対象：売却予定＋査定待ちのみ'+(m.planUnknownQty?'／確定価格未取得 '+m.planUnknownQty+'点を除く':'')+'</em></div>'+
    '<div class="shSumCard"><small>売却成立・入金待ち</small><b>'+money(m.unpaidNet)+(m.unpaidHasMissing?'<i class="shPlus">+未確認</i>':'')+'</b><em>'+h(m.unpaidSub)+'</em></div>'+
    '<div class="shSumCard"><small>今月の実現利益</small><b class="'+(m.monthProfit>0?'gain':m.monthProfit<0?'loss':'')+'">'+sdSigned(m.monthProfit)+'</b><em>実績のみ・確定利益'+(m.monthUnknown?'（原価未確定'+m.monthUnknown+'件を除く）':'')+'</em></div>'+
  '</div>'
  const menus=[['15','すぐ売却','商品を選択して売却を進める'],['18','売却先比較','店舗・郵送等の売却条件を比較する'],['20','複数店舗売却','複数商品を店舗ごとに振り分け、経費・利益・プランを比較する'],['26','売却履歴','実際の売却実績・利益・入金状況を確認する']]
  const menuHtml='<div class="shMenuList">'+menus.map(([n,t,d],i)=>'<a class="shMenu" href="'+h(n==='26'?route(26):go(Number(n)))+'"><span class="shMenuNo">'+sdPad2(i+1)+'</span><span class="shMenuMain"><b>'+h(t)+'</b><small>'+h(d)+'</small></span><span class="shMenuArrow" aria-hidden="true">›</span></a>').join('')+'</div>'
  const rows=[]
  m.saved.forEach((a,i)=>{
    const info=shSavedPlanInfo(a)
    const thumb=info.thumb?sdThumb(info.thumb,'shrow'):'<span class="sdThumb shrow"><span class="art">画像なし</span></span>'
    rows.push('<a class="shProgRow" href="'+h(route(25,{plan:i,flow:started()}))+'">'+thumb+'<span class="shProgMain"><b class="shProgName">'+h(info.title)+'</b><small class="shProgSub">合計'+info.qty+info.unit+'（'+h(info.comp)+'）・'+h(info.dests.join('／')||'店舗未定')+'</small><span class="shmTag">保存済み売却プラン（実取引ではありません）</span></span><b class="shProgAmt">'+money(info.amount)+'</b></a>')
  })
  m.plans.forEach(pl=>{
    const p=pl.p,method=pl.pl.method==='mail'?'郵送':pl.pl.method==='bring'?'店頭':''
    rows.push('<a class="shProgRow" href="'+h(route(8,{id:p.id}))+'">'+sdThumb(p,'shrow')+'<span class="shProgMain"><b class="shProgName">'+sdNameHtml(p)+sdRarHtml(p.r)+'</b><small class="shProgSub">'+pl.rem+sdUnitWord(p)+'・'+h(pl.pl.dest||'店舗未定')+(method==='郵送'?'（郵送）':method?'（'+method+'）':'')+'</small><span class="shmTag">売却予定</span></span><b class="shProgAmt'+(pl.amount==null?' off':'')+'">'+(pl.amount!=null?money(pl.amount):'未確定')+'</b></a>')
  })
  const txRow=(t,topLabel,amtCls)=>'<a class="shProgRow" href="'+h(route(27,{id:t.first.p.id,sale:t.first.s.id,flow:started()}))+'">'+sdThumb(t.first.p,'shrow')+'<span class="shProgMain"><b class="shProgName">'+(t.shops.size>1?'複数店舗売却':sdNameHtml(t.first.p)+sdRarHtml(t.first.p.r))+'</b><small class="shProgSub">'+t.info.qty+shUnitFor(t.items)+'・'+h(shopsPhrase(t))+'</small><span class="shmTag">'+h(topLabel)+'</span></span><b class="shProgAmt '+amtCls+'">'+(t.info.net!=null?money(t.info.net):'未確定')+'</b></a>'
  const shopsPhrase=t=>{
    if(t.shops.size>1)return [...t.shops.keys()].join('／')
    const s=t.first.s,method=s.method||''
    return (s.dest||'店舗未記入')+(method==='郵送'?'（郵送）':method?'（'+method+'）':'')
  }
  m.assess.forEach(t=>rows.push(txRow(t,'査定待ち','')))
  m.unpaid.forEach(t=>rows.push(txRow(t,shTopLabel(t.state),'')))
  m.paid.slice(0,3).forEach(t=>rows.push(txRow(t,'入金完了','gain')))
  const paidMore=m.paid.length>3?'<a class="shMoreLink" href="'+h(route(26))+'">入金完了の取引をすべて見る（全'+m.paid.length+'件） ›</a>':''
  const note='<div class="shNote">ⓘ 保存済みプランと実際の売却取引は区別し、同一取引を二重集計しません。売却予定額・売却成立額・入金予定額・入金済み額・実現利益は混同せず、売却成立時と入金完了時の処理を分離します。各行から該当するプラン・取引詳細へ遷移します。売却予定の登録だけでは在庫・会計を変更せず、実際の売却成立時のみ在庫へ反映します。売却成立と入金完了は区別します。</div>'
  const links='<div class="shLinksGrid"><a class="shLinkBtn" href="'+h(route(7))+'">在庫管理</a><a class="shLinkBtn" href="'+h(route(46))+'">店舗比較</a><a class="shLinkBtn" href="'+h(route(5))+'">差益レーダー</a><a class="shLinkBtn primary" href="market-alert.html">MARKET ALERT</a></div>'
  return shSecHead(1,'売却管理サマリー','SUMMARY','予定と実績を分離')+sum+
    '<p class="shSmallNote">売却成立と入金完了は別状態です。保存済みプランは在庫・会計・実績に含めません。</p>'+
    shSecHead(2,'売却機能','SELL MENU','既存承認済み画面へ')+menuHtml+
    shSecHead(3,'売却予定・進行状況','IN PROGRESS','プランと実取引を区分')+
    '<div class="shProgCard">'+(rows.length?rows.join(''):'<p class="shEmptyIn">売却予定・進行中の取引はありません。</p>')+'</div>'+paidMore+
    (m.txs.length?'<p class="shMoreLine"><a class="shMoreLink" href="'+h(route(26))+'">実売却の履歴・集計を見る ›</a></p>':'')+
    note+links+
    invBatchPanel()+
    '<div class="shDock"><a class="sdCta shCta" href="'+h(go(15))+'">すぐ売却へ ›</a></div>'
}

/* ---------- cm=26 : SELL HISTORY LIST ---------- */
function shPeriodRange(period){
  const now=new Date(),y=now.getFullYear(),m=now.getMonth()
  const fmt=d=>d.getFullYear()+'-'+shPad(d.getMonth()+1)+'-'+shPad(d.getDate())
  if(period==='month'){const ym=fmt(now).slice(0,7);return {test:d=>d.startsWith(ym)}}
  if(period==='last'){const d=new Date(y,m-1,1),ym=d.getFullYear()+'-'+shPad(d.getMonth()+1);return {test:d=>d.startsWith(ym)}}
  if(period==='3m'){const from=new Date(y,m-2,1),f=fmt(from),t=fmt(now);return {test:d=>d>=f&&d<=t}}
  if(period==='year'){const yr=String(y);return {test:d=>d.startsWith(yr)}}
  return {test:d=>true}
}
function shPeriodHeading(period){
  const now=new Date(),y=now.getFullYear(),m=now.getMonth()
  if(period==='month')return {title:y+'年'+(m+1)+'月（今月）',en:SH_MONTHS[m]+' '+y}
  if(period==='last'){const d=new Date(y,m-1,1);return {title:d.getFullYear()+'年'+(d.getMonth()+1)+'月（先月）',en:SH_MONTHS[d.getMonth()]+' '+d.getFullYear()}}
  if(period==='3m')return {title:'過去3ヶ月',en:'LAST 3 MONTHS'}
  if(period==='year')return {title:y+'年（今年）',en:'YEAR '+y}
  return {title:'全期間',en:'ALL PERIOD'}
}
function shFilterSales(){
  const period=['month','last','3m','year','all'].includes(get('period'))?get('period'):'month'
  const range=shPeriodRange(period)
  const cat=['box','pack','single','graded'].includes(get('cat'))?get('cat'):''
  const dest=get('dest')||''
  const q=String(get('q')||'').normalize('NFKC').toLowerCase().trim()
  const words=q.split(/\s+/).filter(Boolean)
  const rows=sales.filter(({p,s})=>{
    if(shPayState(s)==='assess')return false
    const d=String(s.date||s.when||'').slice(0,10)
    if(!range.test(d))return false
    if(title&&p.t!==title)return false
    if(dest&&String(s.dest||'')!==dest)return false
    if(cat&&shCatOf(p)!==cat)return false
    if(words.length){
      const hay=[p.n,p.c,p.r,p.s,TITLES[p.t],p.cond,s.dest,s.memo].filter(Boolean).join(' ').normalize('NFKC').toLowerCase()
      if(!words.every(w=>hay.includes(w)))return false
    }
    return true
  })
  rows.sort((a,b)=>String(b.s.date||'').localeCompare(String(a.s.date||''))||b.s.id-a.s.id)
  return {rows,period,cat,dest,q}
}
function shListSummary(txs){
  let qty=0,net=0,netMissing=false,realized=0,unknown=0
  for(const items of txs){
    const info=shTxCalc(items);qty+=info.qty
    if(info.net!=null)net+=info.net;else netMissing=true
    const fullInfo=shTxCalc(shTxItemsOf(items[0].p,items[0].s))
    if(fullInfo.costKnown){
      for(const x of items){const n=totalNet(x.s),c=x.s.cost;if(n!=null&&c!=null&&Number.isFinite(Number(c)))realized+=n-Number(c)}
    }else unknown++
  }
  return {count:txs.length,qty,net,netMissing,realized,unknown}
}
function shListRow(items){
  const first=items[0],shops=new Set(items.map(x=>x.s.dest||'店舗未記入'))
  const info=shTxCalc(items),st=shTxState(items)
  const multiShop=shops.size>1
  const qty=info.qty,unit=shUnitFor(items)
  const title=multiShop?'複数店舗売却':sdNameHtml(first.p)+(first.p&&shProductDistinct(items).length>1?' ほか全'+shProductDistinct(items).length+'種類':'')
  const sub=multiShop?shMixSummary(items):(h(sdCodeOf(first.p))+(first.p&&first.p.s?'／'+h(first.p.s):''))
  const shopsTxt=multiShop?[...shops].filter(Boolean).join('・'):((first.s.dest||'店舗未記入')+'・'+(first.s.method||''))
  const partial=first.s.transaction&&sales.filter(x=>x.s.transaction===first.s.transaction).length>items.length
  const profitTxt=info.realized!=null?sdSigned(info.realized):'未確定'
  const profitCls=info.realized!=null?(info.realized>0?'gain':info.realized<0?'loss':''):'off'
  const listPay=st.key==='paid'?{...st,label:'入金済み'}:st
  return '<a class="shListRow" href="'+h(route(27,{id:first.p.id,sale:first.s.id,flow:started()}))+'">'+
    sdThumb(first.p,'shrow')+
    '<span class="shListMain"><span class="shListTop"><small class="shDate">'+h(shDateSlash(shDateISO(items)))+'</small><span class="shKindBadge">'+(multiShop?'複数店舗':'単独売却')+'</span></span>'+
    '<span class="shListTitle"><b>'+title+'</b>'+(multiShop?'':sdRarHtml(first.p.r))+'</span>'+
    '<small class="shListSub">'+sub+(partial?'　絞り込み分のみ':'')+'</small>'+
    '<span class="shListFoot"><span class="shShopTag">'+h(shopsTxt)+'</span><span class="shQtyTxt">'+qty+unit+'</span></span></span>'+
    '<span class="shListRight"><b class="shProfit '+profitCls+'">'+profitTxt+'</b><small class="shProfitLbl">'+(info.realized!=null?'確定利益':'利益未確定')+' ›</small>'+shPayBadge(listPay)+'</span></a>'
}
function sellHistoryPage(){
  const {rows,period,cat,dest,q}=shFilterSales()
  const txs=transactions(rows)
  const sm=shListSummary(txs)
  const head=shPeriodHeading(period)
  const periods=[['month','今月'],['last','先月'],['3m','過去3ヶ月'],['year','今年'],['all','すべて']]
  const dests=[...new Set(sales.map(x=>x.s.dest).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'ja'))
  const cats=[['','すべて'],['box','BOX'],['pack','バラパック'],['single','シングル'],['graded','鑑定品']]
  const filters='<form class="shSearch" id="shSearchForm" role="search"><span class="shSearchIco" aria-hidden="true">'+sdIco.search+'</span><input type="search" name="q" placeholder="商品名・店舗名で検索" aria-label="商品名・店舗名で検索" value="'+h(get('q')||'')+'"><button type="submit" class="shSearchBtn">検索</button></form>'+
    '<div class="shFilters">'+
      '<label class="shSel"><span>期間：</span><select data-key="period" aria-label="期間">'+periods.map(([v,l])=>'<option value="'+v+'" '+(period===v?'selected':'')+'>'+l+'</option>').join('')+'</select></label>'+
      '<label class="shSel"><span>タイトル：</span><select data-key="t" aria-label="タイトル"><option value="">全タイトル</option>'+Object.entries(TITLES).map(([k,l])=>'<option value="'+h(k)+'" '+(title===k?'selected':'')+'>'+h(l)+'</option>').join('')+'</select></label>'+
      '<label class="shSel shSelFull"><span>店舗：</span><select data-key="dest" aria-label="店舗"><option value="">全店舗</option>'+dests.map(d=>'<option value="'+h(d)+'" '+(dest===d?'selected':'')+'>'+h(d)+'</option>').join('')+'</select></label>'+
    '</div>'+
    '<div class="shChips" role="group" aria-label="商品種別">'+cats.map(([v,l])=>'<button type="button" class="shChip'+(cat===v?' on':'')+'" data-key="cat" data-value="'+v+'">'+l+'</button>').join('')+'</div>'
  const periodHead='<div class="shPeriodHead"><span class="shPeriodNo">01</span><div class="shPeriodTtl"><b>'+h(head.title)+'</b><small>'+h(head.en)+'</small></div><span class="shPeriodCount">計 '+txs.length+'件</span></div>'
  const profitCls=sm.realized>0?'gain':sm.realized<0?'loss':''
  const totalBar='<div class="shTotalBar" data-bg="ARCHIVE"><div class="shTotalCell"><small>売却件数／数量</small><b>'+txs.length+'件・'+sm.qty+'点</b></div><div class="shTotalCell"><small>最終手取り</small><b>'+money(sm.net)+'</b></div><div class="shTotalCell"><small>確定利益</small><b class="'+profitCls+'">'+sdSigned(sm.realized)+'</b></div></div>'
  const list=txs.length?'<div class="shListCard">'+txs.map(shListRow).join('')+'</div>':'<div class="shEmpty">'+(sales.length?'この条件に該当する実売却の履歴がありません。<br>期間やフィルターを変えて確認してください。':'実売却の履歴がありません。<br>売却を登録するとここに表示されます。')+'</div>'
  const unknownNote=sm.unknown?'<p class="shSmallNote">原価未確定の取引 '+sm.unknown+'件は確定利益に含めていません。</p>':''
  const note='<div class="shNote">ⓘ <b>実売却履歴のみ</b>　売却予定・保存プラン・試算履歴は含みません。売却登録と入金完了は別状態で表示します。行をタップすると詳細へ進みます。</div>'
  return shTabs(26)+filters+periodHead+totalBar+list+unknownNote+note+'<div class="shDock"><a class="sdCta shCta" href="'+h(route(28))+'">集計を見る ›</a></div>'
}

/* ---------- cm=28 : SELL HISTORY SUMMARY ---------- */
function shRangeInfo(){
  const span=['day','month','year'].includes(get('span'))?get('span'):'month'
  const today=todayISO(),curMonth=today.slice(0,7),curYear=today.slice(0,4)
  let anchor
  if(span==='day'){const v=get('day');anchor=/^\d{4}-\d{2}-\d{2}$/.test(v)?v:today}
  else if(span==='month'){const v=get('ym');anchor=/^\d{4}-\d{2}$/.test(v)?v:curMonth}
  else {const v=get('yr');anchor=/^\d{4}$/.test(v)?v:curYear}
  return {span,anchor,curMonth,curYear,today}
}
function shShiftAnchor(span,anchor,dir){
  if(span==='month'){const [y,m]=anchor.split('-').map(Number),d=new Date(y,m-1+dir,1);return d.getFullYear()+'-'+shPad(d.getMonth()+1)}
  if(span==='year')return String(Number(anchor)+dir)
  const [y,m,d]=anchor.split('-').map(Number),dt=new Date(y,m-1,d+dir);return dt.getFullYear()+'-'+shPad(dt.getMonth()+1)+'-'+shPad(dt.getDate())
}
function shPeriodTest(span,anchor){
  if(span==='day')return d=>d===anchor
  if(span==='month')return d=>d.startsWith(anchor)
  return d=>d.startsWith(anchor)
}
function shAggRange(test){
  const txs=transactions(sales.filter(x=>shPayState(x.s)!=='assess')).filter(items=>test(shDateISO(items)))
  const r={txs,txCount:txs.length,qty:0,amount:0,expense:0,net:0,realized:0,unknown:0,unknownList:[]}
  for(const items of txs){
    const info=shTxCalc(items)
    r.qty+=info.qty
    if(info.amount!=null)r.amount+=info.amount
    r.expense+=info.expense
    if(info.net!=null)r.net+=info.net
    if(info.costKnown&&info.realized!=null)r.realized+=info.realized
    else {r.unknown++;r.unknownList.push(items)}
  }
  return r
}
function sellSummaryPage(){
  const {span,anchor,curMonth,curYear,today}=shRangeInfo()
  const test=shPeriodTest(span,anchor)
  const agg=shAggRange(test)
  const now=new Date()
  let periodLabel
  if(span==='month'){const [y,m]=anchor.split('-');periodLabel=y+'年'+Number(m)+'月'}
  else if(span==='year')periodLabel=anchor+'年'
  else {const [y,m,d]=anchor.split('-');periodLabel=y+'年'+Number(m)+'月'+Number(d)+'日'}
  let secTitle
  if(span==='month')secTitle=anchor===curMonth?'今月の集計':periodLabel+'の集計'
  else if(span==='year')secTitle=anchor===curYear?'今年の集計':periodLabel+'の集計'
  else secTitle=anchor===today?'本日の集計':periodLabel+'の集計'
  const enSub=span==='day'?'DAILY SUMMARY':span==='year'?'YEARLY SUMMARY':'MONTHLY SUMMARY'
  const mkLink=(s,a)=>{const p={span:s,day:null,ym:null,yr:null};if(s==='day')p.day=a;else if(s==='month')p.ym=a;else p.yr=a;return route(28,p)}
  const seg='<div class="shSpanSeg" role="tablist">'+[['day','日別'],['month','月別'],['year','年間']].map(([v,l])=>'<a role="tab" aria-selected="'+(span===v)+'" class="'+(span===v?'on':'')+'" href="'+h(mkLink(v,v==='day'?today:v==='month'?curMonth:curYear))+'">'+l+'</a>').join('')+'</div>'
  const prev=shShiftAnchor(span,anchor,-1),nextA=shShiftAnchor(span,anchor,1)
  const nav='<div class="shPeriodNav"><a href="'+h(mkLink(span,prev))+'" aria-label="前の期間">‹</a><div class="shPeriodMid"><b>'+h(periodLabel)+'</b><span aria-hidden="true">'+sdIco.cal+'</span></div><a href="'+h(mkLink(span,nextA))+'" aria-label="次の期間">›</a></div>'
  const ico=v=>v?'<span class="shIco" aria-hidden="true">'+v+'</span>':''
  const stat='<div class="shStatGrid">'+
    '<div class="shStat"><small>'+ico(sdIco.layers)+' 売却件数</small><b>'+agg.txCount+'件</b></div>'+
    '<div class="shStat"><small>'+ico(sdIco.layers)+' 売却数量</small><b>'+agg.qty+'点</b></div>'+
    '<div class="shStat"><small>'+ico(sdIco.coin)+' 売却金額</small><b>'+money(agg.amount)+'</b></div>'+
    '<div class="shStat"><small>'+ico(sdIco.receipt)+' 経費合計</small><b>'+money(agg.expense)+'</b></div>'+
    '<div class="shStat"><small>'+ico(sdIco.coin)+' 最終手取り</small><b class="shPurple">'+money(agg.net)+'</b></div>'+
    '<div class="shStat"><small>'+ico(sdIco.save)+' 確定利益</small><b class="'+(agg.realized>0?'gain':agg.realized<0?'loss':'')+'">'+sdSigned(agg.realized)+'</b>'+(agg.unknown?'<em>原価未確定'+agg.unknown+'件を除く</em>':'')+'</div>'+
  '</div>'
  // profit trend buckets
  const buckets=[]
  if(span==='month'){
    const [y,m]=anchor.split('-').map(Number)
    for(let i=4;i>=0;i--){const d=new Date(y,m-1-i,1),k=d.getFullYear()+'-'+shPad(d.getMonth()+1);buckets.push({key:k,label:(d.getMonth()+1)+'月',link:mkLink('month',k),test:dd=>dd.startsWith(k)})}
  }else if(span==='year'){
    for(let i=4;i>=0;i--){const y=Number(anchor)-i,k=String(y);buckets.push({key:k,label:y+'年',link:mkLink('year',k),test:dd=>dd.startsWith(k)})}
  }else{
    const [y,m,d0]=anchor.split('-').map(Number)
    for(let i=6;i>=0;i--){const d=new Date(y,m-1,d0-i),k=d.getFullYear()+'-'+shPad(d.getMonth()+1)+'-'+shPad(d.getDate());buckets.push({key:k,label:(d.getMonth()+1)+'/'+d.getDate(),link:mkLink('day',k),test:dd=>dd===k})}
  }
  const bvals=buckets.map(b=>shAggRange(b.test).realized)
  const maxAbs=Math.max(1,...bvals.map(v=>Math.abs(v)))
  const bars=buckets.map((b,i)=>{
    const v=bvals[i],hgt=Math.max(7,Math.round(118*Math.abs(v)/maxAbs))
    const cls=v>0?'gain':v<0?'loss':''
    return '<a class="shBarCol'+(b.key===anchor?' on':'')+'" href="'+h(b.link)+'" title="'+h(b.label)+' 確定利益 '+sdSigned(v)+'"><span class="shBarVal '+cls+'">'+sdSigned(v)+'</span><span class="shBar'+(v<0?' loss':'')+'" style="height:'+hgt+'px"></span><small class="shBarLbl">'+h(b.label)+'</small></a>'
  }).join('')
  const chart='<div class="shChartCard"><div class="shChart">'+bars+'</div></div><p class="shSmallNote">確定利益の推移（原価未確定の取引は含めません）。バーをタップするとその期間へ移動します。</p>'
  // title breakdown
  const titleRows=Object.keys(TITLES).map((k,i)=>{
    const lines=agg.txs.flatMap(items=>{const info=shTxCalc(items);return items.filter(x=>x.p.t===k).map(x=>({x,info}))})
    const cnt=new Set(lines.map(l=>shTxKeyOf(l.x.p,l.x.s))).size
    const prof=sum(lines.filter(l=>l.info.costKnown),l=>{const n=totalNet(l.x.s);return n!=null&&l.x.s.cost!=null?n-Number(l.x.s.cost):0})
    const unk=new Set(lines.filter(l=>!l.info.costKnown).map(l=>shTxKeyOf(l.x.p,l.x.s))).size
    const cls=prof>0?'gain':prof<0?'loss':''
    return '<div class="shTitleRow"><span class="shTNo">'+sdPad2(i+1)+'</span><b class="shTName">'+h(TITLES[k])+(unk?'<small>原価未確定'+unk+'件除く</small>':'')+'</b><span class="shTCount">'+cnt+'件</span><b class="shTProfit '+cls+'">'+(lines.length?sdSigned(prof):'¥0')+'</b></div>'
  }).join('')
  const totalRow='<div class="shTitleRow total"><span class="shTNo"></span><b class="shTName">合計</b><span class="shTCount">'+agg.txCount+'件</span><b class="shTProfit">'+sdSigned(agg.realized)+'</b></div>'
  const titleNote=agg.unknown?'<p class="shSmallNote">原価未確定の取引 '+agg.unknown+'件は確定利益に含めていません。</p>':''
  const periodShort=span==='month'?Number(anchor.split('-')[0])+'年'+Number(anchor.split('-')[1])+'月':span==='year'?anchor+'年':Number(anchor.split('-')[1])+'月'+Number(anchor.split('-')[2])+'日'
  return shTabs(28)+seg+nav+
    shSecHead(1,secTitle,enSub,'実売却のみ')+stat+
    shSecHead(2,'利益推移','PROFIT TREND',span==='day'?'日別確定利益':span==='year'?'年間確定利益':'月別確定利益')+chart+
    shSecHead(3,'タイトル別集計','BY TITLE',periodShort)+
    '<div class="shTitleTable">'+titleRows+totalRow+'</div>'+titleNote+
    '<p class="shSmallNote">複数タイトルを含む取引は、タイトル別に按分して集計しています。数量は点で統一しています。</p>'+
    '<div class="shDock"><a class="sdGhostBtn shBackBtn" href="'+h(route(26))+'">‹ 一覧に戻る</a></div>'
}

/* ---------- cm=27 : SELL HISTORY DETAIL ---------- */
function shFindSale(){
  const sid=String(get('sale')||'')
  if(!sid)return null
  if(pick){const s=(invPeek(pick)?.sales||[]).find(x=>String(x.id)===sid);if(s)return {p:pick,s}}
  for(const p of P){const s=(invPeek(p)?.sales||[]).find(x=>String(x.id)===sid);if(s)return {p,s}}
  return null
}
function shShopPayout(its){
  let explicit=null
  for(const x of its){const v=x.s.payout??x.s.transferAmount;if(v!=null&&Number.isFinite(Number(v))){explicit=(explicit||0)+Number(v)}}
  const sub=its.map(x=>x.s)
  const amountKnown=sub.every(r=>r.amount!=null&&Number.isFinite(Number(r.amount)))
  const exp=sum(sub,r=>r.expense==null?0:Number(r.expense))
  const net=amountKnown?sum(sub,r=>Number(r.amount))-exp:null
  return {explicit,amount:amountKnown?sum(sub,r=>Number(r.amount)):null,expense:exp,net,payout:explicit!=null?explicit:net,usesExplicit:explicit!=null}
}
function shShopCard(name,its,letterOf){
  const st=shShopState(its)
  const methods=[...new Set(its.map(x=>x.s.method).filter(Boolean))]
  const mail=methods.length===1&&methods[0]==='郵送'
  const calc=shTxCalc(its)
  const lotIds=[...new Set(its.flatMap(x=>(x.s.breakdown||[]).map(b=>b.lotId)).filter(v=>v!=null))]
  const lotTxt=lotIds.length?lotIds.map(letterOf).join('・'):''
  const itemRows=its.map(x=>{
    const s=x.s,p=x.p,q=Number(s.qty)||0
    const unitPrice=s.amount!=null&&q>0?Math.round(Number(s.amount)/q):null
    return '<div class="shShopItem">'+sdThumb(p,'shitem')+'<div class="shShopItemMain"><b>'+sdNameHtml(p)+' <em class="shRarTxt">'+h(p.r||'')+'</em></b><small>'+h(sdCodeOf(p))+(p.s?'／'+h(p.s):'')+'</small></div><div class="shShopItemCalc"><b>'+q+' × '+(unitPrice!=null?money(unitPrice):'—')+'</b><small>'+(s.amount!=null?money(Number(s.amount)):'—')+'</small></div></div>'
  }).join('')
  const profitLabel=calc.realized!=null?(calc.realized>=0?'確定利益':'確定損失'):'確定利益'
  const profitHtml=calc.realized!=null?'<b class="'+(calc.realized>0?'gain':calc.realized<0?'loss':'')+'">'+sdSigned(calc.realized)+'</b>':'<b class="off">未確定</b>'
  return '<div class="shShopCard'+(mail?' mail':'')+'">'+
    '<div class="shShopHead"><span class="shShopIco" aria-hidden="true">'+(mail?'✉':'▦')+'</span><b>'+h(name)+(methods.length?'・'+h(methods.join('・')):'')+'</b>'+shPayBadge(st)+'</div>'+
    itemRows+
    '<div class="shCalcRow"><span>売却金額</span><b>'+(calc.amount!=null?money(calc.amount):'未確認')+'</b></div>'+
    '<div class="shCalcRow"><span>原価'+(lotTxt?'（ロット'+h(lotTxt)+'）':'')+'</span><b>'+(calc.costKnown?money(calc.cost):'未確認')+'</b></div>'+
    '<div class="shCalcRow"><span>経費</span><b>'+money(calc.expense)+'</b></div>'+
    '<div class="shCalcRow"><span>手取り</span><b>'+(calc.net!=null?money(calc.net):'未確認')+'</b></div>'+
    '<div class="shCalcRow profit"><span>'+profitLabel+'</span>'+profitHtml+'</div>'+
  '</div>'
}
function shTxView(items,found){
  const first=items[0],s=found.s
  const shops=new Map()
  for(const it of items){const k=it.s.dest||'店舗未記入';if(!shops.has(k))shops.set(k,[]);shops.get(k).push(it)}
  const multi=shops.size>1
  const info=shTxCalc(items)
  const st=shTxState(items)
  const qty=info.qty,unit=shUnitFor(items)
  const lotIds=[...new Set(items.flatMap(x=>(x.s.breakdown||[]).map(b=>b.lotId)).filter(v=>v!=null))].sort((a,b)=>Number(a)-Number(b))
  const letterOf=id=>{const i=lotIds.findIndex(x=>String(x)===String(id));return i<0?'—':String.fromCharCode(65+i)}
  const mix=(()=>{const ps=shProductDistinct(items);const f=ps[0];const rar=f&&f.r?' '+f.r:'';return (ps.length>1?f.n+rar+' ほか全'+ps.length+'種類':(f?f.n+rar:''))+' ・ 合計'+qty+unit})()
  const shopLines=[...shops].map(([name,its])=>{const sst=shShopState(its);return '<small>'+h(name)+' '+h(sst.label)+'</small>'}).join('')
  const txCard='<div class="shTxCard">'+sdThumb(first.p,'shtx')+
    '<div class="shTxMain"><div class="shTxTitle"><b>'+(multi?'複数店舗売却':sdNameHtml(first.p))+'</b>'+(multi?'<span class="shTxCount">'+shops.size+'店舗</span>':sdRarHtml(first.p.r))+'</div>'+
    '<div class="shTxMeta">'+h(shDateSlash(shDateISO(items)))+' 売却登録</div>'+
    '<div class="shTxMeta">'+h(mix)+'</div>'+
    '<div class="shTxTags"><span class="shTag">在庫減算済み</span><span class="shTag">会計連携済み</span></div></div>'+
    '<div class="shTxSide">'+shPayBadge(st)+shopLines+'</div></div>'
  const shopCards=[...shops].map(([name,its])=>shShopCard(name,its,letterOf)).join('')
  const lotRows=items.flatMap(x=>{
    const s=x.s,p=x.p,q=Number(s.qty)||0
    const bd=Array.isArray(s.breakdown)&&s.breakdown.length?s.breakdown:null
    if(!bd)return ['<div class="shLotLine"><span>'+sdNameHtml(p)+' '+q+sdUnitWord(p)+' → '+h(s.dest||'')+'</span><b>'+(s.cost!=null?money(Number(s.cost)):'未確定')+'</b></div>']
    return bd.map(b=>{
      const qq=Number(b.qty)||0,c=Number(b.cost)
      const unitCost=qq>0&&Number.isFinite(c)?Math.round(c/qq):null
      const lotLabel=b.lotId!=null?'ロット'+letterOf(b.lotId):'手動原価'
      return '<div class="shLotLine"><span>'+sdNameHtml(p)+' '+lotLabel+' '+qq+sdUnitWord(p)+' × '+(unitCost!=null?money(unitCost):'—')+' → '+h(s.dest||'')+'</span><b>'+(Number.isFinite(c)?money(c):'未確定')+'</b></div>'
    })
  }).join('')
  const rate=info.realized!=null&&info.cost>0?((info.realized*100/info.cost).toFixed(1)):null
  const dark='<div class="shDark" data-bg="PROFIT">'+
    '<div class="shDarkRow"><span>実際の売却金額合計</span><b>'+(info.amount!=null?money(info.amount):'未確認')+'</b></div>'+
    '<div class="shDarkRow"><span>売却経費合計（共通経費¥0・二重計上なし）</span><b>'+money(info.expense)+'</b></div>'+
    '<div class="shDarkRow net"><span>最終手取り</span><b>'+(info.net!=null?money(info.net):'未確認')+'</b></div>'+
    '<div class="shDarkProfit"><div><b>確定利益</b>'+(rate!=null?'<small>利益率 '+rate+'%（原価基準）</small>':'<small>原価未確定のため確定利益に含めません</small>')+'</div><strong class="'+(info.realized!=null?(info.realized>0?'gain':info.realized<0?'loss':''):'')+'">'+(info.realized!=null?sdSigned(info.realized):'未確定')+'</strong></div>'+
  '</div>'
  // payment section
  const payLines=[...shops].map(([name,its])=>{
    const sst=shShopState(its),calc=shShopPayout(its)
    const method=[...new Set(its.map(x=>x.s.method).filter(Boolean))][0]||''
    if(sst.key==='paid'){
      const paidAt=its.map(x=>x.s.paidAt).filter(Boolean)[0]
      return '<div class="shPayLine"><div><b>入金済み金額（'+h(name)+'・'+(method==='郵送'?'振込':'店頭受取')+'）</b>'+(paidAt?'<small>入金日 '+h(paidAt)+'</small>':'')+'</div><b class="gain">'+(calc.net!=null?money(calc.net):money(calc.payout??0))+'</b></div>'
    }
    if(sst.key==='assess'){
      return '<div class="shPayLine"><div><b>査定待ち（'+h(name)+'）</b><small>売却額の確定後に更新してください</small></div><b>'+(calc.payout!=null?money(calc.payout):'—')+'</b></div>'
    }
    const lbl=calc.usesExplicit?'未入金・振込予定額':'未入金・入金予定額'
    return '<div class="shPayLine"><div><b>'+lbl+'（'+h(name)+'）</b><small>売却'+(calc.amount!=null?money(calc.amount):'—')+' − 経費'+money(calc.expense)+'</small></div><b>'+(calc.payout!=null?money(calc.payout):'—')+'</b></div>'
  }).join('')
  const unpaidBtns=[...shops].filter(([name,its])=>its.some(x=>x.s.payment==='未入金')).map(([name])=>'<button type="button" class="shPayBtn" data-paid="'+h(name)+'" data-keep="27">'+h(name)+' を入金済みにする</button>').join('')
  const payCard='<div class="shPayCard" id="shPay"><div class="shPayHead"><b>◉ 入金状況</b>'+shPayBadge(st)+'</div>'+payLines+unpaidBtns+
    '<p class="shSmallNote">送料・梱包費などの経費は最終手取りに反映済みです。振込予定額が個別に記録されていない取引では、経費控除後の入金予定額（最終手取り）を表示しています。入金済みへの更新は1回のみ反映され、二重入金・二重計上は行いません。</p></div>'
  const memo=items.map(x=>x.s.memo).find(v=>v&&String(v).trim())||''
  const memoCard='<div class="shMemoCard"><b>メモ</b><p>'+(memo?h(memo):'メモはありません')+'</p></div>'
  const proof=first.s.proof?proofView(first.s.proof):''
  const editActions='<div class="shEditActions"><a class="shEditBtn" href="'+h(route(27,{id:found.p.id,sale:found.s.id,edit:1,flow:started()}))+'">✎ 編集</a><button type="button" class="shDelBtn" data-shdel="1">🗑 削除</button></div>'+
    '<p class="shSmallNote">編集・削除・訂正時は在庫数量と会計（資金）との整合を保って反映します。原価不明の取引は利益未確定として表示します。</p>'
  return shSecHead(1,'売却取引','TRANSACTION',multi?'複数店舗売却':'単独売却')+txCard+
    shSecHead(2,'店舗別内訳','STORE BREAKDOWN','')+shopCards+
    shSecHead(3,'原価・利益','COST / PROFIT','ロット別')+
    '<div class="shLotCard">'+lotRows+'<div class="shLotLine total"><span>原価合計（平均単価には置き換えません）</span><b>'+(info.costKnown?money(info.cost):'未確定')+'</b></div></div>'+
    dark+payCard+memoCard+(proof?'<div class="shProof">'+proof+'</div>':'')+editActions+
    '<div class="shDock"><a class="sdGhostBtn" href="'+h(route(26))+'">‹ 一覧に戻る</a><button type="button" class="sdCta shCta" data-shscroll="shPay">入金状況を更新 ›</button></div>'
}
function shEditView(items,found){
  const first=items[0],date=first.s.date||first.s.when||todayISO(),memo=items.map(x=>x.s.memo).find(v=>v&&String(v).trim())||''
  const payOpts=cur=>{const base=['未入金','入金済み','査定待ち'];if(cur&&!base.includes(cur))base.push(cur);return base.map(v=>'<option value="'+h(v)+'" '+(cur===v||(!cur&&v==='未入金')?'selected':'')+'>'+h(v)+'</option>').join('')}
  const blocks=items.map((it,i)=>{
    const s=it.s
    return '<div class="shEditBlock"><div class="shEditItem"><b>'+sdNameHtml(it.p)+sdRarHtml(it.p.r)+'</b><small>'+h(sdCodeOf(it.p))+' ／ 数量 '+s.qty+sdUnitWord(it.p)+'（数量は変更できません）</small></div>'+
      '<div class="shEditFields">'+
      '<label class="shEFull"><span>売却先</span><input name="dest'+i+'" type="text" required value="'+h(s.dest||'')+'"></label>'+
      '<label><span>売却方法</span><select name="method'+i+'">'+['店頭','郵送','フリマ'].map(m=>'<option '+(s.method===m?'selected':'')+'>'+m+'</option>').join('')+'</select></label>'+
      '<label><span>入金状況</span><select name="payment'+i+'">'+payOpts(s.payment)+'</select></label>'+
      '<label><span>売却金額（円）</span><input name="amount'+i+'" type="number" min="0" step="1" inputmode="numeric" required value="'+h(s.amount??'')+'"></label>'+
      '<label><span>経費（円）</span><input name="expense'+i+'" type="number" min="0" step="1" inputmode="numeric" required value="'+h(s.expense??0)+'"></label>'+
      '</div></div>'
  }).join('')
  return '<form id="shEditForm" class="shEditForm">'+shSecHead(1,'売却内容の編集','EDIT SALE','在庫整合性を維持')+
    '<div class="shEditCard"><label class="shEFull"><span>売却日</span><input name="date" type="date" required value="'+h(date)+'"></label>'+blocks+
    '<label class="shEFull"><span>メモ</span><input name="memo" type="text" value="'+h(memo)+'" placeholder="例）状態：美品／店舗A店頭で売却"></label>'+
    '<p class="shSmallNote">数量の変更はロット別原価と在庫の整合を保つため、この画面では行えません。数量を変える場合は売却を削除してから再登録してください。保存すると在庫・会計は二重計上せず、この取引だけを更新します。</p></div>'+
    '<div class="shEditActions"><a class="shEditBtn" href="'+h(route(27,{id:found.p.id,sale:found.s.id,flow:started()}))+'">‹ 詳細に戻る</a><button type="submit" class="sdCta shCta">変更を保存 ›</button></div></form>'
}
function saleDetailPage(){
  const found=shFindSale()
  if(!found)return '<div class="shEmpty">取引が見つかりません。<br><a href="'+h(route(26))+'">売却履歴へ戻る ›</a></div>'
  const items=shTxItemsOf(found.p,found.s)
  if(get('edit')==='1')return shEditView(items,found)
  return shTxView(items,found)
}
async function shSubmitEdit(form){
  try{
    const fd=Object.fromEntries(new FormData(form))
    const found=shFindSale();check(found,'取引が見つかりません')
    const items=shTxItemsOf(found.p,found.s)
    check(/^\d{4}-\d{2}-\d{2}$/.test(String(fd.date||'')),'売却日を確認してください')
    const updates=items.map((x,i)=>{
      const amount=Number(fd['amount'+i]);check(String(fd['amount'+i]??'').trim()!==''&&Number.isSafeInteger(amount)&&amount>=0,'売却金額を確認してください')
      const expense=Number(fd['expense'+i]);check(String(fd['expense'+i]??'').trim()!==''&&Number.isSafeInteger(expense)&&expense>=0,'経費を確認してください')
      const dest=String(fd['dest'+i]||'').trim();check(dest,'売却先を入力してください')
      const method=String(fd['method'+i]||'').trim();check(['店頭','郵送','フリマ'].includes(method),'売却方法を確認してください')
      const payment=String(fd['payment'+i]||'').trim();check(payment,'入金状況を確認してください')
      return {id:x.s.id,pid:x.p.id,amount,expense,dest,method,payment,date:fd.date,memo:String(fd.memo||'')}
    })
    const pid=found.p.id,sid=found.s.id
    await save(db=>{
      let n=0
      for(const u of updates){
        const inv=db.inv[u.pid];if(!inv||!Array.isArray(inv.sales))continue
        const s=inv.sales.find(x=>x.id===u.id);if(!s)continue
        const prior=JSON.parse(JSON.stringify(s))
        Object.assign(s,{date:u.date,when:u.date,amount:u.amount,expense:u.expense,dest:u.dest,method:u.method,payment:u.payment,memo:u.memo})
        if(u.payment!=='入金済み')delete s.paidAt
        inv.history=inv.history||[];inv.history.unshift({t:todayISO(),text:'売却 #'+s.id+' 訂正',prior})
        n++
      }
      check(n>0,'対象の売却が見つかりません')
    },27,{params:{id:pid,sale:sid,flow:started()}})
  }catch(err){alert(err.message)}
}
async function shDeleteSale(){
  const found=shFindSale()
  if(!found)return
  if(!confirm('この売却を取り消しますか？\n在庫数量とロット別原価を元に戻し、売却履歴から削除します。'))return
  try{
    const items=shTxItemsOf(found.p,found.s)
    const ids=new Set(items.map(x=>x.p.id+'|'+x.s.id))
    await save(db=>{
      let n=0
      for(const [id,inv] of Object.entries(db.inv)){
        if(!inv||!Array.isArray(inv.sales))continue
        const keep=[]
        for(const s of inv.sales){
          if(!ids.has(id+'|'+s.id)){keep.push(s);continue}
          for(const b of (s.breakdown||[])){
            const lot=(inv.lots||[]).find(l=>l.id===b.lotId)
            if(lot){lot.sold=Math.max(0,(Number(lot.sold)||0)-(Number(b.qty)||0));lot.soldCost=Math.max(0,(Number(lot.soldCost)||0)-(Number(b.cost)||0))}
          }
          inv.history=inv.history||[];inv.history.unshift({t:todayISO(),text:'売却取消 #'+s.id+'（'+(s.dest||'')+' '+(s.qty||0)+'点）在庫へ戻し'})
          n++
        }
        inv.sales=keep
      }
      check(n>0,'対象の売却が見つかりません')
    },26)
  }catch(err){alert(err.message)}
}

 function allocation(db,line){
   const inv=db.inv[line.id],qty=num(line.qty,1)
   const parts=inv&&fifoAlloc(inv,qty)
   check(parts,'売却可能数量を超えています')
   const breakdown=parts.map(a=>{
     const lot=inv.lots.find(l=>l.id===a.lotId)
     const cost=lotCost(lot)
     const share=lot.sold+a.qty===lot.qty?cost-lot.soldCost:Math.round(cost*(lot.sold+a.qty)/lot.qty)-lot.soldCost
     num(share)
     lot.sold+=a.qty;lot.soldCost+=share
     return {lotId:a.lotId,qty:a.qty,cost:share}
   })
   return {breakdown,cost:sum(breakdown,b=>b.cost)}
 }
 const breakdown=parts=>parts.map(b=>'#'+b.lotId+' × '+b.qty+'点 '+money(b.cost)).join(' ／ ')
 const totalNet=s=>s.amount==null?null:s.amount-(s.expense||0)
 const realized=s=>totalNet(s)==null||s.cost==null?null:totalNet(s)-s.cost
 function totals(rows){
   const known=rows.filter(s=>realized(s)!=null)
   return `<div class="black">取引 ${new Set(rows.map(s=>s.transaction||s)).size}件 ／ 明細 ${rows.length}件　${sum(rows,s=>s.qty)}点${report('売却額（入力済み）',rows.some(s=>Number.isFinite(s.amount))?money(sum(rows,s=>s.amount??0)):'—')}${report('確定利益',known.length?profit(sum(known,realized)):'—')}<small>未算出 ${rows.length-known.length}件</small></div>`
 }
 const planTotals=a=>{
   const amount=sum(a,l=>l.qty*l.price),expense=sum(a,l=>+l.expense),cost=sum(a,l=>l.cost)
   return report('買取額合計',money(amount))+report('経費合計',money(expense))+report('手取り',money(amount-expense))+report('購入原価',money(cost))+report('利益',profit(amount-expense-cost))+report('利益率（原価基準）',cost?((amount-expense-cost)*100/cost).toFixed(1)+'%':'—')
 }
 const areas={'愛知':'愛知','大阪':'大阪','東京':'東京','全国':'全国','未確認':'未確認'}
 const methods={bring:'店頭',mail:'郵送',flea:'フリマ'}

 const storeKeys=()=>Array.from({length:Math.max(2,Number(draft.shopCount)||2)},(_,i)=>i<26?String.fromCharCode(65+i):'S'+i+'_')
 function transactions(rows){
   const groups=new Map()
   for(const row of rows){
     const id=row.s.transaction||[row.p.id,row.s.id].join('/')
     if(!groups.has(id))groups.set(id,[])
     groups.get(id).push(row)
   }
   return [...groups.values()].sort((a,b)=>String(b[0].s.date||'').localeCompare(a[0].s.date||'')||b[0].s.id-a[0].s.id)
 }
 function historyList(rows){
   return card(transactions(rows).map(items=>{
     const {p,s}=items[0],shops=new Set(items.map(x=>x.s.dest))
     const partial=s.transaction&&sales.filter(x=>x.s.transaction===s.transaction).length>items.length
     const value=items.every(x=>realized(x.s)!=null)?profit(sum(items,x=>realized(x.s))):'未算出'
     const states=new Set(items.map(x=>x.s.payment||'未確認'))
     const label=shops.size>1?'複数店舗売却　'+shops.size+'店舗':h(p.n)
     return menu(route(27,{id:p.id,sale:s.id,flow:started()}),`<div class="grow"><b>${label}</b>${partial?'<small>絞り込み分のみ ／ 詳細は取引全体</small>':''}<small>${h(s.when)} ／ ${h(s.dest)}　${sum(items,x=>x.s.qty)}点　${states.size===1?h(s.payment||'未確認'):'一部入金待ち'}</small></div>${value} ›`)
   }).join(''))
 }
 function saleDetail(p,s){
   const rows=s.transaction?sales.filter(x=>x.s.transaction===s.transaction):[{p,s}]
   const shops=new Map()
   for(const row of rows){
     if(!shops.has(row.s.dest))shops.set(row.s.dest,[])
     shops.get(row.s.dest).push(row)
   }
   const shopCards=[...shops].map(([name,items])=>{
     const sub=items.map(x=>x.s)
     const moneySum=k=>sub.every(r=>Number.isFinite(r[k]))?money(sum(sub,r=>r[k])):'未確認'
     return card('<h3>'+h(name)+'</h3>'+items.map(x=>report(h(x.p.n)+' × '+x.s.qty,h(x.s.payment||'未確認'))+'<small>'+breakdown(x.s.breakdown)+'</small>').join('')+report('売却額',moneySum('amount'))+report('原価',moneySum('cost'))+report('経費',moneySum('expense'))+report('確定利益',sub.every(r=>realized(r)!=null)?profit(sum(sub,realized)):'未算出')+(sub.some(r=>r.payment==='未入金')?`<button type="button" data-paid="${h(name)}">この店舗を入金済みに更新</button>`:''))
   }).join('')
   return bar(1,'売却取引全体')+proofView(s.proof)+totals(rows.map(x=>x.s))+bar(2,'店舗別内訳')+shopCards+bar(3,'入金状況')+card(['入金済み','未入金'].map(k=>report(k,money(sum(rows.filter(x=>x.s.payment===k),x=>totalNet(x.s))))).join(''))+confirmNote+menu(26,'売却履歴へ')
 }
 function batchSummary(){
   const lines=selected(),cost=sum(lines,l=>l.qty*l.unit)
   const valued=lines.map(l=>({...l,offer:offers(byId.get(l.id)).valid[0]})).filter(l=>l.offer)
   const total=sum(valued,l=>l.qty*l.offer[2])
   return form(bar(1,'登録予定の内訳')+card(report('数量',sum(lines,l=>l.qty)+'点')+report('原価合計',money(cost))+report('評価額',valued.length?money(total):'算出不可')+report('想定利益',valued.length?profit(total-sum(valued,l=>l.qty*l.unit)):'算出不可')+report('相場なし・評価対象外',lines.length-valued.length+'商品'))+bar(2,'確認リスト')+card(lines.map(l=>report(h(byId.get(l.id)?.n)+' × '+l.qty,money(l.qty*l.unit))+'<small>'+h(l.src)+' '+h(l.date)+'</small>').join(''))+confirmNote,'一括登録')
 }
 function lotEditor(p,inv){
   const lot=inv.lots.find(l=>String(l.id)===get('lot'))
   if(!lot)return note('ロット未照合')
   if(lot.sold||lot.receipt||inv.plans.some(pl=>pl.alloc?.some(a=>a.lotId===lot.id)))return note('売却・受取・プランと連携したロットの訂正は保留中です。')
   return form(bar(1,'ロット #'+lot.id)+card(h(p.n)+input('date','購入日','date',lot.date)+input('src','購入先','text',lot.src)+input('qty','購入数量','number',lot.qty,1)+input('unit','単価','number',lot.unit)+input('extra','取得経費','number',lot.extra))+confirmNote,'ロットを更新')
 }


 function selling(n){
   const lines=n===21&&draft.original?draft.original:selected()
   if(n===50)return sellManagePage()
   if(n===26)return sellHistoryPage()
   if(n===28)return sellSummaryPage()
   if(n===27)return saleDetailPage()
   if([15,18,20].includes(n)){
     const list=owned.filter(p=>!product||p.id===product)
     if(!list.length)return note('売却できる在庫がありません')+menu(51,'在庫個別登録')
     return form(bar(1,'商品を選択')+'<input type="search" id="saleSearch" placeholder="商品名・番号で検索">'+list.map(p=>card(h(p.n+' '+p.c+' '+p.cond)+input('q'+p.id,'数量（残 '+invTotals(invPeek(p)).unalloc+'点）','number',product?1:0))).join('')+(n===18?choice('area','地域',areas)+choice('method','売却方法',{bring:'店頭',mail:'郵送'})+input('expense','経費合計'):'') ,n===18?'この条件で比較する':n===20?'店舗振り分け':'売却情報入力')
   }
   if(n===25&&get('plan')){
     const a=ledger.savedPlans[+get('plan')]
     if(!a)return note('プラン未取得')
     const details=card(planTotals(a)+a.map(l=>report(h(byId.get(l.id)?.n),h(l.dest)+' × '+l.qty)).join(''))
     if(sales.some(x=>x.s.plan===get('plan')))return details+note('売却登録済み')+menu(26,'売却履歴')
     return form(details+note('見積を売却入力に引き継ぎます。売却額と経費を確認してから登録してください。'),'すぐ売却へ')
   }
   if(!lines.length)return note('商品を選択してください')+menu(50,'売却管理')
   if(n===19){
     const groups=new Map()
     lines.forEach((l,i)=>{
       for(const o of offers(byId.get(l.id),{method:draft.method,area:draft.area==='全国'?'':draft.area??(draft.method==='mail'?'':'愛知')}).valid){
         if(![draft.method==='mail'?1:0,2].includes(o[1]))continue
         if(!groups.has(o[0]))groups.set(o[0],new Map())
         const m=groups.get(o[0]);if(!m.has(i))m.set(i,o[2]*l.qty)
       }
     })
     const all=[...groups].filter(([,m])=>m.size===lines.length).map(([id,m])=>({id,net:sum([...m.values()],x=>x)-draft.expense})).sort((a,b)=>b.net-a.net)
     const partial=[...groups].filter(([,m])=>m.size<lines.length)
     return bar(1,'売却先ランキング')+card(all.map(x=>report(h(SHOPS[x.id][0]),money(x.net)+' ／ '+profit(x.net-sum(lines,l=>l.cost)))).join(''))+note('全選択商品に確定価格がある店舗のみ。買取可能数量は未確認です。')+(partial.length?card(partial.map(([id,m])=>report(h(SHOPS[id][0]),'対象外 ／ 確定 '+m.size+' / '+lines.length+'商品')).join('')):'')+menu(18,'条件設定へ')+bar(2,'商品別の買取条件')+lines.map(l=>card(h(byId.get(l.id).n)+shopQuotes(R3Prices.offers(byId.get(l.id),{method:draft.method,area:draft.area==='全国'?'':draft.area??(draft.method==='mail'?'':'愛知')})))).join('')
   }
   if(n===16&&get('plan'))return form(bar(1,'売却情報')+input('date','売却日','date',todayISO())+lines.map((l,i)=>card(h(l.dest+'・'+byId.get(l.id).n)+' × '+l.qty+'点'+input('price'+i,'実売却単価','number',l.price)+input('expense'+i,'配分済み経費','number',l.expense)+choice('payment'+i,'入金状況',{'未入金':'未入金','入金済み':'入金済み'}))).join(''),'確認へ')
   if(n===16)return form(bar(1,'売却先・売却情報')+card(input('dest','売却先','text')+choice('area','地域',areas)+choice('method','売却方法',methods)+input('date','売却日','date',todayISO())+choice('payment','入金状況',{'未入金':'未入金','入金済み':'入金済み'}))+bar(2,'商品・金額')+lines.map((l,i)=>card(input('price'+i,h(byId.get(l.id).n)+' × '+l.qty+'点　売却単価')+'<div data-offer="" data-line="'+i+'"></div>')).join('')+bar(3,'経費')+input('expense','経費合計'),'確認へ')
   if(n===21)return form(bar(1,'振り分け先')+storeKeys().map(k=>card(input('dest'+k,'店舗'+k,'text')+choice('area'+k,'地域',areas)+choice('method'+k,'買取方法',methods))).join('')+'<button type="button" id="addShop">＋ 店舗追加</button>'+bar(2,'商品・振り分け')+lines.map((l,i)=>card(h(byId.get(l.id).n)+' × '+l.qty+'点<div class="grid">'+storeKeys().map(k=>'<div>'+input('qty'+k+i,'店舗'+k+' 数量','number',0)+input('price'+k+i,'見積単価','number','',0,false)+'<div data-offer="'+k+'" data-line="'+i+'"></div>'+'</div>').join('')+'</div>')).join(''),'売却ルート確認')
   if(n===23)return form(bar(1,'経費内訳')+storeKeys().map(k=>card(input('expense'+k,h(draft['dest'+k])+' 経費'))).join('')+input('shared','共通経費'),'利益確認')
   const rows=lines.map(l=>card(report(h(l.dest)+'・'+h(methods[l.method]),money(l.qty*l.price))+h(byId.get(l.id).n)+' × '+l.qty+'点<small>'+breakdown(l.breakdown)+'</small>')).join('')
   if(n===22)return form(bar(1,'売却ルート')+rows+note('手入力見積。店舗での買取を保証しません。'),'経費設定')
   if(n===25)return form(bar(1,'プラン比較')+'<div class="grid">'+card('今回の見積'+planTotals(lines))+card(ledger.savedPlans.length?'前回の見積'+planTotals(ledger.savedPlans.at(-1)):'比較プラン未保存')+'</div>'+confirmNote,'プランを保存')
   return form(bar(1,n===17?'確認・登録':'利益確認')+card(planTotals(lines))+rows+confirmNote,n===17?'売却を登録する':'プラン比較')
 }


 const reservations=ledger.reservations
 const current=reservations.find(r=>r.key===get('rid'))
 const balance=r=>r.qty*r.unit-r.paid
 const active=r=>['予約済み','当選','抽選待ち'].includes(r.status)
 const events={release:'発売日',result:'当選発表日',due:'支払予定日',deadline:'支払期限',pickup:'受取期限'}
 function reservation(n){
   const tabs='<div class="segments">'+link(route(32),'抽選・予約情報',n===32?'active':'')+link(route(34),'自分の管理',n===34?'active':'')+'</div>'
   const list=reservations.filter(r=>!title||byId.get(r.product)?.t===title)
   const pending=list.filter(active),waiting=pending.filter(r=>r.status==='抽選待ち'),fixed=pending.filter(r=>r.status!=='抽選待ち')
   const row=r=>menu(route(36,{rid:r.key,flow:started()}),`<div class="grow"><span class="badge">${h(r.status)}</span><br>${h(r.name)}<small>${h(r.store)}　${r.qty}点　受取期限 ${h(r.pickup||'未定')}</small></div>${money(active(r)?r.qty*r.unit:sum(r.receipts,x=>x.cost))} ›`)
   const summary=card(report('確定購入予定総額',money(sum(fixed,r=>r.qty*r.unit)))+report('支払済み内金',money(sum(fixed,r=>r.paid)))+report('確定残り支払予定',money(sum(fixed,balance)))+report('抽選待ち',money(sum(waiting,balance)))+report('最大残り支払額',money(sum(pending,balance)))+report('最大購入予定総額',money(sum(pending,r=>r.qty*r.unit))))
   if(n===32||n===33){
     const feed=window.cmReservationFeed||[]
     const status=r=>{
       const from=Date.parse(r.start),end=Date.parse(r.end),now=Date.now()
       if(!r.start||!r.end||!(end>from))return '未確認'
       return now<from?'開始前':now>=end?'受付終了':'受付中'
     }
     const official=r=>r.verified===true&&/^https:\/\//.test(r.url||'')
     const label=r=>official(r)?'公式':'未確認'
     const price=r=>Number.isSafeInteger(r.price)?money(r.price):'未確認'
     if(n===33){
       const r=feed.find(x=>x.id===get('event'))
       if(!r)return note('情報未取得')+menu(32,'一覧へ戻る')
       const p=byId.get(r.product)
       return bar(1,'商品情報')+card(h(r.name)+report(h(r.store),label(r))+report('販売価格',price(r))+report('受付状況',status(r)))+bar(2,'応募・購入条件')+card(report('公式掲載日',h(r.published||'未確認'))+report('受付期間',r.start&&r.end?h(r.start)+' ～ '+h(r.end):'未確認')+report('応募条件',h(r.conditions||'未確認'))+report('当選発表',h(r.result||'未確認'))+report('購入・受取期間',h(r.pickup||'未確認'))+report('購入上限',h(r.limit??'未確認'))+report('取得日時',h(r.observed||'未確認')))+(official(r)?menu(r.url,'公式のお知らせへ')+menu(r.index,'公式ニュース一覧'):'')+(p?menu(route(35,{flow:started(),id:p.id,event:r.id}),'管理へ登録'):note('商品未照合・保留'))+report('買取価格',p&&offers(p).valid.length?money(offers(p).valid[0][2]):'未発表')+note('管理への登録は応募・予約の完了を意味しません。')
     }
     const region=ledger.settings?.area||'愛知'
     const hits=feed.filter(r=>(!title||title===r.title)&&(!get('region')||get('region')===r.region)&&(!get('status')||get('status')===status(r))&&[r.name,r.store].join(' ').normalize('NFKC').toLowerCase().includes(query.normalize('NFKC').toLowerCase())).sort((a,b)=>Number(b.region===region)-Number(a.region===region)||Date.parse(a.end)-Date.parse(b.end))
     const total=k=>hits.filter(r=>status(r)===k).length
     return tabs+'<form><input type="search" placeholder="商品名・店舗名で検索" value="'+h(query)+'"><button>検索</button></form>'+chips('t',{'':'すべて',...TITLES})+chips('status',{'':'全受付状況','受付中':'受付中','開始前':'開始前','受付終了':'受付終了'})+select('region','地域',feed.map(r=>r.region))+bar(1,'抽選・予約情報')+(feed.length?'<div class="black">受付中 '+total('受付中')+'件　開始前 '+total('開始前')+'件　未確認 '+total('未確認')+'件</div>'+card(hits.map(r=>menu(route(33,{event:r.id}),'<div class="grow">'+h(r.name)+'<small>'+h(r.store)+' '+label(r)+' ／ '+(status(r)==='未確認'?'受付未確認':status(r))+'<br>'+h(r.end||r.published)+'</small></div>'+price(r))).join('')):note('公式の受付情報は未取得です。'))+card(menu(34,'自分の応募・予約管理')+menu(go(40),'抽選・予約設定'))+link(route(34),'自分の管理を見る ›','cta')
   }
   if(n===34)return tabs+bar(1,'抽選の進行状況')+card(list.filter(r=>r.method==='抽選応募').map(row).join(''))+bar(2,'予約の進行状況')+card(list.filter(r=>r.method!=='抽選応募').map(row).join(''))+summary+card(menu(37,'支払予定')+menu(38,'カレンダー')+menu(go(40),'抽選・予約設定'))+link(go(35),'＋ 手動登録','cta')
   if(n===35){
     if(!pick)return fields()+bar(1,'商品選択')+card(P.filter(match).slice(0,limit).map(p=>menu(route(35,{id:p.id},true),h(p.n+' '+p.c+' '+p.cond))).join(''))+more(P.filter(match).length)
     return form(bar(1,'予約方法')+choice('method','予約方法',{'店頭予約':'店頭予約','電話予約':'電話予約','オンライン予約':'オンライン予約','抽選応募':'抽選応募'})+bar(2,'予約内容')+card(h(pick.n)+input('store','店舗','text',window.cmReservationFeed?.find(r=>r.id===get('event'))?.store||'')+input('number','予約番号','text','',0,false)+input('date','予約日','date',todayISO())+'<div class="grid">'+input('qty','数量','number',1,1)+input('unit','予約単価')+input('paid','前払い・内金')+'</div>'+report('残額','<output id="calc">未入力</output>')+Object.entries(events).map(([k,v])=>input(k,v,'date','',0,false)).join(''))+confirmNote,'登録する')
   }
   if(n===37){
     const buckets=new Map()
     for(const r of pending){
       let key=r.due||'支払日未定'
       if(r.due&&get('span')==='month')key=key.slice(0,7)
       if(r.due&&get('span')==='week'){
         const from=new Date(key)
         from.setUTCDate(from.getUTCDate()-(from.getUTCDay()+6)%7)
         key=from.toISOString().slice(0,10)+' ～ '+new Date(+from+6*86400000).toISOString().slice(0,10)
       }
       if(!buckets.has(key))buckets.set(key,[])
       buckets.get(key).push(r)
     }
     return bar(1,'支払予定サマリー')+summary+bar(2,'期間別集計')+chips('span',{'':'日別',week:'週別',month:'月別'})+[...buckets].sort(([a],[b])=>a.localeCompare(b)).map(([k,rs])=>card('<h3>'+h(k)+'</h3>'+report('確定',money(sum(rs.filter(r=>r.status!=='抽選待ち'),balance)))+report('抽選待ち',money(sum(rs.filter(r=>r.status==='抽選待ち'),balance)))+rs.map(r=>menu(route(36,{rid:r.key,flow:started()}),h(r.name)+'　'+money(balance(r)))).join(''))).join('')+menu(34,'管理へ戻る')
   }
   if(n===38){
     const day=get('day')||todayISO(),d=new Date(day.slice(0,7)+'-01T00:00:00Z')
     const month=i=>new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth()+i,1)).toISOString().slice(0,10)
     const entries=pending.flatMap(r=>Object.entries(events).filter(([k])=>r[k]).map(([k,name])=>({date:r[k],name,r})))
     const weeks=['月','火','水','木','金','土','日'].map(x=>'<b>'+x+'</b>').join('')+'<span></span>'.repeat((d.getUTCDay()+6)%7)
     const days=Array.from({length:new Date(Date.parse(month(1))-86400000).getUTCDate()},(_,i)=>{
       const date=day.slice(0,8)+String(i+1).padStart(2,'0')
       return link(route(38,{day:date}),String(i+1)+(entries.some(e=>e.date===date)?'•':''),date===day?'active':'')
     }).join('')
     return bar(1,day.slice(0,7))+card('<div class="calendar">'+weeks+days+'</div>')+'<div class="flex">'+link(route(38,{day:month(-1)}),'‹ 前月','cta')+link(route(38),'本日','cta')+link(route(38,{day:month(1)}),'翌月 ›','cta')+'</div>'+bar(2,day+' の予定')+report('確定支払予定額',money(sum(fixed.filter(r=>r.due===day),balance)))+card(entries.filter(e=>e.date===day).map(e=>h(e.name)+row(e.r)).join(''))+menu(34,'管理へ戻る')
   }
   if(n===40)return form(bar(1,'お気に入り・地域')+input('area','優先地域','text',ledger.settings?.area||'愛知')+input('stores','お気に入り店舗','text',ledger.settings?.stores||'',0,false)+input('titles','お気に入りタイトル','text',ledger.settings?.titles||'',0,false)+bar(2,'連携設定')+note('Gmail・iCloud・外部カレンダーは未連携です。'),'保存')
   const r=current
   if(!r)return note('予約がありません')
   const info=card(h(r.name)+report(h(r.store),h(r.number))+report(h(r.status),r.qty+'点'))
   if(n===36)return bar(1,'予約詳細')+info+proofView(r.proof)+bar(2,'金額・支払い')+'<div class="black">'+report('残り予約総額',money(r.qty*r.unit))+report('未充当の内金',money(r.paid))+report('残り支払額',money(active(r)?balance(r):0))+'</div>'+card(r.log.map(x=>report(h(x.date),h(x.text))).join(''))+(r.refundDue?form(report('返金予定',money(r.refundDue))+choice('action','返金処理',{refund:'返金完了'})+input('value','返金額','number',r.refundDue,1),'返金を記録'):active(r)?form(choice('action','予約操作',r.status==='抽選待ち'?{'当選':'当選','落選':'落選'}:{pay:'追加支払',resize:'残り数量の変更・一部キャンセル',cancel:'全キャンセル'})+input('value','追加支払額 または 変更後の残り数量','number',0),'更新'):'')+(active(r)&&r.status!=='抽選待ち'?link(route(39,{rid:r.key,flow:started()}),'受取処理へ ›','cta'):'')+menu(34,'管理へ戻る')
   if(n===39)return form(info+bar(1,'今回の受取')+input('qty','受取数量','number',r.qty,1)+input('unit','実際の購入単価','number',r.unit)+input('credit','内金充当額','number',r.paid)+report('今回支払額','<output id="calc">—</output>')+bar(2,'受取後の扱い')+choice('mode','記録方法',{stock:'在庫として登録する',record:'購入記録のみ残す'})+confirmNote,'受取を確定')
 }

 const jstDay=t=>new Date(t+32400000).toISOString().slice(0,10)
 const sameTerms=(p,a,b)=>a[0]===b[0]&&a[1]===b[1]&&area(a)===area(b)&&['unit','terms','limit','grade','foil'].every(k=>(meta36(a)?.[k]??'')===(meta36(b)?.[k]??''))&&(meta36(a)?.condition||p.cond)===(meta36(b)?.condition||p.cond)
 // 過去の当時確定の記録は現在の買取計算には使わない。
 function archived(p,o){return R3Prices.historic(p,o)}
 function series(p,anchor,days){
   const dayMap=new Map()
   if(!anchor)return []
   /* 状態（シュリンク有・無など）が判別できる場合はアンカーと一致する行だけを推移に使う */
   const shrinkTag=c=>{const s=String(c||'').normalize('NFKC');const w=/シュリンク\s*(有|付|あり|付き)|シュリ有/.test(s);const wo=/シュリンク\s*(無|なし?)|シュリ無/.test(s);return w&&!wo?'with':wo&&!w?'without':''}
   const aTag=shrinkTag((meta36(anchor)?.condition)||anchor[9]||'')
   /* BOX詳細（cm=43）で状態タブ表示中は、選択中の状態の記録だけを推移グラフに使う（条件不明の古い行も混ぜない） */
   const selSh=page===43&&boxStateCur?boxStateCur:''
   /* 過去掲載・期限切れ（鮮度切れ/stale含む）の確定価格も、同一商品・同一状態なら推移グラフの点として表示する。
      現在の最高買取・平均・店舗数（valid）には一切混ぜない。 */
   const pastOk=o=>{
     const r=meta36(o),t=time(o)
     const c=String((r&&r.condition)||o[9]||'').normalize('NFKC').trim()
     const oTag=shrinkTag(c)
     if(aTag&&oTag&&aTag!==oTag)return false
     if(selSh&&oTag!==selSh)return false
     if(archived(p,o))return true
     if(!Number.isSafeInteger(o[2])||o[2]<=0)return false
     if(!Number.isFinite(t)||t>Date.now()||!/^\d{4}-\d{2}-\d{2}$/.test(String(o[5]||'')))return false
     if(!r)return o[3]===0
     if(r.conflict||r.issue||r.masterStatus==='pending'||r.superseded)return false
     if(r.state&&!['confirmed','stale'].includes(r.state))return false
     if(['ended','closed','paused','excluded'].includes(r.acceptance||r.accept)||o[4]===2)return false
     if(!r.url)return false
     return true
   }
   for(const o of p.o){
     if(get('shop')&&String(o[0])!==get('shop'))continue
     if(!pastOk(o))continue
     if(o[0]!==anchor[0]&&area(o)!==area(anchor))continue
     const day=jstDay(time(o))
     if(days&&day<jstDay(Date.now()-(days-1)*86400000))continue
     if(!dayMap.has(day))dayMap.set(day,[])
     dayMap.get(day).push(o)
   }
   return [...dayMap].sort(([a],[b])=>a.localeCompare(b)).map(([day,rows])=>({day,o:R3Prices.latest(rows,meta36,time)[0]})).filter(x=>x.o)
 }
 function chart(p,anchor){
   const rVal=get('range');const eff=(rVal===''||rVal==null)?'7':rVal;const days=eff==='0'?0:Number(eff)
   const rows=series(p,anchor,days)
   const high=Math.max(1,...rows.map(x=>x.o[2]))
   return rangeChips(eff)+(rows.length?card('<div class="bars">'+rows.map(({day,o})=>`<div><b>${money(o[2])}</b><i style="height:${Math.round(o[2]/high*90)}px"></i>${day.slice(5)}</div>`).join('')+'</div>')+note('同一商品・同一状態の記録日です。過去掲載・期限切れも含みます（最高買取・平均・店舗数の集計には使用しません）。'):note('比較できる確定履歴がありません。'))
 }
 // ===== MARKET ALERT (cm=49) : ideal design (IMG_9639) =====
 const ALERT_KEY='cm49-market-alert-v1', ALERT_LEGACY_KEY='cm44-preview-gallery-alert-v1', ALERT_TTL=72*3600000
 const alertTtl=()=>ALERT_TTL, alertObsDay=o=>{const s=meta36(o)?.observed||'';return /^\d{4}-\d{2}-\d{2}$/.test(s)?s.slice(5).replace('-','/'):fmtMDHM(time(o))}
 let alertMovesCache=null, alertCache=null
 addEventListener('cm-shared-prices',()=>{alertMovesCache=null;alertCache=null})
 function alertLoad(){
   let s=null
   try{s=JSON.parse(localStorage.getItem(ALERT_KEY)||'null')}catch{s=null}
   if(!s||typeof s!=='object')s={v:1,rules:[],read:{}}
   if(!Array.isArray(s.rules))s.rules=[]
   if(!s.read||typeof s.read!=='object')s.read={}
   if(!localStorage.getItem(ALERT_KEY)){
     try{
       const legacy=JSON.parse(localStorage.getItem(ALERT_LEGACY_KEY)||'null')
       if(legacy&&Array.isArray(legacy.rules))s.rules=legacy.rules.filter(r=>r&&byId.has(r.product)&&['above','below','rise','fall'].includes(r.kind)&&Number.isFinite(+r.target)).map((r,i)=>({id:String(r.id||('legacy'+i)),product:r.product,kind:r.kind,target:+r.target,active:r.active!==false,createdAt:+r.createdAt||Date.now()}))
     }catch{}
   }
   return s
 }
 function alertSave(s){
   const now=Date.now()
   for(const [k,t] of Object.entries(s.read||{}))if(!Number.isFinite(+t)||now-(+t)>14*86400000)delete s.read[k]
   try{localStorage.setItem(ALERT_KEY,JSON.stringify(s));return true}catch{return false}
 }
 function alertMarkRead(keys){
   const s=alertLoad(),now=Date.now();let ch=false
   for(const k of keys)if(k&&!s.read[k]){s.read[k]=now;ch=true}
   if(ch)alertSave(s)
   return ch
 }
 const alertChecked=o=>{const c=Date.parse(meta36(o)?.checkedAt||'');return Number.isFinite(c)?c:time(o)}
 const alertPrev=(p,o)=>historyFor(p,o,3,true)
 function alertMoves(){
   if(alertMovesCache)return alertMovesCache
   const now=Date.now(),raw=[]
   for(const p of P){
     let x;try{x=R3Prices.offers(p)}catch{continue}
     if(!x.valid.length)continue
     for(const o of x.valid){
       const t=time(o)
       if(!Number.isFinite(t)||t>now||now-t>alertTtl(p))continue
       const prev=alertPrev(p,o)
       if(!prev||time(prev)>=t)continue
       const d=o[2]-prev[2]
       if(!d)continue
       if(prev[0]!==o[0])continue
       const day=jstDay(t)
       raw.push({key:'m|'+p.id+'|'+o[0]+'|'+o[2]+'|'+day,dedupe:p.id+'|'+o[0]+'|'+o[2]+'|'+day,type:d>0?'up':'down',p,o,prev,delta:d,stamp:t,checked:alertChecked(o),isRule:false,others:0})
     }
   }
   const groups=new Map()
   for(const r of raw){const g=groups.get(r.p.id);if(g)g.push(r);else groups.set(r.p.id,[r])}
   const rows=[]
   for(const g of groups.values()){
     let rep=g[0]
     for(let i=1;i<g.length;i++){
       const r=g[i]
       const better=r.stamp!==rep.stamp?r.stamp-rep.stamp:(Number(R3Prices.local(r.o))-Number(R3Prices.local(rep.o)))||(Math.abs(r.delta)-Math.abs(rep.delta))
       if(better>0)rep=r
     }
     rep.others=Math.max(0,new Set(g.map(r=>r.o[0])).size-1)
     rows.push(rep)
   }
   rows.sort((a,b)=>recentFirst(a.p,b.p)||Number(R3Prices.local(b.o))-Number(R3Prices.local(a.o))||Math.abs(b.delta)-Math.abs(a.delta)||b.stamp-a.stamp)
   alertMovesCache=rows
   return rows
 }
 function alertRuleEval(r){
   const p=byId.get(r.product)
   if(!p||!r.active)return {p,hit:null,price:null}
   let x;try{x=R3Prices.offers(p)}catch{return {p,hit:null,price:null}}
   const now=Date.now(),v=x.valid.filter(o=>{const t=time(o);return Number.isFinite(t)&&t<=now&&now-t<=alertTtl(p)})
   if(!v.length)return {p,hit:null,price:null}
   const cur=v.slice().sort((a,b)=>b[2]-a[2]||time(b)-time(a))[0]
   let hit=null,score=-Infinity
   for(const o of v){
     const prev=alertPrev(p,o),d=prev?o[2]-prev[2]:null
     const ok=r.kind==='above'?o[2]>=r.target:r.kind==='below'?o[2]<=r.target:r.kind==='rise'?(d!=null&&d>=r.target):(d!=null&&-d>=r.target)
     if(!ok)continue
     const sc=r.kind==='above'?o[2]:r.kind==='below'?-o[2]:r.kind==='rise'?d:-d
     if(sc>score){score=sc;hit={p,o,prev,delta:d}}
   }
   return {p,hit,price:cur}
 }
 function alertData(){
   if(alertCache)return alertCache
   const s=alertLoad(),moves=alertMoves(),seen=new Set(),seenProducts=new Set(),notifications=[],ruleStates=new Map()
   for(const r of s.rules){
     const ev=alertRuleEval(r)
     ruleStates.set(r.id,ev)
     if(!ev.hit)continue
     const {p,o,prev,delta}=ev.hit,day=jstDay(time(o))
     const key='r|'+r.id+'|'+o[0]+'|'+o[2]+'|'+day,dedupe=p.id+'|'+o[0]+'|'+o[2]+'|'+day
     if(seen.has(dedupe))continue
     seen.add(dedupe)
     seenProducts.add(p.id)
     notifications.push({key,dedupe,type:r.kind==='above'||r.kind==='below'?'hit':r.kind==='rise'?'up':'down',p,o,prev,delta,stamp:time(o),checked:alertChecked(o),isRule:true,rule:r})
   }
   for(const m of moves){
     if(seen.has(m.dedupe)||seenProducts.has(m.p.id))continue
     seen.add(m.dedupe)
     seenProducts.add(m.p.id)
     notifications.push(m)
   }
   notifications.sort((a,b)=>Number(b.isRule)-Number(a.isRule)||recentFirst(a.p,b.p)||(a.isRule?Math.abs(b.delta||0)-Math.abs(a.delta||0):Number(R3Prices.local(b.o))-Number(R3Prices.local(a.o))||Math.abs(b.delta||0)-Math.abs(a.delta||0)||b.stamp-a.stamp))
   for(const n of notifications)n.read=!!s.read[n.key]
   const counts={unread:notifications.filter(n=>!n.read).length,hit:notifications.filter(n=>n.type==='hit').length,rules:s.rules.length,active:s.rules.filter(r=>r.active).length,total:notifications.length}
   const latest=notifications.reduce((t,n)=>Math.max(t,n.stamp),0)
   alertCache={state:s,moves,notifications,ruleStates,counts,latest}
   return alertCache
 }
 const alertTypeLabel=t=>t==='hit'?'目標到達':t==='up'?'価格上昇':'価格下落'
 const alertRuleText=r=>r.kind==='above'?'目標到達：'+money(r.target)+'以上':r.kind==='below'?'目標到達：'+money(r.target)+'以下':r.kind==='rise'?'価格上昇：前回比 +'+money(r.target)+'以上':'価格下落：前回比 -'+money(r.target)+'以上'
 const alertImg=p=>{const i=positions.get(p);return box36(p)?.image||p.priorityImage||(IMG[i]&&'assets/img/'+IMG[i])||''}
 const alertDest=p=>{const target=['psa','ars'].includes(p.y)?45:p.y==='single'?2:43;return route(target,{id:p.id},true)}
 const alertImgHTML=p=>{const img=alertImg(p);return img?'<img loading="lazy" src="'+h(img)+'" alt="">':'<span class="art">'+h(types[kind(p)]||'カード')+'</span>'}
 function alertHeader(){
   const d=alertData()
   const ico=path=>'<svg viewBox="0 0 24 24" width="19" height="19" aria-hidden="true">'+path+'</svg>'
   return `<header class="alHero" data-bg="ALERT">
     <div class="alBrandRow"><a class="brand" href="${h(route(1))}">CARD MARKET<sub>TRADING CARD PRICE &amp; INVENTORY</sub></a><div class="alBrandIcons">${link(route(56),ico('<circle cx="10.5" cy="10.5" r="6.5" fill="none" stroke="currentColor" stroke-width="2"/><path d="m15.5 15.5 5 5" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>'))}${link(route(49),ico('<path d="M12 20s-7-4.4-7-9.4A4 4 0 0 1 12 7a4 4 0 0 1 7 3.6c0 5-7 9.4-7 9.4Z" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round"/>'))}</div></div>
     <div class="alHeroGrid">
       <div class="alHeroMain"><h1>アラート</h1><div class="alHeroEn">MARKET ALERT<i aria-hidden="true"></i></div><p class="alHeroSub">買取価格の変動と目標到達をお知らせします</p></div>
       <div class="alHeroSide"><small>ALERT</small><b>通知</b><span>未読 ${d.counts.unread}件</span><small class="alRadar">RADAR</small></div>
     </div>
   </header>`
 }
 function alertSec(no,title,en,right){
   return `<div class="alSecHead"><span class="alSecNo">${pad2(no)}</span><div class="alSecTitle"><b>${h(title)}</b><small>${h(en)}</small></div><i class="alSecLine" aria-hidden="true"></i><div class="alSecR">${right||''}</div></div>`
 }
 function alertRowHTML(n){
   const p=n.p,o=n.o,rar=p.r&&p.r!=='未確認'?p.r:''
   const cat=[p.c,setOf(p),released(p)?'発売 '+released(p):''].filter(Boolean).join(' ／ ')
   const dt=n.delta
   const deltaHtml=dt!=null&&dt!==0?`<span class="alDelta ${dt>0?'up':'down'}">${dt>0?'+':'-'}${money(Math.abs(dt))}</span>`:''
   const prevHtml=n.prev?`<span class="alPrev" title="前回 ${h(alertPrevLabel(n.prev))}">前回 ${money(n.prev[2])} ›</span>`:`<span class="alPrev">前回 —</span>`
   return `<a class="alRow${n.read?' is-read':''}" href="${h(alertDest(p))}" data-akey="${h(n.key)}">`+
     `<span class="alImg">${alertImgHTML(p)}</span>`+
     `<span class="alInfo">`+
       `<span class="alPills">${n.read?'':'<i class="alDot" aria-label="未読"></i>'}<span class="alType ${n.type}">${alertTypeLabel(n.type)}</span><span class="alConf">確定価格</span>${n.others>0?`<span class="alOthers" title="同じカードで他 ${n.others} 店舗も価格が変動">他${n.others}店で変動</span>`:''}</span>`+
       `<span class="alNameLine"><b class="alName">${h(p.n)}</b>${rar?`<span class="alRar">${h(rar)}</span>`:''}</span>`+
       (cat?`<small class="alCat">${h(cat)}</small>`:'')+
       `<span class="alShop" title="${h((SHOPS[o[0]]?.[0]||'')+' '+area(o)+' '+(['店頭','郵送','店頭・郵送'][o[1]]||'方法未確認'))}">${shopLabel(o)}</span>`+
       `<small class="alAt">取得 ${h(fmtMDHM(n.checked))}・72時間以内</small>`+
     `</span>`+
     `<span class="alRight"><b class="alPrice">${money(o[2])}</b>${prevHtml}${deltaHtml}</span>`+
   `</a>`
 }
 const alertPrevLabel=prev=>{const d=meta36(prev)?.observed||meta36(prev)?.stamp||prev[5]||'';return d?String(d)+' 時点':''}
 function alertChips(data){
   const c=data.counts
   return chips('afilter',{'':'すべて',unread:'未読 '+c.unread,up:'価格上昇',down:'価格下落',hit:'目標到達'})
 }
 function alertNoticeCard(){
   return `<div class="alNote"><b><span aria-hidden="true">ⓘ</span> 誤通知防止</b>　通知は確定価格のうち取得から72時間以内の価格のみ（72時間を超えた古い価格では新規通知しません）。参考価格・未確認では通知しません。前回比は同じ店舗の確定価格とのみ比較し、同じカードは1行にまとめて表示します（他店の変動は「他〇店で変動」）。PRICE RADAR／差益レーダーと連携します。</div>`
 }
 function alertFormHTML(data){
   const sel=get('product'),p=sel?byId.get(sel):null
   const newHead=alertSec(2,'アラートを登録','NEW ALERT',`<span class="alDate">目標金額・変動条件</span>`)
   if(p){
     let top=null
     try{const x=R3Prices.offers(p);const now=Date.now();const v=x.valid.filter(o=>{const t=time(o);return Number.isFinite(t)&&t<=now&&now-t<=alertTtl(p)});top=v.slice().sort((a,b)=>b[2]-a[2]||time(b)-time(a))[0]||null}catch{}
     const rar=p.r&&p.r!=='未確認'?p.r:''
     const cat=[p.c,setOf(p)].filter(Boolean).join(' ／ ')
     const draftKind=get('kind')||'above',draftTarget=get('target')||''
     const kinds=[['above','目標到達（この価格以上になったら）'],['below','目標到達（この価格以下になったら）'],['rise','価格上昇（前回より指定額以上アップ）'],['fall','価格下落（前回より指定額以上ダウン）']]
     return newHead+
       `<div class="alFormCard"><a class="alPick" href="${h(alertDest(p))}"><span class="alImg">${alertImgHTML(p)}</span><span class="alInfo"><span class="alNameLine"><b class="alName">${h(p.n)}</b>${rar?`<span class="alRar">${h(rar)}</span>`:''}</span>${cat?`<small class="alCat">${h(cat)}</small>`:''}<small class="alRuleNow">${top?'現在の最高確定価格 '+money(top[2])+' ／ '+h(SHOPS[top[0]]?.[0]||'店舗不明')+'・'+h(area(top)):'72時間以内の確定価格なし'}</small></span></a>`+
       `<form id="alertForm" class="alForm">`+
         `<input type="hidden" name="product" value="${h(p.id)}">`+
         `<label>通知条件<select name="kind" required>${kinds.map(([v,l])=>`<option value="${v}" ${draftKind===v?'selected':''}>${h(l)}</option>`).join('')}</select></label>`+
         `<label>目標金額／変動額（円）<input name="target" type="number" min="1" step="1" inputmode="numeric" required placeholder="例：10000" value="${h(draftTarget)}"></label>`+
         `<small class="alHint">確定価格のうち取得から72時間以内の価格だけを判定します（72時間を超えた古い価格では通知しません）。通知はこの画面を開いたときと価格更新時に判定します。</small>`+
         `<button type="submit" class="alSubmit">この条件で登録</button>`+
       `</form>`+
       `<div class="alFormFoot">${link(route(49,{tab:'registered',product:null,alertq:null},true),'別の商品を選ぶ')}</div></div>`
   }
   const q=get('alertq')
   const words=q.normalize('NFKC').toLowerCase().trim().split(/\s+/).filter(Boolean)
   let cands
   if(words.length){cands=P.filter(x=>exCaseOk([x.n,x.c,x.s,setOf(x)].join(' '),q)&&words.every(w=>searchHit(x,w)||String(x.c||'').toLowerCase().includes(w)||String(x.n||'').toLowerCase().includes(w)||setOf(x).toLowerCase().includes(w)));cands.sort((a,b)=>recentFirst(a,b))}
   else{
     const seen=new Set(),arr=[]
     for(const n of data.notifications){if(seen.has(n.p.id))continue;seen.add(n.p.id);arr.push(n.p);if(arr.length>=12)break}
     cands=arr
   }
   const rows=cands.slice(0,limit).map(x=>{
     let top=null
     try{const xo=R3Prices.offers(x);top=xo.valid.slice().sort((a,b)=>b[2]-a[2])[0]||null}catch{}
     return `<a class="alCand" href="${h(route(49,{tab:'registered',product:x.id,alertq:null},true))}"><span class="alImg">${alertImgHTML(x)}</span><span class="alInfo"><b class="alName">${h(x.n)}</b><small class="alCat">${h([x.c,x.r&&x.r!=='未確認'?x.r:'',setOf(x)].filter(Boolean).join(' ／ '))}</small></span><span class="alCandP">${top?money(top[2]):'—'} ›</span></a>`
   }).join('')
   return newHead+
     `<div class="alFormCard">`+
       `<form id="alertSearch" class="alSearch"><input type="search" name="alertq" aria-label="商品検索" placeholder="商品名・カード番号・収録弾で検索" value="${h(q)}"><button type="submit">検索</button></form>`+
       `<small class="alHint">${words.length?'検索結果から商品を選んでください。':'価格が動いた商品から選べます（検索で全商品から探せます）'}</small>`+
       `<div class="alCandList">${rows||'<p class="alEmpty">該当する商品がありません</p>'}</div>`+
       (cands.length>limit?more(cands.length):'')+
     `</div>`
 }
 function alertRegistered(data){
   const s=data.state
   const ruleCards=s.rules.map(r=>{
     const ev=data.ruleStates.get(r.id)||{},p=ev.p||byId.get(r.product)
     if(!p)return ''
     const rar=p.r&&p.r!=='未確認'?p.r:''
     const cat=[p.c,setOf(p)].filter(Boolean).join(' ／ ')
     const hit=ev.hit,cur=ev.price
     let status
     if(!r.active)status='<span class="alStat off">停止中</span>OFFのため通知しません'
     else if(hit)status='<span class="alStat hit">到達</span>'+money(hit.o[2])+'<small> ／ '+h(SHOPS[hit.o[0]]?.[0]||'店舗不明')+'・'+h(area(hit.o))+'</small>'
     else if(cur)status='<span class="alStat wait">待機中</span>現在 '+money(cur[2])+'<small> ／ '+h(SHOPS[cur[0]]?.[0]||'店舗不明')+'・'+h(area(cur))+'</small>'
     else status='<span class="alStat wait">待機中</span>72時間以内の確定価格なし'
     return `<div class="alRule${r.active?'':' is-off'}">`+
       `<a class="alRuleMain" href="${h(alertDest(p))}">`+
         `<span class="alImg">${alertImgHTML(p)}</span>`+
         `<span class="alInfo"><span class="alRuleCond">${h(alertRuleText(r))}</span><span class="alNameLine"><b class="alName">${h(p.n)}</b>${rar?`<span class="alRar">${h(rar)}</span>`:''}</span>${cat?`<small class="alCat">${h(cat)}</small>`:''}<small class="alRuleNow">${status}</small></span>`+
       `</a>`+
       `<div class="alRuleOps"><button type="button" class="alToggle${r.active?' on':''}" aria-pressed="${r.active}" data-alert-toggle="${h(r.id)}">${r.active?'ON':'OFF'}</button><button type="button" class="alDel" data-alert-delete="${h(r.id)}">削除</button></div>`+
     `</div>`
   }).join('')
   const listHead=alertSec(1,'登録済みアラート','REGISTERED ALERTS',`<span class="alDate">${s.rules.length}件</span>`)
   const ruleList=s.rules.length?`<div class="alRuleList">${ruleCards}</div>`:`<div class="alList"><p class="alEmpty">登録されたアラートはありません</p></div>`
   return listHead+ruleList+`<div id="alertNew" class="alNewAnchor"></div>`+alertFormHTML(data)+`<footer><button type="button" class="cta alCta" data-alert-focus="1">アラートを登録 ›</button></footer>`
 }
 function alertPage(){
   const data=alertData(),c=data.counts
   const tab=get('tab')==='registered'?'registered':'list',filter=get('afilter')||''
   const today=jstDay(Date.now()),latestDay=data.latest?jstDay(data.latest):today,isToday=latestDay===today
   const dateLabel=latestDay.replace(/-/g,'/')
   const tabs=`<div class="alTabs" role="tablist" aria-label="MARKET ALERT の表示切替">`+
     `<button type="button" role="tab" data-key="tab" data-value="list" aria-selected="${tab==='list'}" class="${tab==='list'?'active':''}">通知一覧</button>`+
     `<button type="button" role="tab" data-key="tab" data-value="registered" aria-selected="${tab==='registered'}" class="${tab==='registered'?'active':''}">登録済みアラート</button></div>`
   const band=`<div class="black alSum" data-bg="ALERT"><div class="alSumCol"><small>未読</small><b>${c.unread}<span>件</span></b></div><div class="alSumCol hit"><small>目標到達</small><b>${c.hit}<span>件</span></b></div><div class="alSumCol"><small>登録中</small><b>${c.rules}<span>件</span></b></div></div>`
   if(tab==='registered')return tabs+band+alertRegistered(data)
   let list=data.notifications
   if(filter==='unread')list=list.filter(n=>!n.read)
   else if(['up','down','hit'].includes(filter))list=list.filter(n=>n.type===filter)
   const head=alertSec(1,isToday?'本日の通知':'最新の通知',isToday?'TODAY':'LATEST',`<span class="alDate">${h(dateLabel)}</span>`+(c.unread?`<button type="button" class="alReadAll" data-alert-readall>すべて既読</button>`:''))
   const listHtml=list.length?`<div class="alList">${list.slice(0,limit).map(alertRowHTML).join('')}</div>`+(list.length>limit?`<div class="alMore">${more(list.length)}</div>`:`<div class="alMore">${more(list.length)}</div>`):`<div class="alList"><p class="alEmpty">${filter?'該当する通知がありません':'通知はありません<small class="alEmptySub">同一店舗の前回価格と比較できる変動はまだありません。自動巡回で同じ店舗の価格履歴がたまり次第、ここに表示されます。</small>'}</p></div>`
   const topProduct=(list[0]||data.notifications[0]||{}).p
   const acts=`<div class="alActions"><a class="alActBtn" href="${h(topProduct?alertDest(topProduct):route(2,{}))}">商品詳細を見る</a><a class="alActBtn" href="${h(route(46,{}))}">店舗比較を見る</a></div>`
   const foot=`<div class="alFoot"><div id="syncInfo" role="status">${h(scopeInfo())}</div></div>`
   const cta=`<footer><a class="cta alCta" href="${h(route(49,{tab:'registered',product:null,alertq:null},true))}">アラートを登録 ›</a></footer>`
   return tabs+alertChips(data)+band+head+listHtml+acts+alertNoticeCard()+foot+cta
 }
 function alertRegister(form){
   const fd=new FormData(form)
   const pid=String(fd.get('product')||''),kind=String(fd.get('kind')||'above'),raw=String(fd.get('target')||'').replace(/[^\d-]/g,''),target=Number(raw)
   if(!byId.has(pid)){alert('商品が選択されていません');return}
   if(!Number.isSafeInteger(target)||target<=0){alert('目標金額・変動額を1円以上の整数で入力してください');return}
   if(!['above','below','rise','fall'].includes(kind)){alert('通知条件を選択してください');return}
   const s=alertLoad()
   if(s.rules.some(r=>r.product===pid&&r.kind===kind&&r.target===target)){alert('同じ条件のアラートが登録済みです');return}
   s.rules.unshift({id:'a'+Date.now().toString(36)+Math.random().toString(36).slice(2,6),product:pid,kind,target,active:true,createdAt:Date.now()})
   if(!alertSave(s)){alert('保存できませんでした');return}
   alertCache=null;alertMovesCache=null
   location.href=route(49,{tab:'registered',product:null,alertq:null,new:null},true)
 }
 function radar(n){
   const period=Number(get('days'))||1
   const before=jstDay(Date.now()-period*86400000)
   let changes=[]
   for(const p of n===49?(pick?[pick]:[]):P.filter(match)){
     const o=offers(p).valid[0]
     if(!o||jstDay(time(o))<=before)continue
     const previous=historyFor(p,o,period,false)
     if(previous&&time(previous)<time(o)){
       if(previous[0]!==o[0]&&(o[2]>previous[2]*5||previous[2]>o[2]*5))continue
       changes.push({p,o,previous,d:o[2]-previous[2],pct:(o[2]-previous[2])*100/previous[2]})
     }
   }
   const pr=get('priceRange')
   if(pr==='low')changes=changes.filter(c=>c.o[2]<=5000)
   if(pr==='mid')changes=changes.filter(c=>c.o[2]>5000&&c.o[2]<=20000)
   if(pr==='high')changes=changes.filter(c=>c.o[2]>20000)
   const counts=[1,-1,0].map(k=>changes.filter(c=>Math.sign(c.d)===k).length)
   if(get('direction'))changes=changes.filter(c=>Math.sign(c.d)===Number(get('direction')))
   changes.sort((a,b)=>get('order')==='time'?time(b.o)-time(a.o):get('order')==='rate'?Math.abs(b.pct)-Math.abs(a.pct):Math.abs(b.d)-Math.abs(a.d))
   const controls=chips('days',{'':'当日',7:'7日間',30:'30日間'})+chips('priceRange',{'':'全価格帯',low:'〜¥5,000',mid:'¥5,000〜2万',high:'¥2万〜'})+chips('direction',{'':'すべて','1':'値上がり','-1':'値下がり','0':'変動なし'})+chips('order',{'':'変動金額順',rate:'変動率順',time:'更新順'})
   if(n===49&&pick)return bar(1,'商品情報')+card(item(pick,offers(pick),true))+bar(2,'価格推移')+chart(pick,offers(pick).valid[0])+bar(3,'店舗別価格変更')+priceChanges(pick,period)+menu(route(6,{id:pick.id},true),'差益レーダー')+menu(route(4,{id:pick.id},true),'需要レーダー')+menu('market-alert.html?product='+encodeURIComponent(pick.id),'MARKET ALERTに登録')
   return fields()+controls+card(report('▲ '+counts[0]+'件　▼ '+counts[1]+'件','± '+counts[2]+'件'))+bar(1,'価格変動一覧')+card(changes.slice(0,limit).map(({p,o,previous,d,pct})=>menu(route(49,{id:p.id},true),`<div class="grow">${h(p.n)}<small>${shopLabel(o)}<br>${h(meta36(previous)?.observed||previous[5])} ${money(previous[2])} → ${h(atLabel(o))} ${money(o[2])}</small></div><b>${profit(d)}<small>${pct.toFixed(1)}%</small></b>`)).join(''))+more(changes.length)+note('現在は取得した最新買取表の確定価格（72時間を超えた価格は「MM/DD 時点」表示）。指定日の同一店舗・同条件の確定履歴がない場合は比較不可。')
 }

 function distribute(lines,fee){
   const count=sum(lines,l=>l.qty)
   check(count>0,'振り分け数量がありません')
   let used=0,previous=0
   for(const l of lines){
     used+=l.qty
     const share=Math.round(fee*used/count)
     l.expense=(l.expense||0)+share-previous;previous=share
   }
 }
 async function submitFlow(form){
   try{
     Object.assign(draft,Object.fromEntries(new FormData(form)))
     const d=draft,lines=selected(),n=page
     const evUrl=n===35?ltFeed().find(f=>f.id===get('event')):null
     const virtualPick=n===35&&!pick&&evUrl&&get('pick')!=='0'?ltVirtualPick(evUrl):null
     const flowPick=pick||virtualPick
     const flowProduct=flowPick?flowPick.id:(product||'')
     const file=form.querySelector('#proofFile')?.files?.[0]
     if(file) {
       const key=await addProof(file)
       check(n!==35||!ledger.reservations.some(x=>x.proof?.key===key.key&&x.product===flowProduct),'同じ原本と商品で登録済みです')
       d.proof=key
     }
     const tmp=structuredClone(ledger)
     if(n===45){
       const cost=num(num(d.raw)+num(d.gradingCost)+num(d.delivery)),amount=offers(pick).valid[0]?.[2]
       const net=amount==null?null:amount-num(d.saleCost)
       root.querySelector('#gradeResult').innerHTML=report('総原価',money(cost))+report('想定手取り',money(net))+report('参考利益',net==null?'未算出':profit(net-cost))+report('利益率（総原価基準）',net!=null&&cost?((net-cost)*100/cost).toFixed(1)+'%':'—')
       return
     }
     if(n===6){
       check(d.baseCost?.trim()!==''&&d.baseCost!=null,'仕入れ単価を入力してください')
       const qty=num(d.units,1),cost=num(num(d.baseCost)*qty),expense=num(d.charges)
       const manual=d.manualQuote?num(d.manualQuote,1):null
       const trial=manual?[0,1].filter(m=>!get('method')||get('method')===(m?'mail':'bring')).map(m=>{
         const fee=m?d.postage:d.travel
         const label='手動試算・'+(m?'郵送':'店頭')
         if(fee==='')return report(label,'経費未確認')
         const net=num(manual*qty)-cost-expense-num(fee)
         return report(label,'単価差益 '+profit(manual-Number(d.baseCost))+' × '+qty+'点<br>経費控除後 '+profit(net)+' ／ '+(cost?(100*net/cost).toFixed(1)+'%':'—'))
       }).join(''):''
       root.querySelector('#estimate').innerHTML=trial+(offers(pick).valid.map(o=>[0,1].filter(m=>(o[1]===2||o[1]===m)&&(!get('method')||get('method')===(m?'mail':'bring'))).map(m=>{
         const fee=m?d.postage:d.travel
         const dest=h(SHOPS[o[0]][0])+(m?' 郵送':' 店頭')
         if(fee==='')return report(dest,'経費未確認')
         const cap=meta36(o)?.limit
         if(Number(cap)>0&&qty>Number(cap))return report(dest,'買取上限超過')
         const net=qty*o[2]-expense-num(fee)
         return report(dest,'単価差益 '+profit(o[2]-Number(d.baseCost))+' × '+qty+'点<br>手取り '+money(net)+'<br>利益 '+profit(net-cost)+'<small>原価基準 '+(cost?((net-cost)*100/cost).toFixed(1)+'%':'—')+'</small>')
       }).join('')).join('')||'確定買取価格なし')
       return
     }
     if(n===8&&get('lot'))await save(db=>{
       const inv=db.inv[product],l=inv.lots.find(x=>String(x.id)===get('lot'))
       check(!l.sold&&!l.receipt&&!inv.plans.some(pl=>pl.alloc?.some(a=>a.lotId===l.id)),'連携済みロットは変更できません')
       check(!l.certs?.length||l.qty===+d.qty,'鑑定番号の個数と一致しません')
       check(!l.fees||l.extra===+d.extra,'費用明細があるため合計額の直接変更はできません')
       inv.history.unshift({t:todayISO(),text:'ロット #'+l.id+' 訂正',prior:structuredClone(l)})
       Object.assign(l,{qty:num(d.qty,1),unit:num(d.unit),extra:num(d.extra),src:d.src,date:d.date});num(lotCost(l))
     },7)
     if(n===9){
       d.chosenIds=new FormData(form).getAll('chosen')
       check(d.chosenIds.length,'商品を選択してください')
       const oldKey=draftKey
       let flow=get('flow')
       if(!flow||flow===String(page))flow=crypto.randomUUID()
       sessionStorage.setItem('cm44-flow-'+flow,JSON.stringify(d))
       if(oldKey!=='cm44-flow-'+flow)sessionStorage.removeItem(oldKey)
       location.assign(route(10,{flow},true))
       return
     }
     if(n===10){
       check(d.chosenIds?.length,'商品を選択してください')
       d.lines=d.chosenIds.map(id=>{
         check(byId.has(id),'商品照合保留')
         const raw=String(d['u'+id]??'').trim()
         const known=raw!==''
         const unit=known?num(raw):null
         const ex=String(d['ex'+id]??'').trim()
         return {id,qty:num(d['q'+id],1),unit,unitKnown:known,extra:ex===''?0:num(ex),src:String(d['s'+id]??'').trim(),date:d['d'+id]||todayISO(),memo:String(d['st'+id]??'').trim()}
       })
       check(d.lines.length,'数量を入力してください')
       step(11)
       return
     }
     if(n===11){
       check(lines.length,'選択なし')
       const proof=d.proof
       await save(db=>lines.forEach(l=>{
         const p=byId.get(l.id)
         check(p,'商品照合保留')
         addLot(db,p,{...l,proof:l.proof||proof,fees:l.fees||{},extra:l.extra||0})
         if(l.unitKnown===false){const lot=db.inv[l.id].lots.at(-1);lot.unitKnown=false;if(!lot.memo)lot.memo='原価不明'}
       }),7,{real:true})
       return
     }
     if(n===51){
       const id=d.selId||get('id')||''
       const sp=byId.get(id)
       check(sp&&!sp.masterOnly,'商品を選択してください')
       d.selId=id
       if(d.stFor!==id){
         for(const k of ['stCompany','stGrade','stBuy','stCond','stCase','cert','memo','qty','unit','shipping','fee','grading','extra','date','src','costUnknown','expenseUnknown','proof'])delete d[k]
         d.stFor=id
       }
       stEnsureFlow(52,{id})
       return
     }
     if(n===52){
       const graded=['psa','ars'].includes(pick.y)
       const rid=get('rid')&&draft.receiptKey
       if(graded){
         check(['PSA','ARS'].includes(d.stCompany),'鑑定会社を選択してください')
         check(d.stGrade&&String(d.stGrade).startsWith(d.stCompany),'グレードを選択してください')
       }else{
         check(d.stCond&&d.stCond!=='','商品状態を選択してください')
       }
       const qty=num(d.qty,1)
       if(d.cert&&String(d.cert).trim()){const ids=String(d.cert).trim().split(/\s+/);check(ids.length===qty&&new Set(ids).size===ids.length,'鑑定番号の件数・重複を確認してください')}
       for(const k of fees)num(d[k])
       if(d.costUnknown===true&&!rid)num(costs())
       else num(qty*num(d.unit)+costs())
       stEnsureFlow(53,{})
       return
     }
     if(n===53){
       if(stSubmitting)return
       check(pick&&!pick.masterOnly,'商品照合保留')
       const qty=num(d.qty,1)
       for(const k of fees)num(d[k])
       const rid=!!(get('rid')&&d.receiptKey)
       const costUnknown=d.costUnknown===true&&!rid
       const unit=costUnknown?null:num(d.unit)
       num(costUnknown?costs():qty*unit+costs())
       if(d.cert&&String(d.cert).trim()){const ids=String(d.cert).trim().split(/\s+/);check(ids.length===qty&&new Set(ids).size===ids.length,'鑑定番号の件数・重複を確認してください')}
       stSubmitting=true
       if(!rid){
         const graded=['psa','ars'].includes(pick.y)
         const lot={...d,unit,extra:costs(),fees:Object.fromEntries(fees.map(k=>[k,+d[k]])),unitKnown:!costUnknown,feesUnknown:d.expenseUnknown===true,cond:graded?'':(d.stCond||''),company:graded?(d.stCompany||''):'',grade:graded?(d.stGrade||''):'',case:graded?(d.stCase||''):'',buyMode:graded?(d.stBuy||''):''}
         try{await save(db=>addLot(db,pick,lot),7,{real:true})}finally{stSubmitting=false}
         return
       }
     }
     if([15,18].includes(n)){
       delete d.original;d.lines=owned.filter(p=>+d['q'+p.id]>0&&(!product||p.id===product||n===15||n===18)).map(p=>{
         const line={id:p.id,qty:num(d['q'+p.id],1)}
         return {...line,...allocation(tmp,line)}
       })
       check(d.lines.length,'売却数量を入力してください');step(n+1)
     }
     if(n===20){
       delete d.original
       const nextLines=owned.filter(p=>+d['q'+p.id]>0&&(!product||p.id===product)).map(p=>{
         const line={id:p.id,qty:num(d['q'+p.id],1)}
         return {...line,...allocation(tmp,line)}
       })
       for(const m of (Array.isArray(d.msManual)?d.msManual:[])){
         const qty=num(m.qty,1)
         check(String(m.name||'').trim(),'手動追加の商品名を入力してください')
         nextLines.push({id:m.id,manual:true,name:String(m.name).trim(),qty,cost:m.cost===''||m.cost==null?null:num(m.cost),breakdown:[]})
       }
       const sig=nextLines.map(l=>l.id+':'+l.qty).join(',')
       if(d.msSig!==sig){for(const k of Object.keys(d))if(/^(mq_|mp_)/.test(k))delete d[k]}
       d.msSig=sig;d.lines=nextLines;delete d.msDone
       check(d.lines.length,'売却数量を入力してください');step(21)
     }
     if(n===16&&get('plan')){
       d.lines=lines.map((l,i)=>({...l,price:num(d['price'+i]),expense:num(d['expense'+i]),payment:d['payment'+i]}))
       step(17)
     }else if(n===16){
       d.lines=lines.map((l,i)=>({...l,price:num(d['price'+i]),dest:d.dest,method:d.method,expense:0}))
       distribute(d.lines,num(d.expense));step(17)
     }
     if(n===17){
       check(lines.length&&d.date,'明細なし')
       check(!get('plan')||!sales.some(x=>x.s.plan===get('plan')),'登録済みプランです')
       await save(db=>lines.forEach(l=>{
         const actual=allocation(db,l)
         check(actual.cost===l.cost&&JSON.stringify(actual.breakdown)===JSON.stringify(l.breakdown),'原価変更のため再確認してください')
         const inv=db.inv[l.id]
         inv.sales.push({id:++db.saleSeq,when:d.date,date:d.date,method:methods[l.method],dest:l.dest,qty:l.qty,amount:num(l.qty*l.price),expense:l.expense,payment:l.payment||d.payment,plan:get('plan')||null,transaction:get('flow'),proof:d.proof,memo:d.memo||'',paymethod:d.paymethod||'',...actual})
         inv.history.unshift({t:todayISO(),text:'売却 '+l.qty+'点'})
       }),26)
     }
     if(n===21){msSubmit21(d,tmp)}
     if(n===22||n===24)step(n+1)
     if(n===23){msSubmit23(d)}
     if(n===25&&get('plan')){
       const plan=ledger.savedPlans[+get('plan')]
       check(plan?.length,'プラン未取得')
       d.lines=plan.map(l=>{
         const actual=allocation(tmp,l)
         check(JSON.stringify(actual.breakdown)===JSON.stringify(l.breakdown),'対象ロットが変更されました。再度振り分けてください')
         return {...l,...actual}
       })
       step(16)
     }else if(n===25){await msSubmit25(d)}
     if(n===35){
       check(flowPick&&!flowPick.masterOnly,'商品照合保留')
       const method=d.method||'店頭予約'
       d.method=method
       d.store=String(d.store||'').trim()
       check(d.store,'店舗を入力してください')
       check(/^\d{4}-\d{2}-\d{2}$/.test(String(d.date||'')),'予約日を入力してください')
       const qty=num(d.qty,1),unit=num(d.unit,1),paid=num(d.paid)
       check(paid<=num(qty*unit),'内金が総額を超えています')
       const paidTxt=paid?'内金 '+money(paid):'予約登録（内金なし）'
       const eventId=String(get('event')||ltAutoGet()||d.eventId||'').trim()
       const extra=flowPick.virtual?{title:flowPick.t||title||'',productY:flowPick.y}:{}
       await save(db=>{
         check(!db.reservations.some(r=>r.store===d.store&&r.number===d.number&&r.product===flowProduct&&(d.number||r.date===d.date)),'同一予約の可能性があります')
         db.reservations.push({...d,...extra,eventId:eventId||undefined,key:started(),product:flowProduct,name:flowPick.n,qty,unit,paid,receipts:[],refundDue:0,status:method==='抽選応募'?'抽選待ち':'予約済み',log:[{date:d.date,text:paidTxt}]})
       },34)
     }
     if(n===39&&d.mode==='stock'&&current&&byId.get(current.product)){
       check(current&&active(current)&&current.status!=='抽選待ち','処理済みです')
       check(num(d.qty,1)<=current.qty&&num(d.credit)<=Math.min(d.unit*d.qty,current.paid)&&current.paid-d.credit<=(current.qty-d.qty)*current.unit,'数量または内金を確認してください')
       Object.assign(d,{src:current.store,date:todayISO(),receivedQty:d.qty,receivedUnit:d.unit,receiptKey:current.key,priorQty:current.qty,priorPaid:current.paid})
       step(52,{id:current.product});return
     }
     if(n===36&&d.action==='delete'&&get('rid')){
       await save(db=>{
         const r=db.reservations.find(x=>x.key===get('rid'))
         check(r,'対象の登録が見つかりません')
         check(!(r.receipts&&r.receipts.length),'在庫へ引き継ぎ済みの受取履歴があるため削除できません')
         db.reservations=(db.reservations||[]).filter(x=>x.key!==r.key)
       },34)
       return
     }
     if(n===36||n===39||n===53&&get('rid'))await save(db=>{
       const r=db.reservations.find(r=>r.key===get('rid'))
       check(r&&(active(r)||n===36&&r.refundDue&&d.action==='refund'),'処理済みです')
       let text=d.action
       if(n===39||n===53){
         if(n===53)check(r.product===product&&d.mode==='stock'&&d.receiptKey===r.key&&r.qty===d.priorQty&&r.paid===d.priorPaid&&d.receivedQty===d.qty&&d.receivedUnit===d.unit&&d.src===r.store,'受取情報が変わりました。予約詳細からご確認ください')
         const qty=num(d.qty,1),unit=num(d.unit),credit=num(d.credit),cost=num(qty*unit)
         check(r.status!=='抽選待ち'&&qty<=r.qty&&credit<=Math.min(cost,r.paid)&&r.paid-credit<=(r.qty-qty)*r.unit,'数量または内金充当額を確認してください')
         r.qty-=qty;r.paid-=credit
         const stockMode=d.mode==='stock'&&!!byId.get(r.product)
         r.receipts.push({qty,unit,cost,credit,paid:cost-credit,mode:stockMode?'stock':'record',date:todayISO()})
         if(!r.qty)r.status='購入完了'
         if(stockMode)addLot(db,byId.get(r.product),{qty,unit,date:todayISO(),src:r.store,extra:costs(),receipt:get('flow'),proof:d.proof,cert:d.cert,memo:d.memo,fees:Object.fromEntries(fees.map(k=>[k,+d[k]])),unitKnown:true,feesUnknown:d.expenseUnknown===true,cond:d.stCond||'',company:d.stCompany||'',grade:d.stGrade||'',case:d.stCase||'',buyMode:d.stBuy||''})
         text='受取 '+qty+'点　今回支払 '+money(cost-credit)
       }else if(d.action==='refund'){
         const value=num(d.value,1)
         check(value<=r.refundDue,'返金予定額を超えています')
         r.refundDue-=value;text='返金完了 '+money(value)
       }else if(d.action==='resize'){
         const qty=num(d.value,1)
         num(qty*r.unit)
         r.refundDue=Math.max(0,r.paid-qty*r.unit)
         r.paid-=r.refundDue
         text='残り数量 '+r.qty+'点 → '+qty+'点';r.qty=qty
       }else if(d.action==='pay'){
         const amount=num(d.value,1);check(amount<=balance(r),'残額を超えています');r.paid+=amount;text='追加支払 '+money(amount)
       }else if(d.action==='edit'){
         const u=num(d.unit,1);num(u*r.qty)
         r.unit=u
         if(String(d.store||'').trim())r.store=String(d.store).trim()
         if('number'in d)r.number=d.number||''
         if('date'in d)r.date=d.date||''
         for(const k of ['release','result','due','deadline','pickup'])if(k in d)r[k]=d[k]||''
         if('paymethod'in d)r.paymethod=d.paymethod||''
         if('creditScope'in d)r.creditScope=d.creditScope||''
         if('memo'in d)r.memo=d.memo||''
         text='予約内容を編集'
       }else{
         r.status=d.action==='cancel'?'キャンセル':d.action
         if(!active(r)&&r.paid){r.refundDue=r.paid;text+='　返金予定 '+money(r.paid);r.paid=0}
       }
       r.log.push({date:todayISO(),text})
     },n===36?36:34,n===36?{params:{rid:get('rid'),flow:started()}}:n===53?{real:true}:{})
     if(n===40){
       const notify={on:d.notifyOn!=='off',start:d.notifyStart||'atstart',end:d.notifyEnd||'prev1h',result:d.notifyResult||'both',release:d.notifyRelease||'both',limit:d.notifyLimit||'three',change:d.notifyChange||'on'}
       const integrations={gmail:d.intGmail==='on',icloud:d.intIcloud==='on',calendar:d.intCalendar==='on'}
       await save(db=>{db.settings={...(db.settings||{}),area:d.area||'愛知',stores:d.stores||'',titles:d.titles||'',notify,integrations}},40,{params:{flow:started(),saved:'1'}})
     }
   }catch(e){alert(e.message)}finally{if(page===53)stSubmitting=false}
 }
 app.addEventListener('input',e=>{
   if(e.target.id==='saleSearch'){
     const q=e.target.value.normalize('NFKC').toLowerCase()
     app.querySelectorAll('.flow .card').forEach(el=>el.hidden=!el.textContent.normalize('NFKC').toLowerCase().includes(q));return
   }
   const f=e.target.closest('.flow')
   if(!f)return
   if(page===9)draft.chosenIds=new FormData(f).getAll('chosen')
   const data=Object.fromEntries(new FormData(f))
   Object.assign(draft,data);sessionStorage.setItem(draftKey,JSON.stringify(draft))
   if(page===10&&e.target.closest&&e.target.closest('.bkQtyRow'))bkSyncStep2()
   const output=f.querySelector('output')
   if(output)output.textContent=Object.values(data).length&&[data.qty,data.unit,...(page===52?fees.map(k=>data[k]):[data.credit??data.paid])].every(v=>v!=='')?money(data.qty*data.unit+(page===52?sum(fees,k=>+data[k]):-(data.credit??data.paid))):'未入力'
 })


 app.addEventListener('change',e=>{
   if(page===9&&e.target.matches&&e.target.matches('input[name="chosen"]')){
     const f=e.target.closest('form.flow')
     if(f)draft.chosenIds=new FormData(f).getAll('chosen')
     try{sessionStorage.setItem(draftKey,JSON.stringify(draft))}catch{}
     bkSyncSel()
   }
 })
 history.scrollRestoration='manual'
 addEventListener('pagehide',()=>history.replaceState({limit,y:scrollY},''))
 limit=history.state?.limit||limit
 batchInitFromHash()
 render()
 batchToastOnLoad()
 if(batchState)syncBatchModal()
 addEventListener('hashchange',()=>{if(/(?:^#|&)import=/.test(location.hash)){batchInitFromHash();if(batchState&&!batchModalEl)syncBatchModal()}})
 if(page===39)app.querySelector('.flow input')?.dispatchEvent(new Event('input',{bubbles:true}))
 const restoreScroll=()=>requestAnimationFrame(()=>scrollTo(0,history.state?.y||0))
 if(root.querySelector('link').sheet)restoreScroll()
 else root.querySelector('link').onload=restoreScroll
 addEventListener('pageshow',e=>{if(e.persisted){if(localStorage.getItem(preview)!==snapshot)location.reload();else if(page===49&&!pick){alertCache=null;alertMovesCache=null;render()}}})
 function updateHints(){
   if(![16,21].includes(page)||get('plan')&&page===16)return
   const lines=page===21&&draft.original?draft.original:selected()
   for(const el of app.querySelectorAll('[data-offer]')){
     const k=el.dataset.offer,i=el.dataset.line,p=byId.get(lines[i]?.id)
     const field=name=>app.querySelector('[name="'+name+k+'"]')
     const method=field('method').value,dest=field('dest').value.trim()
     el.replaceChildren()
     if(!p||method==='flea')continue
     const region=field('area')?.value||'愛知',area=region==='全国'?'':region
     const x=R3Prices.offers(p,{method,area})
     const rows=[...x.valid,...x.refs].filter(o=>!dest||SHOPS[o[0]][0]===dest)
     if(!rows.length){el.textContent='該当価格なし';continue}
     for(const o of rows){
       const node=document.createElement('details'),confirmed=x.valid.includes(o)
       node.innerHTML='<summary>'+h(SHOPS[o[0]][0])+' '+money(o[2])+(confirmed?' 確定':' 参考')+'</summary>'+shopQuotes({valid:confirmed?[o]:[],refs:confirmed?[]:[o]})
       if(confirmed&&page===21){
         const b=document.createElement('button')
         b.type='button';b.textContent='見積単価に反映'
         b.onclick=()=>{
           if(!R3Prices.offers(p,{method,area}).valid.includes(o))return updateHints()
           field('dest').value=SHOPS[o[0]][0]
           app.querySelector('[name="price'+k+i+'"]').value=o[2]
           updateHints()
         }
         node.append(b)
       }
       el.append(node)
     }
   }
 }
 app.addEventListener('change',e=>{if(/^(dest|method|area)/.test(e.target.name))updateHints()})
 addEventListener('cm-shared-prices',updateHints)
 setInterval(()=>{if(!document.hidden)updateHints()},60000)
 const refreshQuotes=()=>{
   if(archiveMode||get('sources'))return
   if(page===6&&pick&&app.querySelector('.pdWrap')){
     if(document.hidden||root.activeElement?.matches('input,select'))return
     const y=scrollY
     render()
     scrollTo(0,y)
     return
   }
   if(page===11&&app.querySelector('.flow')&&!document.hidden){render();return}
   if(document.hidden||root.activeElement?.matches('input,select')||app.querySelector('.flow'))return
   if([1,2,3,4,5,7,8,19,42,43,44,45,46,47,48,49,57].includes(page)){
     const queryInput=app.querySelector('input[type=search]'),typed=queryInput?.value
     const y=scrollY
     const offsets=[...app.querySelectorAll('.chips')].map(e=>e.scrollLeft)
     render()
     app.querySelectorAll('.chips').forEach((e,i)=>e.scrollLeft=offsets[i]||0)
     if(queryInput&&app.querySelector('input[type=search]'))app.querySelector('input[type=search]').value=typed
     scrollTo(0,y)
   }
 }
 addEventListener('cm-price-status',()=>{const el=root.querySelector('#syncInfo');if(el)el.textContent=(page===1?homeSyncInfo():scopeInfo())+(window.CM6Archive?.failed?' ／ 履歴保存失敗':'')})
 addEventListener('cm6-history',()=>{if(archiveMode&&!root.activeElement)render()})
 addEventListener('cm-shared-prices',refreshQuotes)
 document.addEventListener('visibilitychange',refreshQuotes)
 setInterval(refreshQuotes,60000)
}

