(() => {
  const data=window.DATA;
  const feed=window.packFeed;
  const params=new URLSearchParams(location.search);
  const tabNames={detail:"商品詳細",compare:"店舗比較",history:"価格推移・履歴"};
  const tab=Object.hasOwn(tabNames,params.get("tab"))?params.get("tab"):"detail";
  const byId=id=>document.getElementById(id);
  const node=(tag,text,className)=>{
    const element=document.createElement(tag);
    if (text) element.textContent=text;
    if (className) element.className=className;
    return element;
  };
  const link=(text,url)=>{const a=node("a",text);a.href=url;return a;};
  const container=byId("review-content");
  if (!data || !window.buildPokemonBoxData) {
    container.replaceChildren(node("p","価格データを読み込めませんでした。"));
    return;
  }
  const model=window.buildPokemonBoxData(data,feed);
  const row=model.byProductId.get(params.get("product"));
  if (!row) {
    container.replaceChildren(node("p","商品を特定できませんでした。"),link("BOX MARKETから商品を選ぶ","pokemon-box.html"));
    return;
  }
  const requested=row.records.find(item=>item.product.id===params.get("product")).product.id;
  const unit=row.isLoose?"1パック単価":row.conditionLabel==="統一パック"?"統一パック":row.product.y==="pack"?"パック":"BOX";
  const methods=["店舗持ち込み","郵送買取","持ち込み・郵送","買取方法未確認"];
  const timeText=iso=>new Date(iso).toLocaleString("ja-JP",{timeZone:"Asia/Tokyo"});
  const meta=o=>feed?.offerInfo(o);
  const dateOf=o=>meta(o)?.entry.seen||o[5]||"";
  const states={current:"有効な確定価格",saved:"保存価格",reference:"参考価格",closed:"受付終了・停止",unknown:"未確認"};
  const isConfirmed=o=>model.current(o);
  const offerLabel=o=>states[model.priceState(o)];
  const currentScope=()=>model.priceContext(params.get("region"),params.get("method"));
  function tabUrl(key) {
    const query=new URLSearchParams(params);
    query.set("product",requested);
    query.set("tab",key);
    return "offer-review.html?"+query;
  }

  byId("review-heading").textContent=tabNames[tab];
  byId("review-product").textContent=row.product.n+" ／ "+row.conditionLabel+" ／ "+unit;
  document.title=tabNames[tab]+" | "+row.product.n+" | CARD MARKET";
  function updateLinks() {
  for (const key of Object.keys(tabNames)) {
    const a=byId("tab-"+key);
    a.href=tabUrl(key);
    if (key===tab) a.setAttribute("aria-current","page");
  }
  byId("review-radar-nav").href=radarLink(requested);
  }
  updateLinks();

  function radarLink(id) {
    const {region,method}=currentScope();
    return "market.html?"+new URLSearchParams({mode:"radar",title:"pokemon",focus:id,region,method,from:tab});
  }

  function singleOffer(o, history) {
    const shop=data.shops[o[0]]||["店舗未確認","",""];
    const origin=model.offerOrigins.get(o);
    const manual=meta(o);
    const item=node("article","","offer-line");
    const header=node("header");
    header.append(node("h3",shop[0]),node("strong",model.yen(o[2])+(row.isLoose&&o[2]!=null?"/パック":"")));
    item.append(header);
    item.append(node("p",[offerLabel(o),methods[o[1]],(model.shopRegions[o[0]]?.join("・")||"都道府県未確認")+(shop[2]&&shop[2]!==shop[1]?"（"+shop[2]+"）":"")].join(" ／ ")));
    item.append(node("p","取得 "+model.acquisition(o).label));
    if (manual?.entry.posted) item.append(node("p","投稿 "+timeText(manual.entry.posted)));
    item.append(node("p","条件 "+(manual?.text||origin?.cond||"未確認")));
    const source=node("p","出典 "+(data.sources[o[6]]||"未確認"));
    const url=data.urls[o[7]];
    if (/^https?:\/\//i.test(url||"")) {
      const a=link(" 取得元",url);
      a.target="_blank";
      a.rel="noopener";
      source.append(a);
    }
    if (manual?.entry.attachment) {
      const a=link(" 添付買取表",manual.entry.attachment);
      a.target="_blank";
      a.rel="noopener";
      source.append(a);
    }
    item.append(source);
    if (!history && isConfirmed(o) && origin) item.append(link("この商品を差益レーダーで開く",radarLink(origin.id)));
    return item;
  }

  function detail() {
    const box=node("section","","review-panel");
    const top=node("div","","detail-top");
    const image=node("div","画像未確認","no-photo");
    if (row.image) {
      const photo=node("img");
      photo.alt=row.product.n+"の商品画像";
      photo.addEventListener("load",()=>image.replaceWith(photo),{once:true});
      photo.src=row.image;
      top.append(image);
    } else top.append(image);
    const about=node("div");
    about.append(node("h2",row.product.n),node("p","収録弾 "+(row.set||"未確認")),node("p","発売日 "+model.dateLabel(row.release)),node("p","販売単位 "+unit));
    top.append(about);
    box.append(top);
    const {region,method}=currentScope();
    const scope=model.summarize(row,method,region);
    const highest=node("section","","review-panel review-highest");
    highest.append(node("h2","最高買取価格"),node("strong",model.yen(scope.best?.[2]),"review-price"));
    highest.append(node("p",scope.best ?
      "最高値店舗 "+data.shops[scope.best[0]][0]+" ／ 取得 "+model.acquisition(scope.best).label : "72時間以内の確定価格なし"));
    const methodsPanel=node("div","","review-method-prices");
    for (const [label,offer] of [[(region||"全都道府県")+"の持ち込み",scope.bring],["全国の郵送（送料控除前）",scope.mail]]) {
      const item=node("div");
      item.append(node("p",label),node("strong",model.yen(offer?.[2])));
      if (offer) item.append(node("p",data.shops[offer[0]][0]+" ／ "+model.acquisition(offer).label));
      methodsPanel.append(item);
    }
    highest.append(methodsPanel);
    const actions=node("p","","actions");
    actions.append(link("店舗比較",tabUrl("compare")),link("価格推移・履歴",tabUrl("history")),link("差益レーダーで開く",radarLink(requested)));
    if (row.isLoose) actions.append(link("公式投稿の確認・取込","pack-monitor.html?product="+encodeURIComponent(requested)));
    actions.append(link("既存の商品詳細・在庫管理","market.html?"+new URLSearchParams({mode:"box",title:"pokemon",product:requested})));
    container.append(box,highest,actions);
  }

  function compare() {
    const filters=node("div","","context");
    const region=node("select"), method=node("select");
    region.setAttribute("aria-label","持ち込み地域");
    method.setAttribute("aria-label","買取方法");
    region.add(new Option("全都道府県",""));
    for (const prefecture of model.prefectures) region.add(new Option(prefecture,prefecture));
    for (const [value,label] of [["","すべての買取方法"],["bring","持ち込み"],["mail","全国の郵送"],["all","方法未確認を含む全履歴"]]) method.add(new Option(label,value));
    region.value=currentScope().region;
    method.value=params.get("method")||"";
    filters.append(region,method);
    const list=node("section");
    container.append(filters,list);
    function render() {
      params.set("region",region.value);
      params.set("method",method.value);
      window.history.replaceState(null,"",tabUrl("compare"));
      updateLinks();
      const view=model.summarize(row,method.value,region.value);
      const offers=method.value==="all"?row.product.o:[...view.scoped,...(!method.value?row.product.o.filter(o=>o[1]===3):[])];
      const summary=node("div","","review-panel");
      summary.append(node("h2","最高買取価格 "+model.yen(view.best?.[2])),node("p",(region.value||"全都道府県")+"の持ち込み "+model.yen(view.bring?.[2])+
        " ／ 全国の郵送 "+model.yen(view.mail?.[2])+"（送料控除前）"));
      list.replaceChildren(summary);
      for (const [state,label] of Object.entries(states)) {
        const matching=offers.filter(o=>model.priceState(o)===state).sort((a,b)=>
          state==="current"?b[2]-a[2]||dateOf(b).localeCompare(dateOf(a)):dateOf(b).localeCompare(dateOf(a)));
        const group=node("section","","review-group");
        group.append(node("h2",label+"（"+matching.length+"件）"));
        if (matching.length) group.append(...matching.map(o=>singleOffer(o,false)));
        else group.append(node("p","該当する価格なし"));
        list.append(group);
      }
    }
    region.addEventListener("change",render);
    method.addEventListener("change",render);
    render();
  }

  function history() {
    const panel=node("section","","review-panel");
    panel.append(node("h2","価格推移"),node("p","確認できた掲載日の価格を表示。郵送は送料控除前。"));
    const controls=node("div","","history-period");
    const windows=[["7","7日"],["30","30日"],["90","90日"],["all","全期間"]];
    const shop=node("select");
    shop.setAttribute("aria-label","店舗別価格推移");
    shop.add(new Option("全店舗の最高値",""));
    for (const id of [...new Set(row.product.o.map(o=>o[0]))]) shop.add(new Option(data.shops[id][0],id));
    const condition=node("select");
    condition.setAttribute("aria-label","履歴の買取条件");
    const conditionOf=o=>{
      const offer=meta(o);
      if (offer) {
        const e=offer.entry;
        const checks=[e.searched==="accepted"?"サーチ済み可":e.searched==="rejected"?"サーチ済み不可":"",
          e.min&&"最低数量 "+e.min,e.max&&"上限 "+e.max,e.weight,e.shipping,e.terms].filter(Boolean);
        if (checks.length) return checks.join(" ／ ");
      }
      const raw=model.offerOrigins.get(o)?.cond || "";
      if (/ペリペリ|輸送|重量|サーチ|数量|開封済/.test(raw)) return raw;
      return row.conditionLabel;
    };
    const samples=row.product.o.filter(o=>o[3]===0&&o[4]!==2&&o[2]>0&&o[5]&&[0,1,2].includes(o[1]));
    for (const label of new Set(samples.map(conditionOf))) condition.add(new Option(label,label));
    const chart=node("div","","history-chart");
    const note=node("p");
    const legend=node("p","","history-legend");
    legend.append(node("span","● 持ち込み最高値","bring-legend"),node("span","● 郵送最高値","mail-legend"));
    panel.append(controls,shop,condition,legend,chart,note);
    let period=windows.some(([value])=>value===params.get("days"))?params.get("days"):"7";
    if (params.has("shop")) shop.value=params.get("shop");
    if (params.has("terms")) condition.value=params.get("terms");

    function render() {
      params.set("days",period);
      params.set("shop",shop.value);
      params.set("terms",condition.value);
      window.history.replaceState(null,"",tabUrl("history"));
      updateLinks();
      for (const button of controls.children) button.setAttribute("aria-pressed",String(button.value===period));
      const today=new Intl.DateTimeFormat("sv-SE",{timeZone:"Asia/Tokyo",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
      const day=86400000;
      const end=Date.parse(today);
      const limit=period==="all"?-Infinity:end-(Number(period)-1)*day;
      const daily=[new Map(),new Map()];
      for (const o of samples) {
        const time=Date.parse(o[5]);
        if (time<limit || time>end || (shop.value!==""&&Number(shop.value)!==o[0]) || conditionOf(o)!==condition.value) continue;
        for (const channel of [0,1]) if (o[1]===channel||o[1]===2) daily[channel].set(time,Math.max(daily[channel].get(time)||0,o[2]));
      }
      const plotted=daily.flatMap(values=>[...values.entries()]);
      if (!plotted.length) {
        chart.replaceChildren(node("p","選択範囲で条件が一致する価格記録がありません。"));
        note.textContent="記録のない日には価格を表示しません。";
        return;
      }
      const canvas=node("canvas");
      canvas.width=640; canvas.height=260;
      canvas.setAttribute("role","img");
      canvas.setAttribute("aria-label","選択した買取条件の持ち込みと郵送の価格推移。数値はグラフ下の記録で確認できます。");
      chart.replaceChildren(canvas);
      const ctx=canvas.getContext("2d");
      if (ctx) {
        const oldest=period==="all"?Math.min(...plotted.map(([date])=>date)):limit;
        const newest=period==="all"?Math.max(...plotted.map(([date])=>date)):end;
        const minimum=Math.min(...plotted.map(([,price])=>price)), maximum=Math.max(...plotted.map(([,price])=>price));
        const scale=Math.max(maximum-minimum, Math.max(maximum*.12,1)), low=(maximum+minimum-scale)/2;
        const x=date=>oldest===newest?340:64+(date-oldest)/(newest-oldest)*556;
        const y=price=>215-(price-low)/scale*185;
        ctx.font="14px system-ui";
        ctx.fillStyle="#a8afbb";
        for (const fraction of [0,.5,1]) {
          const price=low+fraction*scale;
          const line=y(price);
          ctx.strokeStyle="#303642";ctx.beginPath();ctx.moveTo(64,line);ctx.lineTo(622,line);ctx.stroke();
          ctx.fillText("¥"+Math.round(price).toLocaleString("ja-JP"),3,line+4);
        }
        const tickDays=oldest===newest?[oldest]:[oldest,Math.round((oldest+newest)/(2*day))*day,newest];
        for (const date of new Set(tickDays)) {
          const label=new Date(date).toISOString().slice(5,10).replace("-","/");
          ctx.fillText(label,Math.min(599,Math.max(51,x(date)-14)),246);
        }
        daily.forEach((values,index)=>{
          const points=[...values.entries()].sort(([a],[b])=>a-b);
          ctx.fillStyle=ctx.strokeStyle=index===0?"#87b9ff":"#67dcb1";
          ctx.lineWidth=3;
          let previous=null;
          for (const [date,price] of points) {
            if (previous && date-previous[0]===day) {
              ctx.beginPath();ctx.moveTo(x(previous[0]),y(previous[1]));ctx.lineTo(x(date),y(price));ctx.stroke();
            }
            ctx.beginPath();ctx.arc(x(date),y(price),4,0,2*Math.PI);ctx.fill();
            previous=[date,price];
          }
        });
      }
      note.textContent="持ち込み "+daily[0].size+"日 ／ 郵送 "+daily[1].size+"日。記録のない日は補完していません。";
    }
    for (const [value,label] of windows) {
      const button=node("button",label);
      button.type="button";button.value=value;
      button.addEventListener("click",()=>{period=value;render();});
      controls.append(button);
    }
    shop.addEventListener("change",render);
    condition.addEventListener("change",render);
    render();
    container.append(panel,node("h2","店舗別価格履歴"),...[...row.product.o].sort((a,b)=>dateOf(b).localeCompare(dateOf(a))).map(o=>singleOffer(o,true)));
  }

  container.replaceChildren();
  if (tab==="compare") compare();
  else if (tab==="history") history();
  else detail();
})();
