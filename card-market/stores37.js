window.storeScreen=function(search,target,title){
 const esc=s=>String(s??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';'),money=v=>'¥'+Number(v).toLocaleString('ja-JP');
 const rowTime=t=>t?new Date(t).toLocaleString('ja-JP',{timeZone:'Asia/Tokyo'}):'未取得';
 let region='愛知',loaded=storeFeed.rows();
 const cfg=new URLSearchParams(location.search);
 if(['愛知','大阪','東京','郵送','全店'].includes(cfg.get('area')))region=cfg.get('area');
 search.value=cfg.get('shop')||'';
 const normal=x=>x.normalize('NFKC').toLowerCase().replace(/\s+/g,'').replaceAll('girafull','ジラフル').replaceAll('topcard','トップカード').replaceAll('アムタフ','amtaf').replaceAll('万松寺','万松寺通').replaceAll('通通','通').replaceAll('ホムラ栄','ホムラ');
 function render(){
  const q=normal(search.value);
  const match=v=>normal(v).includes(q);
  let shops=loaded.filter(v=>region==='全店'||(region==='郵送'?['mail_in','both'].includes(v.method):v.area===region&&v.method!=='mail_in'));
  shops=shops.filter(v=>match(v.name+' '+v.region)||v.list.some(x=>match(storeFeed.items.get(x.r.p)?.n||'')));
  shops.sort((a,b)=>b.valid-a.valid||b.last-a.last||a.name.localeCompare(b.name,'ja'));
  const patrol=Object.values(priceIntake.snapshot().patrol||{}).filter(x=>x.checkedAt).sort((a,b)=>b.checkedAt.localeCompare(a.checkedAt));
  let terms=storeRows.bulk.filter(v=>match(Object.values(v).join(' ')));
  target.innerHTML='<div class="reg-chips">'+['愛知','郵送','大阪','東京','全店'].map(k=>'<button class="chip" data-place="'+k+'" aria-pressed="'+(k===region)+'">'+k+'</button>').join('')+'</div>'+
   '<details class="panel"><summary>定期巡回 '+patrol.length+'経路・直近の取得状況</summary>'+patrol.map(x=>'<p>'+esc(x.store||x.reason)+' ／ '+rowTime(Date.parse(x.checkedAt))+'<br>'+esc(x.reason||('取得 '+x.extracted+' ／ 照合 '+x.matched+' ／ 新規 '+x.added+' ／ 既存 '+x.duplicate))+'</p>').join('')+'</details>'+
   '<details class="panel"><summary>最低保証・センチ買取・バラパック（全地域 '+terms.length+'）</summary><p>保存条件です。当日受付と単価は再確認してください。</p>'+terms.map(x=>'<article class="offer"><b>'+esc(x.shop+' '+(x.category||'')+' '+(x.target||x.series_regulation||''))+'</b> '+esc((x.amount_yen||x.unit_price_yen||'—')+'円／'+(x.unit||'単位未確認'))+'<p>'+esc([x.region,x.title,x.sale_method,x.quantity_limit,x.quantity_cap,x.condition,x.exclusions,x.deadline,x.validity,x.acceptance_status,x.checked_at,x.checked_at_jst,x.notes,x.note].filter(Boolean).join(' ・ '))+'</p>'+(/^https?:/.test(x.source_url)?'<a target="_blank" rel="noopener" href="'+esc(x.source_url)+'">出典</a>':'')+'</article>').join('')+'</details>'+
   '<p class="note">件数は保存済みの価格行単位。反映には参考・履歴を含みます。取得総数が不明な店舗は保存分のみ集計します。</p>'+
   shops.map((v,i)=>'<details class="panel" data-store="'+i+'"><summary>'+esc(v.name)+' ・ '+({both:'店頭・郵送',bring_in:'店頭',mail_in:'郵送',unknown:'方法未確認'}[v.method]||'方法未確認')+'<br><small>'+(!v.count?'未取得':('保存 '+v.count+' ／ 反映 '+v.shown+' ／ 有効 '+v.valid))+'</small></summary><div></div></details>').join('');
  target.querySelectorAll('[data-place]').forEach(b=>b.onclick=()=>{region=b.dataset.place;render()});
  target.querySelectorAll('[data-store]').forEach(d=>d.ontoggle=()=>{
   if(!d.open)return;
   const v=shops[d.dataset.store];
   const records=v.list.filter(x=>!title||storeFeed.items.get(x.r.p)?.t===title).sort((a,b)=>b.r.stamp-a.r.stamp);
   d.querySelector('div').innerHTML='<p>取得済み '+v.count+' ／ 最新 '+rowTime(v.last)+(v.last&&v.last%86400000===54000000?'（日付のみ）':'')+'</p><p>'+esc(Object.entries(v.why).map(([s,n])=>s+' '+n).join(' ／ '))+'</p>'+records.map(({r,reason})=>{
    const p=storeFeed.items.get(r.p);
    return '<div class="offer"><a href="market.html?product='+encodeURIComponent(r.p)+'&region='+encodeURIComponent(v.method==='mail_in'?'':v.area)+(v.method==='mail_in'?'&method=mail':'')+'">'+esc(p?.n)+' '+money(r.price)+'</a><small> '+esc([p?.c,p?.r,r.condition,reason,rowTime(r.stamp)].filter(Boolean).join(' ・ '))+'</small>'+(/^https?:/.test(r.url)?' <a target="_blank" rel="noopener" href="'+esc(r.url)+'">取得元</a>':'')+'</div>'
   }).join('')
  })
 }
 search.placeholder='店舗名・商品名・買取条件';search.addEventListener('input',render);render();
 window.addEventListener('cm-shared-prices',()=>{loaded=storeFeed.rows();render()})
};
