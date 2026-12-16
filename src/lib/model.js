import {
  BASELINE_END,
  BASELINE_HOURS,
  LAST_SLOT,
  NAMES,
  quantile,
  sum,
} from './constants.js';

const LOG1500 = Math.log10(1500);

function medianFromHist(hist, valid) {
  if (!valid) return null;
  const nth = (target) => {
    let total = 0;
    for (let k = 0; k < hist.length; k += 1) {
      total += hist[k];
      if (total > target) return k;
    }
    return hist.length - 1;
  };
  return (nth(Math.floor((valid - 1) / 2)) + nth(Math.floor(valid / 2))) / 2;
}

function meanFromHist(hist, valid) {
  if (!valid) return null;
  let total = 0;
  for (let k = 0; k < hist.length; k += 1) total += k * hist[k];
  return total / valid;
}

export function summarize(row) {
  const hist = row.slice(1);
  const valid = sum(hist);
  return {
    n: row[0],
    hist,
    valid,
    mean: meanFromHist(hist, valid),
    median: medianFromHist(hist, valid),
    highCount: sum(hist.slice(8)),
    highShare: valid ? (100 * sum(hist.slice(8))) / valid : null,
  };
}

/** 预震期（04/06 00:00–04/08 08:00）平均每小时上报条数，用作人口代理。 */
export function baselineRates(series) {
  const rates = series.map((rows) => {
    let total = 0;
    for (let i = 0; i < BASELINE_END; i += 1) total += rows[i][0];
    return total / BASELINE_HOURS;
  });
  const typicalRate = sum(rates) / rates.length;
  return { rates, typicalRate };
}

function zeroRuns(rows, start, end) {
  const runs = [];
  let i = start;
  while (i <= end) {
    if (rows[i][0] !== 0) {
      i += 1;
      continue;
    }
    let j = i;
    while (j + 1 <= end && rows[j + 1][0] === 0) j += 1;
    runs.push([i, j]);
    i = j + 1;
  }
  return runs;
}

function buildFlow(rows, start, end, stride = 3) {
  const cells = [];
  const t0 = Math.floor(start / stride) * stride;
  for (let t = t0; t <= end; t += stride) {
    const row = Array(12).fill(0);
    const a = Math.max(t, start);
    const b = Math.min(end, t + stride - 1);
    for (let j = a; j <= b; j += 1) {
      const r = rows[j];
      for (let k = 0; k < 12; k += 1) row[k] += r[k];
    }
    cells.push({ t, row });
  }
  const gaps = [];
  let i = 0;
  while (i < cells.length) {
    if (cells[i].row[0] !== 0) {
      i += 1;
      continue;
    }
    let j = i;
    while (j + 1 < cells.length && cells[j + 1].row[0] === 0) j += 1;
    if (j - i + 1 >= 3) {
      gaps.push({
        start: Math.max(start, cells[i].t),
        end: Math.min(end + 1, cells[j].t + stride),
      });
    }
    i = j + 1;
  }
  return { cells, gaps };
}

/**
 * 对齐原型 overview.py/compare.py 的统计口径。
 * range 为含首含尾的 5 分钟批次区间；返回 19 个街区的统计数据。
 */
