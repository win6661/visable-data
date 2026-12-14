/* Dataset-local 5-minute slots. Selected endpoints are inclusive batch indices;
   durations and gap intervals use half-open boundaries [start, end + 1). */
(function (root) {
  const priority=typeof module!=='undefined'?require('./priority.js'):root.MC1Priority;
  const START = Date.UTC(2020, 3, 6), BASE = 56 * 12, SLOT_MINUTES = 5;
  const DEFAULT = [679, 1008];
  const RULES = Object.freeze({baselineEnd:BASE,minBaselineIntervals:20, gapQuantile:.95, fallbackGapMinutes:45,
    minBaselineBatches:20, batchQuantile:.99, batchMultiplier:3, minBatchReports:30,
    followSlots:3, minFollowBatches:2, smoothingSlots:5, improvementCells:3, improvementDrop:.15, improvementMinValid:3});
  const NAMES = ['Palace Hills','Northwest','Old Town','Safe Town','Southwest','Downtown','Wilson Forest','Scenic Vista','Broadview','Chapparal','Terrapin Springs','Pepper Mill','Cheddarford','Easton','Weston','Southton','Oak Willow','East Parton','West Parton'];
  const sum = values => values.reduce((a,b)=>a+b,0);
  function stamp(i) { return new Date(START + i * 300000).toISOString().slice(0, 16).replace('T', ' '); }
  function parseStamp(s) { return (Date.parse(s+'Z')-START)/300000; }
  function percentile(values, p) { return [...values].sort((a,b)=>a-b)[Math.ceil(values.length*p)-1]; }
  function profile(rows, end, cfg) {
    const baselineEnd=Math.min(cfg.baselineEnd,end+1), arrivals=[], volumes=[];
    for(let i=0;i<baselineEnd;i++)if(rows[i][0]){arrivals.push(i);volumes.push(rows[i][0]);}
    const gaps=arrivals.slice(1).map((t,i)=>(t-arrivals[i])*SLOT_MINUTES);
    const fallback=gaps.length<cfg.minBaselineIntervals;
    const gapMinutes=fallback?cfg.fallbackGapMinutes:percentile(gaps,cfg.gapQuantile);
    const batchReference=volumes.length>=cfg.minBaselineBatches?percentile(volumes,cfg.batchQuantile):null;
    return {baselineStart:0,baselineEnd,intervals:gaps.length,batches:volumes.length, gapMinutes,fallback,
      batchReference,batchLimit:Math.max(cfg.minBatchReports,Math.ceil((batchReference??0)*cfg.batchMultiplier)),
      rate:baselineEnd?sum(volumes)/(baselineEnd/12):0};
  }
  function history(rows, end, reference, cfg) {
    let lastArrival=null;
    const gaps=[], batches=[];
    function gap(a,b,open){
      const minutes=(b-a)*SLOT_MINUTES;
      if(minutes<=0)return null;
      const g={start:a,end:b,minutes,open,abnormal:minutes>=reference.gapMinutes};
      gaps.push(g);return g;
    }
    for(let i=0;i<=end;i++){
      const n=rows[i][0];if(!n)continue;
      const prior=lastArrival===null?null:gap(lastArrival+1,i,false);
      if(prior?.abnormal&&n>=reference.batchLimit){
        // A falling-volume annotation only uses completed follow-up windows.
        const checked=i+cfg.followSlots<=end;
        const follow=checked?rows.slice(i+1,i+cfg.followSlots+1).map(r=>r[0]).filter(Boolean):[];
        batches.push({t:i,n,gap:prior,checked,receded:checked&&follow.length>=cfg.minFollowBatches&&follow.every(v=>v<reference.batchLimit)});
      }
      lastArrival=i;
    }
    if(lastArrival!==null)gap(lastArrival+1,end+1,true);
    return {gaps,batches,lastArrival,currentMinutes:lastArrival===null?null:(end-lastArrival)*SLOT_MINUTES};
  }
  function bins(rows, start, end, stride) {
    const out = [];
    for (let t = Math.floor(start/stride)*stride; t <= end; t += stride) {
      const row = Array(12).fill(0);
      for (let j = Math.max(t,start); j <= Math.min(end,t+stride-1); j++) rows[j].forEach((v,k) => row[k] += v);
      out.push({t, row});
    }
    return out;
  }
  function summarize(row) {
    const n=row[0], hist=row.slice(1), valid=sum(hist);
    const quantile=target=>{let total=0;return hist.findIndex(v=>(total+=v)>target);};
    return {n,hist,valid,highCount:sum(hist.slice(priority.CONFIG.severeScore)),mean:valid?hist.reduce((a,b,i)=>a+b*i,0)/valid:null,
      median:valid?(quantile(Math.floor((valid-1)/2))+quantile(Math.floor(valid/2)))/2:null,
      high:valid?100*sum(hist.slice(priority.CONFIG.severeScore))/valid:null};
  }
  function score(row) { return summarize(row).mean; }
  function analyze(series, start, end, adjusted, overrides={}, decision={}) {
    const cfg={...RULES,...overrides}, hours=(end-start+1)/12;
    const references=series.map(rows=>profile(rows,end,cfg));
    const typicalRate=sum(references.map(r=>r.rate))/series.length;
    const stats = series.map((rows,k) => {
      const reference=references[k], {rate}=reference;
      const record=history(rows,end,reference,cfg);
      const runs=record.gaps.filter(g=>g.abnormal&&g.start<end+1&&g.end>start)
        .map(g=>[Math.max(start,g.start),Math.min(end+1,g.end)]);
      const lostMinutes=sum(runs.map(([a,b])=>(b-a)*SLOT_MINUTES)), lost=lostMinutes/60;
      const {row}=bins(rows,start,end,rows.length)[0];
      const {n,hist,valid,mean,median,high,highCount}=summarize(row);
      const flagged=record.batches.filter(b=>b.t>=start).map(b=>{
        const other=summarize(row.map((v,i)=>v-rows[b.t][i]));
        return {...b,share:100*b.n/n,without:other,delta:mean===null||other.mean===null?null:other.mean-mean};
      });
      const lo=sum(hist.slice(0,5)), hi=sum(hist.slice(6));
      const density=rate?n/hours/rate:null, effective=rate?n*typicalRate/rate:null;
      // Legacy benchmark only: fixed 45-minute threshold, clipped before deciding a run.
      const oldLost=sum(record.gaps.map(g=>Math.max(0,Math.min(end+1,g.end)-Math.max(start,g.start))).filter(v=>v>=9))/12;
      const parts=[1-Math.min(1,(Math.min(lo,hi)/(Math.max(lo,hi)||1))/.3),1-Math.min(1,oldLost/hours),Math.min(1,Math.log10(Math.max(1,(adjusted?effective:n)??0))/Math.log10(1500))];
      const conf=valid?parts[0]*.45+parts[1]*.35+parts[2]*.2:null;
      const verdict=n<400||!valid?'样本不足':conf>=.8?'可用':conf>=.6?'存疑':'低可信';
      const flow=bins(rows,start,end,3), marks=new Map();
      for(const b of flagged){const t=b.t-b.t%3;if(!marks.has(t))marks.set(t,[]);marks.get(t).push(b);}
      for(const cell of flow)cell.flags=marks.get(cell.t)??[];
      const s={id:k+1,name:NAMES[k],n,valid,mean,median,high,highCount,rate,density,lost,lostMinutes,runs,legacy:{parts,conf,verdict},flow,rank:null,reference,flagged,...record};
      s.r=priority.evaluate(s,rows,start,end,decision);
      s.conf=s.r.score;s.verdict=s.r.level;
      return s;
    });
    stats.filter(s=>s.mean!==null).sort((a,b)=>b.mean-a.mean||a.id-b.id).forEach((s,i)=>s.rank=i+1);
    priority.rank(stats);
    return stats;
  }
  function compareBins(rows,start,end,stride,flags=[]) {
    const bySlot=new Map();
    for(const flag of flags){
      if(flag.t<start||flag.t>end)continue;
      const slot=Math.floor(flag.t/stride)*stride;
      if(!bySlot.has(slot))bySlot.set(slot,[]);
      bySlot.get(slot).push(flag);
    }
    return bins(rows,start,end,stride).map(cell=>({...cell,flags:bySlot.get(cell.t)??[]}));
  }
  function compare(a,b, smooth=1, stride=3) {
    const right=new Map(b.map(cell=>[cell.t,cell])), trailing=[], shared=[];
    let previous=null;
    const cells=a.map(cell=>{
      const other=right.get(cell.t);
      const x=summarize(cell.row), y=other?summarize(other.row):null;
      const raw=x.high===null||y?.high==null?null:x.high-y.high;
      if(previous!==null&&cell.t!==previous+stride)trailing.length=0;
      previous=cell.t;
      if(raw===null)trailing.length=0;
      else {trailing.push(raw);if(trailing.length>smooth)trailing.shift();shared.push([x,y]);}
      return {t:cell.t,raw,value:raw===null?null:sum(trailing)/trailing.length,
        nA:x.valid,nB:y?.valid??0,highA:x.highCount,highB:y?.highCount??0,flagsA:cell.flags??[],flagsB:other?.flags??[]};
    });
    const count=shared.length,total=a.length;
    const sync=i=>Object.fromEntries(['mean','median','high','n','valid'].map(k=>[k,count?sum(shared.map(pair=>pair[i][k]))/count:null]));
    return {cells,count,total,coverage:total?100*count/total:0,a:sync(0),b:sync(1)};
  }
  function difference(a,b,smooth=1) { return compare(a,b,smooth).cells.map(cell=>cell.value); }
  function flowPeak(flow){
    return flow.reduce((peak,{row})=>{
      const v=row.slice(1).map(Math.log1p);
      return [Math.max(peak[0],sum(v.slice(5))),Math.max(peak[1],sum(v.slice(0,5)))];
    },[0,0]);
  }
  function reportSignals(flow,runs=[],cfg=RULES){
    const recent=[], cells=[];
    let previous=null;
    for(const cell of flow){
      const s=summarize(cell.row), gap=runs.some(([a,b])=>cell.t<b&&cell.t+3>a);
      if(previous!==null&&cell.t!==previous+3)recent.length=0;
      previous=cell.t;
      if(s.valid<cfg.improvementMinValid||gap||cell.flags?.length)recent.length=0;
      else {recent.push(s.high/100);if(recent.length>cfg.improvementCells)recent.shift();}
      const improving=recent.length===cfg.improvementCells&&recent[0]-recent.at(-1)>=cfg.improvementDrop-1e-9&&recent.slice(1).every((v,i)=>v<=recent[i]);
      cells.push({...cell,...s,improving});
    }
    return cells;
  }
  const api={DEFAULT,RULES,DECISION:priority.CONFIG,NAMES,summarize,reportSignals,stamp,parseStamp,bins,score,analyze,compareBins,compare,difference,flowPeak};
  if (typeof module !== 'undefined') module.exports=api;
  else root.MC1=api;
})(globalThis);
