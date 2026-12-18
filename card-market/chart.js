const periods=['1週間','1ヶ月','3ヶ月','6ヶ月'],lineColors=['#ff606e','#45adff','#f1d173'];
function rangeStart(i,now){
 if(i===0)return now-7*86400000;
 const d=new Date(now+32400000),day=d.getUTCDate();
 d.setUTCDate(1);d.setUTCMonth(d.getUTCMonth()-[0,1,3,6][i]);
 const end=new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth()+1,0));
 d.setUTCDate(Math.min(day,end.getUTCDate()));return d.getTime()-32400000
}
function spark(c){
 const a=c.series.slice(-14);
 if(!a.length)return '<span class="emptySpark">—</span>';
 const min=Math.min(...a.map(v=>v.price)),max=Math.max(...a.map(v=>v.price)),t0=a[0].stamp,d=a.at(-1).stamp-t0;
 const points=a.map(v=>[d?3+68*(v.stamp-t0)/d:37,max>min?20-16*(v.price-min)/(max-min):12]);
 return '<svg class="spark '+tone(c.delta)+'" data-count="'+a.length+'" viewBox="0 0 74 24" aria-label="観測'+a.length+'日">'+(a.length>1?'<polyline points="'+points.map(p=>p.join(',')).join(' ')+'" stroke="currentColor" fill="none" stroke-linejoin="round" stroke-linecap="round" stroke-width="3"/>':'<circle cx="37" cy="12" r="3" fill="currentColor"/>')+'</svg>'
}
const dayName=n=>{let d=new Date(n+32400000);return (d.getUTCMonth()+1)+'/'+d.getUTCDate()};
function chart(cols,i,off,now=Date.now()){
 const start=rangeStart(i,now),points=cols.map((c,j)=>off.has(j)?[]:c.series.filter(r=>r.stamp>=start&&r.stamp<=now));
 const values=points.flat().map(r=>r.price),lo=Math.min(...values),hi=Math.max(...values);
 if(!values.length)return '<div class="noPlot">この期間の価格履歴はありません</div>';
 let step=Math.max(1,Math.ceil(Math.max(hi-lo,hi*.04)/4)),base=Math.pow(10,Math.floor(Math.log10(step)));
 step=Math.ceil(step/base)*base;
 let bottom=Math.max(0,Math.floor(lo/step)*step);if(bottom===lo&&bottom>0)bottom-=step;
 let count=Math.max(Math.ceil((hi-bottom)/step),3),top=bottom+step*count;
 let x=v=>56+285*(v-start)/(now-start),y=v=>116-103*(v-bottom)/(top-bottom);
 let html='<svg role="img" aria-label="'+periods[i]+'の状態別価格推移" viewBox="0 0 359 144" data-start="'+start+'" data-count="'+values.length+'">';
 for(let j=0;j<=count;j++){
  let v=bottom+j*step;
  html+='<path d="M54 '+y(v)+'H345" stroke="#273446" stroke-width=".8"/><text x="49" y="'+(y(v)+4)+'" text-anchor="end">'+v.toLocaleString('ja-JP')+'</text>'
 }
 for(let k=0;k<=(i===0?7:6);k++){
  let t=start+(now-start)*k/(i===0?7:6);
  html+='<text x="'+(x(t)-2)+'" y="137" text-anchor="middle">'+dayName(t)+'</text>'
 }
 points.forEach((arr,j)=>{
  if(!arr.length)return;
  let color=lineColors[j];
  if(arr.length>1)html+='<polyline fill="none" stroke="'+color+'" stroke-width="2.6" stroke-linejoin="round" points="'+arr.map(v=>x(v.stamp)+','+y(v.price)).join(' ')+'"/>';
  html+=arr.map(v=>'<circle cx="'+x(v.stamp)+'" cy="'+y(v.price)+'" r="3.8" fill="'+color+'"><title>'+h(dayName(v.stamp)+' '+cols[j].unit+' '+yen(v.price))+'</title></circle>').join('')
 });
 return html+'</svg>'
}
