'use strict';
const $=id=>document.getElementById(id),dbName='cm-price-intake-originals',keys=['cm-box-stars-v1','cm-inv-v1','cm-procurement-v1','cm-procurement-plan-v1','cm-assessment-v1','cm-price-intake-v1','cm-buyback-acceptance-v1','card-market-pack-evidence-v1','card-market-pokemon-box-favorites-v1','cm34-stage-v2','cm34-budget'],sessionKeys=['card-market-box-navigation-v1'];
const check=(x,msg='形式または整合性に問題があります')=>{if(!x)throw Error(msg)};
const digest=async b=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',b)),n=>n.toString(16).padStart(2,'0')).join('');
const checksum=o=>digest(new TextEncoder().encode(JSON.stringify(o)));
const request=r=>new Promise((ok,no)=>{r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)});
function openDB(create=false){
 return new Promise((ok,no)=>{
 const r=indexedDB.open(dbName,1);let absent=false;
 r.onupgradeneeded=()=>{if(!create){absent=true;r.transaction.abort();return}
 r.result.createObjectStore('files',{keyPath:'hash'});r.result.createObjectStore('packets',{keyPath:'packetId'})};
 r.onsuccess=()=>ok(r.result);r.onerror=()=>absent?ok(null):no(r.error);r.onblocked=()=>no(Error('他のタブを閉じてください'))
 })
}
async function originals(){
 const db=await openDB();if(!db)return [[],[]];
 try{const tx=db.transaction(['files','packets']);return await Promise.all(['files','packets'].map(k=>request(tx.objectStore(k).getAll())))}finally{db.close()}
}
function get(store,allowed){return Object.fromEntries(allowed.filter(k=>store.getItem(k)!==null).map(k=>[k,store.getItem(k)]))}
const storage=()=>({local:get(localStorage,keys),session:get(sessionStorage,sessionKeys)});
async function collect(){
 const start=storage(),[files,packets]=await originals(),encoded=[];
 for(const {blob,...rest} of files){
  const buf=await blob.arrayBuffer();check(await digest(buf)===rest.hash,'原本ハッシュが不一致です');
  const bytes=await new Promise((ok,no)=>{const r=new FileReader();r.onload=()=>ok(r.result.split(',')[1]);r.onerror=no;r.readAsDataURL(blob)});
  encoded.push({...rest,mime:blob.type,bytes})
 }
 check(JSON.stringify(start)===JSON.stringify(storage()),'作業中に変更されました');
 return {...start,files:encoded,packets}
}
function counts(inv){let x=Object.values(inv||{});return ['lots','plans','sales','history'].map((k,i)=>['購入ロット','売却予定','実売却','履歴'][i]+' '+x.reduce((a,z)=>a+(z[k]?.length||0),0)).join(' ／ ')}
function summary(d){return counts(JSON.parse(d.local['cm-inv-v1']||'{}').inv)+'\n保存項目 '+Object.keys(d.local).length+' ／ 登録原本 '+d.files.length+' ／ 登録単位 '+d.packets.length+'\n仕入れ計画 '+(d.local['cm-procurement-plan-v1']?'あり':'なし')+' ／ 追加資金設定 '+(d.local['cm34-budget']?'あり':'なし')}
async function verify(x){
 check(x.format==='CM34-full-1'&&x.sha256===await checksum(x.payload),'ファイルが破損しているか形式が異なります');
 let d=x.payload.data;
 for(let [o,allowed] of [[d.local,keys],[d.session,sessionKeys]])for(const [k,v] of Object.entries(o)){check(allowed.includes(k)&&typeof v==='string');JSON.parse(v)}
 check(Array.isArray(d.packets)&&Array.isArray(d.files));
 const files=[];
 for(const {bytes,mime,...item} of d.files){let a=Uint8Array.from(atob(bytes),x=>x.charCodeAt(0));check(await digest(a)===item.hash);files.push({...item,blob:new Blob([a],{type:mime})})}
 return {d,files}
}
let approved;
async function run(fn){try{$('msg').textContent='処理中…';await fn()}catch(e){$('msg').textContent='停止　'+e.message;$('report').textContent=e.message;$('restore').disabled=true;approved=null}}
$('site').textContent='対象　'+location.origin;
$('save').onclick=()=>run(async()=>{
 $('dl').hidden=true;
 const data=await collect(),payload={origin:location.origin,created:new Date().toISOString(),data};
 const x={format:'CM34-full-1',payload,sha256:await checksum(payload)};await verify(x);
 const a=$('dl');a.href=URL.createObjectURL(new Blob([JSON.stringify(x)],{type:'application/json'}));a.download='CM34-'+Date.now()+'.json';a.hidden=false;$('msg').textContent=summary(data)+'\n「ファイルを保存」を押し、保存後に再選択してください。';$('report').textContent=$('msg').textContent
});
$('pick').onchange=()=>run(async()=>{
 $('restore').disabled=true;approved=null;
 const x=JSON.parse(await $('pick').files[0].text());
 if(x.v===1&&x.inv){$('report').textContent='保存版34　部分バックアップ（検査のみ）\n'+counts(x.inv);$('msg').textContent='書き込みなし';return}
 const {d}=await verify(x);approved=x;$('report').textContent=x.payload.origin+'\n'+x.payload.created+'\n'+summary(d)+'\n整合性 OK';
 $('restore').disabled=false;$('msg').textContent='検査完了・書き込みなし'
});
$('restore').onclick=()=>run(async()=>{
 const {d,files}=await verify(approved);$('restore').disabled=true;
 const vacant=()=>{let s=storage();check(!Object.keys(s.local).length&&!Object.keys(s.session).length,'端末に既存データがあります。上書きしません')};
 vacant();check((await originals()).every(a=>!a.length),'登録原本が存在します');
 check(confirm('空の保存領域に復元しますか？'),'中止しました');
 const db=await openDB(true),added=[];
 try{
 await new Promise((ok,no)=>{
  const tx=db.transaction(['files','packets'],'readwrite');tx.oncomplete=ok;tx.onabort=()=>no(tx.error||Error('書き込み中止'));
  let empty=0;
  for(const store of ['files','packets']){
   const r=tx.objectStore(store).count();r.onsuccess=()=>{
    if(r.result){tx.abort();return}if(++empty<2)return;
    try{vacant();for(let f of files)tx.objectStore('files').add(f);for(let p of d.packets)tx.objectStore('packets').add(p);
    for(const [dest,src] of [[localStorage,d.local],[sessionStorage,d.session]])for(const [k,v] of Object.entries(src)){check(dest.getItem(k)===null);dest.setItem(k,v);added.push([dest,k,v])}}
    catch(e){tx.abort();no(e)}
   }
  }
 })
 }catch(e){for(let [s,k,v] of added)if(s.getItem(k)===v)s.removeItem(k);throw e}finally{db.close()}
 check(await checksum(await collect())===await checksum(d),'復元後の一致検査に失敗。元ファイルを保持してください');$('msg').textContent='復元・再照合 OK';$('report').textContent+='\n復元・再照合 OK'
})
