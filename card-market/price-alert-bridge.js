'use strict'
window.marketDB=(()=>{
 const products=new Map(DATA.products.map(p=>[p.id,p]))
 const shops=new Map(storeRows.shops.map(s=>[s.id,s]))
 const ids=new Map(storeRows.shops.map(s=>[s.name,s.id]))
 let local
 try{local=JSON.parse(localStorage.getItem('cm34-stage-v2')||'{}')}catch{local=null}
 const visible=id=>!!local&&!local.trash?.[id]&&!local.hidden?.[id]&&!local.merge?.[id]
 const region=r=>/愛知|名古屋|大須|豊田|岡崎|豊橋|一宮|天白|金山/.test(r)?'愛知':/大阪/.test(r)?'大阪':/東京|秋葉原/.test(r)?'東京':r
 function get(id){
   const p=products.get(id)
   if(!p||!visible(id))return []
   const x=R3Prices.offers(p)
   return [...x.valid,...x.refs].map(o=>{
     const m=R3Prices.meta(o),name=DATA.shops[o[0]][0]
     const shop=ids.get(name)||m?.shopId||'shopName:'+name
     shops.set(shop,{name,region:R3Prices.region(o)})
     return {p:id,o,shop,condition:m?.condition||p.cond,method:['bring_in','mail_in','both'][o[1]],price:o[2],stamp:R3Prices.stamp(o),accept:m?.accept||m?.acceptance,state:x.valid.includes(o)?'confirmed':'reference'}
   })
 }
 return {products,shops,visible,region,by:{get},current:r=>R3Prices.classify(products.get(r.p),r.o)==='確定価格'}
})()
