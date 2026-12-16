import {
  GRAY_NA,
  RED,
  clamp,
  darken,
} from '../lib/constants.js';
import { fmtFixed, fmtInt } from '../lib/format.js';
import { useTooltip } from '../lib/useTooltip.js';
import Tooltip from './Tooltip.jsx';

const MAP_W = 688;
const MAP_H = 464;
// 环带面积 ∝ 累计失联；22 小时对应外半径 26px，内半径固定 9px。
const RING_K = (26 * 26 - 9 * 9) / 22;

function ringRadius(k, hours) {
  return Math.sqrt(9 * 9 + k * hours);
}

function districtNote(s) {
  if (s.n < 400) return '样本少';
  if (s.id === 13 || s.id === 16) return '抬高';
  if (s.id === 1) return '倒序';
  return null;
}

export default function MapChart({
  stats,
  features,
  selectedId,
  onSelect,
  mode,
  pair,
  onTogglePair,
  baseRate7,
}) {
  const { tip, show, hide } = useTooltip();
  const compare = mode === 'compare';
  const pressedSet = new Set(compare ? pair : [selectedId]);
  const K = RING_K;
  const ordered = [
    ...features.filter((f) => !pressedSet.has(f.id)),
    ...features.filter((f) => pressedSet.has(f.id)),
  ];

  const activate = (id) => {
    if (compare) onTogglePair(id);
    else onSelect(id);
  };

  return (
    <section className="panel map-panel" aria-labelledby="map-title">
      <div className="panel-head">
        <div className="panel-title">
          <h2 id="map-title">② 街区地图</h2>
          <span className="panel-sub">
            颜色＝供电均值 · 环面积＝累计失联 · 按下＝{compare ? '已加入对比' : '当前选中'}
          </span>
        </div>
      </div>

      <div className="map-chart">
        <svg
          className="map-svg"
          viewBox={`0 0 ${MAP_W} ${MAP_H}`}
          role="img"
          aria-label="St. Himark 街区地图，颜色表示供电评分均值、环面积表示累计失联时长"
        >
          {ordered.map(({ id, c, d, rmax }) => {
            const s = stats[id - 1];
            const pressed = pressedSet.has(id);
            const raw = s.mean === null ? GRAY_NA : RED[clamp(Math.round(s.mean), 0, 10)];
            const fill = s.mean === null ? GRAY_NA : pressed ? darken(raw, 0.78) : raw;
            const stroke = pressed && s.mean !== null ? darken(raw, 0.52) : '#ffffff';
            const hours = s.silTotal / 60;
            const hasRing = hours >= 0.3;
            const r = hasRing ? Math.min(ringRadius(K, hours) * (pressed ? 0.86 : 1), rmax) : 0;
            const note = districtNote(s);
            return (
              <g
                key={id}
                className="district"
                role="button"
                tabIndex={0}
                aria-label={`${id} ${s.name}，供电均值 ${fmtFixed(s.mean, 2)}，累计失联 ${fmtFixed(
                  hours,
                  1,
                )} 小时`}
                aria-pressed={pressed}
                onPointerMove={(event) => {
                  show(event, [
                    `${id} · ${s.name}`,
                    `供电均值 ${fmtFixed(s.mean, 2)} · 报告 ${fmtInt(s.n)} 条`,
                    `累计失联 ${fmtFixed(hours, 1)}h · 置信度 ${fmtFixed(s.conf, 2)} · ${s.verdict}`,
                    compare ? '点击加入 / 移出对比清单' : '点击选中该街区',
                  ]);
                }}
                onPointerLeave={hide}
                onClick={() => activate(id)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault();
                    activate(id);
                  }
                }}
              >
                <path
                  d={d}
                  fill={fill}
                  fillRule="evenodd"
                  stroke={stroke}
                  strokeWidth={pressed ? 2 : 2}
                  strokeLinejoin="round"
                  transform={
                    pressed ? `translate(${c[0]} ${c[1]}) scale(0.86) translate(${-c[0]} ${-c[1]})` : undefined
                  }
                />
                {hasRing ? (
                  <>
                    <circle
                      cx={c[0]}
                      cy={c[1]}
                      r={r}
                      fill="none"
                      stroke="#ffffff"
                      strokeWidth="4"
                      pointerEvents="none"
                    />
                    <circle
                      cx={c[0]}
                      cy={c[1]}
                      r={r}
                      fill="none"
                      stroke="#1d1d1d"
                      strokeWidth="1.6"
                      pointerEvents="none"
                    />
                  </>
                ) : null}
                <text
                  x={c[0]}
                  y={c[1] + 4}
                  textAnchor="middle"
                  fontSize="11"
                  fontWeight="700"
                  fill="#1d1d1d"
                  pointerEvents="none"
                  style={{ paintOrder: 'stroke', stroke: '#ffffff', strokeWidth: 3 }}
                >
                  {id}
                </text>
                {hasRing ? (
                  <text
                    x={c[0]}
                    y={c[1] + r + 11}
                    textAnchor="middle"
                    fontSize="10"
                    fontWeight="700"
                    fill="#1d1d1d"
                    pointerEvents="none"
                    style={{ paintOrder: 'stroke', stroke: '#ffffff', strokeWidth: 3 }}
                  >
                    {fmtFixed(hours, 1)}h
                  </text>
                ) : null}
                {note ? (
                  <text
                    x={c[0]}
                    y={hasRing ? c[1] - r - 6 : c[1] + 12}
                    textAnchor="middle"
                    fontSize="9"
                    fontWeight="700"
                    fill="#7a2f22"
                    pointerEvents="none"
                    style={{ paintOrder: 'stroke', stroke: '#ffffff', strokeWidth: 3 }}
                  >
                    {note}
                  </text>
                ) : null}
              </g>
            );
          })}
        </svg>
      </div>

      <div className="map-legend">
        <div className="legend-block">
          <span className="legend-title">供电均值</span>
          <div className="redscale" aria-hidden="true">
            {RED.map((c) => (
              <i key={c} style={{ background: c }} />
            ))}
          </div>
          <div className="ends">
            <span>0</span>
            <span>10</span>
          </div>
        </div>
        <div className="legend-block ring-legend">
          <span className="legend-title">环面积＝累计失联</span>
          <svg viewBox="0 0 248 58" role="img" aria-label="失联环图例：6、14、22 小时">
            {[6, 14, 22].map((h, i) => {
              const r = ringRadius(K, h) * 0.62;
              const cx = 34 + i * 78;
              const cy = 22;
              return (
                <g key={h}>
                  <circle cx={cx} cy={cy} r={r} fill="none" stroke="#ffffff" strokeWidth="3" />
                  <circle cx={cx} cy={cy} r={r} fill="none" stroke="#1d1d1d" strokeWidth="1.5" />
                  <text x={cx} y={cy + r + 10} textAnchor="middle" fontSize="9" fill="#6d6d6d">
                    {h}h
                  </text>
                </g>
              );
            })}
          </svg>
        </div>
      </div>

      <div className="map-notes">
        <p>
          环越大＝累计无报告越久；按下的街区向外缩一圈留白、颜色压暗＝
          {compare ? '已加入对比（点击地图可加入 / 移出）' : '当前选中（只能在②里点）'}
        </p>
        <p className="warning">
          ⚠ 报告数受人口影响：7 号 Wilson Forest 预震期仅 {fmtFixed(baseRate7, 1)} 条/时，
          样本少不等于没坏；③ 里可切换「按人口折算」口径。
        </p>
      </div>
      <Tooltip tip={tip} />
    </section>
  );
}
