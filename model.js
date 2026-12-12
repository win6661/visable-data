/* Analysis model. Indices are dataset-local 5-minute slots, independent of browser timezone. */
(function (root) {
  const START = Date.UTC(2020, 3, 6), BASE = 56 * 12;
  const DEFAULT = [679, 1008]; // Apr 08 08:35 to Apr 09 12:00 (inclusive batches)
  const NAMES = ['Palace Hills','Northwest','Old Town','Safe Town','Southwest','Downtown','Wilson Forest','Scenic Vista','Broadview','Chapparal','Terrapin Springs','Pepper Mill','Cheddarford','Easton','Weston','Southton','Oak Willow','East Parton','West Parton'];
  function stamp(i) { return new Date(START + i * 300000).toISOString().slice(0, 16).replace('T', ' '); }
  function silent(rows, start = 0, end = rows.length - 1) {
    const runs = [];
    for (let i = start; i <= end;) {
      if (rows[i][0]) { i++; continue; }
      let j = i + 1;
      while (j <= end && !rows[j][0]) j++;
      if (j-i >= 9) runs.push([i,j]);
      i = j;
    }
    return runs;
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
  function score(row) {
    const count = row.slice(1).reduce((a,b)=>a+b,0);
    return count ? row.slice(1).reduce((a,b,i)=>a+b*i,0)/count : null;
  }
  function analyze(series, start, end, adjusted) {
    const hours = (end-start+1)/12;
    const baseline = series.map(rows => rows.slice(0,BASE).reduce((a,r)=>a+r[0],0)/56);
    const typicalRate = baseline.reduce((a,b)=>a+b,0)/series.length;
    const stats = series.map((rows,k) => {
      const {row} = bins(rows,start,end,rows.length)[0];
      const n = row[0], hist = row.slice(1), valid = hist.reduce((a,b)=>a+b,0), mean = score(row);
      const quantile = target => { let total = 0; return hist.findIndex(v => (total+=v)>target); };
      const median = valid ? (quantile(Math.floor((valid-1)/2))+quantile(Math.floor(valid/2)))/2 : null;
      const lo = hist.slice(0,5).reduce((a,b)=>a+b,0), hi = hist.slice(6).reduce((a,b)=>a+b,0);
      const rate = baseline[k], density = rate ? n/hours/rate : null;
      const effective = rate ? n*typicalRate/rate : null;
      const runs = silent(rows,start,end), lost = runs.reduce((a,[a0,b0])=>a+b0-a0,0)/12;
      const parts = [1-Math.min(1, (Math.min(lo,hi)/(Math.max(lo,hi)||1))/0.3), 1-Math.min(1,lost/hours), Math.min(1,Math.log10(Math.max(1,(adjusted ? effective : n) ?? 0))/Math.log10(1500))];
      const conf = valid ? parts[0]*.45+parts[1]*.35+parts[2]*.2 : null;
      const verdict = n<400 || !valid ? '样本不足' : conf>=.8 ? '可用' : conf>=.6 ? '存疑' : '低可信';
      return {id:k+1,name:NAMES[k],n,valid,mean,median,rate,density,lost,runs,parts,conf,verdict,flow:bins(rows,start,end,3),rank:null};
    });
    stats.filter(s=>s.mean!==null).sort((a,b)=>b.mean-a.mean||a.id-b.id).forEach((s,i)=>s.rank=i+1);
    return stats;
  }
  function difference(a,b) {
    const share = ({row}) => {
      const valid=row.slice(1).reduce((x,y)=>x+y,0);
      return valid ? 100*row.slice(9).reduce((x,y)=>x+y,0)/valid : null;
    };
    const raw=a.map((p,i)=>{const x=share(p),y=share(b[i]);return x===null||y===null ? null : x-y;});
    return raw.map((v,i)=>{
      if(v===null)return null;
      const near=raw.slice(Math.max(0,i-2),i+3).filter(x=>x!==null);
      return near.reduce((x,y)=>x+y,0)/near.length;
    });
  }
  const api={DEFAULT,NAMES,stamp,silent,bins,score,analyze,difference};
  if (typeof module !== 'undefined') module.exports=api;
  else root.MC1=api;
})(globalThis);
