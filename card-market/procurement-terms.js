"use strict";

window.procurementTerms = (() => {
  const rates = [0,10,20,30];
  const normalize = value => String(value ?? "").normalize("NFKC").toLowerCase().trim();
  const net = (buy, retail, rate, cost = 0) => Math.floor(buy * (100-rate) / 100) - retail - cost;
  const expired = (quote, now) => quote.state === "ended" || quote.state === "stale" ||
    ["ended","closed","paused","excluded"].includes(quote.acceptance) ||
    (Boolean(quote.until) && !(Date.parse(quote.until) > now));
  const storeKey = store => {
    const name = normalize(store).replace(/\s+/g,"");
    return /^(?:買取)?expo$/.test(name) ? "買取expo" : name;
  };

  function guarantee(sale, rule) {
    if (sale.title !== rule.title || sale.type !== rule.type) return null;
    const rarity = normalize(sale.rarity);
    if (rule.rarities.length && rarity && !rule.rarities.some(value => normalize(value) === rarity)) return null;
    if (rule.excludedCodes?.some(value => normalize(value) === normalize(sale.code))) return null;
    if (rule.series?.length && sale.series &&
        !rule.series.some(value => normalize(value) === normalize(sale.series))) return null;
    const missing = [];
    if (rule.rarities.length && !rarity) missing.push("rarity");
    if (!sale.series) missing.push("series");
    if (!sale.code) missing.push("code");
    if (!rule.conditions?.length || !rule.conditions.some(value => normalize(value) === normalize(sale.condition))) {
      if (sale.condition && rule.excludedConditions?.some(value => normalize(value) === normalize(sale.condition))) return null;
      missing.push("condition");
    }
    if (!rule.scopeVerified) missing.push("scope");
    const unidentified = sale.type === "single" && missing.some(field=>["rarity","series","code"].includes(field));
    return {...rule, price:unidentified ? null : rule.price, kind:"guarantee", missing};
  }

  return {rates,net,expired,storeKey,guarantee};
})();
