/* Experimental decision support; no report is a verified power outage. */
(function(root){
'use strict';
const HOSPITALS=Object.freeze({3:['Old Town Hospital'],6:['Trauma Hospital','Children Hospital'],9:['Community Hospital'],11:['Goldcare Hospital'],16:['Eaglepeak Hospital']});
const CONFIG=Object.freeze({severeScore:8,lowScore:3,persistentShare:.5,damageHigh:.7,damageMedium:.4,confidenceZ:1.95996398454,reliableHigh:.8,reliableMedium:.6,trendDelta:.1,minBaselineScores:20,baselinePostSlot:679,
  highCluster:.7,lowCluster:.7,bimodalTail:.25,bimodalMiddle:.3,entropyDiffuse:.7,disagreementShare:.25,minHistogramScores:4,
  verificationLargeGap:2,backlogImpact:.15,preGapSlots:12,restoreHigh:.65,restoreMedium:.35,
  weights:Object.freeze({sample:.3,time:.25,fresh:.25,backlog:.2}),restore:Object.freeze({persistence:.12,trend:.08,facility:.05,fresh:.05,reliability:.05})});
const sum=a=>a.reduce((x,y)=>x+y,0), avg=a=>a.length?sum(a)/a.length:null;
const valid=row=>sum(row.slice(1));
const severe=(row,c)=>sum(row.slice(c.severeScore+1));
const share=(rows,c)=>{const n=sum(rows.map(valid));return n?sum(rows.map(r=>severe(r,c)))/n:null;};
const wilson=(k,n,z=CONFIG.confidenceZ)=>{
  if(!n)return null;
  const p=k/n, a=z*z/n, center=(p+a/2)/(1+a), half=z*Math.sqrt((p*(1-p)+a/4)/n)/(1+a);
  return {lower:Math.max(0,center-half),upper:Math.min(1,center+half)};
};
function pattern(row,c){
  const n=valid(row);if(!n)return null;
  const ps=row.slice(1).map(x=>x/n), high=sum(ps.slice(c.severeScore)), low=sum(ps.slice(0,c.lowScore+1));
  const entropy=-sum(ps.filter(x=>x>0).map(x=>x*Math.log(x)))/Math.log(ps.length);
  const label=n>=c.minHistogramScores&&high>=c.bimodalTail&&low>=c.bimodalTail&&1-high-low<=c.bimodalMiddle?'高低分双峰':high>=c.highCluster?'集中高分':low>=c.lowCluster?'集中低分':'广泛分散';
  return {entropy,label,severeDisagreement:n>=c.minHistogramScores&&(label==='高低分双峰'||entropy>=c.entropyDiffuse)};
}
function evaluate(s,rows,start,end,overrides={}){
  const c={...CONFIG,...overrides,weights:{...CONFIG.weights,...overrides.weights},restore:{...CONFIG.restore,...overrides.restore}};
  const win=rows.slice(start,end+1), fifteen=s.flow.map(cell=>cell.row), seen=fifteen.filter(r=>valid(r)>0);
  const coverage=seen.length/fifteen.length, p=share(win,c), persistence=seen.length?seen.filter(r=>share([r],c)>=c.persistentShare).length/seen.length:null;
  const cut=Math.floor(fifteen.length/2), early=share(fifteen.slice(0,cut),c), recent=share(fifteen.slice(cut),c);
  const trend=early===null||recent===null?null:recent-early;
  const trendLabel=trend===null?'证据不足':trend>=c.trendDelta?'恶化':trend<=-c.trendDelta?'缓和':'平稳';
  const base=rows.slice(s.reference.baselineStart,Math.min(start,s.reference.baselineEnd)), baseN=sum(base.map(valid)), baseP=baseN>=c.minBaselineScores?share(base,c):null;
  const newly=start<c.baselinePostSlot||p===null||baseP===null?null:p-baseP;
  const interval=wilson(sum(win.map(r=>severe(r,c))),s.valid,c.confidenceZ);
  const batches=win.filter(r=>r[0]>0).length, validBatches=win.filter(r=>valid(r)>0).length;
  const filter=new Set(s.flagged.map(x=>x.t));
  const filtered=share(win.filter((_,i)=>!filter.has(start+i)),c);
  const noIndependent=filter.size>0&&filtered===null;
  const impact=p===null||filtered===null?null:Math.abs(p-filtered);
  const parts={sample:interval?1-(interval.upper-interval.lower):null,time:validBatches/win.length,
    fresh:s.currentMinutes===null?null:Math.exp(-s.currentMinutes/s.reference.gapMinutes),backlog:filter.size===0?1:impact===null?null:1-impact};
  const caps=[];
  if(batches===1||validBatches===1)caps.push('仅单一批次提供报告或有效评分');
  if(noIndependent)caps.push('排除疑似补报后缺少独立批次佐证');
  // Missing stability cannot support the composite. Use its conservative lower bound only when other evidence exists.
  const score=p===null?null:Object.entries(c.weights).reduce((v,[k,w])=>v+(parts[k]??0)*w,0);
  const level=score===null?'状态未知':caps.length?'低可靠':score>=c.reliableHigh?'高可靠':score>=c.reliableMedium?'中等可靠':'低可靠';
  const patterns=fifteen.map(r=>pattern(r,c)), observed=patterns.filter(Boolean), histogram=Object.fromEntries(['集中高分','集中低分','高低分双峰','广泛分散'].map(label=>[label,observed.filter(x=>x.label===label).length]));
  const entropy=avg(observed.map(x=>x.entropy));
  const disagree=observed.length?observed.filter(x=>x.severeDisagreement).length/observed.length:null;
  const facilities=HOSPITALS[s.id]??[];
  const gapRatio=s.currentMinutes===null?null:s.currentMinutes/s.reference.gapMinutes, abnormal=gapRatio!==null&&gapRatio>=1;
  const preGap=s.lastArrival===null?null:share(rows.slice(Math.max(0,s.lastArrival-c.preGapSlots+1),s.lastArrival+1),c);
  const highBefore=abnormal&&preGap!==null&&preGap>=c.damageHigh;
  const high=p!==null&&p>=c.damageHigh, medium=p!==null&&p>=c.damageMedium;
  const reasons=[];
  const mark=(when,label,tier)=>{if(when)reasons.push({label,tier});};
  mark(highBefore,'异常断报前有严重受损信号',3);
  mark(gapRatio!==null&&gapRatio>=c.verificationLargeGap,'当前断报达到基线阈值的 '+c.verificationLargeGap+' 倍',2);
  mark(abnormal&&gapRatio<c.verificationLargeGap,'当前已达到异常断报阈值',1);
  mark(impact!==null&&impact>=c.backlogImpact,'排除疑似补报后严重比例变化较大',2);
  mark(noIndependent,'排除疑似补报后无独立佐证',3);
  mark(facilities.length&&(high||abnormal||p===null),'医院所在街区有高受损、异常断报或无有效评分；医院实际供电待确认',high&&abnormal?3:2);
  mark(histogram['高低分双峰']>0||(disagree!==null&&disagree>=c.disagreementShare),'部分时段存在双峰或较强分歧',1);
  mark(high&&level==='低可靠','高受损但可靠性较低',2);
  mark(caps.length&&validBatches===1,'仅一批有效报告，需要交叉核查',high?2:1);
  mark(p!==null&&!medium&&level==='低可靠','低受损信号且可靠性偏低，排查漏报',1);
  const checkTier=Math.max(0,...reasons.map(r=>r.tier));
  const restoreScore=interval===null?null:interval.lower+c.restore.persistence*(persistence??0)+c.restore.trend*Math.max(0,trend??0)+c.restore.facility*Number(facilities.length>0)+c.restore.fresh*(parts.fresh??0)+c.restore.reliability*(score??0);
  const pending=abnormal||caps.length>0;
  const restoreTier=restoreScore===null?0:restoreScore>=c.restoreHigh&&!pending&&level!=='低可靠'?3:restoreScore>=c.restoreMedium&&!pending?2:1;
  const action=p===null?(checkTier?'根据断报前或设施线索核查':'状态未知，等待有效上报'):
    high?(level==='高可靠'&&!pending?'优先恢复评估':level==='低可靠'||pending?'优先核查，准备恢复资源':restoreTier===3?'恢复评估，并核查证据':'持续评估，必要时核查'):
    medium?(level!=='低可靠'?'持续评估':'优先核查'):
    level==='高可靠'?'常规监测':level==='低可靠'?'排查潜在漏报':'持续评估';
  return {p,persistence,coverage,cells:seen.length,totalCells:fifteen.length,trend,trendLabel,early,recent,newly,baseP,baseN,
    interval,parts,score,level,caps,filtered,impact,validBatches,batches,noIndependent,entropy,histogram,disagree,patterns,facilities,preGap,abnormal,gapRatio,
    restoreScore,restoreTier,pending,checkTier,reasons,action,restoreRank:null,checkRank:null};
}
function rank(stats){
  stats.filter(s=>s.r.restoreTier).sort((a,b)=>b.r.restoreTier-a.r.restoreTier||b.r.restoreScore-a.r.restoreScore||b.r.interval.lower-a.r.interval.lower||a.id-b.id).forEach((s,i)=>s.r.restoreRank=i+1);
  stats.filter(s=>s.r.checkTier).sort((a,b)=>b.r.checkTier-a.r.checkTier||b.r.reasons.length-a.r.reasons.length||(b.r.gapRatio??0)-(a.r.gapRatio??0)||a.id-b.id).forEach((s,i)=>s.r.checkRank=i+1);
}
const api={CONFIG,HOSPITALS,evaluate,rank,wilson};
if(typeof module!=='undefined')module.exports=api;else root.MC1Priority=api;
})(globalThis);
