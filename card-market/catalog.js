'use strict';
const params=new URLSearchParams(location.search),regions=['愛知','大阪','東京','通販'],shortTitles={pokemon:'ポケカ',one_piece:'ワンピ',dragon_ball:'DB',union_arena:'UA',yu_gi_oh:'遊戯王'};
let title=Object.hasOwn(names,params.get('t'))?params.get('t'):'pokemon',mode='market',area=regions.includes(params.get('area'))?params.get('area'):'愛知',trend='all',limit=25,results=[],selected=null,period=0,tab=0,groups=[];
const type=()=>$('type').value,scope=r=>Q.inArea(r,area);
const starred=()=>new Set(JSON.parse(localStorage.getItem('cm-box-stars-v1')||'[]'));
let favorites=starred();
function star(g){
 let on=favorites.has(g.key);return '<button class="favorite '+(on?'filled':'')+'" aria-label="お気に入り '+h(g.name)+'" aria-pressed="'+on+'">'+icon('star')+'</button>'
}
function toggle(g){
 favorites=starred();if(favorites.has(g.key))favorites.delete(g.key);else favorites.add(g.key);
 try{localStorage.setItem('cm-box-stars-v1',JSON.stringify([...favorites]))}catch{favorites=starred();alert('お気に入りを保存できません。空き容量を確認してください。')}
 if($('sheet').open)setStar(g);
 render()
}
function setStar(g){$('star').innerHTML=icon('star');$('star').classList.toggle('filled',favorites.has(g.key));$('star').setAttribute('aria-pressed',favorites.has(g.key));$('star').onclick=()=>toggle(g)}
function buttons(id,opts,val,fn){
 $(id).replaceChildren();
 for(let [v,n] of Object.entries(opts)){
  let b=document.createElement('button');b.type='button';b.innerHTML=n;b.className=v+(val===v?' on':'');b.dataset.value=v;b.setAttribute('aria-pressed',val===v);b.onclick=()=>{fn(v);limit=25;render()};$(id).append(b)
 }
}
function series(){
 groups=groupsFor(title,type());
 for(const [id,txt,vs] of [['years','全年度',groups.map(g=>g.year)],['series','すべて',groups.flatMap(g=>g.sets)]]){
  const opts=[...new Set(vs.filter(Boolean))].sort((a,b)=>id==='years'?b.localeCompare(a):a.localeCompare(b,'ja'));
  $(id).replaceChildren(new Option(txt,''),...opts.map(s=>new Option(s,s)));
 }
}
function delta(c,full=false){
 if(c.delta===null)return '—';
 const sig=c.percent>0?'+':c.percent<0?'−':'±';
 return (full?'':c.delta>0?'↑ ':c.delta<0?'↓ ':'')+diff(c.delta)+(full?' ('+sig+Math.abs(c.percent).toFixed(1)+'%)':'')
}
function displayRows(pool){
 const now=Date.now();
 const rows=pool.filter(r=>r.price>0&&r.stamp>0&&r.stamp<=now&&!r.superseded&&!r.issue&&!r.conflict&&!r.board&&!r.eligible)
  .sort((a,b)=>b.stamp-a.stamp);
 for(const r of rows){
  const age=now-r.stamp;
  const status=channels.inspect(r,r.shopName,r.oldRegion||shop(r)?.region);
  const clash=rows.some(x=>x.stamp===r.stamp&&x.shopName===r.shopName&&x.unit===r.unit&&x.condition===r.condition&&x.method===r.method&&x.price!==r.price);
  if(clash)continue;
  const current=age<259200000&&!status.blocked&&!r.old&&!r.archive&&!r.closed&&r.accept!==2&&!['受付終了','受付前','期限切れ','受付停止','休業中'].includes(r.label);
  return {price:r.price,label:(current?'参考':'履歴')+' '+dayName(r.stamp)+' '+r.shopName,current};
 }
}
function listing(g,i){
 let first=g.cols.find(c=>c.delta!==null);
 return '<article class="line" data-index="'+i+'"><button class="openProduct" aria-label="'+h(g.name)+'">'+imageOf(g.items)+'<span class="bodyline"><span class="linehead"><strong>'+h(g.name)+'</strong>'+(first?'<span class="badge '+tone(first.delta)+'">'+delta(first)+'</span>':'')+'</span>'+g.cols.map((c,k)=>{
  const last=c.series.at(-1);
  return '<span class="quoteLine"><span class="pill c'+k+'">'+c.unit+'</span><span class="value"><b>'+(c.pick?yen(c.pick.price):c.saved?yen(c.saved.price):'—')+'</b><small>'+h(c.pick?c.pick.shopName:c.saved?c.saved.label:!last?'未取得':'履歴のみ')+'</small></span><span class="mini">'+spark(c)+(first!==c&&c.delta!==null?'<small class="'+tone(c.delta)+'">'+diff(c.delta)+'</small>':'')+'</span></span>'
 }).join('')+(g.other?'<span class="quoteLine"><span>別条件</span><span class="value"><b>'+yen(g.other.price)+'</b><small>'+h(g.other.label)+'</small></span></span>':'')+'</span></button>'+star(g)+'</article>'
}
function render(){
 document.body.dataset.title=title;
 $('main').hidden=!['market','profit'].includes(mode);

 $('headline').textContent=({box:'BOX',single:'SINGLE',graded:'PSA/ARS',pack:'PACK'})[type()]+' MARKET';
 $('sub').textContent=types[type()]+' 買取相場一覧';
 $('q').placeholder=type()==='box'?'BOX名で検索（例：'+({pokemon:'アビスアイ',one_piece:'決戦の刻',dragon_ball:'CROSS FORCE',union_arena:'キングダム',yu_gi_oh:'CHAOS ORIGINS'})[title]+'）':'商品名・カード番号で検索';
 buttons('areas',Object.fromEntries(regions.map((r,i)=>[r,icon(i===3?'mail':'pin')+(r==='愛知'?'愛知県':r)])),area,v=>area=v);
 buttons('titles',shortTitles,title,v=>{title=v;series();$('q').value='';trend='all'});
 buttons('trends',{all:'すべて',up:'上昇',flat:'横ばい',down:'下落'},trend,v=>trend=v);
 const q=norm($('q').value),year=$('years').value,set=$('series').value;
 $('filter').classList.toggle('active',!!(year||set||$('only').checked));
 results=[];
 for(const g of groups){
  if($('only').checked&&!favorites.has(g.key)||year&&year!==g.year||set&&!g.sets.includes(set))continue;
  if(q&&!norm(g.name+g.sets.join(' ')).includes(q)&&!g.items.some(p=>norm([p.n,p.c,p.r,p.g,p.company].join(' ')).includes(q)||rows(p).some(r=>norm(shop(r).name).includes(q))))continue;
  let {cols,pool}=Q.prices(g.p,g.items,scope);
  if($('ceiling').value!==''&&pool.some(r=>!r.old&&!r.archive&&r.price>+$('ceiling').value&&Date.now()-r.stamp<259200000))continue;
  for(const c of cols)if(!c.pick)c.saved=displayRows(pool.filter(r=>r.unit===c.unit));
  const other=displayRows(pool.filter(r=>!cols.some(c=>c.unit===r.unit)));
  const observed=cols.some(c=>c.saved?.current)||other?.current;
  if(!observed&&!q&&!year&&!set&&!$('only').checked&&!$('includeOld').checked&&!cols.some(c=>c.pick||c.saved)&&!other)continue;
  if(trend!=='all'&&!cols.some(c=>tone(c.delta)===trend))continue;
  const live=cols.some(c=>c.pick),hist=cols.some(c=>c.series.length);
  results.push({...g,cols,pool,live,hist,observed,other})
 }
 results.sort((a,b)=>Number(b.live)-Number(a.live)||Number(b.observed)-Number(a.observed)||Number(b.img&&b.hist)-Number(a.img&&a.hist)||Number(b.img)-Number(a.img)||Number(b.hist)-Number(a.hist)||b.release.localeCompare(a.release)||b.year.localeCompare(a.year)||a.name.localeCompare(b.name,'ja'));
 $('summary').textContent=area+' '+results.length+'商品　72時間内の掲載 '+results.filter(x=>x.live).length+'商品　参考のみ '+results.filter(x=>!x.live&&x.observed).length+'商品';
 $('list').innerHTML=results.slice(0,limit).map(listing).join('')||'<p class="empty">条件に合う確定掲載なし</p><button class="chip" id="showSaved">履歴・未取得も表示</button>';
 if($('showSaved'))$('showSaved').onclick=()=>{$('includeOld').checked=true;render()};$('more').hidden=results.length<=limit
}
function showChart(g){
 const off=new Set();
 function plot(){
  $('plot').innerHTML=chart(g.cols,period,off);
  $('legend').innerHTML=g.cols.map((c,i)=>'<button data-i="'+i+'" aria-pressed="'+!off.has(i)+'"><i style="background:'+lineColors[i]+'"></i>'+c.unit+'</button>').join('');
  $('legend').querySelectorAll('button').forEach(b=>b.onclick=()=>{let i=+b.dataset.i;if(off.has(i))off.delete(i);else if(off.size<g.cols.length-1)off.add(i);plot()})
 }
 function changePeriod(i){
  period=i;$('period').replaceChildren();
  periods.forEach((p,j)=>{let b=document.createElement('button');b.textContent=p;b.className=period===j?'on':'';b.setAttribute('aria-pressed',period===j);b.onclick=()=>changePeriod(j);$('period').append(b)});
  plot()
 }
 changePeriod(period)
}
function sellerTable(g){
 const unique=new Set();
 let arr=g.pool.filter(v=>!v.old&&!v.archive&&(v.board||v.eligible)&&g.cols.some(c=>c.unit===v.unit&&c.pick)).sort((a,b)=>b.price-a.price).filter(v=>{
 let key=norm(v.shopName)+'|'+v.unit;if(unique.has(key))return false;unique.add(key);return true});
 return arr.length?arr.map((r,i)=>'<div class="shopLine"><span>'+(!i?icon('crown'):'')+h(r.shopName)+'</span><span class="pill c'+g.cols.findIndex(c=>c.unit===r.unit)+'">'+r.unit+'</span><b>'+yen(r.price)+'</b></div>').join(''):'<p class="empty">72時間以内の確定掲載なし</p>'
}
function source(v){
 const extra=channels.inspect(v,v.shopName,v.oldRegion||shop(v).region).label;
 return '<article><b>'+h(v.shopName)+'</b>　'+yen(v.price)+'<small>'+h([v.unit,marketDB.method[v.method],v.condition,v.label,extra,v.conflict?'競合保留':'',v.issue?'照合待ち':''].filter(Boolean).join(' ・ '))+'</small><small>更新 '+(v.archive?dayName(v.stamp):dated(v.stamp))+(v.checked?' ／ 確認 '+dated(v.checked):'')+' JST</small>'+(/^https?:\/\//.test(v.url)?'<a href="'+h(v.url)+'" target="_blank" rel="noopener noreferrer">取得元 ↗</a>':'出典未確認')+'</article>'
}
function detail(g,newTab=0){
 if(!selected||g.key!==selected.key)period=0;
 selected=g;tab=newTab;const {items,p,cols,pool:rr}=g,held=items.filter(x=>ledger(x.id).length);
 const valid=rr.filter(v=>v.eligible&&cols.some(c=>c.unit===v.unit)&&!/らいおん/.test(v.shopName)),fee=['仕入れ単価','数量','送料','手数料合計','交通費','梱包費'];
 let action=held[0]||items.find(x=>x.id.startsWith('product_'))||p;
 const board=rr.find(r=>r.board),locationName=area==='愛知'?'愛知県':area;
 const verified=title==='pokemon'?({'30th CELEBRATION':['M6a',360,'https://www.30th.pokemon-card.com/product/m6a'],'ハドウシーカー':['M7',200,'https://www.pokemon-card.com/ex/m7/']})[g.name]:null;
 const hero='<div class="hero">'+imageOf(items)+'<div><h2>'+h(g.name)+'</h2><span class="titleText">'+names[title]+'</span><div class="tags"><span>'+types[p.y]+'</span>'+(g.code?'<span>'+h(g.code)+'</span>':'')+'</div><small>発売日：'+h(g.release.replaceAll('-','/')||(g.year?g.year+'年':'未確認'))+(verified&&g.code===verified[0]?'　<a style="color:inherit" target="_blank" rel="noopener" href="'+verified[2]+'">定価 '+yen(verified[1])+'/パック</a>':'　定価：未確認')+'</small></div></div>';
 const tabs='<nav class="segment" id="tabs">'+['相場','店舗比較','差益計算','価格履歴'].map((v,i)=>'<button class="'+(i===tab?'on':'')+'" data-i="'+i+'">'+v+'</button>').join('')+'</nav>';
 const cards='<div class="prices">'+cols.map((c,i)=>'<article class="c'+i+'"><span>'+c.unit+(c.unit==='シュリあり'?'（未開封）':'')+'</span><b>'+yen(c.pick?.price??c.saved?.price)+'</b><strong class="'+tone(c.delta)+'">'+delta(c,true)+'</strong><small>'+h(c.pick?c.pick.shopName+' ・ '+(c.pick.board?'公式表':'受付中'):c.saved?.label||'確定掲載なし')+'</small></article>').join('')+'</div>';
 const refGroups=new Map();
 for(const v of rr){
  if(v.superseded||v.board||v.eligible)continue;
  const key=JSON.stringify([norm(v.shopName),v.unit,v.method,v.condition]);
  const list=refGroups.get(key);
  if(!list||v.stamp>list[0].stamp)refGroups.set(key,[v]);
  else if(v.synced&&list[0].synced&&v.stamp===list[0].stamp&&v.url===list[0].url&&v.p===list[0].p&&!list.some(r=>r.price===v.price))list.push(v)
 }
 const refs=[...refGroups.values()].flatMap(list=>list.length===1?list:list.map(v=>({...v,conflict:true}))).filter(v=>$('ceiling').value===''||v.price<=+$('ceiling').value);
 const status=r=>channels.inspect(r,r.shopName,r.oldRegion||shop(r).region);
 const rank=r=>Number(status(r).blocked)*10+Number(r.method==='unknown')*3+Number(r.unit==='不明');
 refs.sort((a,b)=>rank(a)-rank(b)||b.stamp-a.stamp||(b.checked||0)-(a.checked||0)||b.price-a.price);
 const recent=refs.filter(r=>Date.now()-r.stamp<259200000),older=refs.filter(r=>Date.now()-r.stamp>=259200000);
 const compact=r=>'<div class="shopLine"><span>'+h(r.shopName)+'</span><span class="pill">'+h(r.unit==='不明'?'状態不明':r.unit)+'</span><b>'+yen(r.price)+'</b><small style="grid-column:1/-1">'+h(dayName(r.stamp)+' ／ '+(r.method==='unknown'?'方法未確認':marketDB.method[r.method]||'')+' ／ '+status(r).label)+'</small></div>';
 const table='<div class="heading"><h3>主要店舗の買取価格（'+locationName+'）</h3>'+(tab===0?'<button id="seeShops">すべて見る ›</button>':'')+'</div><div class="rank">'+sellerTable(g)+'</div>'+
 (recent.length?'<h3>その他の掲載額・最高額の対象外</h3><div class="rank" id="local-rows">'+(tab===0?recent.slice(0,4):recent).map(compact).join('')+'</div>':'')+
 (older.length?'<details '+(tab===1?'open':'')+'><summary>過去の店舗別記録（'+older.length+'件）</summary>'+older.map(compact).join('')+'</details>':'');
 const note='<article class="note"><h3>'+icon('note')+'相場メモ</h3>'+(board?h('ホムラ栄 ・ '+(area==='通販'?'郵送申込 11:00〜19:00':board.label)+'。公式表の掲載額で、予約・査定条件があります。'):g.live?'同じ地域・状態の掲載最高額を比較しています。':'現在の確定額なし。過去の実測値は価格履歴で確認できます。')+'</article>';
 const references='<details><summary>買取条件・更新日時・取得元</summary>'+(verified?'<p>公式パック画像・単価。BOX定価は未確認です。</p>':'')+(board?'<p>'+h(board.terms)+'</p>':'')+(rr.map(source).join('')||'<p>取得記録なし</p>')+'</details>';
 const history='<h3>価格履歴（'+locationName+'）</h3><small>鮮度切れは最高買取価格から除外しています。</small>'+(rr.slice().sort((a,b)=>b.stamp-a.stamp).map(source).join('')||'<p>価格履歴なし</p>');
 const graph='<div id="period" class="segment"></div><div id="plot"></div><nav id="legend"></nav>';
 const calc='<details class="forms" id="profitPanel" '+(tab===2?'open':'')+'><summary>純利益計算</summary>'+
 '<form id="calc"><select id="buyer"><option value="">未確認の売却単価を入力</option>'+valid.map((r,i)=>'<option value="'+i+'">'+h(shop(r).name)+' '+yen(r.price)+' '+h(r.condition)+'</option>').join('')+'</select><input id="sell" type="number" min="1" required placeholder="売却単価"><div class="cols">'+fee.map((k,i)=>'<label>'+k+'<input required type="number" inputmode="numeric" min="'+(i===1?1:0)+'" id="f'+i+'" value="'+(i===1?'1':'')+'"></label>').join('')+'</div><button class="gold">純利益を計算</button><output id="net"></output></form></details>';
 const management='<details class="forms"><summary>在庫・売却・管理</summary><select id="stockItem" aria-label="商品状態"></select><a id="inventory">在庫・複数店舗売却 ›</a> <a href="price-intake.html">価格を登録</a></details>';
 $('detail').innerHTML=hero+tabs+(tab===0?cards+graph+table+note+references:tab===1?table+references:tab===3?history:'')+calc+management;
 $('tabs').querySelectorAll('button').forEach(b=>b.onclick=()=>detail(g,+b.dataset.i));
 if(tab===0){showChart(g);$('seeShops').onclick=()=>detail(g,1)}
 setStar(g);
 const select=$('stockItem'),targets=new Map();
 for(const v of [action,...held,...items].filter(x=>x.id.startsWith('product_')||ledger(x.id).length)){
  const key=[types[v.y],v.cond||'状態未記載',v.s,v.company,v.g].filter(Boolean).join(' ・ ');
  if(!targets.has(key))targets.set(key,v)
 }
 for(const k of targets.keys())select.add(new Option(k,k));
 const update=()=>{action=targets.get(select.value);select.hidden=!action;$('inventory').href=action?'market.html?product='+encodeURIComponent(action.id):'market.html?mode=stock'};
 select.onchange=update;update();
 $('buyer').onchange=()=>{$('sell').value=valid[$('buyer').value]?.price||'';$('sell').readOnly=!!$('buyer').value};
 $('calc').oninput=()=>$('net').textContent='';
 $('calc').onsubmit=e=>{e.preventDefault();let [buy,n,...fees]=fee.map((_,i)=>+$('f'+i).value),sale=+$('sell').value,r=valid[$('buyer').value],net=costs(sale,buy,n,fees);
 $('net').className=net>0?'positive':'';$('net').textContent=(r&&current(r)&&sale===r.price?'買取確認済み・仕入れ要確認':'未確認候補')+(buy<=320&&p.y==='single'?' ｜ 低額重点':'')+'　純利益 '+net+' 円　目標まで '+Math.max(0,1000-net)+' 円'};
 if(!$('sheet').open)$('sheet').showModal();$('sheet').scrollTop=0
}
$('back').innerHTML=icon('back');$('close').innerHTML=icon('back');$('notify').innerHTML=icon('bell');
$('filter').innerHTML=icon('filter');$('settings').innerHTML=icon('list');document.querySelector('.glass').innerHTML=icon('search');
$('close').onclick=()=>$('sheet').close();$('sheet').onclose=()=>{selected=null;document.body.classList.remove('opened')};
$('settings').onclick=()=>{$('menuItems').innerHTML='<p>'+h($('summary').textContent)+'</p><button id="favs">'+($('only').checked?'すべて表示':'お気に入りのみ')+'</button>'+[['愛知の店舗・保証・センチ買取','market.html?mode=shops'],['在庫・売却','market.html?mode=stock'],['シングル相場','market.html?mode=single'],['画像取込','price-intake.html'],['仕入れ','procurement.html'],['端末保護','backup.html']].map(([n,u])=>'<a href="'+u+'">'+n+' ›</a>').join('');$('favs').onclick=()=>{$('only').checked=!$('only').checked;$('menu').close();render()};$('menu').showModal()};
$('notify').onclick=()=>{$('menuItems').innerHTML='<h3>MARKET ALERT</h3>'+(results.filter(g=>g.cols.some(c=>c.delta)).map(g=>'<button data-alert="'+results.indexOf(g)+'">'+h(g.name)+'　'+diff(g.cols.find(c=>c.delta).delta)+'</button>').join('')||'<p>価格変動なし</p>');$('menuItems').querySelectorAll('button').forEach(b=>b.onclick=()=>{$('menu').close();detail(results[b.dataset.alert])});$('menu').showModal()};
$('list').onclick=e=>{let row=e.target.closest('.line');if(!row)return;let g=results[row.dataset.index];if(e.target.closest('.favorite'))toggle(g);else detail(g)};
$('query').onsubmit=e=>{e.preventDefault();$('q').blur();limit=25;render()};
$('q').onsearch=()=>render();
$('filter').onclick=()=>{$('refine').hidden=!$('refine').hidden;$('filter').setAttribute('aria-expanded',!$('refine').hidden)};
$('apply').onclick=()=>{render();$('filter').click()};
$('reset').onclick=()=>{$('ceiling').value='';$('includeOld').checked=false;$('years').value='';$('series').value='';$('only').checked=false;$('q').value='';trend='all';render()};
$('more').onclick=()=>{limit+=25;render()};
for(const key of ['years','series','only','type','includeOld','ceiling'])$(key).onchange=()=>{if(key==='type'&&type()!=='box'){location.href='market.html?mode='+type()+'&title='+title;return}limit=25;render()};
$('type').value=Object.hasOwn(types,params.get('type'))?params.get('type'):mode==='profit'?'single':'box';
$('q').value=params.get('q')||'';$('only').checked=params.has('stars');
series();render();
if(params.has('q')){const exact=results.find(g=>norm(g.name)===norm(params.get('q')));if(exact)detail(exact,params.get('tab')==='shops'?1:0)}
window.addEventListener('cm-shared-prices',refresh);function refresh(){if(mode!=='market')return;render();if(selected&&!$('profitPanel')?.open&&$('tabs')&&tab<2){let g=results.find(r=>r.key===selected.key);if(g){const y=$('sheet').scrollTop;detail(g,tab);$('sheet').scrollTop=y}else $('sheet').close()}}
document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh()});setInterval(refresh,60000);
