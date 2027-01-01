(() => {
  const data = window.DATA;
  if (!data) return;
  const key = "card-market-pack-evidence-v1";
  const maxAge = 72 * 60 * 60 * 1000;
  const shops = [
    {key:"hiyoko",name:"買取ひよこ",handle:"kaitorihiyoko",aliases:/ひよこ/,region:"",address:"拠点未確認"},
    {key:"expo",name:"買取EXPO",handle:"kaitoriexpo",aliases:/EXPO/i,region:"愛知",address:"名古屋"},
    {key:"lion",name:"買取らいおん",handle:"raion_card",aliases:/らいおん/,region:"愛知",address:"名古屋市中区・上前津（大須）"}
  ];
  const statusLabel = {open:"受付中", closed:"受付終了", paused:"受付停止", unknown:"未確認"};
  const searchLabel = {accepted:"サーチ済み可", rejected:"サーチ済み不可", unknown:"サーチ済み可否未確認"};
  const noteLabels = {min:"最低数量", max:"数量上限", weight:"重量条件", shipping:"送料条件", terms:"その他の条件"};
  const normalize = value => (value || "").normalize("NFKC");
  function isLoose(p) {
    if (p.t !== "pokemon" || /統一パック|touitsu_pack/.test(p.n+" "+p.cond)) return false;
    return /バラパック/.test(p.n+" "+p.cond) || (p.y === "pack" &&
      !/box|ボックス|セット|プロモ|デッキ/i.test(normalize(p.n)));
  }
  function packName(value) {
    return normalize(value).trim().toLowerCase().replace(/\s*(?:バラ)?パック$/,"");
  }
  const inventory = data.products.filter(isLoose);
  const candidates = Object.entries(window.pokemonBoxCatalog || {}).filter(([name,meta]) =>
    !meta?.noPack && !inventory.some(p=>packName(p.n)===name)
  ).map(([name,meta])=>({
    id:"pokemon:loose:"+meta.set.toLowerCase(), n:name, s:meta.set, c:meta.set,
    t:"pokemon", y:"pack", cond:"バラパック", rel:meta.release, h:null, ref:null,
    newest:"", cid:null, r:"", g:"", ended:false, miss:0, o:[]
  }));
  const registerable = [...inventory,...candidates];
  function text(e) {
    return [statusLabel[e.status],searchLabel[e.searched], ...Object.entries(noteLabels).map(([k,label]) =>
      e[k] ? label+" "+e[k] : ""
    )].filter(Boolean).join(" ／ ");
  }
  function load() {
    try { const values=JSON.parse(localStorage.getItem(key)||"[]"); return Array.isArray(values) ? values : []; }
    catch { return []; }
  }
  function sourceMatches(shop,input) {
    try {
      const url = new URL(input);
      return url.protocol === "https:" && ["x.com","twitter.com","www.x.com","www.twitter.com"].includes(url.hostname) &&
        new RegExp("^/"+shop.handle+"/status/\\d+(?:/(?:photo|video)/\\d+)?/?$","i").test(url.pathname);
    } catch { return false; }
  }
  function validate(e) {
    const shop=shops.find(s=>s.key===e.shop);
    if (!shop || !sourceMatches(shop,e.source)) throw new Error("選択した店舗の公式X投稿URLを入力してください。");
    if (!registerable.some(p=>p.id===e.product)) throw new Error("確認済みのバラパック商品を選択してください。");
    const post=Date.parse(e.posted), seen=Date.parse(e.seen), until=Date.parse(e.until);
    if (!Number.isFinite(post) || !Number.isFinite(seen) || post>seen || seen>Date.now() ||
        (e.until && (!Number.isFinite(until) || until<=post))) throw new Error("投稿・取得・終了日時を確認してください。");
    if (!Object.hasOwn(statusLabel,e.status) || !Object.hasOwn(searchLabel,e.searched) || !["0","1","2","3","all"].includes(e.method) ||
        (e.method==="all" && !["closed","paused"].includes(e.status))) throw new Error("買取方法、受付状況、サーチ条件を確認してください。");
    if ((e.price || e.status==="open") && !(Number.isSafeInteger(Number(e.price)) && Number(e.price)>0)) throw new Error("確認した1パック単価を入力してください。");
    if ([e.min,e.max].some(value=>value && (!Number.isSafeInteger(Number(value)) || Number(value)<1))) throw new Error("数量は正の整数で登録してください。");
    if (e.min && e.max && Number(e.min)>Number(e.max)) throw new Error("数量上限を最低数量以上にしてください。");
    if (e.attachment && !/^https:\/\/pbs\.twimg\.com\/media\/[a-zA-Z0-9_-]+/.test(e.attachment) &&
        !(sourceMatches(shop,e.attachment) && /\/photo\/\d+/.test(e.attachment))) throw new Error("公式Xの添付画像URLを入力してください。");
  }
  function prepare(entry) {
    validate(entry);
    return {...entry,unit:"pack",condition:"loose",origin:"manual-reviewed"};
  }
  const byOffer=new WeakMap();
  const shared=window.sharedMarketFeed;
  const entries=(shared?.packEvents||[]).filter(e=>{
    try { validate(e); return e.unit==="pack" && e.condition==="loose"; }
    catch { return false; }
  });
  const entriesOf = p => entries.filter(e=>e.product===p.id);
  const newer=(a,b)=>Date.parse(b.posted)-Date.parse(a.posted)||Date.parse(b.seen)-Date.parse(a.seen);
  const channels = method => method==="all" || method==="2" ? ["0","1"] : [method];
  function active(e,channel,now=Date.now()) {
    const latest=entries.filter(x=>x.product===e.product && x.shop===e.shop &&
      (x.searched===e.searched || x.method==="all" || ["closed","paused"].includes(x.status)) &&
      channels(x.method).includes(channel)).sort(newer)[0];
    return ["0","1"].includes(channel) && latest===e && e.status==="open" && now-Date.parse(e.seen)<=maxAge &&
      now-Date.parse(e.posted)<=maxAge && (!e.until || now<Date.parse(e.until));
  }
  const dateOnly = iso => new Intl.DateTimeFormat("sv-SE",{timeZone:"Asia/Tokyo",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date(iso));
  function indexOf(values,value) {
    const index=values.indexOf(value);
    return index>=0 ? index : values.push(value)-1;
  }
  function attach() {
    data.products.push(...candidates.filter(p=>entries.some(e=>e.product===p.id)));
    for (const p of data.products.filter(isLoose)) {
      // The source snapshot remains unchanged on disk. Old quotes remain in the in-memory history.
      for (const o of p.o) {
        const shop=shops.find(s=>s.aliases.test(data.shops[o[0]][0]));
        const assumedDayStart=Date.parse((o[5]||"")+"T00:00:00+09:00");
        if (shop || !Number.isFinite(assumedDayStart) || Date.now()-assumedDayStart>maxAge) o[8]=0;
      }
      for (const e of entriesOf(p)) {
        const shop=shops.find(s=>s.key===e.shop);
        let shopIndex=data.shops.findIndex(s=>s[0]===shop.name && s[1]===shop.region);
        if (shopIndex<0) shopIndex=data.shops.push([shop.name,shop.region,shop.address])-1;
        for (const channel of channels(e.method)) {
          const offer=[shopIndex,Number(channel),Number(e.price)||null,0,e.status==="open"?1:e.status==="unknown"?0:2,
            dateOnly(e.seen),indexOf(data.sources,"公式X・出典付き確認登録"),indexOf(data.urls,e.source),Number(active(e,channel))];
          byOffer.set(offer,{entry:e,channel});
          p.o.push(offer);
        }
        const seen=dateOnly(e.seen);
        if (!p.newest || seen>p.newest) p.newest=seen;
      }
      p.h=p.o.reduce((highest,o)=>o[8]===1&&o[3]===0&&o[2]>0?Math.max(highest??0,o[2]):highest,null);
    }
  }
  function observedActive(entry,now=Date.now()) {
    const seen=Date.parse(entry.seen);
    const observed=Date.parse(entry.posted||entry.seen);
    return entry.status==="open" && entry.verification==="confirmed" && Number(entry.price)>0 &&
      entry.method!=="3" && now>=seen && now-seen<=maxAge && now-observed<=maxAge &&
      (!entry.until || now<Date.parse(entry.until)) &&
      !shared.marketEvents.some(other=>other!==entry && other.product===entry.product && other.shop===entry.shop &&
        other.method===entry.method && Date.parse(other.posted||other.seen)>observed);
  }
  function attachObservations() {
    const index=new Map(data.products.map(product=>[product.id,product]));
    const shopsById=new Map();
    for (const entry of shared?.marketEvents||[]) {
      const product=index.get(entry.product);
      if (!product || product.y!==entry.unit || product.cond!==entry.condition || isLoose(product) ||
          !/^https:\/\//i.test(entry.source||"") || !Number.isFinite(Date.parse(entry.seen))) continue;
      let shop=shopsById.get(entry.shop);
      if (shop===undefined) {
        shop=data.shops.findIndex(item=>item[0]===entry.shopName);
        if (shop<0) shop=data.shops.push([entry.shopName,entry.region,entry.address])-1;
        shopsById.set(entry.shop,shop);
      }
      const date=dateOnly(entry.seen);
      const method=Number(entry.method);
      const price=Number(entry.price)||null;
      const verification=entry.verification==="confirmed"?0:entry.verification==="reference"?1:2;
      const status=entry.status==="open"?1:entry.status==="paused"||entry.status==="closed"?2:0;
      const record=product.o.find(o=>o[0]===shop && o[1]===method && o[2]===price && o[3]===verification &&
        o[4]===status && o[5]===date && data.urls[o[7]]===entry.source);
      const offer=record||[shop,method,price,verification,status,date,indexOf(data.sources,"共通データ取込"),indexOf(data.urls,entry.source),0];
      offer[8]=Number(observedActive(entry));
      byOffer.set(offer,{entry,channel:entry.method,kind:"observation"});
      if (!record) product.o.push(offer);
      if (!product.newest || date>product.newest) product.newest=date;
      product.h=product.o.reduce((highest,o)=>o[8]===1&&o[3]===0&&o[2]>0?Math.max(highest??0,o[2]):highest,null);
    }
  }
  function refresh() {
    let changed=false;
    for (const p of data.products) {
      let touched=false;
      for (const offer of p.o) {
        const manual=byOffer.get(offer);
        if (!manual && !isLoose(p)) continue;
        touched=true;
        const now=Date.now();
        const dayStart=Date.parse((offer[5]||"")+"T00:00:00+09:00");
        const next=manual ? Number(manual.kind==="observation" ? observedActive(manual.entry,now) : active(manual.entry,manual.channel,now)) :
          Number(offer[8]===1 && Number.isFinite(dayStart) && now-dayStart<=maxAge);
        if (next!==offer[8]) {
          offer[8]=next;
          changed=true;
        }
      }
      if(touched) p.h=p.o.reduce((highest,offer)=>offer[8]===1&&offer[3]===0&&offer[2]>0?Math.max(highest??0,offer[2]):highest,null);
    }
    return changed;
  }
  function offerInfo(o) {
    const m=byOffer.get(o);
    if (!m) return null;
    if (m.kind==="observation") return {entry:m.entry,active:observedActive(m.entry),text:m.entry.terms||"条件未確認",kind:m.kind};
    return {entry:m.entry,active:active(m.entry,m.channel),text:text(m.entry),kind:"pack"};
  }
  function changes() {
    const notices=[];
    for (const e of entries) {
      if (e.status!=="open" || !e.price) continue;
      for (const channel of channels(e.method).filter(value=>["0","1"].includes(value))) {
        const previous=entries.filter(x=>x.product===e.product && x.shop===e.shop && x.searched===e.searched &&
          channels(x.method).includes(channel) && x.status==="open" && x.price && Date.parse(x.posted)<Date.parse(e.posted)).sort(newer)[0];
        if (previous && Number(previous.price)!==Number(e.price)) notices.push({entry:e,delta:Number(e.price)-Number(previous.price),channel});
      }
    }
    return notices.sort((a,b)=>newer(a.entry,b.entry));
  }
  attach();
  attachObservations();
  window.packFeed={shops,key,isLoose,load,prepare,text,offerInfo,changes,registerable,refresh,
    sharedEntries:entries,patrol:shared?.patrol||[],connected:Boolean(shared)};
})();
