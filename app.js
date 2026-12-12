(() => {
'use strict';
const $=id=>document.getElementById(id), M=window.MC1, data=window.MC1_DATA;
if (!data || !M) {
  $('dataset').textContent='未找到数据。请按 README 放置数据，运行 python scripts/build_data.py 后刷新。';
  document.querySelector('nav').hidden=true;
  $('analysis').hidden=true;
  return;
}
const {series,topology,total}=data, last=series[0].length-1;
const RED=['#fff5f0','#fee8de','#fdd5c3','#fcc0a8','#fca385','#fc9272','#fb7a59','#f35439','#e5392c','#c91b1f','#a50f15'];
const BLUE=['#f6f8fa','#dde7ef','#b9cfdf','#8aaec6','#5d86a3','#33597a','#1c3a54'];
const DIV=['#08306b','#14488a','#2f6cad','#6f9dc6','#bfd4e4','#dedbd4','#f7c9be','#ef8d77','#dd5b45','#b02a1b','#78090d'];
const NA='#d9d7d0', num=new Intl.NumberFormat('zh-CN'), clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const fixed=(x,d=2)=>x===null?'—':x.toFixed(d), fmt=x=>x===null?'—':num.format(x), short=t=>M.stamp(t).slice(5).replace('-', '/');
const color=v=>v===null?NA:RED[clamp(Math.round(v),0,10)], radius=h=>3.65*Math.sqrt(h);
const full=series.map(rows=>M.bins(rows,0,last,6));
const heatMax=Math.max(...full.flat().map(({row})=>row[0]));
const state={range:[...M.DEFAULT], selected:1, sort:'mean', direction:-1, adjusted:false, filter:'', tab:'overview', pair:[null,null]};
let stats, drag=null, dragPair=null;
const get=id=>stats[id-1];
$('dataset').textContent=`${fmt(total)} 条官方居民上报 · 19 个街区 · 2020-04-06 至 04-11`;
function tip(e,text) {
  const el=$('tip'); el.textContent=text; el.hidden=false;
  el.style.left=`${clamp(e.clientX+12,4,innerWidth-el.offsetWidth-5)}px`;
  el.style.top=`${clamp(e.clientY+14,4,innerHeight-el.offsetHeight-5)}px`;
}
const hideTip=()=>$('tip').hidden=true;

// ① Fixed five-day heatmap; current window is painted on top of context.
const events=[[174.6,'04/06 14:33 小震'],[679,'04/08 08:35 主震'],[1044,'04/09 15:00 余震']];
const A=122,R=19,Y=48,RH=9.75, HEAT_H=262; let staged=null, tap=null;
const brush=$('brush'), grips=Array.from(brush.querySelectorAll('.time-grip'));
function drawHeat(active=state.range) {
  const canvas=$('heat'), w=canvas.clientWidth;
  if(!w)return;
  const ctx=canvas.getContext('2d'), dpr=devicePixelRatio||1;
  canvas.width=Math.round(w*dpr); canvas.height=Math.round(HEAT_H*dpr);
  ctx.scale(dpr,dpr); const pw=w-A-R, x=t=>A+t/(last+1)*pw;
  Object.assign($('brush').style,{left:A+'px',right:R+'px'});
  ctx.font='10px "Segoe UI", "Microsoft YaHei", sans-serif';
  full.forEach((bins,i)=>{
    const y=Y+i*RH;
    ctx.fillStyle='#666660'; ctx.textAlign='right'; ctx.fillText(`${M.NAMES[i]}  ${i+1}`,A-7,y+7);
    for(const {t,row} of bins){
      ctx.fillStyle=row[0]?BLUE[Math.round(Math.log1p(row[0])/Math.log1p(heatMax)*6)]:NA;
      ctx.fillRect(x(t),y,x(Math.min(t+6,last+1))-x(t)+.1,RH-1.3);
    }
  });
  ctx.fillStyle='rgba(69,132,191,.16)'; ctx.fillRect(x(active[0]),Y-4,x(active[1]+1)-x(active[0]),19*RH+6);
  for(let i=0;i<19;i++) for(const [s,e] of M.silent(series[i],...active)){
    const span=x(e)-x(s),y=Y+i*RH;
    ctx.strokeStyle='#645e51';ctx.strokeRect(x(s)+.25,y+.35,Math.max(1,span-.5),RH-1.9);
    if(span>36){ctx.fillStyle='#554f44';ctx.textAlign='center';ctx.fillText(`${((e-s)/12).toFixed(1)}h`,(x(e)+x(s))/2,y+7);}
  }
  for(const [t,label] of events){
    ctx.fillStyle='#aa3326';ctx.textAlign='left';ctx.fillText(label,x(t)+3,11);
    ctx.fillStyle='rgba(182,45,32,.52)';ctx.fillRect(x(t),14,1,Y+19*RH-11);
  }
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
  if(staged!==null){
    ctx.strokeStyle='#235c9c';ctx.setLineDash([5,3]);ctx.beginPath();ctx.moveTo(x(staged),18);ctx.lineTo(x(staged),Y+19*RH+3);ctx.stroke();ctx.setLineDash([]);
  }
}
function position(e){const b=brush.getBoundingClientRect();return clamp(Math.floor((e.clientX-b.left)/b.width*(last+1)),0,last);}
const snap=t=>6*Math.floor(t/6);
function windowFor(a,b){return [snap(Math.min(a,b)),Math.min(last,snap(Math.max(a,b))+5)];}
const status=(text,selecting=false)=>{
  $('selection-status').textContent=text;
  $('selection-status').classList.toggle('pending',selecting);
  $('cancel-selection').hidden=staged===null;
};
function clearTap(){if(tap){clearTimeout(tap.timer);tap=null;}}
function commit(range){
  clearTap();staged=null;state.range=range;hideTip();recalc();status('已更新，地图和图表已联动。');
}
function cancelSelection(){
  if(staged===null)return;
  clearTap();staged=null;drawHeat();status('已取消，原时间窗保留。');
}
function edgeRange(edge,t){const [a,b]=state.range;return edge?[a,clamp(t,a,last)]:[clamp(t,0,b),b];}
function dragRange(d,t){
  if(d.edge===undefined)return windowFor(d.start,t);
  const v=clamp(state.range[d.edge]+t-d.start,0,last);
  return edgeRange(d.edge,d.edge?Math.min(last,snap(v)+5):snap(v));
}
brush.addEventListener('pointerdown',e=>{
  if(e.button!==0||drag)return;
  const grip=e.target.closest('.time-grip');
  drag={start:position(e),x:e.clientX,id:e.pointerId,edge:grip?Number(grip.dataset.edge):undefined,moved:false};
  (grip||brush).setPointerCapture(e.pointerId);hideTip();
});
brush.addEventListener('pointermove',e=>{
  const t=position(e);
  if(drag){
    if(drag.id!==e.pointerId)return;
    if(Math.abs(e.clientX-drag.x)>=4)drag.moved=true;
    if(drag.moved){clearTap();const [a,b]=dragRange(drag,t);drawHeat([a,b]);status(`预览 ${short(a)} → ${short(b+1)} · 松开应用`,true);}
    return;
  }
  const b=brush.getBoundingClientRect();
  if(e.pointerType==='touch'||e.clientY<b.top+Y-22){hideTip();return;}
  const id=clamp(Math.floor((e.clientY-b.top-(Y-22))/RH),0,18), slot=full[id][Math.floor(t/6)];
  tip(e,`${id+1} · ${M.NAMES[id]}\n${short(slot.t)} 起 · ${fmt(slot.row[0])} 条报告`);
});
brush.addEventListener('pointerup',e=>{
  if(!drag||drag.id!==e.pointerId)return;
  const d=drag,t=position(e);drag=null;
  if(d.moved){commit(dragRange(d,t));return;}
  if(d.edge!==undefined)return;
  if(tap&&Math.hypot(e.clientX-tap.x,e.clientY-tap.y)<=12){
    clearTap();hideTip();
    if(staged===null){staged=snap(t);drawHeat();status(`已标记起点 ${short(staged)}，再双击另一处确认终点。`,true);}
    else commit(windowFor(staged,t));
    return;
  }
  clearTap();
  tap={x:e.clientX,y:e.clientY,timer:setTimeout(()=>{
    tap=null;if(staged===null)commit(windowFor(t,t));
  },350)};
});
brush.addEventListener('dblclick',e=>e.preventDefault());
brush.addEventListener('pointercancel',()=>{drag=null;drawHeat();status(staged===null?'已取消调整，原时间窗保留。':`已标记起点 ${short(staged)}，再双击确认终点。`,staged!==null);});
brush.addEventListener('pointerleave',hideTip);
for(const [i,grip] of grips.entries())grip.onkeydown=e=>{
  if(!['ArrowLeft','ArrowRight'].includes(e.key))return;
  e.preventDefault();commit(edgeRange(i,state.range[i]+(e.key==='ArrowLeft'?-6:6)));
};
$('cancel-selection').onclick=cancelSelection;
window.addEventListener('keydown',e=>{if(e.key==='Escape')cancelSelection();});
new ResizeObserver(()=>drawHeat()).observe($('heat').parentElement);
status('当前选区 · 拖动蓝色手柄可微调');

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
  $('map').innerHTML=features.map(({id,c:[cx,cy],d})=>{
    const s=get(id), pressed=state.selected===id, compared=state.tab==='compare'&&state.pair.includes(id), ring=radius(s.lost);
    return `<g class="district" data-id="${id}" tabindex="0" role="button" aria-label="${id} ${s.name}" aria-pressed="${pressed}"><path d="${d}" fill="${color(s.mean)}" fill-rule="evenodd" stroke="${pressed?'#654238':compared?'#815343':'white'}" stroke-width="${pressed?2:compared?1.6:1.7}" ${pressed?`transform="translate(${cx} ${cy}) scale(.91) translate(${-cx} ${-cy})" style="filter:brightness(.81)"`:''}/>${ring?`<circle cx="${cx}" cy="${cy}" r="${ring}" stroke="white" stroke-width="4" fill="none" pointer-events="none"/><circle cx="${cx}" cy="${cy}" r="${ring}" stroke="#251e1b" stroke-width="1.5" fill="none" pointer-events="none"/>`:''}<text x="${cx}" y="${cy+4}" text-anchor="middle" font-size="12">${id}</text>${s.lost?`<text x="${cx}" y="${cy+ring+11}" text-anchor="middle" font-size="10">${fixed(s.lost,1)}h</text>`:''}</g>`;
  }).join('');
  const s=get(state.selected), p=state.pair.indexOf(s.id);
  $('map-note').textContent=`选中 ${s.id} · ${s.name}｜均值 ${fixed(s.mean)} · 累计失联 ${fixed(s.lost,1)} 小时 · 预震上报率 ${fixed(s.rate,1)} 条/时`+(state.tab==='compare'&&p!==-1?' · 已加入对比':'');
}
$('map').addEventListener('click',e=>{const g=e.target.closest('.district');if(g)select(+g.dataset.id);});
$('map').addEventListener('keydown',e=>{
  const g=e.target.closest('.district');if(g&&(e.key==='Enter'||e.key===' ')){e.preventDefault();select(+g.dataset.id);$('map').querySelector(`[data-id="${g.dataset.id}"]`).focus();}
});
$('map').addEventListener('pointermove',e=>{
  const g=e.target.closest('.district'); if(!g){hideTip();return;} const s=get(+g.dataset.id);
  tip(e,`${s.id} · ${s.name}\n供电均值 ${fixed(s.mean)} ｜ ${fmt(s.n)} 条报告\n累计失联 ${fixed(s.lost,1)} 小时`);
});
$('map').addEventListener('pointerleave',hideTip);
function select(id){state.selected=id;hideTip();drawMap();if(state.tab!=='compare'){drawRank();drawDetail();}}

// ③ Ranking list. Volume thumbnails retain the five-day context.
function volume(id){
  const bins=full[id-1], counts=bins.map(v=>v.row[0]).sort((a,b)=>a-b), max=Math.max(1,counts[Math.floor(.98*(counts.length-1))]);
  return `<svg class="mini" viewBox="0 0 ${bins.length} 22" preserveAspectRatio="none" aria-hidden="true">${bins.map(({row},i)=>{const h=row[0]?Math.max(2,22*Math.pow(Math.min(1,row[0]/max),.55)):2;return `<rect x="${i}" y="${22-h}" width="1" height="${h}" fill="${row[0]?color(M.score(row)):NA}"/>`;}).join('')}</svg>`;
}
const volumes=series.map((_,i)=>volume(i+1));
function drawRank(){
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
  $('rows').innerHTML=order.length?order.map(s=>`<tr data-id="${s.id}" class="${s.id===state.selected?'selected':''}"><td>${fmt(s.rank)}</td><td><button class="row-link" aria-pressed="${s.id===state.selected}">${s.id} · ${s.name}</button></td><td class="${s.mean>=7?'severity':''}"><b>${fixed(s.mean)}</b></td><td title="原始上报 ${fmt(s.n)} 条">${state.adjusted?s.density===null?'—':`×${fixed(s.density,1)}`:fmt(s.n)}</td><td><span class="conf">${fixed(s.conf)}${s.conf===null?'':`<span class="bars" aria-label="置信度分项">${s.parts.map((v,i)=>`<i style="--w:${v*100}%;--c:${['#c9473a','#e8a33d','#9aa7b5'][i]}"></i>`).join('')}</span>`}</span></td><td>${s.lost?fixed(s.lost,1)+'h':'—'}</td><td class="v-${s.verdict}">${s.verdict}</td><td>${volumes[s.id-1]}</td></tr>`).join(''):'<tr><td colspan="8">当前筛选没有匹配街区</td></tr>';
}
for(const b of document.querySelectorAll('[data-sort]'))b.onclick=()=>{
  const col=b.dataset.sort;state.direction=state.sort===col?-state.direction:col==='name'?1:-1;state.sort=col;
  document.querySelector('.rank-scroll').scrollTop=0;drawRank();
};
$('filter').onchange=e=>{state.filter=e.target.value;document.querySelector('.rank-scroll').scrollTop=0;drawRank();};
$('rows').onclick=e=>{const row=e.target.closest('tr[data-id]');if(row){const byKeyboard=e.detail===0;select(+row.dataset.id);if(byKeyboard)$('rows').querySelector(`[data-id="${row.dataset.id}"] button`)?.focus();}};
$('raw').onclick=()=>{state.adjusted=false;recalc();};$('adjust').onclick=()=>{state.adjusted=true;recalc();};

// ④ One renderer for the detail streamgraph and self-normalized comparison rows.
const coord=n=>Number(n.toFixed(2));
function curve(points){
  return points.slice(1).map(([x,y],i)=>{
    const [px,py]=points[i],h=(x-px)/3;
    return `C${coord(px+h)},${coord(py)} ${coord(x-h)},${coord(y)} ${coord(x)},${coord(y)}`;
  }).join('');
}
function stream(s,mini=false){
  const w=mini?420:790,h=mini?64:132, l=mini?1:43,r=w-8,y0=5,y1=mini?60:108, mid=y0+.6*(y1-y0);
  const [start,end]=state.range,x=t=>l+(t-start)/(end-start+1)*(r-l);
  const vals=s.flow.map(({row})=>row.slice(1).map(Math.log1p));
  const su=Math.max(.001,...vals.map(v=>v.slice(5).reduce((a,b)=>a+b,0))),sd=Math.max(.001,...vals.map(v=>v.slice(0,5).reduce((a,b)=>a+b,0)));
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
  const ticks=mini?[]:Array.from({length:Math.min(7,s.flow.length)},(_,i)=>i);
  const tickLabels=mini?'':ticks.map((_,i)=>{
    const f=i/Math.max(1,ticks.length-1), t=start+Math.round(f*(end-start));
    return `<text class="axis" x="${x(t)}" y="125" text-anchor="${i===0?'start':i===ticks.length-1?'end':'middle'}">${short(t)}</text>`;
  }).join('');
  return `<svg class="flow" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" ${mini?'aria-hidden="true"':`role="img" aria-label="${s.name} 供电评分流图"`}>${s.runs.map(([a,b])=>`<rect x="${x(a)}" y="${y0}" width="${x(b)-x(a)}" height="${y1-y0}" fill="#e8e6e1"/>`).join('')}${layers}<path d="M${l},${mid}H${r}" class="chart-mid"/>${mini?'':`<path d="M${l},${y1}H${r}" class="chart-grid"/><text x="4" y="${mid-18}" fill="#ab3227" font-size="10">6–10</text><text x="4" y="${mid+3}" class="axis">5 分</text><text x="4" y="${mid+20}" fill="#315f9d" font-size="10">0–4</text>${tickLabels}`}${s.valid?'':`<text x="${w/2}" y="${mid-9}" text-anchor="middle" class="axis">无有效供电评分</text>`}</svg>`;
}
function drawDetail(){
  const s=get(state.selected); $('detail-title').textContent=`④ 选中街区：${s.id} · ${s.name}`;
  $('kpis').innerHTML=[['供电中位数',fmt(s.median),'0–10'],['置信度',fixed(s.conf),'0–1'],['累计失联',fixed(s.lost,1),'小时'],['报告条数',fmt(s.n),'条']].map(([label,v,u])=>`<div class="kpi"><span>${label}</span><br><b>${v}</b> <small>${u}</small></div>`).join('');
  $('flow').innerHTML=stream(s);
}

// A/B/C. Compare two distinct districts in selection order.
const pairSelects=[$('pair-left'),$('pair-right')];
for(const [i,select] of pairSelects.entries()){
  select.add(new Option('请选择街区',''));
  M.NAMES.forEach((name,j)=>select.add(new Option(`${j+1} · ${name}`,j+1)));
  select.onchange=()=>{
    const id=Number(select.value)||null;
    if(id===null||id!==state.pair[1-i])state.pair[i]=id;
    refreshPair();
  };
}
function refreshPair(){drawCompare();drawMap();}
$('swap-pair').onclick=()=>{if(state.pair.every(Boolean)){state.pair.reverse();refreshPair();}};
function drawCompare(){
  const [left,right]=state.pair, ready=Boolean(left&&right);
  pairSelects.forEach((select,i)=>{
    select.value=state.pair[i]??'';
    for(const option of select.options)option.disabled=Boolean(option.value)&&Number(option.value)===state.pair[1-i];
  });
  $('swap-pair').disabled=!ready;
  $('pair-status').textContent=ready?'两张流图分别按各街区的峰值定标。':left||right?'请再选择一个街区。':'请选择两个不同的街区。';
  $('pair-list').innerHTML=state.pair.map(id=>{
    if(id===null)return '';
    const s=get(id);
    return `<div class="pair priority" data-id="${id}"><button class="grip" draggable="${ready}" ${ready?'':'disabled'} title="拖动 ${s.name} 交换顺序" aria-label="拖动手柄 ${s.name}">⠿</button><span class="pair-name">${id} · ${s.name}</span>${stream(s,true)}<span class="pair-info">中位 ${fmt(s.median)} · ${fmt(s.n)} 条<br>失联 ${fixed(s.lost,1)}h · 可信 ${fixed(s.conf)}</span></div>`;
  }).join('');
  if(!ready){
    $('diff-title').textContent=$('metrics-title').textContent='';
    $('diff-note').textContent='任一街区没有有效评分则留白。';
    $('metrics-note').textContent='排名始终是按均值降序的名次。';
    $('difference').innerHTML=$('metrics').innerHTML='<p class="compare-empty">选齐两个不同街区后显示。</p>';
    return;
  }
  const [a,b]=state.pair.map(get);
  $('diff-title').textContent=`${a.id} 号 − ${b.id} 号 · 百分点`; $('metrics-title').textContent=`${a.id} 号 vs ${b.id} 号`;
  $('diff-note').textContent=`红＝${a.id} 号占比较高，蓝＝${b.id} 号占比较高；任一街区没有有效评分则留白。`;
  $('metrics-note').textContent=`差＝${a.id} 号 − ${b.id} 号。排名始终是按均值降序的名次。`;
  $('difference').innerHTML=diffChart(a,b);
  const spec=[['中位数','median',1,''],['均值','mean',2,''],['报告条数','n',0,''],['累计失联','lost',1,'h'],['置信度','conf',2,''],['排名','rank',0,'']];
  $('metrics').innerHTML=`<table><thead><tr><th scope="col">指标</th><th scope="col">${a.id} 号</th><th scope="col">${b.id} 号</th><th scope="col">差</th></tr></thead><tbody>${spec.map(([label,k,d,u])=>{
    const print=x=>x===null?'—':(d?fixed(x,d):fmt(x))+u;
    const diff=a[k]===null||b[k]===null?null:Number((a[k]-b[k]).toFixed(d));
    return `<tr><td>${label}</td><td>${print(a[k])}</td><td>${print(b[k])}</td><td class="${diff>0?'pos':diff<0?'neg':''}"><strong>${diff>0?'+':''}${print(diff)}</strong></td></tr>`;
  }).join('')}</tbody></table>`;
}
function diffChart(a,b){
  const v=M.difference(a.flow,b.flow), [start,end]=state.range,l=33,r=405,mid=95;
  const x=t=>l+(t-start)/(end-start+1)*(r-l);
  const bars=v.map((z,i)=>{
    if(z===null)return '';
    const t=a.flow[i].t,x0=x(Math.max(start,t)),x1=x(Math.min(end+1,t+3)),y=mid-z*.73;
    return `<rect x="${x0}" y="${Math.min(mid,y)}" width="${x1-x0}" height="${Math.abs(mid-y)}" fill="${z>=0?'#d85038':'#3069a6'}"><title>${short(t)} · ${z>0?'+':''}${z.toFixed(1)} pp</title></rect>`;
  }).join('');
  return `<svg class="diff-chart" viewBox="0 0 412 190" preserveAspectRatio="none" role="img" aria-label="高分级占比之差"><path d="M${l},22H${r}M${l},168H${r}" class="chart-grid"/><path d="M${l},95H${r}" class="chart-mid"/><g class="axis"><text x="0" y="25">+100</text><text x="17" y="98">0</text><text x="0" y="171">−100</text><text x="${l}" y="186">${short(start)}</text><text x="${r}" text-anchor="end" y="186">${short(end)}</text></g>${bars}${v.every(z=>z===null)?'<text x="218" y="82" text-anchor="middle" class="axis">没有可配对的有效评分</text>':''}</svg>`;
}
const list=$('pair-list');
list.addEventListener('dragstart',e=>{if(!e.target.closest('.grip'))return;dragPair=+e.target.closest('.pair').dataset.id;e.dataTransfer.setData('text/plain',String(dragPair));e.dataTransfer.effectAllowed='move';});
list.addEventListener('dragover',e=>{
  if(dragPair===null)return;const target=e.target.closest('.pair');if(!target)return;
  e.preventDefault();e.dataTransfer.dropEffect='move'; list.querySelector('.over')?.classList.remove('over');target.classList.add('over');
});
list.addEventListener('drop',e=>{if(dragPair===null)return;e.preventDefault();const target=e.target.closest('.pair');if(target&&+target.dataset.id!==dragPair&&state.pair.every(Boolean)){state.pair.reverse();refreshPair();}clearDrag();});
function clearDrag(){dragPair=null;list.querySelector('.over')?.classList.remove('over');}
list.addEventListener('dragend',clearDrag);

function recalc(){
  stats=M.analyze(series,...state.range,state.adjusted);
  const [a,b]=state.range;
  const defaultRange=a===M.DEFAULT[0]&&b===M.DEFAULT[1];
  $('range').textContent=`${short(a)} → ${short(defaultRange?b:b+1)}（${fixed((b-a+1)/12,1)} 小时）`;
  $('range').title=`含 ${M.stamp(a)} 至 ${M.stamp(b)} 批次；${defaultRange?'显示末批次时间':'显示的结束边界不计入'}。`;
  drawHeat();drawMap();if(state.tab==='compare')drawCompare();else{drawRank();drawDetail();}
}
for(const button of document.querySelectorAll('[data-tab]'))button.onclick=()=>{
  state.tab=button.dataset.tab;hideTip();
  document.querySelectorAll('[data-tab]').forEach(b=>b.setAttribute('aria-pressed',b===button));
  $('analysis').hidden=state.tab==='method';$('method').hidden=state.tab!=='method';
  $('overview').hidden=state.tab!=='overview';$('compare').hidden=state.tab!=='compare';
  if(state.tab!=='method')recalc();
};
recalc();
})();
