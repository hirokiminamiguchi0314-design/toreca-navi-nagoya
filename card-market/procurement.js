"use strict";

const types = {box: "BOX", pack: "パック", deck: "デッキ", single: "シングル"};
const titles = {pokemon:"ポケモン",one_piece:"ONE PIECE",yu_gi_oh:"遊戯王",union_arena:"UNION ARENA",dragon_ball:"ドラゴンボール"};
const areas = ["名古屋", "大須", "栄", "名駅", "通販"];
const bands = [[100,500],[500,1000],[1000,3000],[3000,5000],[5000,10001]];
const categories = {profit:"利益候補",field:"現地調査候補",review:"要確認候補",loss:"赤字商品",unknown:"買取未確認商品"};
const localStores = [
  ["大須","トレカキャンプ大須店","https://torecacamp-pokemon.com/pages/osu-shop"],
  ["大須","プレイズ大須店","https://playze.jp/pages/playze_osu"],
  ["大須","ハレツー大須店","https://www.hareruya2.com/pages/store"],
  ["大須","カードラボ名古屋大須店","https://www.c-labo.jp/shop/nagoyaoosu/"],
  ["栄","ポケモンセンターナゴヤ","https://www.pokemon.co.jp/shop/pokecen/nagoya/"],
  ["名駅","トレカキャンプ名古屋駅前店","https://torecacamp-pokemon.com/pages/meieki-shop"],
  ["名駅","カードラボ名古屋駅前店","https://www.c-labo.jp/shop/nagoyaekimae/"]
];
const missingLabels = {code:"型番",series:"収録弾",rarity:"レアリティ",condition:"状態",manual:"手動確認",scope:"最低保証の対象範囲"};
const saleKinds = {flat:"均一販売",sale:"特価販売",damaged:"傷あり特価",storage:"ストレージ",regular:"その他"};
const {rates,net,expired,storeKey,guarantee} = window.procurementTerms;
const guarantees = window.procurementGuarantees || [];
const assessmentKey = "cm-assessment-v1";
let assessments = new Map();
try { assessments = new Map(JSON.parse(localStorage.getItem(assessmentKey) || "[]")); }
catch { /* keep the default assumptions */ }
const reduction = shop => assessments.get(storeKey(shop)) ?? 30;
const storageKey = "cm-procurement-v1";
const get = id => document.getElementById(id);
const form = get("manual");
const yen = amount => amount == null ? "未確認" : amount.toLocaleString("ja-JP") + "円";
const dateInJapan = new Intl.DateTimeFormat("sv-SE",{timeZone:"Asia/Tokyo"});
const {match, normalize} = window.procurementMatch;
const feed = window.procurementBuyback;
let priorityPrices = window.priorityBuyback || [];
const acceptanceBook = window.buybackAcceptance;
const baselinePurchases=feed.rows.map(row=>Object.fromEntries(feed.fields.map((field,i)=>[field,row[i]])));
let purchases=[...priorityPrices,...baselinePurchases];
const basket = new Map();
let manual = [];
let setLimit = 40;
let buyFirstLimit = 20;
const search = get("proc-search");
let catalog = window.buildProcurementCatalog(purchases.filter(row=>row.masterStatus!=="pending"),window.procurementOffers,titles,normalize);
const planning = window.procurementPlan;
const planStorage = "cm-procurement-plan-v1";
const checks = new Map();
const moneyFields = ["budget","target-profit","shipping","travel","fees","points-used","points-earned"];
let applied;
const criteriaFields = ["query","type","area","direction","budget","band","sale-kind","search-title","search-series"];

function options(select, choices, empty) {
  if (empty) select.add(new Option(empty, ""));
  for (const [value, label] of choices) select.add(new Option(label, value));
}

const areaOptions = areas.map(area => [area, area]);
options(get("search-title"),Object.entries(titles),"すべて");
options(get("type"), Object.entries(types), "すべて");
options(get("area"), areaOptions, "すべて");
options(get("band"), bands.map(([min,max], i) => [i, yen(min) + "〜" + yen(max - 1)]), "すべて");
options(get("sale-kind"),Object.entries(saleKinds),"すべて");
options(form.elements.saleKind,Object.entries(saleKinds),"未確認");
options(form.elements.type, Object.entries(types));
options(form.elements.title, Object.entries(titles));
options(form.elements.area, areaOptions);
options(form.elements.buyArea, areaOptions, "未確認");

function https(url) {
  try {
    const parsed = new URL(url);
    return parsed.protocol === "https:" && !parsed.username && !parsed.password ? parsed.href : "";
  } catch {
    return "";
  }
}

function append(parent, tag, text, className) {
  const element = document.createElement(tag);
  if (text) element.textContent = text;
  if (className) element.className = className;
  parent.append(element);
  return element;
}

function source(parent, url, label) {
  const href = https(url);
  if (href) append(parent,"a",label).href = href;
}

function positive(value) {
  return Number.isSafeInteger(value) && value > 0;
}

function recent(value, now, hours) {
  if (!value) return false;
  // A date-only observation uses midnight JST, the conservative freshness boundary.
  const time = Date.parse(value.length === 10 ? value + "T00:00:00+09:00" :
    /(?:Z|[+-]\d\d:\d\d)$/.test(value) ? value : value + "+09:00");
  return time <= now && now - time <= hours * 3600000;
}

