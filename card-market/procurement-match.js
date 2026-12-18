"use strict";

window.procurementMatch = (() => {
  const normalize = value => String(value ?? "").normalize("NFKC").toLowerCase().trim();
  const compact = value => normalize(value).replace(/\s+/g, "");
  const setCode = value => normalize(value).match(/^(?:m|sv|sm|s|xy|bw|op|fb|sb|ua)\d+[a-z]?(?=$|[\s/(-])/u)?.[0] ?? "";
  const identityName = value => compact(value).replace(/[『』「」]/g, "");
  const condition = value => {
    const key = compact(value);
    const aliases = {"a":"a","状態a":"a","a-":"a-","状態a-":"a-","シュリンク付き新品未開封":"sealed",
      "新品未開封シュリンク付き":"sealed","シュリンク有":"sealed","シュリンクあり":"sealed",
      "シュリンク無し":"unwrapped","シュリンクなし":"unwrapped"};
    return (Object.hasOwn(aliases,key) ? aliases[key] : "") ||
      (["", "不明", "未確認", "状態指定なし", "状態未確認", "明記なし", "未開封box"].includes(key) ? "" : key);
  };

  function identity(row) {
    return {
      title: compact(row.title), type: row.type, code: compact(row.code),
      series: setCode(row.series) || normalize(row.series), rarity: compact(row.rarity),
      name: identityName(row.productName || row.name), condition: condition(row.condition)
    };
  }

  function key(item) {
    if (!item.title || !item.type || !item.name) return "";
    return JSON.stringify([item.title, item.type, item.type === "single" ? item.code : item.name]);
  }

  function compare(sale, buy) {
    if (sale.name !== buy.name) return null;
    const fields = sale.type === "single" ? ["code", "series", "rarity", "condition"] : ["series", "condition"];
    const missing = [];
    for (const field of fields) {
      if (sale[field] && buy[field] && sale[field] !== buy[field]) return null;
      if (!sale[field] || !buy[field]) missing.push(field);
    }
    return missing;
  }

  function index(rows, itemIdentity) {
    const grouped = new Map();
    for (const row of rows) {
      const item = itemIdentity(row);
      const lookup = key(item);
      if (!lookup || (item.type === "single" && !item.code)) continue;
      if (!grouped.has(lookup)) grouped.set(lookup, []);
      grouped.get(lookup).push({row, item});
    }
    return grouped;
  }

  let indexedPurchases;
  let buyIndex;

  function match(sales, purchases, direction) {
    const results = new Map(sales.map(sale => [sale, []]));
    const saleIndex = index(sales, identity);
    if (indexedPurchases !== purchases) {
      buyIndex = index(purchases,identity);
      indexedPurchases = purchases;
    }
    const primary = direction === "buy" ? buyIndex : saleIndex;
    for (const lookup of primary.keys()) {
      const saleGroup = saleIndex.get(lookup) || [];
      const buyGroup = buyIndex.get(lookup) || [];
      for (const sale of saleGroup) {
        for (const buy of buyGroup) {
          const missing = compare(sale.item, buy.item);
          if (missing) results.get(sale.row).push({...buy.row, missing});
        }
      }
    }
    return results;
  }

  return {match, normalize};
})();
