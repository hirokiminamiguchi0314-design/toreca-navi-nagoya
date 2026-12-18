"use strict";

window.buildProcurementCatalog = (purchases, sales, titles, normalize) => {
  const aliases = {pokemon:"ポケカ ポケモンカード pokemon",one_piece:"ワンピ ワンピカード onepiece",
    yu_gi_oh:"遊戯王 yugioh",union_arena:"ユニアリ unionarena",dragon_ball:"ドラゴンボール db dbfw"};
  const compact = value => normalize(value).replace(/[\s・「」『』]/g,"");
  const tags = new Map();
  for (const [name,data] of Object.entries(window.pokemonBoxCatalog || {})) {
    if (!data.set) continue;
    const code = normalize(data.set);
    const entry = tags.get(code) || {name, names:[], code};
    entry.names.push(name);
    tags.set(code,entry);
  }

  function identify(row) {
    const series = normalize(row.series);
    const title = row.title;
    const type = row.type;
    const name = normalize(row.productName || row.name);
    const key = title === "pokemon" ? series.match(/^([a-z]+\d+[a-z]?)(?=$|[\s/(-])/u)?.[1] : "";
    if (key && tags.has(key)) return tags.get(key);
    if (title === "pokemon" && type !== "single") {
      const exactName = compact(name).replace(/^(?:.*拡張パック|.*【未開封box】)/,"")
        .replace(/\([^)]*\).*$/,"").replace(/【.*】$/,"").replace(/box$/,"");
      const code = normalize(row.code);
      if (tags.has(code)) return tags.get(code);
      const label = [...tags.values()].find(set=>set.names.some(alias=>compact(alias)===exactName));
      if (label) return label;
    }
    if (series && !["未確認","不明","-","未開封box","未開封パック"].includes(series)) {
      return {code:series,name:row.series};
    }
    if (type === "box" && name) return {code:"box:"+name,name:row.productName || row.name};
    return null;
  }

  const byTitle = new Map();
  for (const row of [...purchases,...sales]) {
    if (!Object.hasOwn(titles,row.title) || !["single","box","pack","deck"].includes(row.type)) continue;
    const set = identify(row);
    if (!set) continue;
    if (!byTitle.has(row.title)) byTitle.set(row.title,new Map());
    const sets = byTitle.get(row.title);
    if (!sets.has(set.code)) sets.set(set.code,{...set, items:new Map()});
    const group = sets.get(set.code);
    const label = row.productName || row.name;
    const key = [row.type,compact(label),compact(row.code),compact(row.rarity)].join("|");
    if (row.type === "box" && set.names && [...group.items.values()].some(item=>item.type==="box")) continue;
    if (!group.items.has(key)) group.items.set(key,{...row,name:label});
  }

  function matches(row, query) {
    const group = identify(row);
    const attributes = [row.name,row.productName,row.code,row.series,row.rarity,titles[row.title],aliases[row.title],
      group?.name,group?.code,...(group?.names || [])];
    const values = normalize(attributes.join(" "));
    return query.split(/\s+/).filter(Boolean).every(word => values.includes(word) || compact(values).includes(compact(word)));
  }

  return {byTitle,identify,matches};
};