function saleFresh(sale, now) {
  const seen = Date.parse(sale.checkedAt);
  return Number.isFinite(seen) && seen <= now && dateInJapan.format(seen) === dateInJapan.format(now);
}

function formattedDate(value) {
  return new Date(value).toLocaleString("ja-JP",{timeZone:"Asia/Tokyo"});
}

function manualQuote(sale) {
  if (sale.buy == null || !sale.buyer || !https(sale.buyUrl)) return null;
  return {
    shop:sale.buyer, region:sale.buyArea, url:sale.buyUrl, price:sale.buy, limit:sale.buyLimit,
    acceptance:sale.buyStatus && sale.buyStatus !== "unknown" ? sale.buyStatus : sale.verified ? "accepting" : "unknown",
    kind:sale.buyKind, state:sale.verified ? "confirmed" : "reference",
    observed:sale.checkedAt, until:sale.until, missing:sale.verified ? [] : ["manual"], manual:true
  };
}

function isUsable(quote, now) {
  return !quote.missing.length && quote.state === "confirmed" && quote.acceptance === "accepting" &&
    !!https(quote.url) && recent(quote.observed, now, 72) && (!quote.until || Date.parse(quote.until) > now);
}

function rated(sale, quotes, now) {
  const extra = manualQuote(sale);
  const floorQuotes = guarantees.filter(rule=>!rule.onlyUnlisted ||
    !quotes.some(quote=>quote.direct && recent(quote.observed,now,72) && storeKey(quote.shop) === storeKey(rule.shop)))
    .map(rule=>guarantee(sale,rule)).filter(Boolean);
  const all = [...quotes,...floorQuotes,...(extra ? [extra] : [])];
  const excluded = new Set(all.filter(quote=>quote.acceptance === "excluded").map(quote=>storeKey(quote.shop)));
  const usable = all.filter(quote=> !expired(quote,now) &&
    (!(quote.photoPage || quote.localIntake) || (quote.masterStatus!=="pending" && window.priorityMarket.isFresh(quote,now))) &&
    recent(quote.observed,now,72) &&
    !excluded.has(storeKey(quote.shop)) && positive(quote.price));
  const directShops = new Set(usable.filter(quote => quote.direct && recent(quote.observed,now,72))
    .map(quote => normalize(quote.shop)));
  const recentQuotes = usable.filter(quote => recent(quote.observed,now,72) &&
    (quote.direct || !directShops.has(normalize(quote.shop))) && ["confirmed","reference"].includes(quote.state));
  const eligible = recentQuotes.sort((a,b) => net(b.price,sale.price,reduction(b.shop)) -
    net(a.price,sale.price,reduction(a.shop)) || a.missing.length - b.missing.length);
  const isField = sale.stock == null && !sale.inStock;
  const confirmed = eligible.filter(quote=>isUsable(quote,now));
  const reference = eligible.filter(quote=>!isUsable(quote,now));
  const preferred = confirmed[0] || eligible[0];
  const highest = rows => rows.reduce((best,quote)=>!best || best.price < quote.price ? quote : best,null);
  const best = highest(confirmed) || highest(reference);
  const bestReference = highest(reference);
  const fresh = saleFresh(sale,now);
  const diff = best ? best.price - sale.price : null;
  const rate = preferred ? reduction(preferred.shop) : 30;
  const estimated = preferred ? net(preferred.price,sale.price,rate) : null;
  const final = estimated != null && sale.cost != null ? estimated - sale.cost : null;
  const ready = fresh && positive(sale.stock) && preferred && isUsable(preferred,now) && positive(preferred.limit);
  let bucket = "review";
  if (isField) bucket = "field";
  else if (!best) bucket = all.some(quote=>quote.kind === "guarantee" && !expired(quote,now) &&
    recent(quote.observed,now,72) && !excluded.has(storeKey(quote.shop))) ? "review" : "unknown";
  else if (ready && final >= 10) bucket = "profit";
  else if (diff < 0 || (ready && final != null && final < 0)) bucket = "loss";
  return {best, bestReference, preferred, diff, final, fresh, eligible, confirmed, all, bucket, rate, estimated};
}

function saleKey(sale) {
  return JSON.stringify([sale.saleUrl,sale.title,sale.type,sale.code || normalize(sale.name),
    normalize(sale.series),normalize(sale.rarity),normalize(sale.condition)]);
}

function inArea(row, area) {
  return !area || row.area === area || (area === "名古屋" && ["大須","栄","名駅"].includes(row.area));
}

function stockLabel(row) {
  return row.stock != null ? String(row.stock) : row.inStock ? "あり・数量未確認" : "未確認";
}

function capFor(sale,quote) {
  return Math.min(positive(sale.stock) ? sale.stock : 1, positive(quote?.limit) ? quote.limit : Infinity);
}

function quoteKey(sale,quote) {
  return JSON.stringify([
    normalize(sale.title), sale.type, normalize(sale.code || sale.productName || sale.name),
    normalize(sale.series).split(/\s+/)[0], normalize(sale.rarity), storeKey(quote.shop)
  ]);
}

function eligibleHistory(quote,result) {
  return !result.eligible.includes(quote) || !recent(quote.observed,Date.now(),72);
}

