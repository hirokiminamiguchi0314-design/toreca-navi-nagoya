function dragonBallSeries(product) {
  if (product.t !== "dragon_ball") return "";

  const identifiers = [product.c, product.s, product.n].filter(Boolean).join(" ").normalize("NFKC");
  if (/SUPER[ -]DIVERS|スーパーダイバーズ|\bSDV\d/i.test(identifiers)) return "super_divers";
  if (/FUSION[ -]WORLD|フュージョンワールド|\b(?:FB|FS|SB|ST)-?\d{2}\b|\bFP-\d|\bE\d{0,2}-\d/i.test(identifiers)) {
    return "fusion_world";
  }
  return "";
}
