'use strict';
const {db,products,shops,by,local,ledger,visible,change,state,current,region,costs}=marketDB;
const $=id=>document.getElementById(id),h=v=>String(v??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';'),norm=v=>String(v).normalize('NFKC').toLowerCase().replace(/\s/g,''),yen=v=>Number.isFinite(v)?'¥'+v.toLocaleString('ja-JP'):'—',dated=n=>n?new Date(n).toLocaleString('ja-JP',{timeZone:'Asia/Tokyo',hour12:false}):'日時不明';
const Q=window.quotes,all=[...products.values()],rows=p=>by.get(p.id)||[],shop=r=>shops.get(r.shop)||{};
const names={pokemon:'ポケモンカード',one_piece:'ワンピース',yu_gi_oh:'遊戯王OCG',union_arena:'ユニオンアリーナ',dragon_ball:'ドラゴンボール'},types={box:'BOX',pack:'パック',single:'シングル',graded:'鑑定品'};
const display={pokemon:'POKÉMON',one_piece:'ONE PIECE',yu_gi_oh:'YU-GI-OH!',union_arena:'UNION ARENA',dragon_ball:'DRAGON BALL'};
const icons={
 menu:'M3 5h18M3 12h13M3 19h18',back:'M10 4l-8 8 8 8M2 12h20',bell:'M18 9a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4',
 star:'M12 2l3.2 6.6 7.2 1-5.2 5 1.2 7.2-6.4-3.4-6.4 3.4 1.2-7.2-5.2-5 7.2-1Z',search:'M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0m-2 5 6 6',filter:'M2 4h20l-8 9v6l-4 2v-8Z',
 pin:'M12 22Q4 13 4 9a8 8 0 0 1 16 0q0 4-8 13ZM15 9a3 3 0 1 0-6 0 3 3 0 0 0 6 0',mail:'M2 5h20v14H2ZM2 6l10 8L22 6',list:'M3 6h1m4 0h13M3 12h1m4 0h13M3 18h1m4 0h13',cube:'M12 2l10 5v10l-10 5-10-5V7ZM2 7l10 5 10-5M12 12v10',cards:'M7 4h13v17H7ZM4 17H2V2h13',diamond:'M2 9l4-6h12l4 6-10 13ZM2 9h20M7 9l5 13 5-13-5-6Z',chart:'M3 21v-5m5 5v-8m5 8v-5m5 5V9M3 12l5-5 5 3 8-7m-5 0h5v5',shop:'M3 9l2-6h14l2 6a3 3 0 0 1-6 0 3 3 0 0 1-6 0 3 3 0 0 1-6 0ZM5 13v8h14v-8M9 21v-6h6v6',stack:'M2 7l10-5 10 5-10 5ZM2 12l10 5 10-5M2 17l10 5 10-5',home:'M2 11l10-9 10 9-3 0v10h-5v-7h-4v7H5V11Z',diff:'M3 8l4-4 9 9 5-5M3 16l4-4 9 9 5-5',more:'M4 12h1m6 0h1m6 0h1',note:'M7 5H3v16h17v-6M7 17l1-4L18 3l3 3-10 10ZM16 5l3 3',crown:'M2 6l5 5 5-8 5 8 5-5-3 12H5ZM6 21h12'};
function icon(k){return '<svg viewBox="0 0 24 24" class="ico '+k+'" aria-hidden="true"><path d="'+icons[k]+'"/></svg>'}
function diff(v){return v===null?'—':(v>0?'+':v<0?'−':'±')+Math.abs(v).toLocaleString('ja-JP')+'円'}
function tone(v){return v===null?'none':v>0?'up':v<0?'down':'flat'}
const safeImg=p=>/^(assets\/(daily|pokemon-box)\/[a-zA-Z0-9_.-]+|data:image\/(png|jpeg|webp);base64,[a-zA-Z0-9+/=]+)$/.test(p.img);
function imageOf(items){let p=items.find(safeImg);return p?'<img loading="lazy" src="'+h(p.img)+'" alt="'+h(p.n)+'">':'<span class="missing">画像未取得</span>'}
function groupsFor(t,type='box'){
 let groups=new Map();
 for(let p of all){
  if(!visible(p.id)||t!==p.t||type&&type!==p.y)continue;
  const key=p.y==='box'?Q.group(p):p.id;
  if(!groups.has(key))groups.set(key,[]);groups.get(key).push(p)
 }
 const data=[];
 for(const [key,items] of groups){
  if(items[0].y==='box'&&t!=='yu_gi_oh')items.push(...(Q.productsByGroup.get(key)||[]).filter(p=>visible(p.id)&&Q.kind(p)==='loose'));
  const p=items.find(v=>v.y==='box'&&v.release)||items[0],name=Q.name(p);
  const code=boxSeries[t+'|'+name.toLowerCase()]||'';
  const sets=[...new Set([code,...items.map(v=>v.s)].filter(Boolean))];
  data.push({key,p,items,name,sets,code,release:p.release||'',year:p.year||'',img:items.some(safeImg)})
 }
 return data
}