function card(parent, sale, result) {
  const article = append(parent,"article",null,"proc-card");
  const product = append(article,"div",null,"proc-product");
  const image = append(product,https(sale.image) ? "img" : "div",null,"proc-image");
  if (image.tagName === "IMG") {
    image.alt = "";
    image.loading = "lazy";
    image.referrerPolicy = "no-referrer";
    image.src = https(sale.image);
  } else {
    image.setAttribute("aria-hidden","true");
  }
  const info = append(product,"div");
  append(info,"h3",sale.name);
  append(info,"p",sale.seller + " ／ " + sale.area + " ／ " + types[sale.type] + (sale.saleKind ? " ／ " + saleKinds[sale.saleKind] : ""),"proc-meta");
  const values = append(info,"div",null,"proc-value-grid");
  append(values,"span","販売 " + yen(sale.price));
  append(values,"span","販売在庫 " + stockLabel(sale));
  const published = result.best && isUsable(result.best,Date.now()) ? result.best.price : null;
  append(values,"span","有効な買取 " + yen(published));
  append(values,"span","参考買取 " + yen(result.bestReference?.price));
  append(values,"span","差額 " + yen(result.diff));
  append(values,"span","想定最終利益 " + yen(result.final));
  if (result.preferred) {
    const scenarios = append(info,"div",null,"proc-value-grid");
    for (const rate of rates) {
      const label = rate === 0 ? "減額なし" : rate + "％減額";
      append(scenarios,"span",(rate === result.rate ? "想定 " : "") + label + " " +
        yen(net(result.preferred.price,sale.price,rate,sale.cost ?? 0)));
    }
    append(info,"p",(sale.cost == null ? "経費控除前" : "登録済み経費込み") + "の想定利益／1点　" +
      result.preferred.shop,"proc-meta");
  }
  if (result.final != null && result.best !== result.preferred) {
    append(info,"p","最終利益の買取先 " + result.preferred.shop,"proc-meta");
  }
  const details = append(article,"details");
  append(details,"summary","出典・買取先・数量");
  append(details,"p",[
    ["型番",sale.code],["収録弾",sale.series],["レアリティ",sale.rarity],["状態",sale.condition]
  ].map(([label,value]) => label + " " + (value || "未確認")).join(" ／ "), "proc-meta");
  append(details,"p","販売確認 " + formattedDate(sale.checkedAt) + " JST" + (result.fresh ? "" : " ／ 在庫・価格の再確認が必要"),"proc-meta");
  append(details,"p",sale.terms || "販売条件は公式ページで確認してください。","proc-meta");
  if (["flat","sale","damaged","storage"].includes(sale.saleKind) && !sale.verified) {
    append(details,"p","特価品の状態・買取対象・上限は買取先に確認してください。","proc-meta");
  }
  if (result.bucket === "loss") append(details,"p","照合した価格での赤字判定です。参考価格は受付や状態により変わります。","proc-meta");
  const links = append(details,"div",null,"proc-links");
  source(links,sale.saleUrl,"販売元の公式情報");
  source(links,sale.costUrl,"送料・支払条件");
  source(links,sale.termsUrl,"買取受付の手順");
  append(details,"p","照合した買取掲載 " + result.all.length + "件（受付終了・履歴含む）","proc-meta");
  if (!result.all.length) {
    append(details,"p","型番・収録弾・レアリティ・状態を照合できる買取価格がありません。","proc-meta");
    return;
  }
  const shopDetails = append(details,"details");
  append(shopDetails,"summary","照合結果を表示");
  const quoteGroups = [["有効な掲載価格",result.confirmed],
    ["参考価格・履歴",result.all.filter(quote=>!result.confirmed.includes(quote))]];
  for (const [label,quotes] of quoteGroups) {
    append(shopDetails,"h4",label);
    const list = append(shopDetails,"ul",null,"proc-stores");
    if (!quotes.length) append(list,"li","該当なし");
    for (const quote of quotes.sort((a,b)=>b.price-a.price)) {
      const item = append(list,"li",quote.shop + " " + yen(quote.price) + " ／ " + (quote.kind === "guarantee" ? "最低保証" : "個別買取") + " ／ " +
      (quote.missing.length ? "未確認 " + quote.missing.map(field=>missingLabels[field]).join("・") : "商品一致") + " ／ " +
      (isUsable(quote,Date.now()) ? "受付確認" : expired(quote,Date.now()) ? "対象外・終了または期限切れ" : "要再確認") +
      " ／ 上限 " + (quote.limit ?? "未確認") + " ／ " + (quote.observed || "日付不明") +
      (quote.direct ? " ／ 公式ページ直接確認" : eligibleHistory(quote,result) ? " ／ 保存履歴" : ""));
    append(item,"br");
    source(item,quote.url,"買取価格の出典");
      if (quote.terms) append(item,"p",quote.terms,"proc-meta");
    }
  }
  if (!result.eligible.length || !(positive(sale.stock) || sale.inStock)) return;
  const fields = append(details,"div",null,"proc-grid");
  const shopLabel = append(fields,"label","売却先（試算）");
  const select = append(shopLabel,"select");
  for (const [i,quote] of result.eligible.entries()) {
    select.add(new Option(quote.shop + " " + yen(quote.price) + (isUsable(quote,Date.now()) ? "" : "（参考）"),i));
  }
  select.value = String(result.eligible.indexOf(result.preferred));
  const quantityLabel = append(fields,"label","購入数量");
  const quantity = append(quantityLabel,"input");
  quantity.type = "number";
  quantity.inputMode = "numeric";
  quantity.min = "1";
  quantity.value = "1";
  quantity.max = String(capFor(sale,result.preferred));
  select.addEventListener("change",()=>{
    quantity.max = String(capFor(sale,result.eligible[Number(select.value)]));
  });
  const add = append(details,"button","まとめ買いに追加");
  add.type = "button";
  const message = append(details,"p",null,"proc-meta");
  message.setAttribute("role","status");
  add.addEventListener("click",()=>{
    const quote = result.eligible[Number(select.value)];
    const count = quantity.valueAsNumber;
    if (!positive(count) || count > capFor(sale,quote)) {
      message.textContent = "販売在庫と買取上限の範囲で数量を入力してください。";
      return;
    }
    const id = saleKey(sale);
    const prior = basket.get(id);
    if (prior?.quote.url !== quote.url || prior?.quote.shop !== quote.shop) checks.delete(id);
    basket.set(id,{sale,quote,count});
    renderBasket();
    message.textContent = "試算に追加しました。同じ販売掲載内の同一商品は更新されます。";
  });
}

