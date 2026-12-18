"use strict";

window.buybackAcceptance = (() => {
  const key = "cm-buyback-acceptance-v1";
  function read() {
    try { return JSON.parse(localStorage.getItem(key) || "{}") || {}; }
    catch { return {}; }
  }
  let settings = read();
  function get(shopId) { return Object.hasOwn(settings,shopId) ? settings[shopId] : {}; }
  function state(row, now=Date.now()) {
    const entry = get(row.shopId);
    const start = entry.start ? Date.parse(entry.start+"+09:00") : NaN;
    const end = entry.end ? Date.parse(entry.end+"+09:00") : NaN;
    if (entry.status==="ended" || now>=end) return "ended";
    if (now<start) return "scheduled";
    return "unknown";
  }
  async function write(shopId, entry) {
    if (window.priceIntake) await window.priceIntake.commit({settings:{acceptance:{[shopId]:entry}}});
    const next = {...settings,[shopId]:entry};
    localStorage.setItem(key,JSON.stringify(next));
    settings = next;
  }
  function description(row) {
    const entry = get(row.shopId);
    return [
      entry.openHours && "営業時間 "+entry.openHours,
      entry.buyHours && "買取受付時間 "+entry.buyHours,
      entry.start && "受付開始 "+entry.start.replace("T"," ")+" JST",
      entry.end && "受付終了 "+entry.end.replace("T"," ")+" JST",
      entry.limit && "数量上限 "+entry.limit+"点（単位・対象範囲は出典を確認）",
      entry.advance && entry.advance!=="unknown" && "事前受付 "+(entry.advance==="yes"?"可":"不可"),
      entry.status==="ended" && "終了設定"
    ].filter(Boolean).join(" ／ ");
  }
  window.addEventListener("storage",event=>{if(event.key===key) settings=read();});
  window.addEventListener("cm-shared-prices",()=>{
    settings={...read(),...(window.priceIntake?.snapshot().acceptance || {})};
  });
  return {get,state,write,description};
})();
