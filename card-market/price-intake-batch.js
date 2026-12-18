"use strict";

(() => {
  const get = id => document.getElementById("batch-"+id);
  const files = get("files");
  const results = get("results");
  const progress = get("progress");
  const entries = new Map();
  const registry = new Map(stores.filter(store=>store.x).map(store=>[store.x.split("/").at(-1).toLowerCase(),store]));
  let busy=false;
  let duplicateCount=0;
  let duration=0;
  let initialized=false;
  let message="";
  const priceValid=row=>/^\d+$/.test(String(row.price)) && Number(row.price)>0 && Number.isSafeInteger(Number(row.price));
  const ready=row=>Boolean(priceValid(row) && catalogMatch(row));
  const eligible=entry=>entry.state==="read" && entry.shop && entry.rows.some(row=>!row.saved && (row.selected || (entry.exact && ready(row))));
  const formatTime=value=>new Date(value).toLocaleString("ja-JP",{timeZone:"Asia/Tokyo"});
  const shown = value=>normalize(value).toLowerCase().replace(/[\s・（）()]/g,"");

  function identify(text) {
    const clean=shown(text);
    const candidates=snapshot().candidates || {};
    const matched=new Map();
    for (const [handle,store] of registry) {
      const names=[store.name,store.existing].filter(Boolean);
      const exactHandle=new RegExp("(?:^|[^a-z0-9_])@"+handle+"(?![a-z0-9_])","i").test(text);
      const nameHit=names.some(name=>clean.includes(shown(name)));
      // A chain-level account does not establish which branch accepts the quote.
      if (nameHit || (exactHandle && !store.chain)) matched.set(store.existing,{shop:store.existing,handle});
    }
    for(const [handle,candidate] of Object.entries(candidates)){
      if(registry.has(handle) || !/^[a-z0-9_]{1,15}$/.test(handle) || !candidate.shop) continue;
      if(new RegExp("(?:^|[^a-z0-9_])@"+handle+"(?![a-z0-9_])","i").test(text)) {
        matched.set(candidate.shop,{shop:candidate.shop,handle});
      }
    }
    return matched.size===1 ? [...matched.values()][0] : {};
  }

  function metadata(raw) {
    const text=normalize(raw);
    const shop=identify(text);
    const dates=[...text.matchAll(/(20\d{2})[年/.-]\s*(\d{1,2})[月/.-]\s*(\d{1,2})日?/g)]
      .map(([,year,month,day])=>[year,month.padStart(2,"0"),day.padStart(2,"0")].join("-"));
    const terms=text.split("\n").map(line=>line.trim()).filter(line=>/受付|上限|限定|最低保証|未開封|事前予約/.test(line));
    const limit=terms.map(line=>line.match(/(?:お一人様|お一人|1人|一人)(?:につき)?\s*(\d+|一)\s*枚(?:まで|限定)/)?.[1]).find(Boolean);
    const hours=terms.find(line=>/買取受付/.test(line) && /\d\s*[:：]\s*\d/.test(line));
    return {...shop,region:shop.shop?.includes("大須")?"名古屋・大須":shop.shop?.includes("名駅")?"名古屋・名駅":"",
      posted:new Set(dates).size===1?dates[0]:"",
      hours:hours || "",limit:limit==="一"?1:Number(limit)||null,
      advance:terms.some(line=>/事前受付(?:不可|なし)/.test(line))?"no":
        terms.some(line=>/事前受付(?:可|あり|必須)/.test(line))?"yes":"",
      terms:terms.join("\n").slice(0,800)};
  }

  async function persist(entry) {
    // The original blob and recoverable draft use the existing intake IndexedDB.
    const db=await openDatabase();
    try {
      await new Promise((resolve,reject)=>{
        const tx=db.transaction(["files","packets"],"readwrite");
        tx.objectStore("files").put(entry.item);
        const {item,...draft}=entry;
        tx.objectStore("packets").put({...draft,packetId:"batch-"+item.hash,hashes:[item.hash],batch:true});
        tx.oncomplete=resolve;
        tx.onabort=tx.onerror=()=>reject(tx.error);
      });
    } finally {db.close();}
  }

  const priceLayouts={
    "らくトレ城北店": {red:true, boxes:[[64,703,353,770],[397,703,679,770],[62,1118,353,1191],[389,1118,681,1191]]},
    "スニダン名古屋パルコ店": {red:false, boxes:[[140,854,264,894],[295,854,429,894],[451,854,590,894],
      [145,1137,258,1177],[297,1137,425,1177],[457,1134,591,1170]]}
  };
  async function readPriceRegions(entry) {
    const layout=priceLayouts[entry.shop];
    if(!layout) return [];
    const image=await createImageBitmap(entry.item.blob);
    const canvas=document.createElement("canvas");
    const rows=[];
    const scaled=document.createElement("canvas");
    try {
      if(Math.abs(image.width/image.height-707/1536)>.008) return rows;
      await intakeWorker();
      await worker.setParameters({tessedit_pageseg_mode:"7",tessedit_char_whitelist:"0123456789"});
      for(const [position,box] of layout.boxes.entries()){
        const [x,y,r,b]=box;
        const width=(r-x)*image.width/707,height=(b-y)*image.height/1536;
        canvas.width=r-x;canvas.height=b-y;
        const ctx=canvas.getContext("2d",{willReadFrequently:true});
        ctx.drawImage(image,x*image.width/707,y*image.height/1536,width,height,0,0,canvas.width,canvas.height);
        const pixels=ctx.getImageData(0,0,canvas.width,canvas.height);
        for(let i=0;i<pixels.data.length;i+=4){
          const red=pixels.data[i],green=pixels.data[i+1],blue=pixels.data[i+2];
          const ink=layout.red ? red>100 && green<red*.56 && blue<red*.50 : (red*299+green*587+blue*114)<110000;
          pixels.data[i]=pixels.data[i+1]=pixels.data[i+2]=ink?0:255;
        }
        ctx.putImageData(pixels,0,0);
        scaled.width=3*canvas.width;scaled.height=3*canvas.height;
        const enlarged=scaled.getContext("2d");
        enlarged.imageSmoothingEnabled=false;
        enlarged.drawImage(canvas,0,0,scaled.width,scaled.height);
        const text=(await worker.recognize(scaled)).data.text.trim();
        if(/^\d{1,8}$/.test(text) && Number(text)>0){
          const row=normalizeRow({price:text},entry.item.name+" ／ 価格枠 "+(position+1));
          rows.push({...row,position:position+1});
        }
      }
      return rows;
    } finally {
      image.close();
      canvas.width=canvas.height=scaled.width=scaled.height=0;
      if(worker) await worker.setParameters({tessedit_pageseg_mode:"3",tessedit_char_whitelist:""});
    }
  }

  async function recognize(entry, manifest) {
    const page=manifest?.attachments.findIndex(asset=>asset.sha256===entry.item.hash)+1;
    if(page){
      Object.assign(entry,xPost(manifest.url),{shop:manifest.shop,region:"名古屋・大須",terms:manifest.terms,exact:true});
      entry.rows=base.filter(row=>xPost(row.url)?.postId===entry.postId && row.photoPage===page)
        .map(row=>normalizeRow(row,entry.item.name));
    } else {
      const recognized=await recognizeIntakeImage(entry.item.blob);
      entry.rawText=recognized.text;
      entry.enlarged=recognized.enlarged;
      for(const [key,value] of Object.entries(metadata(recognized.text))) if(!entry[key] && value) entry[key]=value;
      const rules=snapshot().corrections || {};
      entry.rows=recognized.rows.map(raw=>{
        const row=normalizeRow(raw,entry.item.name);
        const key=entry.handle ? [entry.handle,rawKey(row)].join("|") : "";
        return {...row,...(rules[key] || {}),raw:key};
      });
    }
    entry.state="read";
  }

  async function expandInputs(selected) {
    const output=[];
    for(const file of selected){
      if(!/\.zip$/i.test(file.name)){output.push(file);continue;}
      if(file.size>32_000_000) throw new Error("ZIPは32MB以下にしてください。");
      const archive=await JSZip.loadAsync(await file.arrayBuffer());
      const members=Object.values(archive.files).filter(item=>!item.dir && !item.name.startsWith("__MACOSX/") &&
        /\.(jpe?g|png|webp|json|csv)$/i.test(item.name));
      if(!members.length || members.length>120 || members.some(item=>item._data.uncompressedSize>12_000_000) ||
          members.reduce((count,item)=>count+item._data.uncompressedSize,0)>64_000_000)
        throw new Error("ZIP内の対象ファイルが空か、点数・サイズの上限を超えています。");
      for(const member of members){
        const suffix=member.name.split(".").at(-1).toLowerCase();
        const types={jpg:"image/jpeg",jpeg:"image/jpeg",png:"image/png",webp:"image/webp",json:"application/json",csv:"text/csv"};
        output.push(new File([await member.async("uint8array")],member.name.split("/").at(-1),{type:types[suffix]}));
      }
    }
    return output;
  }

  async function structuredInputs(selected) {
    const output=[];
    for(const file of selected){
      if(!/\.(json|csv)$/i.test(file.name)){output.push(file);continue;}
      if(file.size>2_000_000) throw new Error("構造化データは2MB以下にしてください。");
      const text=await file.text();
      const data=/\.csv$/i.test(file.name)?parseCSV(text):JSON.parse(text);
      const rows=Array.isArray(data)?data:data?.records;
      if(!Array.isArray(rows) || rows.length>2000 || rows.some(row=>!row || typeof row!=="object" || Array.isArray(row)))
        throw new Error("商品行を2,000件以下の配列にしてください。");
      const grouped=new Map();
      for(const row of rows){
        const rawURL=normalize(row.url ?? row["投稿URL"]);
        const post=xPost(rawURL);
        if(rawURL && !post) throw new Error("投稿URLは公式Xの個別投稿URLを入力してください。");
        const known=post && registry.get(post.handle);
        const stated=normalize(row.shop ?? row["店舗名"]);
        if(known && stated && ![known.name,known.existing].includes(stated))
          throw new Error("店舗名とXアカウントが一致しません。");
        const packet={...post,shop:known?.existing || stated,posted:post?.posted || normalize(row.posted ?? row["掲載日"]),
          region:normalize(row.region ?? row["地域"]),terms:normalize(row.terms ?? row["買取条件"]),
          hours:normalize(row.hours ?? row["買取受付時間"]),limit:Number(row.limit ?? row["数量上限"]) || null,
          advance:normalize(row.advance ?? row["事前受付"])};
        const key=JSON.stringify(packet);
        if(!grouped.has(key)) grouped.set(key,{packet,records:[]});
        grouped.get(key).records.push(row);
      }
      for(const group of grouped.values()){
        output.push(new File([JSON.stringify(group)],file.name.replace(/\.(json|csv)$/i,"")+"-"+(group.packet.shop || "店舗未確認")+".json",
          {type:"application/json"}));
      }
    }
    return output;
  }

  const sharedHashes=()=>new Set((snapshot().receipts || []).flatMap(receipt=>receipt.originals.map(item=>item.sha)));
  async function process(retry=false) {
    if(busy) return;
    let inputs=retry ? [...entries.values()].filter(entry=>entry.state==="failed") : [...files.files];
    const pasted=get("text").value.trim();
    if(!retry && pasted) inputs.push(new File([pasted],/^[\[{]/.test(pasted)?"貼り付け.json":"貼り付け.csv"));
    if(!inputs.length){message="原本を選択してください。";update();return;}
    busy=true;message="読み取り中…";duplicateCount=0;progress.max=inputs.length;progress.value=0;
    const started=performance.now();
    update();
    const manifest=await verifiedImages;
    const existing=sharedHashes();
    try {
      if(!retry) inputs=await structuredInputs(await expandInputs(inputs));
      progress.max=Math.max(1,inputs.length);
      for(const input of inputs){
        let entry=retry?input:null;
        const imageStarted=performance.now();
        try {
          if(!entry){
            if(!/^(image\/(jpeg|png|webp)|application\/json)$/.test(input.type) || !input.size || input.size>12_000_000)
              throw new Error("JPEG・PNG・WebPの12MB以下の画像を選んでください。");
            const hash=await sha(input);
            if(entries.has(hash) || existing.has(hash)){duplicateCount++;continue;}
            entry={item:{hash,blob:input,name:input.name},rows:[],state:"reading",checkedAt:new Date().toISOString()};
            entries.set(hash,entry);
            await persist(entry);
          }
          entry.error="";
          if(!entry.item.hash) throw new Error(entry.error || "画像を選び直してください。");
          if(entry.item.blob.type==="application/json"){
            const group=JSON.parse(await entry.item.blob.text());
            Object.assign(entry,group.packet);
            entry.rows=group.records.map(row=>normalizeRow(row,entry.item.name));
            entry.state="read";
          } else await recognize(entry,manifest);
          entry.seconds=Number(((performance.now()-imageStarted)/1000).toFixed(1));
          await persist(entry);
        } catch(error){
          if(!entry){
            entry={item:{name:input.name,blob:input},rows:[],checkedAt:new Date().toISOString()};
            entries.set(Symbol(),entry);
          }
          entry.state="failed";entry.error=error.message;
          entry.seconds=Number(((performance.now()-imageStarted)/1000).toFixed(1));
          if(entry.item.hash) await persist(entry).catch(()=>{});
        } finally {
          progress.value++;
          update();
        }
      }
    } catch(error){
      message=error.message;
    } finally {
      duration=Math.round((performance.now()-started)/1000);
      if(worker){await worker.terminate().catch(()=>{});worker=null;}
      if(!retry && message==="読み取り中…"){files.value="";get("text").value="";message="";}
      busy=false;render();
    }
  }

  function input(parent,label,value,change,type="text") {
    const control=element(element(parent,"label",label),"input");
    control.type=type;control.value=value || "";
    control.addEventListener("change",()=>change(control.value));
    return control;
  }

  function update() {
    const list=[...entries.values()];
    const needs=entry=>!entry.shop || !entry.rows.length || entry.rows.some(row=>!row.saved && !row.selected && (!entry.exact || !ready(row)));
    get("status").textContent=[message,
      progress.value+"/"+progress.max+"枚 "+Math.round(progress.value/progress.max*100)+"%",
      "読取 "+list.filter(entry=>entry.state==="read").length+"枚",
      "失敗 "+list.filter(entry=>entry.state==="failed").length+"枚",
      "要確認 "+list.filter(entry=>entry.state==="read" && needs(entry)).length+"枚",
      "重複 "+duplicateCount+"枚",duration?duration+"秒":""].filter(Boolean).join(" ／ ");
    get("start").disabled=busy || !initialized;
    files.disabled=busy;
    get("retry").hidden=!list.some(entry=>entry.state==="failed" && entry.item.hash);
    get("retry").disabled=busy;
    get("approve").disabled=busy || !list.some(eligible);
  }

  function render() {
    results.replaceChildren();
    for(const url of previewUrls.splice(0)) URL.revokeObjectURL(url);
    const groups=Map.groupBy ? Map.groupBy(entries.values(),entry=>entry.shop || "店舗の確認が必要") :
      [...entries.values()].reduce((map,entry)=>{
        const key=entry.shop || "店舗の確認が必要";
        if(!map.has(key)) map.set(key,[]);
        map.get(key).push(entry);return map;
      },new Map());
    for(const [shop,items] of groups){
      element(results,"h3",shop+" · "+items.length+"枚");
      for(const entry of items){
        const card=element(results,"article");card.className="proc-card";
        const remaining=entry.rows.filter(row=>!row.saved).length;
        const resolved=entry.rows.filter(ready).length;
        element(card,"p",entry.item.name+" ／ "+(entry.error || entry.rows.length+"件・照合 "+resolved+"件・未承認 "+remaining+"件")+
          (entry.seconds===undefined?"":" ／ "+entry.seconds+"秒")+(entry.enlarged?" ／ 拡大で再読取":""));
        if(entry.state==="failed") continue;
        const details=element(card,"details");
        element(details,"summary","原本・読み取り結果を確認");
        details.addEventListener("toggle",()=>{
          if(!details.open || details.dataset.loaded) return;
          details.dataset.loaded="true";
          if(entry.item.blob.type==="application/json"){
            const evidence=element(details,"details");
            element(evidence,"summary","取り込み元データ");
            const pre=element(evidence,"pre");
            pre.style.whiteSpace="pre-wrap";
            entry.item.blob.text().then(text=>{pre.textContent=text;});
          } else {
            const url=URL.createObjectURL(entry.item.blob);previewUrls.push(url);
            const image=element(details,"img");image.src=url;image.alt=entry.item.name;
          }
          const meta=element(details,"div");meta.className="proc-grid";
          const change=(key,value)=>{entry[key]=value;persist(entry).catch(report);update();};
          const store=input(meta,"店舗名",entry.shop,value=>change("shop",normalize(value)));
          store.setAttribute("list","intake-stores");
          input(meta,"地域",entry.region,value=>change("region",value));
          input(meta,"掲載日",entry.posted?.slice(0,10),value=>change("posted",value),"date");
          input(meta,"投稿URL（任意）",entry.url,value=>{
            const post=xPost(value);
            if(value && !post){message="公式Xの投稿URLを確認してください。";update();return;}
            if(post){
              Object.assign(entry,post);
              const store=registry.get(post.handle);
              if(store) entry.shop=store.existing;
            } else {entry.url="";entry.postId=null;}
            persist(entry).catch(report);render();
          },"url");
          if(!entry.rows.length) element(details,"p","商品行を特定できませんでした。原本・OCR全文を確認してください。");
          const terms=element(element(details,"label","買取条件（要確認）"),"textarea");
          terms.value=entry.terms || "";terms.addEventListener("change",()=>change("terms",terms.value));
          if(entry.rawText){
            const recognized=element(details,"details");
            element(recognized,"summary","OCR全文");
            const pre=element(recognized,"pre",entry.rawText);
            pre.style.cssText="white-space:pre-wrap;overflow-wrap:anywhere";
          }
          input(meta,"買取受付時間",entry.hours,value=>change("hours",value));
          input(meta,"数量上限",entry.limit,value=>change("limit",Number(value) || null),"number");
          const advance=element(element(meta,"label","事前受付"),"select");
          advance.add(new Option("未確認",""));advance.add(new Option("可","yes"));advance.add(new Option("不可","no"));
          advance.value=entry.advance || "";
          advance.addEventListener("change",()=>change("advance",advance.value));
          const all=element(details,"button","原本と照合済みの商品をまとめて選択");
          all.type="button";
          all.addEventListener("click",()=>{
            entry.rows.filter(ready).forEach(row=>row.selected=true);
            details.querySelectorAll("[data-row-confirm]").forEach(control=>control.checked=control.row.selected);
            persist(entry).catch(report);update();
          });
          if(!entry.exact && entry.item.blob.type.startsWith("image/")){
            const zoom=element(details,"button","小さい文字を拡大して再読取");
            zoom.type="button";
            zoom.addEventListener("click",async()=>{
              if(busy) return;
              busy=true;zoom.disabled=true;message="拡大して再読み取り中…";update();
              const started=performance.now();
              try {
                const regional=await readPriceRegions(entry);
                const outcome=regional.length
                  ? {enlarged:true,text:"",rows:[]}
                  : await recognizeIntakeImage(entry.item.blob,{enlarge:true});
                if(!outcome.enlarged) {message="この画像は拡大再読取の対象サイズを超えています。";return;}
                entry.enlarged=true;
                entry.rawText=[entry.rawText?.split("\n\n--- 拡大再読取 ---\n")[0],outcome.text].filter(Boolean).join("\n\n--- 拡大再読取 ---\n");
                const rules=snapshot().corrections || {};
                const existing=new Set(entry.rows.map(rawKey));
                const existingPositions=new Set(entry.rows.map(row=>row.position).filter(Boolean));
                let added=0;
                for(const raw of outcome.rows){
                  const row=normalizeRow(raw,entry.item.name);
                  const key=rawKey(row);
                  if(existing.has(key)) continue;
                  existing.add(key);
                  const correction=entry.handle ? [entry.handle,key].join("|") : "";
                  entry.rows.push({...row,...(rules[correction] || {}),raw:correction});
                  added++;
                }
                for(const row of regional){
                  if(existingPositions.has(row.position)) continue;
                  entry.rows.push(row);
                  added++;
                }
                await persist(entry);
                message="拡大再読取 "+((performance.now()-started)/1000).toFixed(1)+"秒 ／ 追加候補 "+added+"件";
              } catch(error){report(error);}
              finally{
                if(worker){await worker.terminate().catch(()=>{});worker=null;}
                busy=false;render();
              }
            });
          }
          const rowsBox=element(details,"div");
          const addRow=row=>{
            const item=element(rowsBox,"fieldset");
            element(item,"legend",(row.position ? "価格枠 "+row.position+" ／ " : "")+(row.name || "商品未特定")+(row.saved?" ／ 保存済み":""));
            if(row.saved) return;
            const grid=element(item,"div");grid.className="proc-grid";
            for(const [key,label] of Object.entries(fields)) input(grid,label,row[key],value=>{row[key]=value;persist(entry).catch(report);update();},key==="price"?"number":"text");
            const foil=element(element(item,"label","ホイル"),"input");foil.type="checkbox";foil.checked=row.foil;
            foil.addEventListener("change",()=>{row.foil=foil.checked;persist(entry).catch(report);update();});
            const confirm=element(element(item,"label","原本照合済み"),"input");
            confirm.type="checkbox";confirm.checked=row.selected;confirm.dataset.rowConfirm="";confirm.row=row;
            confirm.addEventListener("change",()=>{row.selected=confirm.checked;persist(entry).catch(report);update();});
            const button=element(item,"button","この商品を承認");button.type="button";
            button.addEventListener("click",()=>save(entry,row));
          };
          const ordered=[...entry.rows].sort((a,b)=>Number(ready(a))-Number(ready(b)));
          let offset=0;
          const loadRows=()=>{
            ordered.slice(offset,offset+25).forEach(addRow);
            offset+=25;moreRows.hidden=offset>=ordered.length;
          };
          const moreRows=element(details,"button","さらに表示");moreRows.type="button";moreRows.addEventListener("click",loadRows);
          loadRows();
          const add=element(details,"button","商品を修正・追加");add.type="button";
          add.addEventListener("click",()=>{const row=normalizeRow({},entry.item.name);entry.rows.push(row);addRow(row);});
        });
      }
    }
    const history=get("history");history.replaceChildren();
    for(const receipt of (snapshot().receipts || []).slice(0,30)){
      const item=element(history,"li",receipt.shop+" ／ "+formatTime(receipt.checkedAt)+" ／ ");
      for(const original of receipt.originals) {
        const link=element(item,"a",original.name || "原本");
        link.href="/api/intake/original/"+original.sha;link.target="_blank";link.rel="noopener";
      }
    }
    update();
  }
  const previewUrls=[];

  function report(error){message=error.message;update();}

  async function save(single,row) {
    if(busy) return;
    busy=true;message="共通DBへ保存中…";update();
    let added=0,duplicates=0,held=0,failed=0;
    try {
      for(const entry of single?[single]:entries.values()){
        const chosen=(row?[row]:entry.rows.filter(item=>item.selected || (entry.exact && ready(item))))
          .filter(item=>!item.saved && ready(item));
        if(!entry.shop || !chosen.length){if(single) held++;continue;}
        const corrections={};
        const prepared=chosen.map(item=>{
          if(item.raw) corrections[item.raw]={name:item.name,code:item.code,series:item.series,rarity:item.rarity,foil:item.foil};
          return {name:normalize(item.name),code:number(item.code),series:normalize(item.series),rarity:normalize(item.rarity),
            price:Number(item.price),foil:item.foil,product:catalogMatch(item),originalHash:entry.item.hash,correctionKey:item.raw};
        });
        try {
          const total=await syncReceipt({...entry,hashes:[entry.item.hash]},prepared,corrections);
          added+=total.added;duplicates+=total.duplicate;
          chosen.forEach(item=>item.saved=true);
          await persist(entry);
        } catch(error){failed++;entry.error=error.message;}
      }
      await sync();
      message="共通DBへ追加 "+added+"件 ／ 登録済み "+duplicates+"件 ／ 保存失敗 "+failed+"枚"+
        (held?" ／ 店舗・商品・価格を確認してください":"");
    } catch(error){report(error);}
    finally{busy=false;render();}
  }
  get("start").addEventListener("click",()=>process());
  get("retry").addEventListener("click",()=>process(true));
  get("approve").addEventListener("click",()=>save());
  window.addEventListener("cm-shared-prices",()=>{if(!busy) render();});
  (async()=>{
    for(const entry of await readStore("packets")){
      if(!entry.batch) continue;
      const item=await readStore("files",entry.hashes[0]);
      if(!item) continue;
      if(entry.state==="reading") {entry.state="failed";entry.error="処理が中断されました。再処理できます。";}
      entries.set(item.hash,{...entry,item});
    }
    initialized=true;render();
  })().catch(error=>{initialized=true;report(error);});
})();
