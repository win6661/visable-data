(() => {
'use strict';
const $=id=>document.getElementById(id), M=window.MC1, data=window.MC1_DATA;
if (!data || !M) { $('dataset').textContent='未找到页面数据，请解压完整项目后打开 index.html。'; return; }
const {series,topology,total}=data, last=series[0].length-1;
const RED=['#fff5f0','#fee8de','#fdd5c3','#fcc0a8','#fca385','#fc9272','#fb7a59','#f35439','#e5392c','#c91b1f','#a50f15'];
const BLUE=['#f6f8fa','#dde7ef','#b9cfdf','#8aaec6','#5d86a3','#33597a','#1c3a54'];
const DIV=['#08306b','#14488a','#2f6cad','#6f9dc6','#bfd4e4','#dedbd4','#f7c9be','#ef8d77','#dd5b45','#b02a1b','#78090d'];
const NA='#d9d7d0', num=new Intl.NumberFormat('zh-CN'), clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const fixed=(x,d=2)=>x===null?'—':x.toFixed(d), fmt=x=>x===null?'—':num.format(x), short=t=>M.stamp(t).slice(5).replace('-', '/');
const color=v=>v===null?NA:RED[clamp(Math.round(v),0,10)], radius=h=>3.65*Math.sqrt(h);
const state={range:[...M.DEFAULT], selected:1, sort:'high', rankView:'signals', reviewDistrict:null, direction:-1, adjusted:false, filter:'', tab:'overview', pair:[], smooth:1, sync:false, binMinutes:30};
let stats, volumes, drag=null, dragPair=null;
const duration=m=>m===null?'—':m<60?`${m} 分钟`:`${Math.floor(m/60)} 小时${m%60?` ${m%60} 分钟`:''}`;
const signed=(n,d=2)=>n===null?'—':`${n>0?'+':''}${fixed(n,d)}`;
const get=id=>stats[id-1];
const cfg=M.DECISION, pct=v=>v===null?'—':`${fixed(100*v,1)}%`;
const names={sample:'样本',time:'5 分钟覆盖',fresh:'新鲜度',backlog:'补报稳定性'};
const partText=r=>Object.entries(names).map(([k,label])=>`${label} ${fixed(r.parts[k],3)}`).join(' · ');
const priorityRamps={restore:['#dad8d3','#d9ebd6','#81b88e','#236748'],check:['#dad8d3','#f7dec0','#e9a25b','#a65014']};
function mapFill(s){const mode=$('map-layer').value,r=s.r;
  if(mode==='damage')return color(s.r.p===null?null:s.r.p*10);
  if(mode==='reliability')return r.score===null?NA:({'高可靠':'#256d89','中等可靠':'#80b4c4','低可靠':'#d0e4ed'})[r.level];
  return priorityRamps[mode][r[`${mode}Tier`]];
}
$('map-layer').onchange=()=>drawMap();
$('dataset').textContent=`${fmt(total)} 条官方居民上报 · 19 个街区 · 2020-04-06 至 04-11`;
function tip(e,text) {
  const el=$('tip'); el.textContent=text; el.hidden=false;
  el.style.left=`${clamp(e.clientX+12,4,innerWidth-el.offsetWidth-5)}px`;
  el.style.top=`${clamp(e.clientY+14,4,innerHeight-el.offsetHeight-5)}px`;
}
const hideTip=()=>$('tip').hidden=true;

// ① Fixed five-day heatmap; current window is painted on top of context.
const events=[[174.6,'04/06 14:33 小震'],[679,'04/08 08:35 主震'],[1044,'04/09 15:00 余震']];
const A=122,R=19,Y=48,RH=9.75, HEAT_H=262; let timelinePinned=false;
// Timeline context stays fixed; the selected range belongs to the analytical views.
const timelineBins=series.map(rows=>M.bins(rows,0,last,6));
const timelineStats=M.analyze(series,0,last,false);
for(const s of timelineStats)s.evidence=districtEvidence(s,[0,last]);
const heatMax=Math.max(1,...timelineBins.flatMap(bins=>bins.map(({row})=>row[0])));
const heatHost=$('heat').parentElement;
const brush=$('brush'), grips=Array.from(brush.querySelectorAll('.time-grip'));
function drawHeat(active=state.range) {
  const canvas=$('heat'), w=canvas.clientWidth;
  if(!w)return;
  const ctx=canvas.getContext('2d'), dpr=devicePixelRatio||1;
  canvas.width=Math.round(w*dpr); canvas.height=Math.round(HEAT_H*dpr);
  ctx.scale(dpr,dpr); const pw=w-A-R, x=t=>A+t/(last+1)*pw;
  Object.assign($('brush').style,{left:A+'px',right:R+'px'});
  const face='10px "Segoe UI", "Microsoft YaHei", sans-serif';
  ctx.font=face;
  timelineBins.forEach((bins,i)=>{
    const y=Y+i*RH, selected=i+1===state.selected;
    const label=`${M.NAMES[i]}  ${i+1}`;
    ctx.save();
    ctx.textAlign='right';
    if(selected){
      ctx.font=`bold ${face}`;
      const badge=Math.ceil(ctx.measureText(label).width)+10;
      ctx.fillStyle='#e2eefb';ctx.beginPath();ctx.roundRect(A-2-badge,y,badge,RH-0.5,3);ctx.fill();
    }
    ctx.fillStyle=selected?'#163f72':'#666660';ctx.fillText(label,A-7,y+7);
    ctx.restore();
    for(const {t:a,row} of bins){
      const b=Math.min(a+6,last+1);
      ctx.fillStyle=row[0]?BLUE[Math.round(Math.log1p(row[0])/Math.log1p(heatMax)*6)]:NA;
      ctx.fillRect(x(a),y,x(b)-x(a),RH-1.3);
    }
  });
  ctx.fillStyle='rgba(69,132,191,.16)'; ctx.fillRect(x(active[0]),Y-4,x(active[1]+1)-x(active[0]),19*RH+6);
  timelineStats.forEach((s,i)=>{
    const y=Y+i*RH;
    for(const g of s.gaps){
      const {start:a,end:b}=g;
      const width=x(b)-x(a);
      ctx.fillStyle=g.abnormal?'#ffdeb2':'#e3e0d9';
      ctx.fillRect(x(a),y,width,RH-1.3);
      if(g.abnormal){ctx.strokeStyle='#a65a16';ctx.strokeRect(x(a)+.25,y+.35,Math.max(0,width-.5),RH-1.9);}
    }
    for(const g of s.batches){
      const px=x(g.t+.5);ctx.fillStyle='#c16724';ctx.beginPath();ctx.moveTo(px,y+.5);ctx.lineTo(px+3.5,y+4);ctx.lineTo(px,y+8);ctx.lineTo(px-3.5,y+4);ctx.fill();
    }
  });
  ctx.textAlign='center';ctx.fillStyle='#666660';
  for(let i=0;i<=5;i++)ctx.fillText(`04/${String(i+6).padStart(2,'0')}`,x(i*288),249);
  const bounds=[active[0],active[1]+1], gap=x(bounds[1])-x(bounds[0]);
  const left=clamp(x(bounds[0]),A,w-R-40), right=clamp(x(bounds[1]),left+40,w-R);
  const centers=gap>=40?bounds.map(x):[right-40,right];
  ctx.strokeStyle='#235c9c'; ctx.lineWidth=2;
  bounds.forEach((t,i)=>{
    grips[i].style.left=`${centers[i]-A}px`;
    grips[i].title=`${i?'结束边界':'起点'} ${short(t)} · 拖动或用 ← → 调整`;
    ctx.beginPath();ctx.moveTo(centers[i],38);ctx.lineTo(x(t),Y-4);ctx.lineTo(x(t),Y+19*RH+3);ctx.stroke();
  });
  const rowY=state.selected===null?null:Y+(state.selected-1)*RH;
  ctx.strokeStyle='#163f72';ctx.lineWidth=1;
  if(rowY!==null)ctx.strokeRect(x(0)+.5,rowY+.5,pw-1,RH-1);
  for(const [t,label] of events){
    const px=x(t);
    ctx.fillStyle='#aa3326';ctx.textAlign='left';ctx.fillText(label,px+3,11);
    // Draw after the handles so a coincident selection edge cannot hide the event.
    ctx.save();ctx.strokeStyle='#c34f43';ctx.lineWidth=1.2;ctx.setLineDash([4,2]);
    ctx.beginPath();ctx.moveTo(px,14);ctx.lineTo(px,Y+19*RH+3);ctx.stroke();ctx.restore();
  }
  for(const mark of rowY===null?[]:evidenceMarks(timelineStats[state.selected-1])){
    if(mark.kind!=='batch')continue;
    // Keep the orange diamond visible inside the ring.
    ctx.save();
    ctx.beginPath();ctx.arc(x(mark.start+.5),rowY+4,5.75,0,Math.PI*2);
    ctx.strokeStyle='#fff';ctx.lineWidth=3.5;ctx.stroke();
    ctx.strokeStyle='#59269b';ctx.lineWidth=1.8;ctx.stroke();
    ctx.restore();
  }
}
function position(e){const b=brush.getBoundingClientRect();return clamp(Math.floor((e.clientX-b.left)/b.width*(last+1)),0,last);}
const status=(text,selecting=false)=>{
  $('selection-status').textContent=text;
  $('selection-status').classList.toggle('pending',selecting);
};
function clearTimelinePick(){
  timelinePinned=false;hideTip();
}
function commit(range){state.range=range;clearTimelinePick();recalc();}
function edgeRange(edge,t){const [a,b]=state.range;return edge?[a,clamp(t,a,last)]:[clamp(t,0,b),b];}
function dragRange(d,t){
  const v=clamp(state.range[d.edge]+t-d.start,0,last), snapped=6*Math.floor(v/6);
  return edgeRange(d.edge,d.edge?Math.min(last,snapped+5):snapped);
}
function showTimelineTip(e){
  const pick=text=>{
    if(text)tip(e,text);else hideTip();
    return Boolean(text);
  };
  const b=brush.getBoundingClientRect(), y=e.clientY-heatHost.getBoundingClientRect().top;
  const px=t=>b.left+t/(last+1)*b.width, t=position(e);
  const quake=events.find(([slot,label])=>Math.abs(px(slot)-e.clientX)<=3||y<=14&&e.clientX>=px(slot)&&e.clientX<=px(slot)+label.length*7);
  const id=Math.floor((y-Y)/RH), s=timelineStats[id];
  const inside=s&&e.clientX>=b.left&&e.clientX<=b.right;
  if(inside){
    const title=`${id+1} · ${s.name}`;
    const batches=s.batches.filter(g=>Math.abs(px(g.t+.5)-e.clientX)<5).sort((a,b)=>Math.abs(px(a.t+.5)-e.clientX)-Math.abs(px(b.t+.5)-e.clientX));
    const batch=batches[0], single=s.evidence.find(m=>m.kind==='batch'&&Math.abs(px(m.start+.5)-e.clientX)<5);
    const gap=s.gaps.find(g=>t>=g.start&&t<g.end);
    const threshold=`参考阈值 ${s.reference.gapMinutes} 分钟${s.reference.fallback?'（临时）':''}`;
    if(batch)return pick(`${title}\n${short(batch.t)} · 疑似集中补报 ${fmt(batch.n)} 条\n批次阈值 ${s.reference.batchLimit} 条`);
    if(single)return pick(`${title}\n${evidenceLabel(single)} · ${fmt(series[id][single.start][0])} 条报告`);
    if(quake)return pick(`${quake[1]} · 地震参考时刻`);
    if(gap)return pick(`${title}\n${gap.abnormal?'异常断报':'普通缺报'} · ${short(gap.start)} → ${short(gap.end)}${gap.open?'（仍在持续）':''}\n${duration(gap.minutes)} · ${threshold}`);
    return pick(`${title}\n${short(t)} 批次 · ${fmt(series[id][t][0])} 条报告\n${threshold}`);
  }
  return quake?pick(`${quake[1]} · 地震参考时刻`):pick('');
}
brush.addEventListener('pointerdown',e=>{
  const grip=e.target.closest('.time-grip');
  if(e.button!==0||drag||!grip)return;
  drag={start:position(e),x:e.clientX,id:e.pointerId,edge:Number(grip.dataset.edge),moved:false};
  grip.setPointerCapture(e.pointerId);clearTimelinePick();
});
brush.addEventListener('pointermove',e=>{
  if(!drag)return;
  if(drag.id!==e.pointerId)return;
  if(Math.abs(e.clientX-drag.x)>=4)drag.moved=true;
  if(drag.moved){const [a,b]=dragRange(drag,position(e));drawHeat([a,b]);status(`预览 ${short(a)} → ${short(b+1)} · 松开应用`,true);}
});
brush.addEventListener('pointerup',e=>{
  if(!drag||drag.id!==e.pointerId)return;
  const d=drag;drag=null;
  if(d.moved)commit(dragRange(d,position(e)));
});
brush.addEventListener('pointercancel',()=>{if(drag){drag=null;drawHeat();showEvidenceStatus();}});
heatHost.addEventListener('pointermove',e=>{
  if(!drag&&!timelinePinned&&e.pointerType!=='touch'&&!e.target.closest('.time-grip'))showTimelineTip(e);
});
heatHost.addEventListener('click',e=>{
  if(e.target.closest('.time-grip'))return;
  timelinePinned=showTimelineTip(e);
  if(!timelinePinned)clearSelection();
});
heatHost.addEventListener('pointerleave',()=>{if(!timelinePinned)hideTip();});
document.addEventListener('pointerdown',e=>{if(timelinePinned&&!heatHost.contains(e.target))clearTimelinePick();});
for(const [i,grip] of grips.entries())grip.onkeydown=e=>{
  if(!['ArrowLeft','ArrowRight'].includes(e.key))return;
  e.preventDefault();commit(edgeRange(i,state.range[i]+(e.key==='ArrowLeft'?-6:6)));
};
window.addEventListener('keydown',e=>{if(e.key==='Escape')clearTimelinePick();});
new ResizeObserver(()=>drawHeat()).observe($('heat').parentElement);
status('');
$('exact-range').onsubmit=e=>{
  e.preventDefault();
  const a=M.parseStamp($('exact-start').value), b=M.parseStamp($('exact-end').value);
  if(!Number.isInteger(a)||!Number.isInteger(b)||a<0||b>last+1||a>=b){
    status('请输入数据范围内、对齐 5 分钟且先起后止的时间。',true);return;
  }
  commit([a,b-1]);
};

// ② Project the TopoJSON into local SVG coordinates, keeping the original topology.
function mapFeatures(j){
  const {scale,translate}=j.transform;
  const arcs=j.arcs.map(arc=>{let x=0,y=0;return arc.map(([dx,dy])=>[(x+=dx)*scale[0]+translate[0],(y+=dy)*scale[1]+translate[1]]);});
  const polys=j.objects.StHimark.geometries.map(g=>({id:g.properties.id,rings:g.arcs.map(r=>r.flatMap((i,k)=>(i<0?[...arcs[~i]].reverse():arcs[i]).slice(k?1:0)))}));
  const points=polys.flatMap(p=>p.rings.flat()), xs=points.map(p=>p[0]),ys=points.map(p=>p[1]), l=Math.min(...xs), r=Math.max(...xs), b=Math.min(...ys), u=Math.max(...ys);
  const s=Math.min(602/(r-l),444/(u-b)), ox=(660-(r-l)*s)/2,oy=(480-(u-b)*s)/2;
  return polys.map(p=>{
    const rings=p.rings.map(ring=>ring.map(([x,y])=>[ox+(x-l)*s,oy+(u-y)*s]));
    const c=[0,1].map(k=>rings[0].reduce((a,v)=>a+v[k],0)/rings[0].length);
    return {id:p.id,c,d:rings.map(ring=>'M'+ring.map(v=>v.map(x=>x.toFixed(2)).join(',')).join('L')+'Z').join('')};
  });
}
const features=mapFeatures(topology);
function drawMap(){
  const layer=$('map-layer').value;
  $('damage-legend').hidden=layer!=='damage';
  $('layer-note').textContent=({damage:'颜色越深，评分 ≥8 的报告占比越高。',reliability:'蓝色由浅到深：低、中等、高可靠；灰＝未知。',restore:'绿色由浅到深：待关注、较高、优先；灰＝未列入。',check:'橙色由浅到深：待关注、较高、优先；灰＝未列入。'})[layer];
  $('map').innerHTML=features.map(({id,c:[cx,cy],d})=>{
    const s=get(id), pressed=state.selected===id, compared=state.tab==='compare'&&state.pair.includes(id), ring=radius(s.lost);
    return `<g class="district" data-id="${id}" tabindex="0" role="button" aria-label="${id} ${s.name}" aria-pressed="${pressed}"><path d="${d}" fill="${mapFill(s)}" fill-rule="evenodd" stroke="${pressed?'#654238':compared?'#815343':'white'}" stroke-width="${pressed?2:compared?1.6:1.7}" ${pressed?`transform="translate(${cx} ${cy}) scale(.91) translate(${-cx} ${-cy})" style="filter:brightness(.81)"`:''}/>${ring?`<circle cx="${cx}" cy="${cy}" r="${ring}" stroke="white" stroke-width="4" fill="none" pointer-events="none"/><circle cx="${cx}" cy="${cy}" r="${ring}" stroke="#555b64" stroke-width="1.5" fill="none" pointer-events="none"/>`:''}${s.flagged.length?`<path class="map-batch" d="M${cx+15},${cy-18}l6,6l-6,6l-6,-6Z" fill="#c16724" stroke="white" stroke-width="1.6" pointer-events="none"/>`:''}<text x="${cx}" y="${cy+4}" text-anchor="middle" font-size="12">${id}</text>${s.lost?`<text x="${cx}" y="${cy+ring+11}" text-anchor="middle" font-size="10">${fixed(s.lost,1)}h</text>`:''}</g>`;
  }).join('');
  const s=get(state.selected);
  if(!s){$('map-note').textContent='点击地图或排行选择街区。';return;}
  const p=state.pair.indexOf(s.id);
  $('map-note').textContent=`选中 ${s.id} · ${s.name}｜${highLabel(s)} · 累计异常断报 ${duration(s.lostMinutes)} · ${s.r.level}`+(state.tab==='compare'&&p!==-1?' · 已加入对比':'');
}
$('map').addEventListener('click',e=>{const g=e.target.closest('.district');if(g)select(+g.dataset.id);});
$('map').addEventListener('keydown',e=>{
  const g=e.target.closest('.district');if(g&&(e.key==='Enter'||e.key===' ')){e.preventDefault();select(+g.dataset.id);$('map').querySelector(`[data-id="${g.dataset.id}"]`).focus();}
});
$('map').addEventListener('pointermove',e=>{
  const g=e.target.closest('.district'); if(!g){hideTip();return;} const s=get(+g.dataset.id);
  tip(e,`${s.id} · ${s.name}\n${highLabel(s)}${s.flagged.length?' · 疑似补报':''}\n连续无报告 ${duration(s.currentMinutes)} · 累计异常断报 ${duration(s.lostMinutes)}`);
});
$('map').addEventListener('pointerleave',hideTip);
const highLabel=s=>s.valid?`${fmt(s.highCount)}/${fmt(s.valid)} 高分（${fixed(s.high,1)}%）`:'无有效评分';
function select(id){
  state.selected=id;
  if(state.rankView==='check'&&state.reviewDistrict!==null)state.reviewDistrict=id;
  clearTimelinePick();drawHeat();drawMap();if(state.tab!=='compare'){drawRank();drawDetail();}
  showEvidenceStatus();
}

function clearSelection(){
  clearTimelinePick();
  if(state.selected===null&&state.reviewDistrict===null&&!state.filter)return;
  state.selected=null;state.reviewDistrict=null;state.filter='';$('filter').value='';
  drawHeat();drawMap();showEvidenceStatus();
  if(state.tab==='overview'){drawRank();drawDetail();}
}
document.addEventListener('click',e=>{
  if(e.defaultPrevented||!(e.target instanceof Element)||e.target.closest('.heat,button,select,option,label,summary,input,a,.district,#rank-table tr[data-id],.review-row,.pair,.diff-cell'))return;
  clearSelection();
});

// ③ Ranking list. Volume thumbnails retain the five-day context.
function volume(id){
  const bins=M.bins(series[id-1],0,state.range[1],6), counts=bins.map(v=>v.row[0]).sort((a,b)=>a-b), max=Math.max(1,counts[Math.floor(.98*(counts.length-1))]);
  return `<svg class="mini" viewBox="0 0 ${Math.ceil((last+1)/6)} 22" preserveAspectRatio="none" aria-hidden="true">${bins.map(({row},i)=>{const h=row[0]?Math.max(2,22*Math.pow(Math.min(1,row[0]/max),.55)):2;return `<rect x="${i}" y="${22-h}" width="1" height="${h}" fill="${row[0]?color(M.score(row)):NA}"/>`;}).join('')}</svg>`;
}

function districtEvidence(s,range=state.range){
  const [a,b]=range, items=[];
  if(s.r.validBatches===1&&s.r.p!==null){
    const offset=series[s.id-1].slice(a,b+1).findIndex(row=>M.summarize(row).valid>0);
    if(offset>=0)items.push({kind:'batch',start:a+offset,end:a+offset+1,label:s.r.batches===1?'报告集中在单个批次':'有效评分集中在单个批次',count:series[s.id-1][a+offset][0]});
  }
  for(const g of s.gaps){
    if(!g.abnormal||g.end<=a||g.start>b)continue;
    const label=g.open?(s.r.preGap!==null&&s.r.preGap>=cfg.damageHigh?'高分后异常断报':'当前异常断报'):'异常断报';
    items.push({kind:'gap',start:Math.max(g.start,a),end:Math.min(g.end,b+1),label});
  }
  for(const batch of s.flagged)items.push({kind:'batch',start:batch.t,end:batch.t+1,label:'疑似集中补报',count:batch.n});
  return items.sort((x,y)=>x.start-y.start);
}
function evidenceMarks(s){
  return [...new Map(s.evidence.map(mark=>[`${mark.kind}:${mark.start}:${mark.end}`,mark])).values()].sort((a,b)=>(a.kind==='batch')-(b.kind==='batch'));
}
function showEvidenceStatus(){
  const s=get(state.selected);
  if(!s){status('');return;}
  const marks=evidenceMarks(s), gaps=marks.filter(m=>m.kind==='gap').length;
  status(marks.length?`${s.id} 号 · 已标出 ${marks.length-gaps} 个核查批次、${gaps} 段异常断报`:'');
}
function evidenceLabel(mark){
  return `${mark.label} · ${short(mark.start)}${mark.kind==='gap'?` → ${short(mark.end)}`:''}${mark.count===undefined?'':`（${fmt(mark.count)} 条）`}`;
}
function drawReview(){
  const rows=stats.filter(s=>s.evidence.length).sort((a,b)=>(a.r.checkRank??99)-(b.r.checkRank??99)||a.id-b.id);
  const filter=state.reviewDistrict, control=$('review-district');
  const options=rows.slice();
  if(filter!==null&&!options.some(s=>s.id===filter))options.push(get(filter));
  control.replaceChildren(new Option('全部待核实街区',''),...options.sort((a,b)=>a.id-b.id).map(s=>new Option(`${s.id} · ${s.name}（${s.evidence.length} 项）`,s.id)));
  control.value=filter??'';
  const visible=filter===null?rows:[get(filter)];
  $('row-count').textContent=filter===null?`${rows.length} 个街区有可定位的核查信号`:`${filter} 号 · ${visible[0].evidence.length} 项核查信息`;
  $('review-list').innerHTML=visible.length?visible.map(s=>`<article class="review-row ${s.id===state.selected?'selected':''}" data-id="${s.id}"><button class="row-link" aria-pressed="${s.id===state.selected}">${s.id} · ${s.name}</button><span>最近上报：${s.lastArrival===null?'未收到':short(s.lastArrival)}</span>${filter!==null?`<ul class="review-details">${s.evidence.map(mark=>`<li>${evidenceLabel(mark)}</li>`).join('')||'<li>当前选区没有核查信号。</li>'}</ul>`:''}</article>`).join(''):'<p class="compare-empty">选区内没有可定位的核查信号。</p>';
}
$('review-district').onchange=e=>{
  state.reviewDistrict=e.target.value?Number(e.target.value):null;
  if(state.reviewDistrict===null)drawReview();else select(state.reviewDistrict);
  $('review-list').scrollTop=0;
};
$('review-list').onclick=e=>{
  const row=e.target.closest('.review-row');if(!row)return;
  const id=Number(row.dataset.id), keyboard=e.detail===0;
  state.reviewDistrict=id;
  select(id);
  if(keyboard)$('review-list').querySelector(`[data-id="${id}"] .row-link`)?.focus({preventScroll:true});
};
function drawRank(){
  const review=state.rankView==='check';
  $('rank-signals').setAttribute('aria-pressed',!review);$('rank-check').setAttribute('aria-pressed',review);
  $('rank-scroll').hidden=review;$('review-list').hidden=$('review-control').hidden=!review;
  if(review){drawReview();return;}
  const value=s=>state.sort==='n'&&state.adjusted?s.density:s[state.sort];
  const order=stats.filter(s=>!state.filter||s.verdict===state.filter).sort((a,b)=>{
    const x=value(a), y=value(b);
    if(x===null||y===null)return x===y?a.id-b.id:x===null?1:-1;
    return state.direction*(typeof x==='string'?x.localeCompare(y):x-y)||a.id-b.id;
  });
  document.querySelectorAll('[data-sort]').forEach(b=>{
    if(b.dataset.sort===state.sort)b.parentElement.setAttribute('aria-sort',state.direction===1?'ascending':'descending');
    else b.parentElement.removeAttribute('aria-sort');
  });
  $('filter').parentElement.classList.toggle('active',!!state.filter);
  $('count-label').textContent=state.adjusted?'上报倍率':'条数';
  $('raw').setAttribute('aria-pressed',!state.adjusted);$('adjust').setAttribute('aria-pressed',state.adjusted);
  $('row-count').textContent=`${order.length} / 19 个街区`;
  const el=$('rows');
  el.innerHTML=order.length?order.map(s=>`<tr data-id="${s.id}" class="${s.id===state.selected?'selected':''}"><td>${state.sort==='high'?order.indexOf(s)+1:fmt(s.rank)}</td><td><button class="row-link" aria-pressed="${s.id===state.selected}">${s.id} · ${s.name}</button></td><td class="${s.mean>=7?'severity':''}"><b>${highLabel(s)}</b></td><td title="原始上报 ${fmt(s.n)} 条">${state.adjusted?s.density===null?'—':`×${fixed(s.density,1)}`:fmt(s.n)}</td><td><span class="conf" tabindex="0" title="${partText(s.r)}">${fixed(s.conf,3)}</span></td><td>${s.lost?fixed(s.lost,1)+'h':'—'}</td><td class="v-${s.verdict}">${s.verdict}</td><td>${volumes[s.id-1]}</td></tr>`).join(''):'<tr><td colspan="8">当前筛选没有匹配街区</td></tr>';
}
for(const b of document.querySelectorAll('[data-sort]'))b.onclick=()=>{
  const col=b.dataset.sort;state.direction=state.sort===col?-state.direction:col==='name'?1:-1;state.sort=col;
  document.querySelector('.rank-scroll').scrollTop=0;drawRank();
};
$('rank-signals').onclick=()=>{state.rankView='signals';drawRank();};
$('rank-check').onclick=()=>{state.rankView='check';drawRank();};
$('filter').onchange=e=>{state.filter=e.target.value;document.querySelector('.rank-scroll').scrollTop=0;drawRank();};
$('rows').onclick=e=>{
  const row=e.target.closest('tr[data-id]');
  if(!row)return;
  // select() replaces these rows; the document's blank-click handler must not see the detached target.
  e.stopPropagation();
  const id=Number(row.dataset.id);
  select(id);
  if(e.detail===0)$('rows').querySelector(`[data-id="${id}"] button`)?.focus();
};
$('raw').onclick=()=>{state.adjusted=false;recalc();};$('adjust').onclick=()=>{state.adjusted=true;recalc();};

// ④ One renderer for the detail streamgraph and self-normalized comparison rows.
const coord=n=>Number(n.toFixed(2));
function curve(points){
  return points.slice(1).map(([x,y],i)=>{
    const [px,py]=points[i],h=(x-px)/3;
    return `C${coord(px+h)},${coord(py)} ${coord(x-h)},${coord(y)} ${coord(x)},${coord(y)}`;
  }).join('');
}
// v11 compare.py's A panel: centered bands, a symmetric scale and Catmull–Rom sampling.
function prototypeCompareStream(s,flow,peak,stride){
  const w=514,h=87,mid=h/2, half=mid-5;
  const [start,end]=state.range,x=t=>(t-start)*w/(end+1-start);
  const positions=flow.map(({t})=>(x(Math.max(t,start))+x(Math.min(t+stride,end+1)))/2);
  const values=flow.map(({row})=>row.slice(1).map(Math.log1p));
  const scale=half/Math.max(1e-6,...peak);
  const palette=[...DIV];palette[5]='#f2f1ee';
  function samples(v){
    if(v.length===1)return [[0,v[0]],[w,v[0]]];
    const out=[[0,coord(v[0])]];
    for(let i=0;i<v.length-1;i++){
      const a=v[Math.max(i-1,0)],b=v[i],c=v[i+1],d=v[Math.min(i+2,v.length-1)];
      for(let j=0;j<6;j++){
        const t=j/6;
        out.push([coord(positions[i]+t*(positions[i+1]-positions[i])),coord((2*b+(-a+c)*t+(2*a-5*b+4*c-d)*t*t+(-a+3*b-3*c+d)*t*t*t)/2)]);
      }
    }
    out.push([coord(positions.at(-1)),coord(v.at(-1))],[w,coord(v.at(-1))]);return out;
  }
  const bands=[10,9,8,7,6,5,4,3,2,1,0].map(k=>{
    const boundary=outer=>samples(values.map(v=>{
      const parts=k>=5?v.slice(5,k+(outer?1:0)):v.slice(k+(outer?0:1),5);
      return mid+(k>=5?-1:1)*scale*parts.reduce((a,b)=>a+b,0);
    }));
    return `<path fill="${palette[k]}" d="M${boundary(true).concat(boundary(false).reverse()).join('L')}Z"/>`;
  }).join('');
  const gaps=s.runs.map(([a,b])=>`<rect fill="#e9e8e3" x="${x(a)}" width="${x(b)-x(a)}" height="${h}"/>`).join('');
  return `<svg class="flow v11-pair-flow" data-scale="${scale}" data-bins="${flow.length}" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" aria-hidden="true">${gaps}${bands}<path d="M0 ${mid}H${w}" stroke="#6b6b6b" stroke-width="1" vector-effect="non-scaling-stroke"/>${s.valid?'':`<text class="axis" x="${w/2}" y="${mid-7}" text-anchor="middle">无有效供电评分</text>`}</svg>`;
}
function stream(s,mini=false,peak=M.flowPeak(s.flow)){
  const w=mini?420:790,h=mini?64:132, l=mini?1:43,r=w-8,y0=5,y1=mini?60:108, mid=y0+.6*(y1-y0);
  const [start,end]=state.range,x=t=>l+(t-start)/(end-start+1)*(r-l);
  const vals=s.flow.map(({row})=>row.slice(1).map(Math.log1p));
  const [su,sd]=peak.map(v=>Math.max(.001,v));
  const scale=Math.min((mid-y0)/su,(y1-mid)/sd);
  const midT=s.flow.map(({t})=>(Math.max(t,start)+Math.min(t+3,end+1))/2);
  function edge(level,outer){
    const them=level>=5;
    const points=vals.map((v,i)=>[x(midT[i]),mid+(them?-1:1)*scale*(them?v.slice(5,level+(outer?1:0)):v.slice(level+(outer?0:1),5)).reduce((a,b)=>a+b,0)]);
    return [[l,points[0][1]],...points,[r,points.at(-1)[1]]];
  }
  const layers=DIV.map((c,k)=>{
    const a=edge(k,true), b=edge(k,false).reverse();
    return `<path fill="${c}" d="M${a[0]}${curve(a)}L${b[0]}${curve(b)}Z"/>`;
  }).join('');

  const ticks=Array.from({length:Math.min(mini?3:7,s.flow.length)},(_,i)=>i);
  const tickLabels=mini?'':ticks.map((_,i)=>{
    const f=i/Math.max(1,ticks.length-1), t=start+Math.round(f*(end-start));
    return `<text class="axis" x="${x(t)}" y="${mini?76:125}" text-anchor="${i===0?'start':i===ticks.length-1?'end':'middle'}">${short(t)}</text>`;
  }).join('');
  return `<svg class="flow" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" ${mini?'aria-hidden="true"':`role="img" aria-label="${s.name} 供电评分流图"`}>${s.runs.map(([a,b])=>`<rect x="${x(a)}" y="${y0}" width="${x(b)-x(a)}" height="${y1-y0}" fill="#e8e6e1"/>`).join('')}${layers}<path d="M${l},${mid}H${r}" class="chart-mid"/>${mini?tickLabels:`<path d="M${l},${y1}H${r}" class="chart-grid"/><text x="4" y="${mid-18}" fill="#ab3227" font-size="10">6–10</text><text x="4" y="${mid+3}" class="axis">5 分</text><text x="4" y="${mid+20}" fill="#315f9d" font-size="10">0–4</text>${tickLabels}`}${s.valid?'':`<text x="${w/2}" y="${mid-9}" text-anchor="middle" class="axis">无有效供电评分</text>`}</svg>`;
}
function drawDetail(){
  const s=get(state.selected);
  if(!s){
    $('detail-title').textContent='④ 选中街区';
    $('kpis').replaceChildren();$('flow').innerHTML='<p class="compare-empty">请选择街区查看关键指标和评分流图。</p>';
    $('signal-status').hidden=true;
    return;
  }
  $('signal-status').hidden=false;
  $('detail-title').textContent=`④ 选中街区：${s.id} · ${s.name}`;
  $('kpis').innerHTML=[['供电中位数',fmt(s.median),'0–10'],['数据可靠性',fixed(s.conf,3),'0–1'],['当前连续无报告',fmt(s.currentMinutes),'分钟'],['选区内累计异常断报',fmt(s.lostMinutes),'分钟'],['报告条数',fmt(s.n),'条']].map(([label,v,u])=>`<div class="kpi"><span>${label}</span><br><b>${v}</b> <small>${u}</small></div>`).join('');
  $('flow').innerHTML=stream(s);
  const improvements=M.reportSignals(s.flow,s.runs).filter(c=>c.improving);
  $('signal-status').textContent=`${highLabel(s)} · ${s.r.validBatches}/${state.range[1]+1-state.range[0]} 个五分钟格有有效上报${improvements.length?` · 出现改善迹象：${short(improvements.at(-1).t)}`:''}`;
}

// A/B/C. Compare two distinct districts in selection order.
const pairPicker=$('pair-add-select');
pairPicker.add(new Option('请选择街区',''));
M.NAMES.forEach((name,i)=>pairPicker.add(new Option(`${i+1} · ${name}`,i+1)));
pairPicker.onchange=()=>{$('pair-add').disabled=!pairPicker.value;};
$('pair-add').onclick=()=>{
  const id=Number(pairPicker.value);
  if(!id||state.pair.includes(id))return;
  state.pair.push(id);pairPicker.value='';refreshPair();
  const list=$('pair-list');list.scrollTop=list.scrollHeight;
};
function refreshPair(){drawCompare();drawMap();}
$('swap-pair').onclick=()=>{if(state.pair.length>=2){[state.pair[0],state.pair[1]]=[state.pair[1],state.pair[0]];refreshPair();}};
$('smooth-diff').onchange=e=>{state.smooth=+e.target.value;drawCompare();};
$('diff-granularity').onchange=e=>{state.binMinutes=+e.target.value;drawCompare();};
$('metrics-mode').onchange=e=>{state.sync=e.target.value==='sync';drawCompare();};
function drawCompare(){
  const [left,right]=state.pair, ready=Boolean(left&&right);
  for(const option of pairPicker.options)option.disabled=state.pair.includes(Number(option.value));
  if(state.pair.includes(Number(pairPicker.value)))pairPicker.value='';
  $('pair-add').disabled=!pairPicker.value;
  $('swap-pair').disabled=!ready;
  const pair=ready?[get(left),get(right)]:null;
  const flowStride=6; // A is fixed at 30 minutes; B and C use the B control.
  const flows=new Map(state.pair.filter(Boolean).map(id=>[id,M.bins(series[id-1],...state.range,flowStride)]));
  const shared=[...flows.values()].flatMap(M.flowPeak);
  $('pair-status').textContent=ready?`已加入 ${state.pair.length} 个 · B/C 比较前两项 · 流图 30 分钟/格，统一尺度，同厚度表示相同报告量。`:left?'请再添加一个街区。':'请添加至少两个不同街区。';
  $('pair-list').innerHTML=state.pair.map((id,index)=>{
    if(id===null)return '';
    const s=get(id);
    return `<div class="pair priority" data-id="${id}"><button class="grip" draggable="${ready}" ${ready?'':'disabled'} title="拖动 ${s.name} 交换顺序" aria-label="拖动手柄 ${s.name}">⠿</button><span class="pair-order">${index+1}</span><span class="pair-name">${id} · ${s.name}</span>${prototypeCompareStream(s,flows.get(id),shared,flowStride)}<span class="pair-info">中位 ${fmt(s.median)} · ${fmt(s.n)} 条<br>断报 ${fixed(s.lost,1)}h · 可信 ${fixed(s.conf)}</span><span class="pair-actions"><button data-action="up" title="上移" aria-label="上移 ${s.name}" ${index===0?'disabled':''}>↑</button><button data-action="down" title="下移" aria-label="下移 ${s.name}" ${index===state.pair.length-1?'disabled':''}>↓</button><button data-action="remove" title="移除" aria-label="移除 ${s.name}">×</button></span></div>`;
  }).join('');
  if(!ready){
    $('diff-title').textContent=$('metrics-title').textContent=$('coverage').textContent=$('diff-sample').textContent='';
    $('diff-sample').hidden=true;
    $('difference').innerHTML=$('metrics').innerHTML='<p class="compare-empty">选齐两个不同街区后显示。</p>';
    return;
  }
  const [a,b]=pair;
  const stride=state.binMinutes/5;
  const aggregate=s=>M.compareBins(series[s.id-1],...state.range,stride,s.flagged);
  const result=M.compare(aggregate(a),aggregate(b),state.smooth,stride);
  $('coverage').textContent=`共同观测 ${result.count}/${result.total} 格（${fixed(result.coverage,1)}%） · ${state.binMinutes} 分钟/格`;
  $('diff-sample').textContent='';
  $('diff-sample').hidden=true;
  $('diff-title').textContent=`${a.id} 号 − ${b.id} 号 · 百分点`; $('metrics-title').textContent=`${a.id} 号 vs ${b.id} 号`;
  $('difference').innerHTML=diffChart(a,b,result.cells,stride);
  const rows=state.sync?[result.a,result.b]:[a,b];
  const spec=state.sync?[['格内评分中位数','median',2,''],['格内评分均值','mean',2,''],['格内高分占比','high',1,'%'],['每格报告条数','n',1,''],['每格有效评分数','valid',1,'']]:[['中位数','median',1,''],['均值','mean',2,''],['高分占比','high',1,'%'],['报告条数','n',0,''],['累计异常断报','lost',1,'h'],['排名','rank',0,'']];
  $('metrics').innerHTML=`<table><thead><tr><th scope="col">指标</th><th scope="col">${a.id} 号</th><th scope="col">${b.id} 号</th><th scope="col">差</th></tr></thead><tbody>${spec.map(([label,k,d,u])=>{
    const print=x=>x===null?'—':(d?fixed(x,d):fmt(x))+u;
    const [x,y]=rows.map(row=>row[k]);
    const diff=x===null||y===null?null:Number((x-y).toFixed(d));
    return `<tr><td>${label}</td><td>${print(x)}</td><td>${print(y)}</td><td class="${diff>0?'pos':diff<0?'neg':''}"><strong>${diff>0?'+':''}${k==='high'&&diff!==null?`${fixed(diff,d)} pp`:print(diff)}</strong></td></tr>`;
  }).join('')}</tbody></table>`;
}
const MIN_DIFF_SAMPLE=5;
const lowDiffSample=c=>c.value!==null&&Math.min(c.nA,c.nB)<MIN_DIFF_SAMPLE;
function diffChart(a,b,cells,stride){
  const [start,end]=state.range,l=9,r=403,top=23,bottom=164,mid=(top+bottom)/2;
  const x=t=>l+(t-start)/(end-start+1)*(r-l);
  const hits=cells.map(({t,value:z,nA,nB,highA,highB,flagsA,flagsB})=>{
    const x0=x(Math.max(start,t)),x1=x(Math.min(end+1,t+stride)),w=x1-x0;
    const flagged=[flagsA.length?`${a.id} 号`:null,flagsB.length?`${b.id} 号`:null].filter(Boolean).join('、');
    const label=`${short(Math.max(start,t))}–${short(Math.min(end+1,t+stride))} · ${a.id} 号 ${fmt(highA)}/${fmt(nA)}、${b.id} 号 ${fmt(highB)}/${fmt(nB)} 条有效评分（高分 / 有效） · ${z===null?'缺少配对评分':`${signed(z,1)} pp`}${lowDiffSample({value:z,nA,nB})?` · 样本少（至少一侧不足 ${MIN_DIFF_SAMPLE} 条）`:''}${flagged?' · '+flagged+'疑似补报':''}`;
    return `<g class="diff-cell" data-paired="${z!==null}" tabindex="${z!==null||flagged?0:-1}" aria-label="${label}" data-sample="${label}"><title>${label}</title><rect x="${x0}" y="${top}" width="${w}" height="${bottom-top}" fill="transparent"/><line class="diff-focus-tick" x1="${(x0+x1)/2}" x2="${(x0+x1)/2}" y1="${bottom+1}" y2="${bottom+6}"/></g>`;
  }).join('');
  // Separate paths at missing slots; a shared zero line clips positive and negative fills.
  const runs=[];
  let run=[];
  for(const cell of cells){
    if(cell.value===null||(run.length&&cell.t!==run.at(-1).t+stride)){if(run.length)runs.push(run);run=[];}
    if(cell.value!==null)run.push(cell);
  }
  if(run.length)runs.push(run);
  const y=v=>mid-v/100*(bottom-top)/2;
  const center=t=>(x(Math.max(start,t))+x(Math.min(end+1,t+stride)))/2;
  const smallSampleMarks=cells.filter(lowDiffSample).map(({t,value})=>`<circle class="diff-low-sample" cx="${center(t)}" cy="${y(value)}" r="2" fill="white" stroke="#766f65" pointer-events="none"/>`).join('');
  const area=runs.map(points=>{
    const x0=x(Math.max(start,points[0].t)),x1=x(Math.min(end+1,points.at(-1).t+stride));
    const middle=points.map(({t,value})=>`L${center(t)},${y(value)}`).join('');
    return `<path class="diff-area-run" d="M${x0},${mid}L${x0},${y(points[0].value)}${middle}L${x1},${y(points.at(-1).value)}L${x1},${mid}Z"/>`;
  }).join('');
  const tickCount=Math.min(7,Math.max(2,Math.floor((end+1-start)/9)+1));
  const ticks=Array.from({length:tickCount},(_,i)=>{
    const t=start+Math.round((end-start)*i/(tickCount-1)), date=M.stamp(t);
    return `<text x="${x(t)}" y="186" text-anchor="${i===0?'start':i===tickCount-1?'end':'middle'}">${date.slice(8,10)}日${date.slice(11,13)}时</text>`;
  }).join('');
  return `<svg class="diff-chart" viewBox="0 0 412 190" preserveAspectRatio="none" role="img" aria-label="高分级占比之差"><defs><g id="diff-area-shapes">${area}</g><clipPath id="diff-positive"><rect width="412" height="${mid}"/></clipPath><clipPath id="diff-negative"><rect y="${mid}" width="412" height="${190-mid}"/></clipPath></defs><use href="#diff-area-shapes" fill="#dd5b45" clip-path="url(#diff-positive)"/><use href="#diff-area-shapes" fill="#2f6cad" clip-path="url(#diff-negative)"/><path d="M${l},${mid}H${r}" stroke="#8d8b84" stroke-width="1" vector-effect="non-scaling-stroke"/><g class="axis v11-axis"><text x="${l}" y="14" fill="#b02a1b">红＝${a.id} 号「≥8 分」更多</text><text x="${l}" y="174" fill="#2f6cad">蓝＝${b.id} 号「≥8 分」更多</text>${runs.length?`<text x="${r}" y="14" text-anchor="end">峰值 ${signed(Math.max(...runs.flat().map(c=>c.value)),0)}</text>`:''}${ticks}</g>${smallSampleMarks}${hits}${!runs.length?'<text x="218" y="82" text-anchor="middle" class="axis">没有可配对的有效评分</text>':''}</svg>`;
}
for(const event of ['pointerover','focusin'])$('difference').addEventListener(event,e=>{
  const cell=e.target.closest('.diff-cell');
  if(cell){$('diff-sample').hidden=false;$('diff-sample').textContent=cell.dataset.sample;}
});
const list=$('pair-list');
list.addEventListener('dragstart',e=>{if(!e.target.closest('.grip'))return;dragPair=+e.target.closest('.pair').dataset.id;e.dataTransfer.setData('text/plain',String(dragPair));e.dataTransfer.effectAllowed='move';});
list.addEventListener('dragover',e=>{
  if(dragPair===null)return;const target=e.target.closest('.pair');if(!target)return;
  e.preventDefault();e.dataTransfer.dropEffect='move'; list.querySelector('.over')?.classList.remove('over');target.classList.add('over');
});
function movePair(from,to){
  if(from<0||to<0||to>=state.pair.length||from===to)return;
  const [id]=state.pair.splice(from,1);state.pair.splice(to,0,id);refreshPair();
}
list.addEventListener('drop',e=>{
  if(dragPair===null)return;e.preventDefault();const target=e.target.closest('.pair');
  if(target)movePair(state.pair.indexOf(dragPair),state.pair.indexOf(Number(target.dataset.id)));
  clearDrag();
});
list.addEventListener('click',e=>{
  const button=e.target.closest('[data-action]');if(!button)return;
  const id=Number(button.closest('.pair').dataset.id), index=state.pair.indexOf(id),action=button.dataset.action;
  if(action==='remove'){state.pair.splice(index,1);refreshPair();(pairPicker).focus();}
  else{
    movePair(index,index+(action==='up'?-1:1));
    const row=list.querySelector(`[data-id="${id}"]`);
    (row.querySelector(`[data-action="${action}"]:not(:disabled)`)??row.querySelector('.grip')).focus();
  }
});
function clearDrag(){dragPair=null;list.querySelector('.over')?.classList.remove('over');}
list.addEventListener('dragend',clearDrag);

function recalc(){
  stats=M.analyze(series,...state.range,state.adjusted);
  for(const s of stats)s.evidence=districtEvidence(s);
  showEvidenceStatus();
  const [a,b]=state.range;
  volumes=series.map((_,i)=>volume(i+1));
  $('exact-start').value=M.stamp(a).replace(' ','T');
  $('exact-end').value=M.stamp(b+1).replace(' ','T');
  const defaultRange=a===M.DEFAULT[0]&&b===M.DEFAULT[1];
  $('range').textContent=`${short(a)} → ${short(defaultRange?b:b+1)}（${fixed((b-a+1)/12,1)} 小时）`;
  $('range').title=`含 ${M.stamp(a)} 至 ${M.stamp(b)} 批次；${defaultRange?'显示末批次时间':'显示的结束边界不计入'}。`;
  drawHeat();drawMap();if(state.tab==='compare')drawCompare();else{drawRank();drawDetail();}
}
for(const button of document.querySelectorAll('[data-tab]'))button.onclick=()=>{
  state.tab=button.dataset.tab;hideTip();
  document.querySelectorAll('[data-tab]').forEach(b=>b.setAttribute('aria-pressed',b===button));
  $('analysis').hidden=!['overview','compare'].includes(state.tab);$('method').hidden=state.tab!=='method';
  $('overview').hidden=state.tab!=='overview';$('compare').hidden=state.tab!=='compare';
  if(state.tab!=='method')recalc();
};
$('decision-method').innerHTML=`<h3>报告中的改善迹象</h3><p>连续 ${M.RULES.improvementCells} 个 15 分钟格（每格至少 ${M.RULES.improvementMinValid} 条有效评分）高分占比不升且首尾至少下降 ${pct(M.RULES.improvementDrop)}，末格标为出现改善迹象。缺报、异常断报、疑似补报或不足样本会中断判断。信号来自居民报告，不确认供电已经恢复。</p><h3>受损指标与可靠性（实验参数）</h3><p>严重＝评分 ≥${cfg.severeScore}。持续性＝严重比例 ≥${pct(cfg.persistentShare)} 的有效 15 分钟格占比。趋势为后半段减前半段的严重比例，各半段按报告合并、跳过空格；变化达到 ${pct(cfg.trendDelta)} 才标记恶化或缓和。震后新增＝当前严重比例减主震前基线比例，基线至少 ${cfg.minBaselineScores} 条有效评分；跨主震选区不计算。</p><p>样本项＝1 − 95% Wilson 区间宽度（原始有效数）；覆盖项＝有有效评分的 5 分钟格占比；新鲜度＝exp(−当前无报告分钟／断报阈值)；补报稳定性＝1 − 排除疑似补报前后的严重比例绝对差，无标记时为 1。综合 C＝${cfg.weights.sample}×样本＋${cfg.weights.time}×覆盖＋${cfg.weights.fresh}×新鲜度＋${cfg.weights.backlog}×补报稳定性。≥${cfg.reliableHigh} 高可靠，≥${cfg.reliableMedium} 中等，否则低；无有效评分不打分。仅单批次佐证或排除后无佐证时等级最多低可靠；后者稳定性显示未知，综合只计其保守下界。评分分歧按 15 分钟格计算 Shannon 熵（除以 ln 11），以高低尾部和中间占比辨别双峰，不参与 C。</p><h3>两个独立的行动列表</h3><p>恢复以 Wilson 下限为基准，加权持续性、正向恶化、医院、新鲜度、可靠性（依次 ${Object.values(cfg.restore).join('、')}）。异常断报、单批次或缺少独立佐证须核实；按级别再按分数排序。核查取命中规则的最高等级，再按原因数和断报倍数排序：异常断报前有严重信号、无独立佐证为优先；断报 ≥${cfg.verificationLargeGap} 倍、补报影响 ≥${pct(cfg.backlogImpact)}、医院相关状态不明确等提高等级；双峰／显著分歧可触发关注。列表可重叠。</p><p>报告并非独立抽样，Wilson 不代表真实街区损坏比例的覆盖保障；无现场验证或医院电力遥测。这里是待校准的评估辅助，不用于自动调配或确认故障。</p>`;
recalc();
})();
