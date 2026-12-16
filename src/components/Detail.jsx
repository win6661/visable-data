import { useMemo } from 'react';
import { streamLayout } from '../lib/chart.js';
import { stamp } from '../lib/constants.js';
import { fmtFixed, fmtInt } from '../lib/format.js';

const VB_W = 1000;
const VB_H = 212;
const X0 = 54;
const X1 = 992;
const Y0 = 8;
const Y1 = 172;

function tickIndices(n) {
  // 每 2 小时一个刻度；区间较长时自动加粗步长，避免标签互相覆盖。
  const step = Math.max(8, Math.ceil(n / 14 / 8) * 8);
  const out = [];
  for (let i = 0; i < n; i += step) out.push(i);
  return out;
}

export default function Detail({ stat, windowMinutes }) {
  const flow = stat.flow;
  const layout = useMemo(
    () => streamLayout(flow, { x0: X0, x1: X1, y0: Y0, y1: Y1, midRatio: 0.6, gap: 4 }),
    [flow],
  );
  const n = flow.length;
  const t0 = n ? flow[0].t : 0;
  const xAt = (slot) => {
    if (n <= 1) return (X0 + X1) / 2;
    const idx = (slot - t0) / 3;
    return Math.max(X0, Math.min(X1, X0 + (idx / (n - 1)) * (X1 - X0)));
  };
  const { mid } = layout;
  const halfUp = mid - Y0 - 4;
  const halfDown = Y1 - mid - 4;
  const ticks = tickIndices(n);
  const markerX = X0 + (X1 - X0) * 0.12;
  const hasData = stat.valid > 0;
  const firstNote =
    stat.id === 1
      ? '1 号上下各一股、形状互补：同一街区既报「全毁」又报「没事」—— 单人把量表用反（0=最坏）的指纹；5 分线压到 60% 是为了给上方的高分带留地方，倒序街区会从下方翻上来。'
      : '上下两股：轴下方 0–4 分（蓝）、上方 6–10 分（红）；5 分线压到 60% 是为了给高分带留更多空间。';
  const secondNote = `灰块＝连续 ≥45 分钟无报告（累计 ${fmtFixed(
    stat.silTotal / 60,
    1,
  )} 小时）；厚度按当前选区峰值等比缩放，边界用 Catmull-Rom 平滑 —— 这是流图，不是堆叠柱。`;

  return (
    <section className="panel detail-panel" aria-labelledby="detail-title">
      <div className="panel-head">
        <div className="panel-title">
          <h2 id="detail-title">
            ④ 选中街区：{stat.id} · {stat.name}
            {stat.id === 1 ? '（倒序上报示例）' : ''}
          </h2>
          <span className="panel-sub">
            当前区间＝① 选中区间（{fmtFixed(windowMinutes / 60, 1)} 小时）· 点地图或③换街区
          </span>
        </div>
      </div>

      <div className="kpis">
        <div className="kpi">
          <span>供电中位数</span>
          <div>
            <b>{fmtFixed(stat.median, 0)}</b>
            <small>0–10</small>
          </div>
        </div>
        <div className="kpi">
          <span>置信度</span>
          <div>
            <b>{fmtFixed(stat.conf, 2)}</b>
            <small>0–1</small>
          </div>
        </div>
        <div className="kpi">
          <span>累计不可信</span>
          <div>
            <b>{fmtFixed(stat.silTotal / 60, 1)}</b>
            <small>小时</small>
          </div>
        </div>
        <div className="kpi">
          <span>报告条数</span>
          <div>
            <b>{fmtInt(stat.n)}</b>
            <small>条</small>
          </div>
        </div>
      </div>

      <p className="chart-caption">
        严重程度：轴下方 0–4，上方 6–10；厚度＝log(1+条数)　上下共用同一比例尺
      </p>
      <svg
        className="detail-stream"
        viewBox={`0 0 ${VB_W} ${VB_H}`}
        role="img"
        aria-label={`${stat.name} 供电评分流图，灰色区间表示连续 45 分钟以上无报告`}
      >
        {stat.flowGaps.map((gap, i) => (
          <rect
            key={i}
            x={xAt(gap.start)}
            y={Y0}
            width={Math.max(1, xAt(gap.end) - xAt(gap.start))}
            height={Y1 - Y0}
            fill="#e9e8e3"
          />
        ))}
        {layout.bands.map((band) => (
          <path key={band.v} d={band.d} fill={band.fill} />
        ))}
        <path
          d={`M${X0} ${mid}H${X1}`}
          stroke="#3a3a3a"
          strokeWidth="1"
          vectorEffect="non-scaling-stroke"
        />
        <text x={X0 - 6} y={mid - 26} textAnchor="end" fontSize="9" fill="#b02a1b">
          6–10 分
        </text>
        <text x={X0 - 6} y={mid + 3} textAnchor="end" fontSize="10" fontWeight="700" fill="#2a2a2a">
          5 分
        </text>
        <text x={X0 - 6} y={mid + 16} textAnchor="end" fontSize="9" fill="#2f6cad">
          0–4 分
        </text>

        {stat.id === 1 ? (
          <g pointerEvents="none">
            <text
              x={markerX}
              y={mid - halfUp * 0.62}
              textAnchor="middle"
              fontSize="10"
              fontWeight="700"
              fill="#7a1a10"
              style={{ paintOrder: 'stroke', stroke: '#ffffff', strokeWidth: 4 }}
            >
              8–10 分：「全毁了」
            </text>
            <line
              x1={markerX}
              x2={markerX}
              y1={mid - halfUp * 0.62 + 8}
              y2={mid - halfUp * 0.3}
              stroke="#7a1a10"
            />
            <text
              x={markerX}
              y={mid + halfDown * 0.52}
              textAnchor="middle"
              fontSize="10"
              fontWeight="700"
              fill="#1f5fa8"
              style={{ paintOrder: 'stroke', stroke: '#ffffff', strokeWidth: 4 }}
            >
              1–2 分：「啥事没有」
            </text>
            <line
              x1={markerX}
              x2={markerX}
              y1={mid + halfDown * 0.52 - 8}
              y2={mid + halfDown * 0.34}
              stroke="#1f5fa8"
            />
          </g>
        ) : null}

        {ticks.map((idx) => (
          <g key={idx} pointerEvents="none">
            <line
              x1={X0 + (n <= 1 ? 0 : (idx / (n - 1)) * (X1 - X0))}
              x2={X0 + (n <= 1 ? 0 : (idx / (n - 1)) * (X1 - X0))}
              y1={Y1 + 1}
              y2={Y1 + 5}
              stroke="#d8d6d0"
            />
            <text
              x={X0 + (n <= 1 ? 0 : (idx / (n - 1)) * (X1 - X0))}
              y={Y1 + 20}
              textAnchor="middle"
              fontSize="8"
              fill="#6d6d6d"
            >
              {`${stamp(flow[idx].t).slice(8, 10)}日 ${stamp(flow[idx].t).slice(11, 16)}`}
            </text>
          </g>
        ))}
        <line x1={X0} x2={X1} y1={Y1 + 1} y2={Y1 + 1} stroke="#d8d6d0" />
        {!hasData ? (
          <text x={(X0 + X1) / 2} y={mid - 9} textAnchor="middle" fontSize="11" fill="#6d6d6d">
            无有效供电评分
          </text>
        ) : null}
      </svg>

      <div className="note-strip detail-notes">
        <span>{firstNote}</span>
        <span>{secondNote}</span>
      </div>
    </section>
  );
}
