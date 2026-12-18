(()=>{
const db=window.CM,key='cm34-stage-v2',empty=()=>({rev:0,edits:{},stores:{},prices:[],hidden:{},trash:{},merge:{},log:[]});
let local=JSON.parse(localStorage.getItem(key)||'null')||empty();
function change(action,fn){
 const old=localStorage.getItem(key);
 if((JSON.parse(old||'null')?.rev||0)!==local.rev)throw Error('他の画面で変更されました。再読み込みしてください。');
 const next=JSON.parse(JSON.stringify(local));fn(next);next.rev++;next.log.push([Date.now(),action]);
 localStorage.setItem(key,JSON.stringify(next));location.reload()
}
const products=new Map(db.products.map(p=>[p.id,p])),shops=new Map(db.shops.map(s=>[s.id,s]));
for(const v of Object.values(local.edits))products.set(window.CMResolveId?window.CMResolveId(v.id):v.id,v);
for(const v of Object.values(local.stores))shops.set(v.id,v);
function root(id){id=window.CMResolveId?window.CMResolveId(id):id;const seen=new Set();while(local.merge[id]){if(seen.has(id))throw Error('循環参照');seen.add(id);id=local.merge[id]}return window.CMResolveId?window.CMResolveId(id):id}
const visible=id=>{id=window.CMResolveId?window.CMResolveId(id):id;return !local.trash[id]&&!local.hidden[id]&&!local.merge[id]};
let by=new Map();
const approved=JSON.parse(localStorage.getItem('cm-price-intake-v1')||'{}').approved||[];
for(const x of approved){
 if(!products.has(x.product)||!x.price)continue;
 const sid='intake:'+x.shop;
 shops.set(sid,{id:sid,name:x.shop,region:x.region||'未確認'});
 db.prices.push({p:x.product,shop:sid,price:x.price,method:'unknown',condition:'画像取込・条件未確認',state:'reference',accept:'unknown',url:x.url||'',stamp:Date.parse(x.observed)||0,issue:'原本照合・参考価格'})
}
const acceptance=JSON.parse(localStorage.getItem('cm-buyback-acceptance-v1')||'{}');
for(const r of db.prices.concat(local.prices)){
 let id=root(r.p);if(!by.has(id))by.set(id,[]);by.get(id).push(r)
}
const stock=JSON.parse(localStorage.getItem('cm-inv-v1')||'{}').inv||{};
function ledger(id){return Object.entries(stock).filter(([p])=>root(p)===id)}
const region=r=>/愛知|名古屋|大須|豊田|岡崎|豊橋|一宮|天白|金山/.test(r)?'愛知':/大阪/.test(r)?'大阪':/東京|秋葉原/.test(r)?'東京':r;
function state(r,now=Date.now()){
 const shop=shops.get(r.shop);let day=new Date(now+32400000).toISOString().slice(0,10);
 const entry=acceptance[r.shop];
 if(entry?.status==='ended'||entry?.end&&now>=Date.parse(entry.end+'+09:00'))return '受付終了';
 if(entry?.start&&now<Date.parse(entry.start+'+09:00'))return '受付前';
 if(r.accept==='ended'||r.state==='ended')return '受付終了';
 if(r.expiry&&now>=r.expiry)return '期限切れ';
 if(!shop)return '店舗未確認';
 for(let c of db.shop_calendar){
  if(!shop.name.includes(c.店舗)||c.区分==='通常営業')continue;
  if(!c.開始日&&c.内容==='日曜定休'&&new Date(day).getUTCDay()!==0)continue;
  if(day<c.開始日||c.終了日&&day>c.終了日)continue;
  return /終了/.test(c.区分)?'期限切れ':/停止/.test(c.区分)?'受付停止':c.確認状態.startsWith('未確認')?'休業要確認':'休業中'
 }
 if(!r.stamp||!r.price)return '未取得';
 if(now-r.stamp>=72*3600000)return '鮮度切れ';
 if(r.homura){
  if(r.superseded)return '価格履歴';
  if(now-r.stamp>=259200000)return '鮮度切れ';
  if(now<r.stamp||!r.checked||r.checked>now||r.accept!=='accepting'||r.issue||r.conflict||!r.url||r.state!=='confirmed'||local.stores[r.shop]||local.edits[r.p]||r.p!==root(r.p))return '要確認';
  const j=new Date(now+32400000),hour=j.getUTCHours()+j.getUTCMinutes()/60;
  if(j.getUTCDay()<2)return '店頭定休';
  if(hour<11||hour>=19)return '申込時間外';
  return '予約条件あり';
 }
 if(r.stamp>now||r.issue||r.conflict||r.state!=='confirmed'||r.accept!=='accepting'||!r.url||r.method==='unknown'||!r.condition||/未確認|未明記|未記載|明記なし/.test(r.condition)||!shop.region||shop.region==='未確認')return '未確認';
 if(r.p!==root(r.p))return '統合後要確認';
 if(local.stores[r.shop]&&!r.manual||local.edits[r.p]&&!r.manual)return '変更後要確認';
 if(r.manual&&local.prices.some(v=>v!==r&&v.p===r.p&&v.shop===r.shop&&v.method===r.method&&v.condition===r.condition&&v.price!==r.price&&Math.abs(v.stamp-r.stamp)<=259200000))return '競合';
 return '有効'
}
function posted(r,now=Date.now()){
 return r.homura&&['店頭定休','申込時間外','予約条件あり'].includes(state(r,now))
}
const current=r=>state(r)==='有効';
const method={bring_in:'店頭',mail_in:'郵送',both:'店頭・郵送',unknown:'未確認'};
const costs=(sell,buy,qty,fees)=>Math.floor((sell-buy)*qty-fees.reduce((a,b)=>a+b,0));
window.marketDB={posted,db,products,shops,by,local,root,ledger,visible,change,state,current,region,method,costs};
})();
window.addEventListener('cm-shared-prices',()=>{
 const {products,shops,by}=marketDB;
 for(const a of by.values())for(let i=a.length-1;i>=0;i--)if(a[i].synced)a.splice(i,1);
 for(const x of priceIntake.visible()){
  let p=products.get(x.product);
  if(!p||p.y!==x.type||p.t!==x.title||!x.sharedIntake||!x.price||x.masterStatus!=='existing')continue;
  let id='live:'+x.shop;
  shops.set(id,{id,name:x.shop,region:x.region||'未確認'});
  if(!by.has(p.id))by.set(p.id,[]);
  by.get(p.id).push({synced:true,expoReference:x.officialSource==='kaitori-expo'&&x.type==='box'&&x.method==='unknown',p:p.id,shop:id,price:x.price,method:x.method,condition:x.condition||'未確認',url:x.url,accept:x.acceptance,state:'reference',stamp:Date.parse(x.observed),checked:Date.parse(x.checkedAt)})
 }
});
