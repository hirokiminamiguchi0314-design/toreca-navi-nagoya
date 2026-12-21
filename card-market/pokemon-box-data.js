window.buildPokemonBoxData = (dataset, feed) => {
  const prefectures = "北海道 青森県 岩手県 宮城県 秋田県 山形県 福島県 茨城県 栃木県 群馬県 埼玉県 千葉県 東京都 神奈川県 新潟県 富山県 石川県 福井県 山梨県 長野県 岐阜県 静岡県 愛知県 三重県 滋賀県 京都府 大阪府 兵庫県 奈良県 和歌山県 鳥取県 島根県 岡山県 広島県 山口県 徳島県 香川県 愛媛県 高知県 福岡県 佐賀県 長崎県 熊本県 大分県 宮崎県 鹿児島県 沖縄県".split(" ");
  const shopRegions = dataset.shops.map(([, region, address]) =>
    prefectures.filter(name => {
      const short = name === "北海道" ? name : name.slice(0, -1);
      return [short, name].includes(region) || address.includes(name) ||
        address === short || address.startsWith(short + "(") ||
        (name === "兵庫県" && address.startsWith("神戸市"));
    })
  );

  const normalize = value => String(value || "").normalize("NFKC").toLowerCase();
  const yen = value => value == null ? "—" : "¥" + value.toLocaleString("ja-JP");
  const dateLabel = date => date ? date.replaceAll("-", "/") : "未確認";
  const timestamp = date => /^\d{4}-\d{2}-\d{2}$/.test(date || "") ? Date.parse(date + "T00:00:00Z") : NaN;
  const oneDay=86400000;
  const maxAge=72*3600000;
  const dateStart=date=>Number.isFinite(timestamp(date))?Date.parse(date+"T00:00:00+09:00"):NaN;

  const standardCondition = {sealed:"シュリンクあり", unwrapped:"シュリンクなし", pack:"バラパック"};
  const specialCondition = {periperi_none:"ペリペリなし", touitsu_pack:"統一パック"};
  const catalog = window.pokemonBoxCatalog || {};
  const offerOrigins = new WeakMap();

  function conditionOf(product) {
    const name = normalize(product.n);
    const condition = normalize(product.cond);
    if (/バラパック/.test(condition + name)) return "pack";
    if (condition === "touitsu_pack") return "pack";
    if (/シュリンク\s*(?:なし|無し|無)/.test(condition)) return "unwrapped";
    if (/シュリンク\s*(?:あり|有り|有|付き|付)/.test(condition)) return "sealed";
    if (product.y === "pack" && !/box|ボックス|セット/.test(name)) return "pack";
    if (/シュリンク\s*(?:なし|無し|無)/.test(name)) return "unwrapped";
    if (/シュリンク\s*(?:あり|有り|有|付き|付)/.test(name)) return "sealed";
    return "";
  }

  function identityName(name, catalogCode) {
    let cleaned = normalize(name).trim().replace(/\s+/g," ")
      .replace(/^【(?:(?:シュリンク(?:あり|なし|有り|無し|有|無))?box|バラパック)】\s*/,"")
      .replace(/\s+(?:シュリンク(?:あり|なし|有り|無し|有|無|付き)(?:未開封)?|ペリペリなし|統一パック|バラパック)$/,"");
    if (catalogCode && cleaned.endsWith(" " + catalogCode)) cleaned = cleaned.slice(0,-catalogCode.length).trimEnd();
    cleaned = cleaned.replace(/\s+(?:box|ボックス)$/,"");
    return cleaned;
  }

  const catalogNames = new Map(Object.entries(catalog).map(([name, entry]) => [normalize(entry.set),name]));
  function identityOf(product) {
    const condition = conditionOf(product);
    const rawName = normalize(product.n);
    const verifiedCatalogName = catalogNames.get(normalize(product.c)) || catalogNames.get(normalize(product.s));
    const cleaned = identityName(rawName, verifiedCatalogName ? normalize(catalog[verifiedCatalogName].set) : "");
    const barePack = condition === "pack" ? cleaned.replace(/\s*(?:バラ)?パック$/,"") : cleaned;
    let catalogName = [rawName,cleaned,barePack].find(name => Object.hasOwn(catalog,name));
    let name = catalogName || cleaned;
    if (/^(?:(?:ポケモンカードゲーム )?mega )?30th celebration futuristic(?: box(?:\(シール未開封\))?)?$/.test(name)) {
      name = "30th celebration futuristic box";
    }
    if (/^30th celebration\s*カードセット[ (]*9種セット(?:\))?(?:\s*※輸送箱未開封|\(ポケセン輸送箱未開封のみ\))?$/.test(name)) {
      name = "30th celebration カードセット 9種セット";
    }
    if (!catalogName && Object.hasOwn(catalog, name)) catalogName = name;
    const extra = specialCondition[product.cond] ||
      (/^開封済み/.test(product.cond) ? product.cond : "") ||
      (/シール未開封/.test(rawName) ? "シール未開封" : "") ||
      (/輸送(?:箱|ダンボール)未開封|段ボール未開封/.test(product.cond + rawName) ? "輸送箱未開封" : "");
    // An unknown condition shares only its own group, never a known shrink status.
    const packaging = condition === "pack" || (product.y === "pack" && !/box|ボックス/.test(rawName)) ? "pack" : "box";
    const set = catalogName ? "" : normalize(product.s);
    return {name, catalogName, condition, extra, key:JSON.stringify([name, packaging, condition, extra, set])};
  }

  const rawProducts = dataset.products.flatMap((product,index) => {
    if (product.t !== "pokemon" || !["box","pack"].includes(product.y)) return [];
    return [{product,index,identity:identityOf(product)}];
  });
  const groups = new Map();
  for (const record of rawProducts) {
    const {product, identity} = record;
    if (!groups.has(identity.key)) groups.set(identity.key,[]);
    groups.get(identity.key).push(record);
    for (const offer of product.o) offerOrigins.set(offer,product);
  }

  const products = [...groups.values()].map(records => {
    const {identity} = records[0];
    const record = records.find(item => normalize(item.product.n) === identity.name) || records[0];
    const {product} = record;
    const metadata = catalog[identity.catalogName];
    const set = metadata?.set || product.s ||
      (/^(?:[a-z]{1,4}\d{1,2}[a-z]?|sm-p)$/i.test(product.c) ? product.c.toUpperCase() : "");
    const release = product.rel || metadata?.release || records.find(item => item.product.rel)?.product.rel || "";
    const imageRecord = records.find(item => dataset.img?.[item.index]);
    const image = imageRecord ? "assets/img/" + dataset.img[imageRecord.index] :
      metadata?.[identity.condition === "pack" ? "packImage" : "boxImage"];
    return {
      product: {...product,o:records.flatMap(item=>item.product.o)},
      records, condition:identity.condition, conditionLabel:identity.extra || standardCondition[identity.condition] || "商品状態未確認",
      isLoose:records.some(({product})=>feed?.isLoose(product)), confirmedState:Boolean(identity.condition || identity.extra),
      set, release, image,
      search: normalize(records.flatMap(({product})=>[product.n,product.s,product.c]).concat(set).filter(Boolean).join(" "))
    };
  });

  const byProductId=new Map(products.flatMap(row=>row.records.map(({product})=>[product.id,row])));
  function priceContext(region,method) {
    const area=region===null || region===undefined?"愛知県":region;
    const match=prefectures.find(name=>name===area||(name!=="北海道"&&name.slice(0,-1)===area));
    return {region:match||"",method:["bring","mail"].includes(method)?method:""};
  }

  function scopeOffers(product, method, region) {
    return product.o.filter(offer => {
      const [shop, channel] = offer;
      const bring = [0, 2].includes(channel) && (!region || shopRegions[shop]?.includes(region));
      const mail = [1, 2].includes(channel);
      if (method === "bring") return bring;
      if (method === "mail") return mail;
      return bring || mail;
    });
  }

  function acquisition(offer) {
    const observed=feed?.offerInfo(offer)?.entry.seen;
    const exact=observed&&Date.parse(observed);
    const start=dateStart(offer[5]);
    if (Number.isFinite(exact)) {
      return {date:offer[5],min:exact,max:exact,exact:true,
        label:new Date(exact).toLocaleString("ja-JP",{timeZone:"Asia/Tokyo"})};
    }
    return {date:offer[5],min:start,max:start+oneDay,exact:false,
      label:offer[5]?dateLabel(offer[5])+"（時刻未確認）":"未確認"};
  }

  function priceState(offer, now=Date.now()) {
    const register=feed?.offerInfo(offer);
    if (offer[4]===2 || ["paused","closed"].includes(register?.entry.status)) return "closed";
    if (offer[3]===1) return "reference";
    if (offer[3]!==0 || ![0,1,2].includes(offer[1]) || !Number.isFinite(offer[2]) || offer[2]<=0) return "unknown";
    const acquired=acquisition(offer);
    if (!Number.isFinite(acquired.min) || acquired.min>now) return "unknown";
    const cutoff=now-maxAge;
    if ((acquired.exact && acquired.max<cutoff) || (!acquired.exact && acquired.max<=cutoff)) return "saved";
    // A date is an interval, not a midnight timestamp. Do not guess when it spans the cutoff.
    if (acquired.min<cutoff) return "unknown";
    if (register) return register.active ? "current" : "saved";
    return offer[8]===1 ? "current" : "saved";
  }

  function current(offer,now) {
    return priceState(offer,now)==="current";
  }

  function latest(offers) {
    return offers.reduce((date, offer) => Number.isFinite(timestamp(offer[5])) && offer[5] > date ? offer[5] : date, "");
  }

  function highest(offers) {
    return offers.reduce((best, offer) =>
      !best || offer[2] > best[2] || (offer[2] === best[2] && offer[5] > best[5]) ? offer : best, null);
  }

  function summarize(row, method, region, now=Date.now()) {
    ({method,region}=priceContext(region,method));
    const {product} = row;
    const scoped = scopeOffers(product, method, region);
    const confirmed = scoped.filter(offer => current(offer,now));
    const best = highest(confirmed);
    const reference = scoped.filter(offer => {
      const imported=window.priorityMarket?.offerInfo(offer);
      return offer[3] === 1 && Number.isFinite(offer[2]) && offer[2] > 0 &&
        (!imported || window.priorityMarket.isFresh(imported,now));
    })
      .sort((a,b) => (b[5] || "").localeCompare(a[5] || "") || b[2] - a[2])[0];
    const bring = highest(scopeOffers(product, "bring", region).filter(offer => current(offer,now)));
    const mail = highest(scopeOffers(product, "mail", "").filter(offer => current(offer,now)));
    const previous = best && scoped.filter(offer =>
      offer[0] === best[0] && offer[1] === best[1] && offer[6] === best[6] &&
      offer[3] === 0 && offer[4] !== 2 && Number.isFinite(timestamp(offer[5])) && offer[5] < best[5] &&
      Number.isFinite(offer[2]) && offer[2] > 0
    ).sort((a,b) => b[5].localeCompare(a[5]));
    const prior = previous?.[0];
    const comparable = prior && !previous.some(offer => offer[5] === prior[5] && offer[2] !== prior[2]);
    const difference = comparable ? best[2] - prior[2] : null;
    const change = comparable ? difference / prior[2] : null;
    return {...row, scoped, confirmed, best, bring, mail, reference, change, difference, updated: latest(row.product.o)};
  }

  return {products, byProductId, offerOrigins, prefectures, shopRegions, normalize, yen, dateLabel, current, summarize, acquisition, priceState, priceContext};
};