function number(id) {
  const value = get(id).valueAsNumber;
  return Number.isSafeInteger(value) && value >= 0 && value <= 100000000 ? value : null;
}

function renderBasket() {
  const parent = get("basket-items");
  parent.replaceChildren();
  let retail = 0;
  let buyback = 0;
  let totalQuantity = 0;
  let needsReview = false;
  const committed = new Map();
  const proceeds = new Map(rates.map(rate=>[rate,0]));
  let expiredLine = false;
  for (const [id, {sale,quote,count}] of basket) {
    retail += sale.price*count;
    if (expired(quote,Date.now()) || !recent(quote.observed,Date.now(),72) ||
        (sale.saleUntil && !(Date.parse(sale.saleUntil) > Date.now()))) expiredLine = true;
    buyback += net(quote.price,0,reduction(quote.shop))*count;
    for (const rate of rates) proceeds.set(rate,proceeds.get(rate)+net(quote.price,0,rate)*count);
    totalQuantity += count;
    const key = quoteKey(sale,quote);
    const previous = committed.get(key) || {quantity:0,limit:Infinity};
    const combined = {quantity:previous.quantity+count,limit:Math.min(previous.limit,quote.limit ?? Infinity)};
    committed.set(key,combined);
    if (!saleFresh(sale,Date.now()) || !positive(sale.stock) || !isUsable(quote,Date.now()) || !positive(quote.limit)) needsReview = true;
    const line = append(parent,"div",null,"proc-basket-row");
    append(line,"span",sale.name + " ×" + count + " ／ " + yen(sale.price*count) + " ／ " + quote.shop);
    const edit = append(line,"label","数量を変更");
    const quantity = append(edit,"input");
    quantity.type = "number";
    quantity.min = "1";
    quantity.max = String(capFor(sale,quote));
    quantity.value = String(count);
    quantity.addEventListener("change",()=>{
      const next = quantity.valueAsNumber;
      if (positive(next) && next <= capFor(sale,quote)) basket.set(id,{sale,quote,count:next});
      else quantity.value = String(count);
      renderBasket();
    });
    const remove = append(line,"button","削除");
    remove.type = "button";
    remove.addEventListener("click",()=>{basket.delete(id);checks.delete(id);renderBasket();});
  }
  const costInputs = ["shipping","travel","fees"].map(number);
  const budget = number("budget");
  const target = number("target-profit");
  const used = number("points-used");
  const earned = number("points-earned");
  const pointError = used == null || used > retail || earned == null;
  const costs = costInputs.includes(null) ? null : costInputs.reduce((a,b)=>a+b,0);
  const minimum = retail - (pointError ? 0 : used) + costInputs.reduce((sum,value)=>sum+(value ?? 0),0);
  const total = costs == null || pointError ? null : minimum;
  const limitExceeded = [...committed.values()].some(({quantity,limit})=>quantity>limit);
  const final = total == null || limitExceeded || expiredLine ? null : buyback-total;
  renderSchedule();
  get("basket-result").textContent = !basket.size ? "候補の詳細から商品を追加できます。" :
    totalQuantity + "点 ／ 商品計 " + yen(retail) + " ／ 買取試算 " + yen(buyback) +
    " ／ 現金支出 " + yen(total) + " ／ 想定純利益（現金） " + yen(final) +
    " ／ 獲得ポイント込み " + yen(final == null ? null : final+earned) +
    (final == null || target == null ? "" : final >= target ? " ／ 目標" + yen(target) + "以上（想定）" : " ／ 目標まで " + yen(target-final)) +
    (pointError ? " ／ ポイント欄を確認（利用ポイントは商品計まで）" : "") +
    (expiredLine ? " ／ 期限切れの行を除いてください" : "") +
    (budget != null && minimum > budget ? " ／ 予算超過" : "") +
    (costs == null ? " ／ 経費3項目の確認が必要" : "") +
    (limitExceeded ? " ／ 同一買取先の上限超過" : "") +
    (needsReview ? " ／ 在庫・商品状態・買取受付・上限などに未確認項目あり" : "");
  if (basket.size && final != null) {
    append(parent,"p","一律減額で比較（想定） ／ " + rates.map(rate=>
      (rate === 0 ? "減額なし" : rate + "％") + " " + yen(proceeds.get(rate)-total)).join(" ／ "),"proc-meta");
  }
}

