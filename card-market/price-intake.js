"use strict";

const {normalize,identity,xPost,snapshot,base,request,sync,commit,local} = window.priceIntake;
const form = document.getElementById("intake-form");
const status = document.getElementById("intake-status");
const review = document.getElementById("intake-rows");
const originals = document.getElementById("intake-originals");
const approve = document.getElementById("intake-approve");
const more = document.getElementById("intake-more");
const stores = window.priorityStores || [];
const verifiedImages = fetch("assets/intake-ocr/reviewed-master.json").then(r=>r.json()).catch(()=>null);
const fields = {name:"商品名",code:"カード番号",series:"収録弾",rarity:"レアリティ",price:"買取価格"};
const numberPattern = /(?<!\d)(\d{1,3})\s*\/\s*(\d{1,3}|(?:SM|SV|XY|S|M|BW)-P)(?!\w)/i;
const compact = value => normalize(value).toLowerCase().replace(/\s+/g,"");
const number = value => {
  const parsed = normalize(value).match(numberPattern);
  if (!parsed) return "";
  const [,n,d] = parsed;
  return n.padStart(3,"0")+"/"+(d.match(/^\d+$/) ? d.padStart(3,"0") : d.toUpperCase());
};
const edition = value => normalize(value).match(/^(?:[a-z]{1,5}\d+[a-z]?|[a-z]{1,3}-p|si|svg|smp)(?=$|[\s/(:_-])/i)?.[0].toLowerCase().replace("sm-p","smp") || "";
const index = new Map();
const seenProducts = new Set();
const oldSources = new Map();
for (const product of DATA.products) {
  for (const offer of product.o) {
    const source=xPost(DATA.urls[offer[7]]);
    if (!source) continue;
    if (!oldSources.has(product.id)) oldSources.set(product.id,new Set());
    oldSources.get(product.id).add(source.postId);
  }
}
for (const product of [...DATA.products.filter(item=>item.t==="pokemon" && item.y==="single")
  .map(item=>({product:item.id,name:item.n,code:item.c,rarity:item.r,series:item.s,condition:item.cond})),
  ...base.filter(item=>item.masterStatus!=="pending")]) {
  const parsed = number(product.code);
  if (!parsed) continue;
  if (!index.has(parsed)) index.set(parsed,[]);
  const key = [parsed,product.product,compact(product.name),compact(product.rarity)].join("|");
  if (!seenProducts.has(key)) index.get(parsed).push(product);
  seenProducts.add(key);
}
for (const store of stores) document.getElementById("intake-stores").append(new Option(store.name,store.name));
let rows=[];
let limit=30;
let packet;
let worker;
let working=false;
const urls=[];
const packets=document.getElementById("intake-packets");
const MASTER_POST="2130852988537446464";

function element(parent,tag,value) {
  const node=document.createElement(tag);
  if (value) node.textContent=value;
  parent.append(node);
  return node;
}
function heading(text) { status.textContent=text; }

function inferSeries(row) {
  if(row.series || !row.name || !row.rarity) return row.series;
  const candidates=(index.get(number(row.code)) || []).filter(item=>
    compact(item.name)===compact(row.name) && compact(item.rarity)===compact(row.rarity) &&
    Boolean(item.foil || /ホイル|ミラー|キラ/.test(item.condition || ""))===Boolean(row.foil));
  const editions=[...new Set(candidates.map(item=>edition(item.series)).filter(Boolean))];
  return editions.length===1 ? editions[0] : "";
}

function catalogMatch(row) {
  if (!row.name || !number(row.code) || !edition(row.series)) return null;
  const key=edition(row.series);
  const compatible=(index.get(number(row.code)) || []).filter(item=>{
    const set=edition(item.series) || edition(normalize(item.code).split(numberPattern)[0]) ||
      (number(item.code).endsWith("-P") ? number(item.code).split("/")[1].toLowerCase().replace("sm-p","smp") : "");
    return compact(item.name)===compact(row.name) && compact(item.rarity)===compact(row.rarity) && set===key &&
      Boolean(item.foil || /ホイル|ミラー|キラ/.test(item.condition || ""))===Boolean(row.foil);
  });
  const products=[...new Set(compatible.map(item=>item.product))];
  if(products.length===1) return products[0];
  const documented=[...new Set(compatible.filter(item=>edition(item.series)===key &&
    normalize(item.series).split(/\s+/).length>1).map(item=>item.product))];
  return documented.length===1 ? documented[0] : null;
}

function parseCSV(text) {
  const result=[];
  let row=[],value="",quoted=false;
  for(let i=0;i<text.length;i++){
    const character=text[i];
    if (character==='"') {
      if (quoted && text[i+1]==='"') {value+='"';i++;}
      else quoted=!quoted;
    } else if (!quoted && (character==="," || character==="\n")){
      row.push(value);value="";
      if(character==="\n"){result.push(row);row=[];}
    } else if (character!=="\r" || quoted) value+=character;
  }
  if (quoted) throw new Error("CSVの引用符を確認してください。");
  if (row.length || value) result.push([...row,value]);
  const header=result.shift()?.map(item=>normalize(item).replace(/^\uFEFF/,"")) || [];
  return result.filter(items=>items.some(Boolean)).map(items=>Object.fromEntries(header.map((name,i)=>[name,items[i] || ""])));
}

function normalizeRow(row, file) {
  return {
    name:normalize(row.name ?? row["商品名"]),code:normalize(row.code ?? row["カード番号"]),
    series:normalize(row.series ?? row["収録弾"]),rarity:normalize(row.rarity ?? row["レアリティ"]),
    price:normalize(row.price ?? row["買取価格"]).replace(/[¥￥,円]/g,""),
    foil:row.foil===true || row.foil==="true", file, selected:false
  };
}

function splitText(text) {
  const proposals=[];
  let carry="";
  for (const raw of normalize(text).split(/\n+/)) {
    const line=raw.trim();
    const codes=[...line.matchAll(new RegExp(numberPattern.source,"gi"))];
    const prices=value=>[...value.matchAll(/(?:[¥￥]\s*([0-9][0-9, ]*)|([0-9][0-9, ]*)\s*円)/g)];
    if(codes.length>1 || prices(line).length>1){carry="";continue;}
    const code=codes[0];
    const after=code ? line.slice(code.index+code[0].length) : line;
    const price=prices(after)[0];
    if(!price){
      // A second line may contain only this item's price, not arbitrary text from the table.
      carry=code ? line : "";
      continue;
    }
    if(!code && (!carry || !/^(?:買取\s*)?(?:[¥￥]\s*\d[\d, ]*|\d[\d, ]*円)$/.test(line))){carry="";continue;}
    const source=code ? line : carry;
    const parsed=source.match(numberPattern);
    const before=source.slice(0,parsed.index).trim();
    const rarityPattern= /(?:^|[^A-Z0-9])(?:MUR|SAR|SSR|RRR|CHR|CSR|AR|SR|RR|UR|HR|PR|S|A|R)(?=$|[^A-Z0-9])/i;
    const suffix=source.slice(parsed.index+parsed[0].length);
    const rarity=(suffix.match(rarityPattern) || before.match(rarityPattern))?.[0].trim().replace(/^[^A-Z0-9]/i,"").toUpperCase() || "";
    const name=before.replace(new RegExp("[（(\\s]*"+(rarity || "(?!)")+"[）)\\s]*$","i"),"").replace(/[（(\[【\s]+$/,"").trim();
    const row={name,code:parsed[0],series:suffix.match(/\b(?:SV|SM|XY|BW|M|S)\d+[a-z]?\b/i)?.[0] || "",
      rarity,price:(price[1] || price[2]).replace(/\s/g,""),foil:/ホイル|ミラー/.test(suffix)};
    row.series=inferSeries(row);
    proposals.push(row);
    carry="";
  }
  return proposals;
}

function openDatabase() {
  return new Promise((resolve,reject)=>{
    const request=indexedDB.open("cm-price-intake-originals",1);
    request.onupgradeneeded=()=>{
      request.result.createObjectStore("files",{keyPath:"hash"});
      request.result.createObjectStore("packets",{keyPath:"packetId"});
    };
    request.onsuccess=()=>resolve(request.result);
    request.onerror=()=>reject(request.error);
  });
}
async function storeOriginals(items) {
  const db=await openDatabase();
  try {
    await new Promise((resolve,reject)=>{
      const tx=db.transaction(["files","packets"],"readwrite");
      for (const item of items) tx.objectStore("files").put(item);
      tx.objectStore("packets").put(packet);
      tx.oncomplete=resolve;
      tx.onerror=()=>reject(tx.error);
      tx.onabort=()=>reject(tx.error);
    });
  } finally { db.close(); }
}
const sha = async file => [...new Uint8Array(await crypto.subtle.digest("SHA-256",await file.arrayBuffer()))]
  .map(value=>value.toString(16).padStart(2,"0")).join("");
const rawKey = row => [row.name,row.code,row.series,row.rarity,row.foil].map(compact).join("|");
const storedRule = row => [packet.handle,rawKey(row)].join("|");

async function readFile(item, match) {
  if (/\.csv$/i.test(item.name)) return parseCSV(await item.blob.text());
  if (/\.json$/i.test(item.name)) {
    const data=JSON.parse(await item.blob.text());
    const imported=Array.isArray(data) ? data : data.records;
    if (!Array.isArray(imported)) throw new Error("JSONに records 配列が必要です。");
    return imported;
  }
  if (match) return base.filter(row=>xPost(row.url)?.postId===packet.postId && row.photoPage===match);
  return (await recognizeIntakeImage(item.blob)).rows;
}

async function intakeWorker() {
  worker ??= await window.Tesseract.createWorker("jpn+eng",1,{
      workerPath:"assets/intake-ocr/worker.min.js",workerBlobURL:false,
      corePath:new URL("assets/intake-ocr/tesseract-core-lstm.wasm.js",location.href).href,
      langPath:new URL("assets/intake-ocr",location.href).href
    });
}

async function recognizeIntakeImage(blob,{enlarge=false}={}) {
  let image;
  try {
    image=await createImageBitmap(blob);
  } catch {
    throw new Error("画像を開けません。原本ファイルを確認してください。");
  }
  try {
    await intakeWorker();
    if(!enlarge){
      const {data}=await worker.recognize(blob);
      return {text:data.text,rows:splitText(data.text),enlarged:false};
    }
    // Keep the optional second pass within a bounded image size on iPhone.
    const scale=Math.min(2,3072/Math.max(image.width,image.height),
      Math.sqrt(6_000_000/(image.width*image.height)));
    if(scale<1.25) return {text:"",rows:[],enlarged:false};
    const canvas=document.createElement("canvas");
    canvas.width=Math.round(image.width*scale);
    canvas.height=Math.round(image.height*scale);
    try {
      const context=canvas.getContext("2d",{alpha:false});
      context.fillStyle="#fff";
      context.fillRect(0,0,canvas.width,canvas.height);
      context.drawImage(image,0,0,canvas.width,canvas.height);
      const retry=await worker.recognize(canvas);
      return {text:retry.data.text,
        rows:splitText(retry.data.text),enlarged:true};
    } finally {
      canvas.width=canvas.height=0;
    }
  } finally {image.close();}
}

function showRows() {
  review.replaceChildren();
  for (const row of rows.slice(0,limit)) {
    const card=element(review,"div");
    card.className="proc-card";
    element(card,"p",row.file);
    const group=element(card,"div");
    group.className="proc-grid";
    const match=element(card,"p");
    const update=()=>{
      const candidate=catalogMatch(row);
      const withPost={...row,url:packet.url,product:candidate};
      const duplicated=window.priceIntake.visible().some(existing=>identity({...existing,url:xPost(existing.url)?.url || existing.url})===identity(withPost));
      match.textContent=duplicated || oldSources.get(candidate)?.has(packet.postId) ? "同じ投稿の商品を登録済み" : candidate ? "商品マスタ一致" : "商品照合保留";
    };
    for (const [key,label] of Object.entries(fields)) {
      const control=element(element(group,"label",label),"input");
      control.value=row[key];
      if(key==="price"){control.type="number";control.min="1";control.inputMode="numeric";}
      control.addEventListener("input",()=>{row[key]=control.value;update();});
    }
    const foilLabel=element(card,"label","ホイル");
    const foil=element(foilLabel,"input");foil.type="checkbox";foil.checked=row.foil;
    foil.addEventListener("change",()=>{row.foil=foil.checked;update();});
    const confirm=element(element(card,"label","原本と照合済み"),"input");
    confirm.type="checkbox";confirm.checked=row.selected;
    confirm.addEventListener("change",()=>{row.selected=confirm.checked;});
    update();
  }
  more.hidden=limit>=rows.length;
  approve.disabled=!packet || !rows.length;
  document.getElementById("intake-add").disabled=!packet;
}
function clearOriginals() {
  originals.replaceChildren();
  for (const url of urls.splice(0)) URL.revokeObjectURL(url);
}
function showOriginal(item) {
  const link=element(originals,"a",item.name);
  link.href=URL.createObjectURL(item.blob);
  urls.push(link.href);
  link.target="_blank";
  link.rel="noopener";
}
async function readStore(name, key) {
  const db=await openDatabase();
  try {
    return await new Promise((resolve,reject)=>{
      const store=db.transaction(name).objectStore(name);
      const request=key ? store.get(key) : store.getAll();
      request.onsuccess=()=>resolve(request.result);
      request.onerror=()=>reject(request.error);
    });
  } finally {db.close();}
}
async function refreshPackets() {
  packets.replaceChildren(new Option("原本一覧を選択",""));
  const localHistory=await readStore("packets");
  const sharedHistory=snapshot().receipts || [];
  const history=[...sharedHistory,...localHistory];
  for (const item of history.sort((a,b)=>b.checkedAt.localeCompare(a.checkedAt))) {
    packets.add(new Option(item.shop+" ／ "+item.checkedAt.slice(0,16).replace("T"," ")+" UTC",item.packetId));
  }
}
packets.addEventListener("change",async()=>{
  if(!packets.value || working) return;
  try {
    const sharedReceipt=(snapshot().receipts || []).find(item=>item.packetId===packets.value);
    clearOriginals();
    if (sharedReceipt) {
      for (const original of sharedReceipt.originals) {
        const link=element(originals,"a",original.name || "原本");
        link.href="/api/intake/original/"+original.sha;
        link.target="_blank";
        link.rel="noopener";
      }
      heading("共通DBの原本 "+sharedReceipt.originals.length+"点 ／ 投稿 "+sharedReceipt.url);
      return;
    }
    const item=await readStore("packets",packets.value);
    for(const hash of item.hashes) {
      const image=await readStore("files",hash);
      if(image) showOriginal(image);
    }
    heading("保存済みの原本 "+item.hashes.length+"点 ／ 投稿 "+item.url);
  } catch {heading("保存済み原本を読み込めませんでした。");}
});
refreshPackets().catch(()=>{});

function makeBlank(file) { return {...normalizeRow({},file),raw:""}; }
form.elements.url.addEventListener("input",()=>{
  const post=xPost(form.elements.url.value);
  if (!post) return;
  const store=stores.find(item=>item.x?.split("/").at(-1).toLowerCase()===post.handle);
  if (store && !form.elements.shop.value) form.elements.shop.value=store.existing;
});
form.addEventListener("submit",async event=>{
  event.preventDefault();
  if (working) return;
  const post=xPost(form.elements.url.value);
  const files=[...form.elements.files.files];
  if (!post || !files.length || files.length>20 || !files.every(file=>file.size<=12_000_000 &&
      (/^image\/(jpeg|png|webp)$/.test(file.type) || /\.(json|csv)$/i.test(file.name)))) {
    heading("個別X投稿URLと、各12MB以下・20点までの画像、JSON、CSVを指定してください。");
    return;
  }
  const store=stores.find(item=>item.x?.split("/").at(-1).toLowerCase()===post.handle);
  const shop=normalize(form.elements.shop.value);
  if (!shop || (store && ![store.name,store.existing].includes(shop))) {
    heading("公式アカウントに対応する店舗名を確認してください。");
    return;
  }
  working=true;
  approve.disabled=true;
  rows=[];
  limit=30;
  review.replaceChildren();
  clearOriginals();
  try {
    const items=await Promise.all(files.map(async blob=>({hash:await sha(blob),name:blob.name,blob})));
    const hashes=[...new Set(items.map(item=>item.hash))];
    packet={...post,packetId:post.postId+"-"+hashes.sort().join("."),shop:store?.existing || shop,
      shopId:store?.key || post.handle,region:normalize(form.elements.region.value),
      terms:normalize(form.elements.terms.value),hours:normalize(form.elements.hours.value),
      limit:form.elements.limit.valueAsNumber || null,advance:form.elements.advance.value,
      checkedAt:new Date().toISOString(),hashes:[...hashes]};
    const savedPacket=await readStore("packets",packet.packetId);
    if(savedPacket) packet.checkedAt=savedPacket.checkedAt;
    await storeOriginals([...new Map(items.map(item=>[item.hash,item])).values()]);
    await refreshPackets();
    heading("投稿日時 "+new Date(post.posted).toLocaleString("ja-JP",{timeZone:"Asia/Tokyo"})+" JST ／ 原本 "+hashes.length+"点を保存しました。読み取り中…");
    const manifest=await verifiedImages;
    const rules=snapshot().corrections || {};
    const handled=new Set();
    for(const item of items){
      if(handled.has(item.hash)) continue;
      handled.add(item.hash);
      showOriginal(item);
      try {
        const match=packet.postId===MASTER_POST && manifest ? manifest.attachments.findIndex(asset=>asset.sha256===item.hash)+1 : 0;
        const extracted=await readFile(item,match);
        if (extracted.length>2000) throw new Error("1ファイル2,000行まで取り込めます。");
        for(const value of extracted){
          if(!value || typeof value!=="object" ||
              ((value.url || value["投稿URL"]) && xPost(value.url || value["投稿URL"])?.postId!==packet.postId) ||
              ((value.shop || value["店舗名"]) && ![packet.shop,store?.name].includes(value.shop || value["店舗名"]))) continue;
          const row=normalizeRow(value,item.name);
          const raw=storedRule(row);
          rows.push({...row,...(rules[raw] || {}),raw,hash:item.hash});
        }
        if(!extracted.length) rows.push({...makeBlank(item.name),hash:item.hash});
      } catch (error) {
        rows.push({...makeBlank(item.name),hash:item.hash});
        element(originals,"p",item.name+" の読取は手入力へ。"+error.message);
      }
    }
    heading("原本 "+hashes.length+"点 ／ 確認欄 "+rows.length+"行。公式アカウント @"+packet.handle);
    showRows();
  } catch(error) {
    packet=null;
    heading("取り込みを完了できませんでした。"+error.message);
  } finally {
    working=false;
    if(worker){await worker.terminate();worker=null;}
  }
});
more.addEventListener("click",()=>{limit+=30;showRows();});
document.getElementById("intake-add").addEventListener("click",()=>{
  if (!packet || working) return;
  rows.push({...makeBlank("手入力"),hash:packet.hashes[0]});
  limit=Math.max(limit,rows.length);showRows();
});
async function syncReceipt(packet, rows, corrections={}) {
  const shaList=[...new Set(rows.map(row=>row.originalHash))];
  for (const sha of packet.hashes || []) if(!shaList.includes(sha)) shaList.push(sha);
  const items=[];
  for (const sha of shaList) {
    const item=await readStore("files",sha);
    if (!item) throw new Error("端末原本が見つかりません。");
    items.push(item);
  }
  for (const item of items) {
    await request("original/"+item.hash,{method:"PUT",
      headers:{"content-type":/\.csv$/i.test(item.name) ? "text/csv" : /\.json$/i.test(item.name) ? "application/json" : item.blob.type || "application/octet-stream"},body:item.blob});
  }
  const {url,handle,shop,posted,region,hours,terms,limit,advance}=packet;
  const source={url,handle,shop,posted,region,hours,terms,limit,advance,originals:items.map(item=>({sha:item.hash,name:item.name}))};
  const totals={added:0,duplicate:0};
  for(let i=0;i<rows.length;i+=30){
    const batch=rows.slice(i,i+30);
    const patched=Object.fromEntries(batch.filter(row=>row.correctionKey && corrections[row.correctionKey])
      .map(row=>[row.correctionKey,corrections[row.correctionKey]]));
    const result=await commit({packet:source,rows:batch,settings:{corrections:patched}});
    totals.added+=result.added || 0;
    totals.duplicate+=result.duplicate || 0;
  }
  return totals;
}

approve.addEventListener("click",async ()=>{
  if (!packet || working) return;
  const stored=new Map(window.priceIntake.visible().map(row=>[identity({...row,url:xPost(row.url)?.url || row.url}),row]));
  const rowsToSend=[];
  const corrections={};
  let matched=0,duplicates=0,held=0,incomplete=0;
  for(const row of rows.filter(row=>row.selected)){
    const price=Number(row.price);
    if (!normalize(row.name) || !number(row.code) || !Number.isSafeInteger(price) || price<=0) {
      incomplete++;continue;
    }
    const product=catalogMatch(row);
    const entry={url:packet.url,product,name:normalize(row.name),code:number(row.code),
      series:normalize(row.series),rarity:normalize(row.rarity),foil:row.foil,price,originalHash:row.hash};
    const key=identity(entry);
    if (stored.has(key) || oldSources.get(product)?.has(packet.postId)) {duplicates++;continue;}
    stored.set(key,entry);
    entry.correctionKey=product ? row.raw : "";
    if (entry.correctionKey) corrections[entry.correctionKey]=Object.fromEntries([...Object.keys(fields),"foil"]
      .filter(key=>key!=="price").map(key=>[key,row[key]]));
    rowsToSend.push(entry);
    if(product) matched++;else held++;
  }
  if(!rowsToSend.length){heading("承認 0件 ／ 重複 "+duplicates+"件 ／ 入力不足 "+incomplete+"件");return;}
  working=true;approve.disabled=true;
  heading("原本と確認結果を共通DBに保存中…");
  try {
    const committed=await syncReceipt(packet,rowsToSend,corrections);
    await sync();
    await refreshPackets();
    heading("共通DBへ保存 "+committed.added+"件 ／ 商品照合 "+matched+"件 ／ 保留 "+held+"件 ／ 重複 "+
      (duplicates+committed.duplicate)+"件 ／ 入力不足 "+incomplete+"件");
  } catch(error) {
    heading("共通DBへの保存を完了できませんでした。入力と原本は端末に残っています。"+error.message);
  } finally { working=false;showRows(); }
});
document.getElementById("intake-migrate").addEventListener("click",async()=>{
  if(working) return;
  const state=local();
  const groups=new Map();
  for(const row of [...(state.approved || []),...(state.pending || [])]){
    if(!row.packetId || !row.originalHash) continue;
    if(!groups.has(row.packetId)) groups.set(row.packetId,[]);
    groups.get(row.packetId).push(row);
  }
  let acceptance={};
  try{acceptance=JSON.parse(localStorage.getItem("cm-buyback-acceptance-v1") || "{}") || {};}catch{}
  if(!groups.size && ![state.candidates,state.corrections,acceptance].some(value=>Object.keys(value || {}).length)){
    heading("この端末に移行対象の取込はありません。");return;
  }
  working=true;
  try {
    let count=0;
    for(const [id,items] of groups){
      const saved=await readStore("packets",id);
      if(!saved) throw new Error("移行対象の原本情報が見つかりません。");
      count+=(await syncReceipt(saved,items)).added;
    }
    for(const group of ["candidates","corrections","acceptance"]){
      const entries=Object.entries((group==="acceptance" ? acceptance : state[group]) || {});
      for(let i=0;i<entries.length;i+=40) await commit({settings:{[group]:Object.fromEntries(entries.slice(i,i+40))}});
    }
    await sync();await refreshPackets();
    heading("共通DBへの追加 "+count+"件。既存の端末データは保持しています。");
  } catch(error){heading("一部の移行を完了できませんでした。"+error.message);}
  finally{working=false;}
});
const watch=document.getElementById("intake-watch");
function showCandidates(){
  const candidates=Object.values(snapshot().candidates || {});
  watch.textContent=(candidates.length ? candidates.map(item=>"@"+item.handle+"（巡回許可未確認）").join(" ／ ") : "共通の巡回候補はありません。")+
    " ／ 表記修正履歴 "+(snapshot().correctionHistory?.length || 0)+"件";

}
document.getElementById("intake-candidate").addEventListener("click",async()=>{
  const post=xPost(form.elements.url.value);
  if(!post){heading("先に公式Xの個別投稿URLを入力してください。");return;}
  try {
    await commit({settings:{candidates:{[post.handle]:{handle:post.handle,shop:normalize(form.elements.shop.value),
      keywords:normalize(document.getElementById("intake-keywords").value),layout:normalize(document.getElementById("intake-layout").value)}}}});
    await sync();showCandidates();
  }catch{heading("巡回候補を保存できませんでした。");}
});
document.getElementById("intake-export").addEventListener("click",()=>{
  const state=snapshot();
  const blob=new Blob([JSON.stringify({records:state.approved || [],pending:state.pending || [],
    candidates:state.candidates || {},corrections:state.corrections || {},correctionHistory:state.correctionHistory || []},null,2)],{type:"application/json"});
  const url=URL.createObjectURL(blob);
  const link=document.createElement("a");link.href=url;link.download="card-market-reviewed-intake.json";link.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
});
window.addEventListener("cm-shared-prices",()=>{showCandidates();refreshPackets().catch(()=>{});});
showCandidates();

document.getElementById("intake-start").disabled=false;
