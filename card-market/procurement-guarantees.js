"use strict";

window.procurementGuarantees = (() => {
  const shop = "おたちゅう。秋葉原5号店GO!GO!トレカ";
  const common = {
    title:"pokemon", shop, region:"秋葉原", method:"bring_in", state:"reference",
    acceptance:"unknown", observed:"2026-12-09T20:11:00Z", scopeVerified:false
  };
  const base = "https://otachu-akiba.com/1gocard/wp-content/uploads/";
  const single = {
    ...common,type:"single",onlyUnlisted:true,
    url:base+"2026/12/pokemonnka-dokaitorihosyou-1024x576.webp",
    terms:"公式掲示は買取リスト未掲載カードに適用。一部対象外あり。商品別の適用・状態・上限・受付期限は店舗に確認。"
  };
  return [
    {...single,rarities:["MA"],price:200},
    {...single,rarities:["AR"],price:100},
    {...single,rarities:["RR"],price:1},
    {...single,rarities:["SR"],price:null,
      terms:single.terms+" SRはポケモン100円、サポーター50円、トレーナーズ10円の掲示。区分未確認のため試算外。"},
    {...common,type:"pack",rarities:[],price:50,conditions:["新品未開封・美品"],
      url:base+"2025/06/pokekapakkukaitorihosyou-1024x506.webp",
      terms:"未開封・美品の1パック50円。集まり次第終了。対象商品の適用・上限・受付状況は店舗に確認。"}
  ];
})();
