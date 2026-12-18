"use strict";

window.priceIntake = (() => {
  const storageKey = "cm-price-intake-v1";
  const normalize = value => String(value ?? "").normalize("NFKC").trim();
  const clean = value => normalize(value).toLowerCase().replace(/\s+/g,"");
  const identity = row => [row.url || row.originalHash,...(row.officialSource ? [row.observed,row.price] : []),...(row.product ? [row.product] :
    [row.code,normalize(row.series).split(/\s+/)[0],row.rarity,row.name]),row.foil ? "foil" : ""].map(clean).join("|");
  const xPost = (input) => {
    try {
      const url = new URL(input);
      const match = url.pathname.match(/^\/([A-Za-z0-9_]{1,15})\/status\/(\d{16,20})(?:\/photo\/\d+)?\/?$/);
      if (url.protocol !== "https:" || !["x.com","twitter.com","www.x.com","www.twitter.com"].includes(url.hostname) ||
          url.username || url.password || url.port || !match) return null;
      const handle = match[1].toLowerCase();
      const time = Number((BigInt(match[2])>>22n)+1288834974657n);
      if (!Number.isFinite(time) || time>Date.now()) return null;
      return {handle,postId:match[2],url:"https://x.com/"+handle+"/status/"+match[2],posted:new Date(time).toISOString()};
    } catch { return null; }
  };
  let shared={};
  const local = () => {
    try {
      const stored=JSON.parse(localStorage.getItem(storageKey) || "{}");
      return stored && typeof stored==="object" ? stored : {};
    } catch { return {}; }
  };
  const snapshot = () => {
    const cached=local();
    return {...cached,...shared,approved:[...(cached.approved || []),...(shared.approved || [])],
      pending:[...(cached.pending || []),...(shared.pending || [])],
      candidates:{...(cached.candidates || {}),...(shared.candidates || {})},
      corrections:{...(cached.corrections || {}),...(shared.corrections || {})}};
  };
  const base = window.priorityBuyback || [];
  function visible() {
    const merged = new Map(base.map(row=>[identity({...row,url:xPost(row.url)?.url || row.url}),row]));
    const rows = snapshot().approved;
    for (const row of Array.isArray(rows) ? rows : []) {
      if (!row || !row.product || row.masterStatus!=="existing" || !Number.isSafeInteger(row.price) ||
          row.price<=0 || (!xPost(row.url) && !(row.sharedIntake && /^[a-f0-9]{64}$/.test(row.originalHash))) || row.state!=="reference") continue;
      if (!merged.has(identity(row))) merged.set(identity(row),row);
    }
    return [...merged.values()];
  }
  function save(value) { localStorage.setItem(storageKey,JSON.stringify(value)); }
  async function request(path,options) {
    const response=await fetch("/api/intake/"+path,{credentials:"same-origin",cache:"no-store",...options});
    if(!response.headers.get("content-type")?.includes("application/json")) throw new Error("共通DBに接続できません。");
    const result=await response.json();
    if(!response.ok) throw new Error(result.error || "共通DBに接続できません。");
    return result;
  }
  async function sync() {
    const next=await request("state");
    if(!Array.isArray(next.prices))throw Error('価格形式未確認')
    const changed=JSON.stringify(next)!==JSON.stringify(shared);
    shared=next;
    if(changed) {
      window.priorityBuyback=visible();
      window.dispatchEvent(new Event("cm-shared-prices"));
    }
    if(!changed)window.dispatchEvent(new Event('cm-price-same'));
    return next;
  }
  const commit = data=>request("commit",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(data)});
  return {xPost,normalize,identity,snapshot,save,base,visible,local,request,sync,commit};
})();
window.priorityBuyback = window.priceIntake.visible();

if (typeof document !== "undefined") {
  let syncing;
  function refreshPrices(){
    if(window.CM_STATIC||window.CM_PRICES_LATEST) return Promise.resolve();
    return syncing ||= window.priceIntake.sync().then(()=>{
      document.getElementById('price-sync-warning')?.remove();
    }).catch(()=>{
      window.dispatchEvent(new Event('cm-price-failed'));
      const target=document.getElementById('summary')||document.getElementById('rc');
      if(!target||document.getElementById('price-sync-warning'))return;
      const warning=document.createElement('p');
      warning.id='price-sync-warning';
      warning.setAttribute('role','status');
      warning.textContent='価格DBに接続できません。読み込み済みの価格のみ表示中です。';
      target.before(warning);
    }).finally(()=>{syncing=null;});
  }
  window.addEventListener("pageshow",refreshPrices);
  document.addEventListener("visibilitychange",()=>{if(!document.hidden) refreshPrices();});
  window.setInterval(()=>{if(!document.hidden) refreshPrices();},45000);
}