export function analyze(series, start, end, adjusted, rates, typicalRate) {
  const windowMinutes = (end - start + 1) * 5;
  const hours = windowMinutes / 60;
  const stats = series.map((rows, index) => {
    const id = index + 1;
    const hist = Array(11).fill(0);
    let n = 0;
    for (let i = start; i <= end; i += 1) {
      const r = rows[i];
      n += r[0];
      for (let k = 0; k < 11; k += 1) hist[k] += r[1 + k];
    }
    const valid = sum(hist);
    const mean = meanFromHist(hist, valid);
    const median = medianFromHist(hist, valid);
    const highCount = sum(hist.slice(8));
    const highShare = valid ? (100 * highCount) / valid : null;

    const runs = zeroRuns(rows, start, end);
    let sil = 0;
    let s0 = null;
    let s1 = null;
    let silTotal = 0;
    for (const [a, b] of runs) {
      const minutes = (b - a + 1) * 5;
      if (b - a + 1 >= 3 && minutes > sil) {
        sil = minutes;
        s0 = a;
        s1 = b;
      }
      if (b - a + 1 >= 9) silTotal += minutes;
    }
    let burst = 0;
    if (s1 !== null) {
      for (let t = s1 + 1; t <= Math.min(LAST_SLOT, s1 + 3); t += 1) burst += rows[t][0];
    }
    const lo = sum(hist.slice(0, 5));
    const hi = sum(hist.slice(6));
    const bim = Math.max(lo, hi) ? Math.min(lo, hi) / Math.max(lo, hi) : 0;
    const c1 = 1 - Math.min(1, bim / 0.3);
    const c2 = 1 - Math.min(1, silTotal / windowMinutes);
    const rate = rates[index] ?? 0;
    const density = rate > 0 ? n / hours / rate : null;
    const effective = adjusted ? (rate > 0 ? (n * typicalRate) / rate : 0) : n;
    const c3 = Math.min(1, Math.log10(Math.max(1, effective)) / LOG1500);
    const conf = 0.45 * c1 + 0.35 * c2 + 0.2 * c3;
    const verdict = n < 400 ? '样本不足' : conf >= 0.8 ? '可用' : conf >= 0.6 ? '存疑' : '低可信';

    const flow = buildFlow(rows, start, end, 3);
    return {
      id,
      name: NAMES[index],
      n,
      valid,
      hist,
      mean,
      median,
      highCount,
      highShare,
      sil,
      s0,
      s1,
      burst,
      silTotal,
      rate,
      density,
      c1,
      c2,
      c3,
      conf,
      verdict,
      flow: flow.cells,
      flowGaps: flow.gaps,
      rank: null,
    };
  });
  stats
    .filter((s) => s.mean !== null)
    .sort((a, b) => b.mean - a.mean || a.id - b.id)
    .forEach((s, i) => {
      s.rank = i + 1;
    });
  return stats;
}

/** 30 分钟时间轴的热力格、以及排行行尾的 5 天报告量迷你流图。 */
export function buildTimeline(series) {
  const cells = series.map((rows) => {
    const counts = [];
    for (let j = 0; j < 240; j += 1) {
      let c = 0;
      for (let k = 0; k < 6; k += 1) c += rows[j * 6 + k][0];
      counts.push(c);
    }
    return counts;
  });
  const vmax = quantile(cells.flat(), 0.995);

  const volumes = series.map((rows) => {
    const counts = [];
    const means = [];
    for (let j = 0; j < 240; j += 1) {
      let c = 0;
      let weighted = 0;
      let valid = 0;
      for (let k = 0; k < 6; k += 1) {
        const r = rows[j * 6 + k];
        c += r[0];
        for (let score = 0; score <= 10; score += 1) {
          const v = r[1 + score];
          valid += v;
          weighted += score * v;
        }
      }
      counts.push(c);
      means.push(valid ? weighted / valid : 5);
    }
    return { counts, means, vmax: Math.max(1, quantile(counts, 0.98)) };
  });
  return { cells, vmax, volumes };
}

/** 流图每格高分（≥8）占比；用于 B 面板。 */
export function highShares(flow) {
  return flow.map(({ t, row }) => {
    const valid = sum(row.slice(1));
    const high = sum(row.slice(9));
    return {
      t,
      valid,
      share: valid ? (100 * high) / valid : null,
    };
  });
}

/**
 * B 面板：高分级占比之差（百分点），居中 5 格滑动平均，再前向/后向填补。
 */
export function buildDifference(flowA, flowB) {
  const shareA = highShares(flowA);
  const shareB = highShares(flowB);
  const length = Math.min(shareA.length, shareB.length);
  const raw = [];
  for (let i = 0; i < length; i += 1) {
    const a = shareA[i];
    const b = shareB[i];
    raw.push({
      t: a.t,
      validA: a.valid,
      validB: b.valid,
      shareA: a.share,
      shareB: b.share,
      diff: a.share === null || b.share === null ? null : a.share - b.share,
    });
  }
  const smooth = raw.map((_, i) => {
    let total = 0;
    let count = 0;
    for (let j = Math.max(0, i - 2); j <= Math.min(raw.length - 1, i + 2); j += 1) {
      if (raw[j].diff !== null) {
        total += raw[j].diff;
        count += 1;
      }
    }
    return count ? total / count : null;
  });
  // ffill 然后 bfill
  const filled = [...smooth];
  let last = null;
  for (let i = 0; i < filled.length; i += 1) {
    if (filled[i] === null) filled[i] = last;
    else last = filled[i];
  }
  let next = null;
  for (let i = filled.length - 1; i >= 0; i -= 1) {
    if (filled[i] === null) filled[i] = next;
    else next = filled[i];
  }
  const cells = raw.map((cell, i) => ({ ...cell, value: filled[i] }));
  return {
    cells,
    values: filled,
    validCount: raw.filter((c) => c.diff !== null).length,
  };
}
