const titleKey = document.body.dataset.marketTitle;
const dataset = window.DATA;
const numberFormat = new Intl.NumberFormat("ja-JP");

function showCount(category, count) {
  document.getElementById(category + "-count").textContent = numberFormat.format(count) + " 商品";
}

if (dataset) {
  const products = dataset.products.filter(product => product.t === titleKey);
  const counts = {
    box: products.filter(product => ["box", "pack"].includes(product.y)).length,
    single: products.filter(product => product.y === "single").length,
    graded: products.filter(product => ["psa", "ars"].includes(product.y)).length,
    buylist: products.filter(product => product.o.length > 0).length
  };
  for (const [category, count] of Object.entries(counts)) showCount(category, count);

  if (titleKey === "dragon_ball") {
    const seriesCounts = {fusion_world: 0, super_divers: 0};
    for (const product of products) {
      const series = dragonBallSeries(product);
      if (series) seriesCounts[series]++;
    }
    for (const [series, count] of Object.entries(seriesCounts)) showCount(series, count);

    const unclassified = products.length - seriesCounts.fusion_world - seriesCounts.super_divers;
    if (unclassified) {
      const note = document.getElementById("series-note");
      note.textContent = "シリーズ未確認の " + numberFormat.format(unclassified) + " 商品は下の相場一覧で確認できます。";
      note.hidden = false;
    }
  }

  if (dataset.asOf) {
    document.getElementById("snapshot-date").textContent =
      "保存データ " + dataset.asOf.slice(5).replace("-", "/");
  }
}

const details = {
  up: ["価格上昇", "上昇件数を確認できる比較データがありません。"],
  down: ["価格下落", "下落件数を確認できる比較データがありません。"],
  lottery: ["抽選・予約管理", "この検証版では、応募状況・締切・結果は未接続です。"]
};
const dialog = document.querySelector("dialog");
for (const button of document.querySelectorAll("[data-detail]")) {
  button.addEventListener("click", () => {
    const [title, message] = details[button.dataset.detail];
    dialog.querySelector("h2").textContent = title;
    dialog.querySelector("p").textContent = message;
    dialog.showModal();
  });
}
