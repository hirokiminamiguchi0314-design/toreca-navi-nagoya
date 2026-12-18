(() => {
  const feed=window.packFeed;
  const form=document.getElementById("pack-form");
  const result=document.getElementById("pack-result");
  const byId=id=>document.getElementById(id);
  const append=(list,content,url,product)=>{
    const li=document.createElement("li");
    li.textContent=content;
    if (url) {
      const a=document.createElement("a");
      a.textContent=" 出典";
      a.href=url;
      a.target="_blank";
      a.rel="noopener";
      li.append(a);
    }
    if (product && DATA.products.some(p=>p.id===product)) {
      const detail=document.createElement("a");
      detail.textContent=" 商品詳細";
      detail.href="market.html?mode=box&title=pokemon&product="+encodeURIComponent(product);
      li.append(detail);
    }
    list.append(li);
  };
  if (!feed) {
    result.textContent="保存データを読み込めませんでした。";
    return;
  }
  function exportRows(rows,filename) {
    const url=URL.createObjectURL(new Blob([JSON.stringify({records:rows},null,2)],{type:"application/json"}));
    const link=document.createElement("a");
    link.download=filename;
    link.href=url;
    link.click();
    setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
  const legacy=feed.load();
  if (legacy.length) {
    const button=byId("pack-export-old");
    button.hidden=false;
    button.addEventListener("click",()=>exportRows(legacy.map(e=>({...e,unit:"pack",condition:"loose",origin:"legacy-manual"})),"pack-legacy-import.json"));
  }
  for (const shop of feed.shops) {
    form.elements.shop.add(new Option(shop.name,shop.key));
    const identity=shop.key==="lion"?"raion":shop.key;
    const rows=feed.patrol.filter(row=>row.shop_id===identity || row.shop_id===shop.key);
    const latest=rows.slice().sort((a,b)=>b.patrol_at.localeCompare(a.patrol_at))[0];
    const states={success:"巡回で取得記録あり",no_update:"巡回で更新なしの記録",unconfirmed:"巡回で未確認",failed:"巡回で取得不能"};
    const official=feed.sharedEntries.filter(e=>e.shop===shop.key).length;
    append(byId("pack-shops"),shop.name+" ／ MUSE巡回 "+rows.length+"件" +
      (latest?" ／ 最終記録 "+latest.patrol_at+" "+(states[latest.status]||latest.status):"") +
      " ／ 共通の公式確認価格 "+official+"件","https://x.com/"+shop.handle);
  }
  const products=[...feed.registerable].sort((a,b)=>a.n.localeCompare(b.n,"ja"));
  for (const p of products) form.elements.product.add(new Option(p.n+" ／ "+(p.s||p.c||"収録弾未確認")+" ／ "+p.id,p.id));
  const target=new URLSearchParams(location.search).get("product");
  if (products.some(p=>p.id===target)) form.elements.product.value=target;
  const reportTime=iso=>new Date(iso).toLocaleString("ja-JP",{timeZone:"Asia/Tokyo"});
  const name=e=>products.find(p=>p.id===e.product)?.n||"商品未確認";
  const shopName=e=>feed.shops.find(shop=>shop.key===e.shop)?.name||"店舗未確認";
  for (const e of feed.sharedEntries.slice().reverse()) {
    if (!feed.shops.some(s=>s.key===e.shop)) continue;
    append(byId("pack-history"),[name(e),shopName(e),e.price?"¥"+e.price+"/パック":"価格未確認",feed.text(e),reportTime(e.seen)].join(" ／ "),/^https:\/\/(?:www\.)?(?:x|twitter)\.com\//i.test(e.source)?e.source:"",e.product);
  }
  for (const {entry:e,delta,channel} of feed.changes()) {
    append(byId("pack-notices"),[delta>0?"価格上昇":"価格下落",name(e),shopName(e),channel==="0"?"持ち込み":channel==="1"?"郵送":"方法未確認",(delta>0?"+":"")+delta+"円/パック",reportTime(e.posted)].join(" ／ "),e.source,e.product);
  }
  if (!byId("pack-history").children.length) append(byId("pack-history"),"確認済みの公式投稿はまだありません。");
  if (!byId("pack-notices").children.length) append(byId("pack-notices"),"比較できる確認値はまだありません。");
  form.addEventListener("submit",event=>{
    event.preventDefault();
    const values=Object.fromEntries(new FormData(form));
    for (const k of ["posted","seen","until"]) if (values[k]) values[k]+=":00+09:00";
    try {
      exportRows([feed.prepare(values)],"pack-reviewed-import.json");
      result.textContent="取込用JSONを出力しました。共通データへ反映するまでは相場に表示されません。";
    } catch (error) { result.textContent=error.message; }
  });
})();
