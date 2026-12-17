import { DIV } from './constants.js';

/** Catmull-Rom 样条转三次贝塞尔。 */
export function smoothPath(points) {
  if (!points.length) return '';
  if (points.length === 1) return `M${points[0][0].toFixed(2)},${points[0][1].toFixed(2)}`;
  const out = [`M${points[0][0].toFixed(2)},${points[0][1].toFixed(2)}`];
  for (let i = 0; i < points.length - 1; i += 1) {
    const p0 = points[Math.max(i - 1, 0)];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[Math.min(i + 2, points.length - 1)];
    const c1x = p1[0] + (p2[0] - p0[0]) / 6;
    const c1y = p1[1] + (p2[1] - p0[1]) / 6;
    const c2x = p2[0] - (p3[0] - p1[0]) / 6;
    const c2y = p2[1] - (p3[1] - p1[1]) / 6;
    out.push(
      `C${c1x.toFixed(2)},${c1y.toFixed(2)} ${c2x.toFixed(2)},${c2y.toFixed(2)} ${p2[0].toFixed(2)},${p2[1].toFixed(2)}`,
    );
  }
  return out.join('');
}

function bandPath(top, bottom) {
  const upper = smoothPath(top);
  const lower = smoothPath([...bottom].reverse()).replace(/^M/, 'L');
  return `${upper}${lower}Z`;
}

/**
 * 生成流图各评分带的 SVG 路径。
 * flow: [{ t, row }]，row[0] 为总报告数，row[1..11] 为 0..10 分计数。
 * symmetric=true 用于对比清单：中线居中、两侧共用同一半高；
 * 否则中线压在 60% 高度（详情流图）。
 */
export function streamLayout(flow, { x0, x1, y0, y1, midRatio = 0.6, symmetric = false, gap = 4 }) {
  if (!flow.length) {
    return { bands: [], mid: y0, scale: 0, xs: [], gapBands: [] };
  }
  const source = flow.length === 1 ? [flow[0], flow[0]] : flow;
  const n = source.length;
  const xs = source.map((_, i) => x0 + (i / (n - 1)) * (x1 - x0));
  const logs = source.map(({ row }) => row.slice(1).map(Math.log1p));
  const up = logs.map((v) => {
    let total = 0;
    return [5, 6, 7, 8, 9, 10].map((k) => {
      total += v[k];
      return total;
    });
  });
  const down = logs.map((v) => {
    let total = 0;
    return [4, 3, 2, 1, 0].map((k) => {
      total += v[k];
      return total;
    });
  });
  const maxUp = Math.max(1e-6, ...up.map((v) => v[5]));
  const maxDown = Math.max(1e-6, ...down.map((v) => v[4]));
  const mid = symmetric ? (y0 + y1) / 2 : y0 + midRatio * (y1 - y0);
  const halfUp = symmetric ? (y1 - y0) / 2 - 5 : mid - y0 - gap;
  const halfDown = symmetric ? (y1 - y0) / 2 - 5 : y1 - mid - gap;
  const scale = Math.min(halfUp / maxUp, halfDown / maxDown);

  const bands = [];
  for (let v = 10; v >= 5; v -= 1) {
    const k = v - 4; // 1..6
    const top = up.map((u, i) => [xs[i], mid - u[k - 1] * scale]);
    const bottom = up.map((u, i) => [xs[i], mid - (k === 1 ? 0 : u[k - 2]) * scale]);
    bands.push({ v, d: bandPath(top, bottom), fill: DIV[v] });
  }
  for (let v = 4; v >= 0; v -= 1) {
    const k = 5 - v; // 1..5
    const top = down.map((d, i) => [xs[i], mid + (k === 1 ? 0 : d[k - 2]) * scale]);
    const bottom = down.map((d, i) => [xs[i], mid + d[k - 1] * scale]);
    bands.push({ v, d: bandPath(top, bottom), fill: DIV[v] });
  }
  return { bands, mid, scale, xs };
}