function render() {
  const {type,area,direction,band,budget} = applied;
  const query = normalize(applied.query);
  const {["sale-kind"]:saleKind,["search-title"]:title,["search-series"]:series} = applied;
  for (const id of Object.keys(categories)) get(id).replaceChildren();
  if (budget == null) {
    get("proc-status").textContent = "予算上限を整数で入力してください。";
    renderBasket();
    return;
  }
  const now = Date.now();
  const bySource = new Map();
  for (const sale of [...manual,...window.procurementOffers]) {
    const key = saleKey(sale);
    if (!bySource.has(key)) bySource.set(key,sale);
  }
  const sales = [...bySource.values()].filter(sale => sale.stock !== 0 && sale.price + (sale.cost ?? 0) <= budget &&
    (!type || type === sale.type) && inArea(sale,area) &&
    (!title || title === sale.title) &&
    (!series || catalog.identify(sale)?.code === series) &&
    (!saleKind || (sale.saleKind || "regular") === saleKind) &&
    (!sale.saleUntil || Date.parse(sale.saleUntil) > now) &&
    (band === "" || (sale.price >= bands[band][0] && sale.price < bands[band][1])));
  const matches = match(sales,purchases,direction);
  const evaluated = sales.map(sale=>({sale,result:rated(sale,matches.get(sale),now)}))
    .filter(({sale,result})=>catalog.matches({...sale,name:[sale.name,sale.seller,
      ...result.all.map(quote=>quote.shop)].join(" "),productName:sale.productName || sale.name},query))
    .sort((a,b)=> {
      if (direction === "buy") return (b.result.best?.price ?? -1) - (a.result.best?.price ?? -1) || a.sale.price-b.sale.price;
      if ((b.result.final != null) !== (a.result.final != null)) return Number(b.result.final != null) - Number(a.result.final != null);
      return (b.result.final ?? b.result.estimated ?? -Infinity) - (a.result.final ?? a.result.estimated ?? -Infinity) || a.sale.price-b.sale.price;
    });
  const totals = {profit:0,field:0,review:0,loss:0,unknown:0};
  for (const {sale,result} of evaluated) {
    totals[result.bucket]++;
    card(get(result.bucket),sale,result);
  }
  for (const [id,label] of Object.entries(categories)) {
    get(id+"-label").textContent = label + "（" + totals[id] + "件）";
    if (!totals[id]) append(get(id),"p","該当する商品はありません。","proc-meta");
  }
  const storeCheck = get("store-check");
  storeCheck.replaceChildren();
  storeCheck.hidden = !area || area === "通販";
  if (!storeCheck.hidden) {
    append(storeCheck,"p","公式店舗案内から、店舗別の販売価格・在庫を確認できた商品はありません。");
    const links = append(storeCheck,"div",null,"proc-links");
    for (const [region,name,url] of localStores) {
      if (area === region || area === "名古屋") source(links,url,name);
    }
  }
  get("proc-status").textContent = yen(budget) + "以内 ／ 販売 " + evaluated.length + "件 ／ 買取照合 " +
    evaluated.filter(({result})=>result.best).length + "件 ／ 買取DB " + feed.rows.length.toLocaleString("ja-JP") + "件";
  renderSet();
  renderBuyFirst();
  renderBasket();
}

try {
  const saved = JSON.parse(localStorage.getItem(storageKey) || "[]");
  if (Array.isArray(saved)) manual = saved;
} catch {
  get("manual-status").textContent = "端末の登録データを読み込めませんでした。";
}

form.addEventListener("submit",event=>{
  event.preventDefault();
  const data = new FormData(form);
  const field = name => String(data.get(name) || "").trim();
  const numeric = name => field(name) === "" ? null : Number(field(name));
  const sale = {
    name:field("name"), productName:field("name"), type:field("type"), title:field("title"),
    code:field("code"), series:field("series"), rarity:field("rarity"), condition:field("condition"),
    seller:field("seller"), area:field("area"), saleKind:field("saleKind"),
    saleUntil:field("saleUntil") ? field("saleUntil") + ":00+09:00" : "",
    buyKind:field("buyKind"), buyStatus:field("buyStatus"), saleUrl:https(field("saleUrl")),
    price:numeric("price"), stock:numeric("stock"), buyer:field("buyer"), buyArea:field("buyArea"),
    buy:numeric("buy"), buyLimit:numeric("buyLimit"), buyUrl:https(field("buyUrl")), cost:numeric("cost"),
    terms:field("terms"), verified:data.has("verified"), checkedAt:new Date().toISOString(),
    until:field("until") ? field("until") + ":00+09:00" : ""
  };
  if (!sale.name || !sale.seller || !sale.saleUrl || (field("buyUrl") && !sale.buyUrl)) {
    get("manual-status").textContent = "商品名、店舗名とHTTPSの公式URLを確認してください。";
    return;
  }
  if (sale.verified && (["excluded","ended"].includes(sale.buyStatus) || !positive(sale.stock) || !positive(sale.buyLimit) ||
      !sale.buyer || !sale.buyUrl || sale.buy == null || sale.cost == null || !sale.terms ||
      !sale.condition || (sale.type === "single" && (!sale.code || !sale.series || !sale.rarity)))) {
    get("manual-status").textContent = "確認済みで保存するには、商品識別・状態・在庫・買取上限・出典・経費・条件を入力してください。";
    return;
  }
  try {
    const next = [sale,...manual];
    localStorage.setItem(storageKey,JSON.stringify(next));
    manual = next;
    updateShops();
    form.reset();
    get("manual-status").textContent = "この端末に保存しました。";
    render();
  } catch {
    get("manual-status").textContent = "端末に保存できませんでした。";
  }
});

