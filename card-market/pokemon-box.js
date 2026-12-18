(() => {
  const dataset = window.DATA;
  const feed = window.packFeed;
  const byId = id => document.getElementById(id);
  if (!dataset) {
    byId("box-results-status").textContent = "保存データを読み込めませんでした。";
    return;
  }

  let {products,offerOrigins,prefectures,shopRegions,normalize,yen,dateLabel,current,summarize,acquisition} =
    window.buildPokemonBoxData(dataset,feed);
  const regionSelect=byId("box-region");
  for (const name of prefectures) regionSelect.add(new Option(name,name));
  regionSelect.value="愛知県";
  if (dataset.asOf) byId("snapshot").textContent="保存データ "+dateLabel(dataset.asOf.slice(5));

  const newest = (a,b) => b.release.localeCompare(a.release) || a.product.n.localeCompare(b.product.n,"ja");
  function ordering(sort) {
    const rank = {
      price: row => row.best?.[2],
      rise: row => row.change > 0 ? row.change : null,
      fall: row => row.change < 0 ? -row.change : null,
      updated: row => Date.parse(row.updated)
    }[sort];
    return rank ? (a,b) => {
      const value = row => Number.isFinite(rank(row)) ? rank(row) : -Infinity;
      return (value(b) - value(a)) || newest(a,b);
    } : newest;
  }

  const favoritesKey = "card-market-pokemon-box-favorites-v1";
  let favorites = new Set();
  try {
    const saved = JSON.parse(localStorage.getItem(favoritesKey) || "[]");
    if (Array.isArray(saved)) favorites = new Set(saved);
  } catch {}
  const form = byId("box-filters");
  const results = byId("box-results");
  const resultStatus = byId("box-results-status");
  const more = byId("box-more");
  const template = byId("box-card");
  const percent = new Intl.NumberFormat("ja-JP",{style:"percent",maximumFractionDigits:1,signDisplay:"exceptZero"});
  const pageSize = 20;
  let visible = pageSize;
  let matching = [];

  function offerDate(offer) {
    return offer ? "取得 "+acquisition(offer).label : "";
  }

  function makeCard(row, region, method) {
    const {product, best} = row;
    const card = template.content.firstElementChild.cloneNode(true);
    const field = name => card.querySelector('[data-field="' + name + '"]');
    const set = (name,value) => { field(name).textContent = value; };
    set("set", row.set ? "収録弾 " + row.set : "収録弾未確認");
    set("name",product.n);
    set("condition",row.conditionLabel + (row.isLoose ? "・1パック単価" : ""));
    set("release","発売日 " + dateLabel(row.release));
    set("best-label","最高買取価格" + (method === "mail" ? "（郵送）" : method === "bring" ? "（持ち込み）" : ""));
    set("best",yen(best?.[2])+(row.isLoose && best?"/パック":""));
    field("best").title = offerDate(best);
    const methodLabel = best ? ["持ち込み","郵送・送料控除前",method === "mail" ? "郵送・送料控除前" : "持ち込み・郵送対応","買取方法未確認"][best[1]] : "";
    set("shop",best ? "最高値店舗 " + dataset.shops[best[0]][0] + "（確定価格・" + methodLabel + "）" : "現在の確定価格なし");
    if (row.reference) {
      set("reference","保存参考価格 " + yen(row.reference[2]) + "（" + dateLabel(row.reference[5]) + "取得・集計外）");
      field("reference").hidden = false;
    }
    set("bring-label",region ? region + "の持ち込み最高値" : "持ち込み最高値");
    set("bring",yen(row.bring?.[2]));
    set("mail",yen(row.mail?.[2]));
    field("bring").title = offerDate(row.bring);
    field("mail").title = offerDate(row.mail);
    set("updated",best ? "最高値 " + offerDate(best) : "最終更新 " + dateLabel(row.updated));
    set("change","前回比 " + (row.change === null ? "未確認" : (row.difference > 0 ? "+" : row.difference < 0 ? "−" : "") + yen(Math.abs(row.difference)) + " (" + percent.format(row.change) + ")"));
    if (row.change !== null) field("change").title = "同一店舗・同一買取方法・同一取得元の前回確定価格との比較";

    const imageSlot = card.querySelector(".product-image");
    if (row.image) {
      const image = document.createElement("img");
      image.alt = product.n + "の商品画像";
      image.loading = "lazy";
      image.addEventListener("load", () => {
        imageSlot.replaceChildren(image);
        image.classList.add("loaded");
      }, {once:true});
      image.addEventListener("error", () => image.remove(), {once:true});
      image.src = row.image;
      imageSlot.append(image);
    }

    const favorite = card.querySelector(".favorite");
    const isFavorite = () => row.records.some(({product}) => favorites.has(product.id));
    function markFavorite() {
      const on = isFavorite();
      favorite.setAttribute("aria-pressed", String(on));
      favorite.setAttribute("aria-label", product.n + "をお気に入りに登録");
      favorite.textContent = on ? "★" : "☆";
    }
    markFavorite();
    favorite.addEventListener("click", () => {
      if (isFavorite()) row.records.forEach(({product}) => favorites.delete(product.id));
      else favorites.add(product.id);
      let saved = true;
      try { localStorage.setItem(favoritesKey,JSON.stringify([...favorites])); }
      catch { saved = false; }
      if (byId("only-favorites").checked) refresh(false);
      else markFavorite();
      if (!saved) resultStatus.textContent += "。この端末にお気に入りを保存できませんでした";
    });
    const url = new URLSearchParams({product:offerOrigins.get(best)?.id || product.id,region});
    if (method) url.set("method", method);
    card.querySelector(".detail").href = "offer-review.html?" + url;
    card.querySelector(".compare").addEventListener("click", () => {
      url.set("tab","compare");
      location.href = "offer-review.html?" + url;
    });
    return card;
  }

  function refresh(reset = true) {
    if (reset) visible = pageSize;
    const query = normalize(byId("box-query").value).trim().split(/\s+/);
    const values = new FormData(form);
    const condition = values.get("condition");
    const method = values.get("method");
    const region = regionSelect.value;
    const sort = byId("box-order").value;
    matching = products.filter(row =>
      row.confirmedState && (!condition || (condition === "pack" ? row.isLoose : row.condition === condition)) &&
      (!byId("only-favorites").checked || row.records.some(({product}) => favorites.has(product.id))) &&
      query.every(word => row.search.includes(word))
    ).map(row => summarize(row,method,region)).filter(row => (!method && (!region || row.isLoose)) || row.scoped.length).sort(ordering(sort));

    const cards = matching.slice(0,visible).map(row => makeCard(row,region,method));
    results.replaceChildren(...cards);
    let message = matching.length ? matching.length.toLocaleString("ja-JP") + " 商品" : "条件に合う商品がありません";
    if (matching.length && sort === "release" && matching.some(row => !row.release)) message += " ・発売日未確認の商品は後に表示";
    if (["rise","fall"].includes(sort) && !matching.some(row => sort === "rise" ? row.change > 0 : row.change < 0)) message += " ・該当する前回比較データなし";
    resultStatus.textContent = message;
    more.hidden = visible >= matching.length;
  }
  form.addEventListener("submit", event => event.preventDefault());
  form.addEventListener("input", () => refresh());
  more.addEventListener("click", () => { visible += pageSize; refresh(false); });
  window.addEventListener("cm-shared-prices",()=>{
    ({products,offerOrigins,shopRegions}=window.buildPokemonBoxData(dataset,feed));
    refresh(false);
  });
  window.addEventListener("storage",event=>{if (event.key===feed?.key) location.reload();});
  let freshnessMinute=Math.floor(Date.now()/60000);
  window.setInterval(()=>{
    const nowMinute=Math.floor(Date.now()/60000);
    if (nowMinute===freshnessMinute) return;
    freshnessMinute=nowMinute;
    if (feed?.refresh() || matching.some(row=>(row.best && !current(row.best)) ||
        (row.reference && window.priorityMarket?.offerInfo(row.reference) && !window.priorityMarket.isFresh(window.priorityMarket.offerInfo(row.reference))))) refresh(false);
  },60000);
  const sessionKey="card-market-box-navigation-v1";
  window.addEventListener("pagehide",()=>{
    const values=new FormData(form);
    try {
      sessionStorage.setItem(sessionKey,JSON.stringify({query:byId("box-query").value,region:regionSelect.value,
        order:byId("box-order").value,condition:values.get("condition"),method:values.get("method"),
        favorites:byId("only-favorites").checked,visible,scroll:window.scrollY}));
    } catch {}
  });
  let restored;
  try { restored=JSON.parse(sessionStorage.getItem(sessionKey)||"null"); } catch {}
  if (restored) {
    byId("box-query").value=restored.query||"";
    regionSelect.value=restored.region;
    byId("box-order").value=restored.order;
    byId("only-favorites").checked=Boolean(restored.favorites);
    for (const name of ["method","condition"]) {
      for (const radio of form.querySelectorAll('input[name="'+name+'"]')) radio.checked=radio.value===restored[name];
    }
    visible=Math.max(pageSize,Number(restored.visible)||pageSize);
  }
  refresh(false);
  if (restored?.scroll) requestAnimationFrame(()=>window.scrollTo(0,restored.scroll));
})();
