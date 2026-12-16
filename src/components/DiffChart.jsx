import { useMemo } from 'react';
import { buildDifference } from '../lib/model.js';
import { clamp, stamp } from '../lib/constants.js';
import { fmtFixed, fmtSigned } from '../lib/format.js';
import { useTooltip } from '../lib/useTooltip.js';
import Tooltip from './Tooltip.jsx';

const VB_W = 520;
const VB_H = 236;
const X0 = 16;
const X1 = 504;
const Y_TOP = 34;
const Y_BOTTOM = 186;
const MID = (Y_TOP + Y_BOTTOM) / 2;

export default function DiffChart({ a, b }) {
  const { tip, show, hide } = useTooltip();
  const result = useMemo(() => buildDifference(a.flow, b.flow), [a.flow, b.flow]);
  const cells = result.cells;
  const n = cells.length;
  const hasValue = result.values.some((v) => v !== null);
  const xAt = (i) => (n <= 1 ? X0 : X0 + (i / (n - 1)) * (X1 - X0));
  const yAt = (v) => MID - (clamp(v, -100, 100) / 100) * ((Y_BOTTOM - Y_TOP) / 2);
  const tickStep = Math.max(8, Math.ceil(n / 8 / 8) * 8);
  const ticks = [];
  for (let i = 0; i < n; i += tickStep) ticks.push(i);
  const peak = hasValue ? Math.max(...result.values.filter((v) => v !== null)) : null;

  const onMove = (event) => {
    if (!n) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const viewX = ((event.clientX - rect.left) / rect.width) * VB_W;
    const index = clamp(Math.round(((viewX - X0) / (X1 - X0)) * (n - 1)), 0, n - 1);
    const cell = cells[index];
    show(event, [
      `${stamp(cell.t)} 前后的 15 分钟格`,
      `${a.id} 号 ≥8 分占比 ${cell.shareA === null ? '—' : `${fmtFixed(cell.shareA, 1)}%`}（${cell.validA} 条有效评分）`,
      `${b.id} 号 ≥8 分占比 ${cell.shareB === null ? '—' : `${fmtFixed(cell.shareB, 1)}%`}（${cell.validB} 条有效评分）`,
      `高分级占比之差 ${cell.diff === null ? '—' : `${fmtSigned(cell.diff, 1)} pp`} · 平滑后 ${cell.value === null ? '—' : `${fmtSigned(cell.value, 1)} pp`}`,
    ]);
  };

  return (
    <section className="panel diff-panel" aria-labelledby="diff-title">
      <div className="panel-head">
        <div className="panel-title">
          <h2 id="diff-title">B · 高分级占比之差</h2>
          <span className="panel-sub">
            {a.id} 号 − {b.id} 号，单位百分点
          </span>
        </div>
      </div>
      <svg
        className="diff-chart"
        viewBox={`0 0 ${VB_W} ${VB_H}`}
        role="img"
        aria-label={`${a.name} 与 ${b.name} 的 ≥8 分占比之差，15 分钟格，居中 5 格平滑`}
        onPointerMove={onMove}
        onPointerLeave={hide}
      >
        <text x={X0} y="18" fontSize="9" fill="#b02a1b">
          红＝{a.id} 号「≥8 分」更多
        </text>
        {peak !== null ? (
          <text x={X1} y="18" textAnchor="end" fontSize="9" fill="#6d6d6d">
            峰值 {fmtSigned(peak, 0)}
          </text>
        ) : null}
        <text x={X0} y={Y_BOTTOM + 18} fontSize="9" fill="#2f6cad">
          蓝＝{b.id} 号「≥8 分」更多
        </text>

        {hasValue
          ? cells.slice(0, -1).map((cell, i) => {
              const next = cells[i + 1];
              if (cell.value === null || next.value === null) return null;
              const x1 = xAt(i);
              const x2 = xAt(i + 1);
              const y1 = yAt(cell.value);
              const y2 = yAt(next.value);
              const color = cell.value + next.value >= 0 ? '#dd5b45' : '#2f6cad';
              return (
                <path
                  key={i}
                  d={`M${x1},${MID}L${x1},${y1}L${x2},${y2}L${x2},${MID}Z`}
                  fill={color}
                />
              );
            })
          : null}

        <path d={`M${X0},${MID}H${X1}`} stroke="#8d8b84" strokeWidth="1" />
        {ticks.map((i) => (
          <g key={i} pointerEvents="none">
            <line x1={xAt(i)} x2={xAt(i)} y1={Y_BOTTOM + 2} y2={Y_BOTTOM + 6} stroke="#c8c6c0" />
            <text x={xAt(i)} y={Y_BOTTOM + 30} textAnchor="middle" fontSize="8" fill="#6d6d6d">
              {stamp(cells[i].t).slice(8, 10)}日{stamp(cells[i].t).slice(11, 13)}时
            </text>
          </g>
        ))}
        {!hasValue ? (
          <text x={(X0 + X1) / 2} y={MID - 8} textAnchor="middle" fontSize="10" fill="#6d6d6d">
            没有可配对的有效评分
          </text>
        ) : null}
      </svg>
      <Tooltip tip={tip} />
    </section>
  );
}