const shopSettings = get("assessment-shop");
function updateShops() {
  const selected = shopSettings.value;
  const shops = [...new Set(["買取EXPO",...purchases.map(quote=>quote.shop),...guarantees.map(rule=>rule.shop),...manual.map(sale=>sale.buyer)])].filter(Boolean);
  shopSettings.replaceChildren();
  options(shopSettings,shops.map(shop=>[shop,shop]));
  if (shops.includes(selected)) shopSettings.value = selected;
  get("assessment-rate").value = String(reduction(shopSettings.value));
}
shopSettings.addEventListener("change",()=>{get("assessment-rate").value = String(reduction(shopSettings.value));});
get("assessment-rate").addEventListener("change",()=>{
  const updated = new Map(assessments);
  const value = Number(get("assessment-rate").value);
  if (!rates.includes(value)) return;
  updated.set(storeKey(shopSettings.value),value);
  assessments = updated;
  try {
    localStorage.setItem(assessmentKey,JSON.stringify([...updated]));
    get("assessment-status").textContent = shopSettings.value + "の想定 " + value + "％をこの端末に保存しました。";
  } catch {
    get("assessment-status").textContent = "想定率はこの画面に適用しました。端末への保存はできませんでした。";
  }
  render();
});
updateShops();

function seriesOptions() {
  const select = get("search-series");
  const sets = catalog.byTitle.get(get("search-title").value);
  select.replaceChildren();
  const choices = [...(sets?.values() || [])]
    .sort((a,b)=>a.name.localeCompare(b.name,"ja",{numeric:true}))
    .map(set=>[set.code,set.name + (set.code.startsWith("box:") ? "" : " ／ " + set.code.toUpperCase())]);
  options(select,choices,sets ? "すべての収録弾" : "タイトルを選択してください");
  select.disabled = !sets;
}

function renderSet() {
  const set = catalog.byTitle.get(applied["search-title"])?.get(applied["search-series"]);
  get("set-catalog").hidden = !set;
  if (!set) return;
  get("set-heading").textContent = set.name + "のBOX・収録カード";
  const parent = get("set-items");
  parent.replaceChildren();
  const items = [...set.items.values()];
  const packages = items.filter(row=>row.type === "box");
  const singles = items.filter(row=>row.type === "single" && catalog.matches(row,normalize(applied.query)));
  const available = new Set([...manual,...window.procurementOffers].filter(row=>row.stock !== 0 &&
    row.title === applied["search-title"] && catalog.identify(row)?.code === set.code)
    .map(row=>row.type === "box" ? "box" : [row.type,normalize(row.code),normalize(row.rarity)].join("|")));
  const write = row => row.name + (row.code ? " ／ " + row.code : "") +
    (row.rarity ? " ／ " + row.rarity : "") +
    (available.has(row.type === "box" ? "box" : [row.type,normalize(row.code),normalize(row.rarity)].join("|")) ? " ／ 同じ収録弾の販売掲載あり" : "");
  append(parent,"h3","BOX");
  append(parent,"p",packages.length ? packages.map(write).join("・") : "BOXの掲載は未確認");
  append(parent,"h3","収録シングル（DB掲載 " + singles.length + "件）");
  const list = append(parent,"ul");
  for (const item of singles.slice(0,setLimit)) {
    const line = append(list,"li",null,"proc-set-row");
    const picture = window.priorityMarket.image(item) ||
      window.procurementOffers.find(row=>row.title===item.title && row.type==="single" &&
        row.code===item.code && row.rarity===item.rarity && catalog.identify(row)?.code===set.code)?.image;
    if (picture) {
      const img = append(line,"img",null,"proc-image");
      img.src = picture;
      img.alt = "";
      img.loading = "lazy";
    }
    append(line,"span",write(item));
  }
  if (!singles.length) append(list,"li","検索条件に合う収録カードはありません。");
  get("set-more").hidden = singles.length <= setLimit;
}

