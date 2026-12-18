$('menu').innerHTML=icon('menu');$('notify').innerHTML=icon('bell');
const latest={},alerts=[];
for(let t in names){
 let stamp=0;
 for(let g of groupsFor(t)){
  for(let p of g.items)for(let r of rows(p))if(r.price&&r.stamp<=Date.now())stamp=Math.max(stamp,r.stamp);
  const {cols}=Q.prices(g.p,g.items,r=>Q.inArea(r,'愛知'));
  let c=cols.find(c=>c.pick&&c.delta);
  if(c)alerts.push({g,c,t})
 }
 latest[t]=stamp
}
const jp=new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Tokyo',day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
function dt(stamp){let m=Object.fromEntries(jp.formatToParts(stamp).map(x=>[x.type,x.value]));return m.month+'/'+m.day+(m.hour==='00'&&m.minute==='00'?'':' '+m.hour+':'+m.minute)}
$('tiles').innerHTML=Object.entries(names).map(([t,n])=>'<a class="theme '+t+'" href="'+t.replaceAll('_','-')+'.html"><span>'+n+'</span><b>'+display[t]+'</b><small>更新 '+(latest[t]?dt(latest[t]):'未確認')+'</small></a>').join('');
alerts.sort((a,b)=>Math.abs(b.c.delta)-Math.abs(a.c.delta));
function alertRows(a){return a.map(({g,c,t})=>'<a class="'+tone(c.delta)+'" href="catalog.html?t='+t+'&amp;q='+encodeURIComponent(g.name)+'"><b>'+(c.delta>0?'↑':'↓')+'</b><span>'+h(g.name)+'（愛知）</span><strong>'+diff(c.delta)+'</strong></a>').join('')||'<small>比較可能な掲載価格がありません</small>'}
$('alerts').innerHTML=alertRows(alerts.slice(0,3));
const shortcuts=[['cube','BOX相場','買取一覧','catalog.html'],['cards','シングル相場','パック別相場一覧','market.html?mode=single'],['diamond','PSA/ARS','鑑定品相場','market.html?mode=graded'],['chart','差益レーダー','仕入れ・売却判断','market.html?mode=radar'],['shop','店舗比較','買取価格比較・検索','market.html?mode=shops'],['stack','在庫・資産','保有カード管理','market.html?mode=stock']];
$('quick').innerHTML=shortcuts.map(([k,n,sub,url])=>'<a href="'+url+'">'+icon(k)+'<b>'+n+'</b><small>'+sub+'</small></a>').join('');
$('bottom').innerHTML=[['home','HOME','index.html'],['chart','相場','market.html?mode=market'],['diff','差益','market.html?mode=radar'],['cube','在庫','market.html?mode=stock'],['shop','店舗','market.html?mode=shops'],['more','その他','market.html?mode=more']].map(([k,n,url])=>'<a href="'+url+'">'+icon(k)+n+'</a>').join('');
$('notify').onclick=$('see').onclick=()=>{$('menuItems').innerHTML='<h2>MARKET ALERT</h2>'+alertRows(alerts);$('links').showModal()};
$('menu').onclick=()=>{$('menuItems').innerHTML=[['端末保護','backup.html'],['お気に入り','catalog.html?stars=1'],['相場検索','market.html?mode=market'],['仕入れ','procurement.html'],['価格推移','market.html?mode=history'],['登録画像','price-intake.html'],['その他','market.html?mode=more']].map(([n,url])=>'<a href="'+url+'">'+n+'　›</a>').join('')+'<p>抽選・予約管理は未接続です。</p>';$('links').showModal()};
function feedHome(){
 const data=priceIntake.snapshot().approved.filter(r=>r.product&&r.masterStatus==='existing'&&r.price>0);
 const stamp=Math.max(...data.map(r=>Date.parse(r.checkedAt)).filter(Number.isFinite));
 if(isFinite(stamp))$('savedAt').textContent='反映 '+dt(stamp);
 Object.keys(names).forEach((t,i)=>{
  let n=Math.max(latest[t],...data.filter(r=>r.title===t).map(r=>Date.parse(r.checkedAt)).filter(Number.isFinite));
  if(n)$('tiles').children[i].querySelector('small').textContent='更新 '+dt(n)
 });
 const history=new Map(),items=[];
 for(let r of data){
  if(!r.url||r.acceptance==='ended')continue;
  let key=JSON.stringify([r.shop,r.product,r.method,r.condition,r.foil,r.region]),time=Date.parse(r.observed);
  if(!time||time>Date.now())continue;
  if(!history.has(key))history.set(key,new Map());
  let m=history.get(key);
  if(!m.has(time))m.set(time,r);else if(m.get(time)?.price!==r.price)m.set(time,null)
 }
 for(let m of history.values()){
  const [a,b]=[...m.keys()].sort((x,y)=>y-x),r=m.get(a),old=m.get(b);
  if(!r||!old||Date.now()-a>=259200000||r.price===old.price)continue;
  let region=r.method==='mail_in'?'通販':r.region||'共通';
  items.push({name:r.name,region,d:r.price-old.price,id:r.product})
 }
 items.sort((x,y)=>Math.abs(y.d)-Math.abs(x.d));
 const live=items.map(r=>'<a href="market.html?product='+encodeURIComponent(r.id)+'" class="'+tone(r.d)+'"><b>'+(r.d>0?'↑':'↓')+'</b><span>'+h(r.name)+'（'+h(r.region)+'・参考）</span><strong>'+diff(r.d)+'</strong></a>');
 const top=alerts.filter(x=>Q.prices(x.g.p,x.g.items,r=>Q.inArea(r,'愛知')).cols.some(c=>c.pick&&c.delta)).slice(0,3);
 $('alerts').innerHTML=(top.length?alertRows(top):'')+live.slice(0,3-top.length).join('')||'<small>比較可能な価格なし</small>';
 $('notify').onclick=$('see').onclick=()=>{$('menuItems').innerHTML='<h2>MARKET ALERT</h2>'+alertRows(alerts)+'<h3>店舗別参考価格</h3>'+live.join('');$('links').showModal()}
}
window.addEventListener('cm-shared-prices',feedHome);document.addEventListener('visibilitychange',()=>{if(!document.hidden)feedHome()});setInterval(feedHome,60000);feedHome();
