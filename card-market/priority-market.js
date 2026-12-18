"use strict";

window.priorityMarket = (() => {
  const day = 86400000;
  const sourceLabel = "公式X・画像原本照合";
  const metadata = new WeakMap();
  const mounted=new Set();
  const dayOnly = value => value ? value.slice(0,10) : "";
  const jst = new Intl.DateTimeFormat("sv-SE",{timeZone:"Asia/Tokyo"});
  const index = (list,value) => {
    const position = list.indexOf(value);
    return position === -1 ? list.push(value)-1 : position;
  };
  const hasFreshDate = (value,now=Date.now()) => {
    const time = Date.parse(value);
    return Number.isFinite(time) && time<=now && now-time<=3*day;
  };
  const isFresh = (row,now=Date.now()) =>
    !["ended","closed","paused","excluded"].includes(row.acceptance) && !["ended","stale"].includes(row.state) &&
    hasFreshDate(row.observed,now) && hasFreshDate(row.checkedAt,now) &&
    (window.buybackAcceptance?.state(row,now) ?? "unknown")==="unknown";

  function attach(data) {
    const records=window.priorityBuyback || [];
    const byProduct = new Map(data.products.map(product=>[product.id,product]));
    const source = index(data.sources,sourceLabel);
    const officialTable=index(data.sources,"公式サイト買取表・受付未確認");
    const uploaded = index(data.sources,"買取表の取込原本・参考価格");
    for (const row of records) {
      if (row.masterStatus==="pending") continue;
      const unique = [(row.url || row.originalHash || "").toLowerCase(),row.product,row.code,row.foil || false,row.officialSource ? row.observed+"|"+row.price : ""].join("|");
      if (mounted.has(unique)) continue;
      mounted.add(unique);
      let product = byProduct.get(row.product);
      if (!product) {
        product = {id:row.product,cid:null,n:row.name,t:row.title,y:row.type,c:row.code,r:row.rarity,
          s:row.series,g:"",cond:row.foil ? "ホイル" : "",miss:2,o:[],h:null,ref:null,ended:false};
        data.products.push(product);
        byProduct.set(row.product,product);
      }
      const existingShop = data.shops.findIndex(shop=>shop[0]===row.shop);
      const shop = existingShop >= 0 ? existingShop : data.shops.push([row.shop,row.officialSource ? (row.region?.match(/^(愛知|東京|大阪|全国)/)?.[0] || "未確認") : row.region==="適用店舗未確認" ? "" : "愛知",row.region])-1;
      const origin = row.url || (row.sharedIntake && row.originalHash ? "/api/intake/original/"+row.originalHash : "");
      const url = index(data.urls,origin);
      const date = Number.isFinite(Date.parse(row.observed)) ? dayOnly(jst.format(Date.parse(row.observed))) : "";
      const offer = [shop,row.method==="mail_in"?1:row.method==="both"?2:row.method==="bring_in"?0:3,row.price,1,0,date,row.officialSource ? officialTable : row.localIntake && !row.url ? uploaded : source,url,Number(isFresh(row))];
      metadata.set(offer,row);
      product.o.push(offer);
      if (!product.s && row.series) product.s=row.series;
      if (row.legacyProduct && row.legacyProduct!==product.id) {
        product.priorityAliases = [...new Set([...(product.priorityAliases || []),row.legacyProduct])];
      }
      const picture=image(row);
      if (picture && row.code && row.series && row.rarity && product.c===row.code && product.s===row.series && product.r===row.rarity) product.priorityImage=picture;
      if (!product.newest || product.newest<date) product.newest = date;
    }
    if (records.length) {
      const date = jst.format(Math.max(...records.map(row=>Date.parse(row.checkedAt))));
      if (date>data.asOf) data.asOf=date;
    }
    refresh(data);
  }

  function refresh(data) {
    const now = Date.now();
    let changed = false;
    for (const product of data.products) {
      let high = null;
      let ref = null;
      for (const offer of product.o) {
        const row = metadata.get(offer);
        const active = Number(row ? isFresh(row,now) : offer[8] &&
          hasFreshDate((offer[5] || "")+"T00:00:00+09:00",now));
        if (offer[8]!==active) changed=true;
        offer[8]=active;
        if (!active || !(offer[2]>0)) continue;
        if (offer[3]===0) high=Math.max(high ?? 0,offer[2]);
        if (offer[3]===1) ref=Math.max(ref ?? 0,offer[2]);
      }
      if (high!==product.h || ref!==product.ref) changed=true;
      product.h=high;
      product.ref=ref;
    }
    return changed;
  }

  function image(row) {
    const reviewedPost = "https://x.com/TCG_Master_Osu/status/2130852988537446464";
    return row.url===reviewedPost && row.photoPage && Number.isInteger(row.slot) ?
      "assets/priority-buyback/master-"+row.photoPage+"-"+(row.slot+1)+".jpg" : "";
  }
  return {attach,refresh,isFresh,image,offerInfo:offer=>metadata.get(offer)};
})();

if (typeof DATA !== "undefined") {
  window.priorityMarket.attach(DATA);
  window.addEventListener("cm-shared-prices",()=>window.priorityMarket.attach(DATA));
}