function renderBuyFirst() {
  const {type,area,["search-title"]:title,["search-series"]:series} = applied;
  const query = normalize(applied.query);
  const now = Date.now();
  const filtered = (query || series ? purchases : priorityPrices).filter(row=>row.price > 0 &&
    (!type || row.type===type) && (!title || row.title===title) &&
    (!series || catalog.identify(row)?.code===series) && catalog.matches({...row,name:row.name+" "+row.shop},query) &&
    (!area || (area==="通販" ? ["mail_in","both"].includes(row.method) : String(row.region).includes(area))));
  const ranked = filtered.map(row=>({
    row, fresh:row.photoPage || row.localIntake ? window.priorityMarket.isFresh(row,now) : !expired(row,now) && recent(row.observed,now,72)
  })).sort((a,b)=>{
    const priorityBand = row => row.price>=50 && row.price<=3000;
    return Number(b.fresh)-Number(a.fresh) || Number(Boolean(b.row.photoPage))-Number(Boolean(a.row.photoPage)) ||
      Number(priorityBand(b.row))-Number(priorityBand(a.row)) || Date.parse(b.row.observed)-Date.parse(a.row.observed);
  });
  const parent = get("buy-first-items");
  parent.replaceChildren();
  get("buy-first-count").textContent = ranked.length + "件 ／ 72時間以内 " +
    ranked.filter(item=>item.fresh).length + "件";
  for (const {row,fresh} of ranked.slice(0,buyFirstLimit)) {
    const item = append(parent,"div",null,"proc-card");
    const body = append(item,"div",null,"proc-product");
    const picture = window.priorityMarket.image(row) || window.procurementOffers.find(sale=>
      sale.title===row.title && sale.code===row.code && sale.rarity===row.rarity &&
      sale.series && sale.series===row.series)?.image;
    const img = append(body,picture ? "img" : "div",null,"proc-image");
    if (picture) {img.src=picture;img.alt="";img.loading="lazy";}
    const info = append(body,"div");
    append(info,"strong",row.name+" ／ "+(row.code || "型番未確認"));
    append(info,"p",[row.series || "収録弾未確認",row.printedRarity || row.rarity,row.shop].filter(Boolean).join(" ／ "),"proc-meta");
    const localStatus = acceptanceBook.state(row,now);
    append(info,"p",yen(row.price)+" ／ "+(localStatus==="scheduled" ? "受付前" : localStatus==="ended" || row.acceptance==="ended" || row.state==="ended" ? "受付終了" : !fresh ? "鮮度切れ・保存履歴" :
      row.state==="confirmed" && row.acceptance==="accepting" ? "公式買取価格・受付中" : "参考価格・当日受付は要確認"));
    const links = append(info,"div",null,"proc-links");
    source(links,row.url,"買取価格の出典");
    if(row.sharedIntake && /^[a-f0-9]{64}$/.test(row.originalHash)){
      const original=append(links,"a","取り込み原本");
      original.href="/api/intake/original/"+row.originalHash;original.target="_blank";original.rel="noopener";
    }
    if (row.photo) source(links,row.photo,"価格表画像 "+row.photoPage);
    source(links,row.catalogUrl,"公式カード情報");
    if (row.checkedAt) append(info,"p","掲載 "+formattedDate(row.observed)+" JST ／ 取得 "+
      formattedDate(row.checkedAt)+" JST","proc-meta");
    if (row.terms) append(info,"p",row.terms,"proc-meta");
    if (row.localIntake) {
      const intakeNotes=[row.hours && "買取受付 "+row.hours,row.limit && "上限 "+row.limit+"点",
        row.advance && "事前受付 "+(row.advance==="yes"?"可":"不可")].filter(Boolean).join(" ／ ");
      if (intakeNotes) append(info,"p",intakeNotes,"proc-meta");
    }
    const storeConditions = acceptanceBook.description(row);
    if (storeConditions) {
      append(info,"p","端末の受付条件　"+storeConditions,"proc-meta");
      source(links,acceptanceBook.get(row.shopId).source,"受付条件の確認元");
    }
    if (row.masterStatus==="pending") append(info,"p","商品マスタ照合保留","proc-meta");
    if (!fresh || row.masterStatus==="pending") continue;
    const form = append(item,"div",null,"proc-grid");
    const salePrice = append(form,"label","店頭販売単価（円）");
    const price = append(salePrice,"input");
    price.type="number";price.inputMode="numeric";price.min="0";price.max="100000000";
    const expense = append(form,"label","1点あたりの経費（円）");
    const cost = append(expense,"input");
    cost.type="number";cost.inputMode="numeric";cost.min="0";cost.max="100000000";
    const feedback = append(item,"p","販売価格と経費を入力して試算。","proc-meta");
    feedback.setAttribute("role","status");
    const calculate = ()=>{
      const values=[price.valueAsNumber,cost.valueAsNumber];
      if (!values.every(value=>Number.isSafeInteger(value) && value>=0 && value<=100000000)) {
        feedback.textContent="販売価格と経費を入力して試算。";
        return;
      }
      const rate=reduction(row.shop);
      feedback.textContent="想定利益 "+yen(net(row.price,values[0],rate,values[1]))+
        " ／ 減額 "+rate+"％ ／ 受付・状態・数量は店頭に確認";
    };
    price.addEventListener("input",calculate);
    cost.addEventListener("input",calculate);
  }
  if (!ranked.length) append(parent,"p","該当する買取価格はありません。","proc-meta");
  get("buy-first-more").hidden = ranked.length<=buyFirstLimit;
}

get("buy-first-more").addEventListener("click",()=>{buyFirstLimit+=20;renderBuyFirst();});

function applySearch() {
  applied = Object.fromEntries(criteriaFields.map(id=>[id,id === "budget" ? number(id) : get(id).value]));
  setLimit = 40;
  buyFirstLimit = 20;
  render();
}
get("search-title").addEventListener("change",seriesOptions);
get("set-more").addEventListener("click",()=>{setLimit+=40;renderSet();});
search.addEventListener("submit",event=>{event.preventDefault();applySearch();});
search.addEventListener("reset",()=>{
  setTimeout(()=>{seriesOptions();applySearch();},0);
});

