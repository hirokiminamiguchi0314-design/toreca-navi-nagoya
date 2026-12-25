window.channels=(()=>{
 const age=259200000,noExpiry=['pokemon','one_piece','yu_gi_oh','union_arena','dragon_ball'],ageFor=t=>noExpiry.includes(t)?Infinity:age,local=/愛知|名古屋|大須|豊橋|岡崎|豊田|一宮|金山|天白|万松寺|上前津/;
 function area(name='',region=''){
  if(/全国.拠点/.test(region))return '';
  let t=name+' '+region;
  if(/公式共通|支店未確認/.test(name)&&!local.test(region))return '';
  let keys=[['愛知',local],['大阪',/大阪|なんば|難波/],['東京',/東京|秋葉原|八王子|池袋|新宿/]].filter(([k,re])=>re.test(t));
  return keys.length===1?keys[0][0]:''
 }
 function inspect(r,name,region){
  const a=area(name,region),m=r.method,mail=['both','mail_in'].includes(m),walk=['both','bring_in'].includes(m)&&a;
  const now=Date.now(),date=new Date(now+32400000).toISOString().slice(0,10),day=new Date(date).getUTCDay();
  const flags=[],c=r.condition||'';
  if(!r.stamp||r.stamp>now)flags.push('時刻未確認');
  else if(now-r.stamp>=ageFor(r.title))flags.push('鮮度切れ');
  if(r.expiry&&now>=r.expiry||/当日(のみ|限り)|本日のみ|本日限り/.test(c)&&r.stamp&&date>new Date(r.stamp+32400000).toISOString().slice(0,10))flags.push('期限切れ');
  if(r.closed||r.accept==='ended'||r.state==='ended'||r.accept===2)flags.push('受付終了');
  if(/EXPO/i.test(name)&&/停止/.test(window.priceIntake?.snapshot().patrol?.['kaitori-expo']?.reason||''))flags.push('公式受付停止');
  for(const rule of window.storeRows?.calendar||window.CM?.shop_calendar||[]){
   const key=rule.店舗;
   if(!name.includes(key)&&!(key.startsWith('AMTAF')&&/AMTAF.*名古屋/.test(name))&&!(key==='ネクストプロ大須'&&/ネクストプロ.*大須/.test(name)))continue;
   if(rule.区分==='通常営業'||date<rule.開始日||rule.終了日&&date>rule.終了日||rule.内容==='日曜定休'&&day!==0)continue;
   flags.push(rule.区分+'・要再確認')
  }
  if(r.homura)flags.push(day<2?'店頭定休・要予約':'要予約');
  if(!mail&&!walk)flags.push('店頭適用未確認');
  if(r.issue)flags.push('照合保留');
  if(r.conflict)flags.push('競合');
  if(!r.homura&&r.accept!=='accepting')flags.push('受付未確認');
  if(/シュリンク(区分)?未|未明記|状態未記載/.test(c))flags.push('状態未確認');
  const blocked=flags.some(f=>/停止|休業|定休日|終了|期限|鮮度|時刻|競合|照合|定休|要予約/.test(f));
  return {a,mail,walk,flags,blocked,label:flags.join('・')||'条件要確認'}
 }
 return {area,inspect}
})();
