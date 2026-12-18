"use strict";

window.procurementPlan = (() => {
  const day = 86400000;
  const fields = ["purchase","dispatch","arrival","sale","appraisal","payment"];
  const dateIndex = value => /^\d{4}-\d{2}-\d{2}$/.test(value || "") ? Date.parse(value+"T00:00:00Z") / day : NaN;
  const daysBetween = (first,last) => dateIndex(last)-dateIndex(first);
  const japanTime = value => Date.parse(/(?:Z|[+-]\d\d:\d\d)$/.test(value || "") ? value :
    value?.length === 10 ? value+"T00:00:00+09:00" : value+"+09:00");

  function validate(values) {
    const ordered = fields.map(key=>values[key]).filter(Boolean);
    return ordered.every((value,index)=>!index || daysBetween(ordered[index-1],value)>=0);
  }

  function risk(quote,saleDate,checked) {
    if (!saleDate) return "売却予定日を入力すると再確認時期を表示します。";
    const plannedStart = japanTime(saleDate);
    if (quote.until && !(Date.parse(quote.until) >= plannedStart + day)) {
      return "売却予定日に掲載期限が切れる可能性があります。売却前に価格・受付を再確認。";
    }
    if (checked?.date === saleDate) {
      return "売却予定日に再確認済み。最終査定・受付・数量は店舗条件によります。";
    }
    if (!(plannedStart + day <= japanTime(quote.observed)+72*3600000)) {
      return "売却予定日までに取得から72時間を超える可能性があります。価格変動リスクがあるため再確認。";
    }
    return "予定日時点の価格は変動する可能性があります。売却前に公式価格・受付・数量を再確認。";
  }

  return {fields,daysBetween,validate,risk};
})();