function scheduleDates() {
  return Object.fromEntries(planning.fields.map(key=>[key,get("plan-"+key).value]));
}
function savePlan(message) {
  const dates = scheduleDates();
  const status = get("plan-status");
  if (!planning.validate(dates)) {
    status.textContent = "購入、発送、到着、売却、査定、入金の順に日付を確認してください。";
    return false;
  }
  try {
    localStorage.setItem(planStorage,JSON.stringify({dates,basket:[...basket],checks:[...checks],
      costs:Object.fromEntries(moneyFields.map(id=>[id,get(id).value]))}));
    status.textContent = message;
    return true;
  } catch {
    status.textContent = "この端末に計画を保存できませんでした。";
    return false;
  }
}
function renderSchedule() {
  const dates = scheduleDates();
  const days = planning.daysBetween(dates.purchase,dates.payment);
  get("plan-capital").textContent = "資金拘束 " + (Number.isFinite(days) && days>=0 ? days+"日（購入から入金）" : "未算出");
  const parent = get("plan-risk");
  parent.replaceChildren();
  if (!basket.size) append(parent,"p","まとめ買いに商品を追加すると、売却前に確認する買取先を表示します。","proc-meta");
  for (const [id,{sale,quote}] of basket) {
    const check = checks.get(id);
    const row = append(parent,"div",null,"proc-basket-row");
    append(row,"strong",sale.name + " ／ " + quote.shop);
    append(row,"p",planning.risk(quote,dates.sale,check),"proc-meta");
    source(row,quote.url,"公式の買取価格・条件を開く");
    const label = append(row,"label","再確認時の買取単価（円）");
    const input = append(label,"input");
    input.type = "number";
    input.min = "0";
    input.max = "100000000";
    input.value = check?.price ?? "";
    if (check) append(row,"p","再確認 " + check.date + " ／ " + yen(check.price) +
      " ／ 掲載時との差 " + yen(check.price-quote.price),"proc-meta");
    const mark = append(row,"button","再確認を記録");
    mark.type = "button";
    mark.addEventListener("click",()=>{
      const amount = input.valueAsNumber;
      if (!Number.isSafeInteger(amount) || amount<0 || amount>100000000) {
        get("plan-status").textContent = "公式情報で確認した買取単価を入力してください。";
        return;
      }
      checks.set(id,{date:dateInJapan.format(Date.now()),price:amount});
      if (savePlan("買取単価と再確認日を保存しました。")) renderSchedule();
    });
  }
}
try {
  const saved = JSON.parse(localStorage.getItem(planStorage) || "null");
  if (saved) {
    for (const [key,value] of Object.entries(saved.dates || {})) if (planning.fields.includes(key)) get("plan-"+key).value=value;
    for (const [id,value] of Object.entries(saved.costs || {})) if (moneyFields.includes(id)) get(id).value=value;
    for (const [id,line] of saved.basket || []) if (line.sale && line.quote && positive(line.count)) basket.set(id,line);
    for (const [id,check] of saved.checks || []) checks.set(id,check);
  }
} catch {
  get("plan-status").textContent = "保存済みの計画を読み込めませんでした。";
}
get("schedule-form").addEventListener("submit",event=>{
  event.preventDefault();
  savePlan("日程と仕入れ計画をこの端末に保存しました。");
});
for (const key of planning.fields) get("plan-"+key).addEventListener("change",renderSchedule);
for (const id of moneyFields) get(id).addEventListener("input",renderBasket);
const acceptanceForm = get("buyback-acceptance-form");
const acceptanceFields = ["status","openHours","buyHours","start","end","limit","advance","source"];
options(acceptanceForm.elements.store,(window.priorityStores || []).map(store=>[store.key,store.name]));
function showAcceptance() {
  const store = acceptanceForm.elements.store.value;
  const saved = acceptanceBook.get(store);
  for (const field of acceptanceFields) acceptanceForm.elements[field].value =
    saved[field] ?? (["status","advance"].includes(field) ? "unknown" : "");
}
acceptanceForm.elements.store.addEventListener("change",showAcceptance);
acceptanceForm.addEventListener("submit",async event=>{
  event.preventDefault();
  const values = Object.fromEntries(acceptanceFields.map(field=>[field,acceptanceForm.elements[field].value.trim()]));
  const message = get("acceptance-message");
  if ((values.start && values.end && values.start>=values.end) ||
      (values.source && !https(values.source)) || (values.status==="reviewed" && !https(values.source))) {
    message.textContent = "開始・終了日時の順序と、確認元のHTTPS URLを確認してください。";
    return;
  }
  try {
    await acceptanceBook.write(acceptanceForm.elements.store.value,values);
    message.textContent = "買取受付条件を保存しました。価格の確定区分は維持します。";
    render();
  } catch {
    message.textContent = "受付条件を保存できませんでした。";
  }
});
showAcceptance();
seriesOptions();
applySearch();

window.addEventListener("cm-shared-prices",()=>{
  priorityPrices=window.priorityBuyback || [];
  purchases=[...priorityPrices,...baselinePurchases];
  catalog=window.buildProcurementCatalog(purchases.filter(row=>row.masterStatus!=="pending"),window.procurementOffers,titles,normalize);
  if(applied) render();
});
