'use strict'
window.CM6Archive=(()=>{
 const state={saved:[],failed:false}
 const key=r=>JSON.stringify([r.product,r.type,r.shopId||r.shop,r.url,r.method,r.condition,r.unit,r.grade,r.foil,r.observed,r.price])
 const db=new Promise((ok,fail)=>{
   const req=indexedDB.open('cm44-price-history',1)
   req.onupgradeneeded=()=>req.result.createObjectStore('offers',{keyPath:'key'})
   req.onerror=()=>fail(req.error)
   req.onsuccess=()=>ok(req.result)
 })
 function error(){state.failed=true;dispatchEvent(new Event('cm-price-status'))}
 async function read(){
   const store=(await db).transaction('offers').objectStore('offers')
   const q=store.getAll()
   q.onsuccess=()=>{state.saved=q.result;dispatchEvent(new Event('cm6-history'))}
   q.onerror=error
 }
 async function append(){
   const rows=priceIntake.snapshot().prices
   if(!Array.isArray(rows))return
   const tx=(await db).transaction('offers','readwrite'),s=tx.objectStore('offers')
   tx.onabort=error
   tx.oncomplete=()=>{if(location.search.includes('archive=1'))read().catch(error)}
   for(const r of rows){
     if(!r.product||!r.url||!Number.isFinite(Date.parse(r.observed))||!Number.isSafeInteger(r.price)||r.price<=0||r.masterStatus!=='existing'||r.issue||r.conflict)continue
     const id=key(r),req=s.get(id)
     req.onsuccess=()=>{
       if(!req.result)s.add({...r,key:id,lastChecked:r.checkedAt})
       else if(Date.parse(r.checkedAt)>Date.parse(req.result.lastChecked))s.put({...req.result,lastChecked:r.checkedAt})
     }
   }
 }
 db.catch(error)
 if(location.search.includes('archive=1'))read().catch(error)
 addEventListener('cm-shared-prices',()=>append().catch(error))
 return state
})()
