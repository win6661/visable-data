import { memo, useMemo, useRef, useState } from 'react';
import {
  CNT_RAMP,
  DEFAULT_RANGE,
  EVENTS,
  GRAY_NA,
  LAST_SLOT,
  NAMES,
  SLOT_COUNT,
  clamp,
  dayTime,
  parseStampInput,
  slotToInput,
  stamp,
} from '../lib/constants.js';
import { fmtInt } from '../lib/format.js';
import { useTooltip } from '../lib/useTooltip.js';
import Tooltip from './Tooltip.jsx';

const VB_W = 1730;
const VB_H = 330;
const LEFT = 122;
const RIGHT = 24;
const PLOT_W = VB_W - LEFT - RIGHT;
const ROW_TOP = 52;
const ROW_H = 11;
const ROWS_H = 19 * ROW_H;
const DAY_Y = 281;
const SEL_Y = 302;
const TOTAL_SLOTS = SLOT_COUNT - 1; // 1440

const xOfSlot = (slot) => LEFT + (slot / TOTAL_SLOTS) * PLOT_W;
const cellX = (cell) => LEFT + (cell / 240) * PLOT_W;
const cellW = PLOT_W / 240;

function colorIndex(count, vmax) {
  if (!count) return null;
  return Math.min(6, Math.floor(Math.pow(Math.min(count / Math.max(vmax, 1), 1), 0.42) * 6));
}

const HeatCells = memo(function HeatCells({ cells, vmax }) {
  return (
    <g>
      {cells.map((row, i) =>
        row.map((count, j) => (
          <rect
            key={`${i}-${j}`}
            x={cellX(j)}
            y={ROW_TOP + i * ROW_H}
            width={cellW - 0.4}
            height={ROW_H - 3}
            fill={count ? CNT_RAMP[colorIndex(count, vmax)] : GRAY_NA}
          />
        )),
      )}
    </g>
  );
});

function RowLabels({ selectedId }) {
  return (
    <g>
      {NAMES.map((name, i) => {
        const selected = selectedId === i + 1;
        return (
          <g key={name}>
            <text
              x={LEFT - 10}
              y={ROW_TOP + i * ROW_H + 8}
              textAnchor="end"
              fontSize="9"
              fontWeight={selected ? 700 : 400}
              fill={selected ? '#163f72' : '#6f6f6f'}
            >
              {i + 1}
            </text>
            <text
              x={LEFT - 22}
              y={ROW_TOP + i * ROW_H + 8}
              textAnchor="end"
              fontSize="9"
              fontWeight={selected ? 700 : 400}
              fill={selected ? '#163f72' : '#a3a3a3'}
            >
              {name.length > 12 ? name.slice(0, 12) : name}
            </text>
          </g>
        );
      })}
    </g>
  );
}

function eventLayout() {
  const lastRight = [-Infinity, -Infinity];
  return EVENTS.map((event) => {
    const x = xOfSlot(event.slot);
    const width = event.label.length * 7.2 + 10;
    let row = 0;
    if (x + 4 < lastRight[0]) row = 1;
    if (row === 1 && x + 4 < lastRight[1]) row = 0;
    lastRight[row] = x + 4 + width;
    return { ...event, x, labelY: row ? 29 : 15 };
  });
}

export default function Timeline({ range, onRangeChange, timeline, stats, selectedId }) {
  const [preview, setPreview] = useState(null);
  const [exactError, setExactError] = useState('');
  const svgRef = useRef(null);
  const dragRef = useRef(null);
  const { tip, show, hide } = useTooltip();
  const active = preview ?? range;
  const events = useMemo(eventLayout, []);

  const clientToView = (event) => {
    const rect = svgRef.current.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * VB_W,
      y: ((event.clientY - rect.top) / rect.height) * VB_H,
      rect,
    };
  };
  const cellAt = (x) => clamp(Math.floor(((x - LEFT) / PLOT_W) * 240), 0, 239);
  const rowAt = (y) => {
    const row = Math.floor((y - ROW_TOP) / ROW_H);
    return row >= 0 && row < 19 ? row : null;
  };
  const commit = (next) => {
    setPreview(null);
    dragRef.current = null;
    hide();
    onRangeChange(next);
  };

  const startSelect = (event) => {
    if (event.button !== 0 || dragRef.current) return;
    const { x } = clientToView(event);
    const cell = cellAt(x);
    dragRef.current = {
      type: 'select',
      pointerId: event.pointerId,
      startCell: cell,
      startClientX: event.clientX,
      moved: false,
      current: [cell * 6, cell * 6 + 5],
    };
    svgRef.current.setPointerCapture(event.pointerId);
    setPreview([cell * 6, cell * 6 + 5]);
    hide();
    event.preventDefault();
  };

  const startHandle = (event, edge) => {
    if (event.button !== 0 || dragRef.current) return;
    event.stopPropagation();
    dragRef.current = {
      type: 'handle',
      edge,
      pointerId: event.pointerId,
      base: range,
      moved: false,
      current: range,
    };
    svgRef.current.setPointerCapture(event.pointerId);
    hide();
    event.preventDefault();
  };

  const onPointerMove = (event) => {
    const drag = dragRef.current;
    if (drag) {
      if (drag.pointerId !== event.pointerId) return;
      const { x, y } = clientToView(event);
      if (drag.type === 'select') {
        if (Math.abs(event.clientX - drag.startClientX) >= 4) drag.moved = true;
        const cell = drag.moved ? cellAt(x) : drag.startCell;
        const a = Math.min(drag.startCell, cell);
        const b = Math.max(drag.startCell, cell);
        drag.current = [a * 6, b * 6 + 5];
        setPreview(drag.current);
      } else {
        const cell = cellAt(x);
        const [a, b] = drag.base;
        if (drag.edge === 0) {
          const start = Math.min(cell * 6, b);
          drag.current = [start, b];
        } else {
          const end = Math.max(cell * 6 + 5, a);
          drag.current = [a, end];
        }
        drag.moved = true;
        setPreview(drag.current);
      }
      return;
    }
    const row = rowAt(clientToView(event).y);
    if (row === null) {
      hide();
      return;
    }
    const cell = cellAt(clientToView(event).x);
    const count = timeline.cells[row][cell];
    show(event, [
      `${row + 1} · ${NAMES[row]}`,
      `${dayTime(cell * 6)} · ${fmtInt(count)} 条报告`,
      '点击选中 30 分钟 · 拖动选择区间',
    ]);
  };

  const onPointerUp = (event) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    try {
      svgRef.current.releasePointerCapture(event.pointerId);
    } catch {
      /* pointer capture may already be released */
    }
    if (drag.type === 'select') {
      const [a, b] = drag.moved ? drag.current : [drag.startCell * 6, drag.startCell * 6 + 5];
      commit([a, b]);
    } else if (drag.moved) {
      commit(drag.current);
    } else {
      dragRef.current = null;
      setPreview(null);
    }
  };

  const onPointerCancel = () => {
    dragRef.current = null;
    setPreview(null);
    hide();
  };

  const onHandleKey = (event, edge) => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    const delta = event.key === 'ArrowLeft' ? -6 : 6;
    const [a, b] = range;
    if (edge === 0) commit([clamp(a + delta, 0, b), b]);
    else commit([a, clamp(b + delta, a, LAST_SLOT)]);
  };

  const onExactSubmit = (event) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const a = parseStampInput(form.get('start'));
    const b = parseStampInput(form.get('end'));
    if (!Number.isInteger(a) || !Number.isInteger(b) || a < 0 || b > LAST_SLOT || a > b) {
      setExactError('请输入数据范围内、对齐 5 分钟且先起后止的批次时间。');
      return;
    }
    setExactError('');
    commit([a, b]);
  };

  const selStartX = xOfSlot(active[0]);
  const selEndX = Math.min(xOfSlot(active[1] + 1), LEFT + PLOT_W);
  const startLabelX = clamp(selStartX, LEFT + 72, LEFT + PLOT_W - 72);
  const endLabelX = clamp(selEndX, LEFT + 72, LEFT + PLOT_W - 72);
  const stackedLabels = Math.abs(endLabelX - startLabelX) < 150;
  const endLabelY = stackedLabels ? SEL_Y + 13 : SEL_Y;
  const rangeTitle = `${stamp(range[0])} 至 ${stamp(range[1])}`;

  return (
    <section className="panel timeline-panel" aria-labelledby="timeline-title">
      <div className="panel-head">
        <div className="panel-title">
          <h2 id="timeline-title">① 供电上报时间轴 · 19 街区 × 5 天</h2>
          <span className="panel-sub">点选＝1 格，拖选＝区间</span>
        </div>
        <div className="timeline-legend" aria-hidden="true">
          <div className="ramp">
            {CNT_RAMP.map((c) => (
              <i key={c} style={{ background: c }} />
            ))}
          </div>
          <span>少</span>
          <span>多</span>
          <i className="legend-na" style={{ background: GRAY_NA }} />
          <span>零报告</span>
        </div>
      </div>
      <div className="timeline-chart">
        <svg
          ref={svgRef}
          viewBox={`0 0 ${VB_W} ${VB_H}`}
          role="img"
          aria-label="按街区和时间显示报告条数的热矩阵，可点选或拖选时间区间"
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerCancel}
        >
          <rect
            x={selStartX}
            y={ROW_TOP - 4}
            width={Math.max(1, selEndX - selStartX)}
            height={ROWS_H + 8}
            fill="#eef3f8"
          />
          <HeatCells cells={timeline.cells} vmax={timeline.vmax} />
          <RowLabels selectedId={selectedId} />

          {stats.map((s, i) => {
            if (s.sil < 180 || s.s0 === null) return null;
            const a = xOfSlot(s.s0);
            const b = xOfSlot(s.s1 + 1);
            const y = ROW_TOP + i * ROW_H;
            return (
              <g key={`sil-${s.id}`} pointerEvents="none">
                <rect
                  x={a}
                  y={y - 0.5}
                  width={Math.max(1, b - a)}
                  height={ROW_H - 2.6}
                  fill="none"
                  stroke="#6d6a62"
                  strokeWidth="1"
                />
                <text
                  x={(a + b) / 2}
                  y={y + ROW_H / 2 + 2.5}
                  textAnchor="middle"
                  fontSize="8"
                  fontWeight="700"
                  fill="#3f3f3f"
                  style={{ paintOrder: 'stroke', stroke: '#ffffff', strokeWidth: 2.5 }}
                >
                  {Math.round(s.sil / 60)}h
                </text>
              </g>
            );
          })}

          {events.map((event) => (
            <g key={event.label} pointerEvents="none">
              <line
                x1={event.x}
                x2={event.x}
                y1={32}
                y2={ROW_TOP + ROWS_H + 2}
                stroke={event.quake ? '#c0392b' : '#8d8b84'}
                strokeWidth="1"
              />
              <text
                x={event.x + 4}
                y={event.labelY}
                fontSize="9"
                fill={event.quake ? '#c0392b' : '#8d8b84'}
              >
                {event.label}
              </text>
            </g>
          ))}

          {[0, 1, 2, 3, 4, 5].map((day) => {
            const x = xOfSlot(day * 288);
            return (
              <g key={day} pointerEvents="none">
                <line
                  x1={x}
                  x2={x}
                  y1={ROW_TOP + ROWS_H + 2}
                  y2={ROW_TOP + ROWS_H + 6}
                  stroke="#c8c6c0"
                />
                <text x={x} y={DAY_Y} textAnchor="middle" fontSize="9" fill="#6d6d6d">
                  {`04/${String(day + 6).padStart(2, '0')}`}
                </text>
              </g>
            );
          })}

          <rect
            x={LEFT}
            y={ROW_TOP}
            width={PLOT_W}
            height={ROWS_H}
            fill="transparent"
            cursor="crosshair"
            onPointerDown={startSelect}
            onPointerLeave={hide}
          />

          <g pointerEvents="none">
            <line
              x1={selStartX}
              x2={selStartX}
              y1={28}
              y2={ROW_TOP + ROWS_H + 3}
              stroke="#5d86a3"
              strokeWidth="2"
            />
            <line
              x1={selEndX}
              x2={selEndX}
              y1={28}
              y2={ROW_TOP + ROWS_H + 3}
              stroke="#5d86a3"
              strokeWidth="2"
            />
            <text
              x={startLabelX}
              y={SEL_Y}
              textAnchor="middle"
              fontSize="10"
              fontWeight="700"
              fill="#1f5fa8"
            >
              起 {stamp(active[0]).slice(0, 16)}
            </text>
            <text
              x={endLabelX}
              y={endLabelY}
              textAnchor="middle"
              fontSize="10"
              fontWeight="700"
              fill="#1f5fa8"
            >
              止 {stamp(active[1]).slice(0, 16)}
            </text>
          </g>

          {[0, 1].map((edge) => {
            const x = edge === 0 ? selStartX : selEndX;
            return (
              <g
                key={edge}
                tabIndex={0}
                role="slider"
                aria-label={edge === 0 ? '选区起点' : '选区终点'}
                aria-valuetext={stamp(edge === 0 ? active[0] : active[1])}
                aria-valuemin={0}
                aria-valuemax={LAST_SLOT}
                aria-valuenow={edge === 0 ? active[0] : active[1]}
                className="time-handle"
                onPointerDown={(event) => startHandle(event, edge)}
                onKeyDown={(event) => onHandleKey(event, edge)}
              >
                <line
                  x1={x}
                  x2={x}
                  y1={22}
                  y2={ROW_TOP + ROWS_H + 3}
                  stroke="transparent"
                  strokeWidth="14"
                  pointerEvents="stroke"
                />
                <rect x={x - 4} y={30} width="8" height="10" rx="2" fill="#5d86a3" />
              </g>
            );
          })}
        </svg>
      </div>
      <div className="note-strip">
        <span>
          颜色＝每 30 分钟条数 · 灰＝零报告 · 细框＝长静默 · 单点选中自动展开为 1 格（30
          分钟）· 拖拽可选区间
        </span>
      </div>
      <div className="timeline-tools">
        <details>
          <summary>精确选取（5 分钟批次）</summary>
          <form key={`${range[0]}-${range[1]}`} className="exact-form" onSubmit={onExactSubmit}>
            <label>
              起点（含）
              <input
                name="start"
                type="datetime-local"
                step="300"
                defaultValue={slotToInput(range[0])}
                required
              />
            </label>
            <label>
              止点（含）
              <input
                name="end"
                type="datetime-local"
                step="300"
                defaultValue={slotToInput(range[1])}
                required
              />
            </label>
            <button type="submit">应用</button>
            {exactError ? <span className="form-error">{exactError}</span> : null}
          </form>
        </details>
        <button
          type="button"
          className="link-button"
          onClick={() => commit([...DEFAULT_RANGE])}
          title="恢复 04/08 08:35 至 04/09 12:00 的默认选区"
        >
          恢复默认选区
        </button>
        <span className="timeline-range-title" title={rangeTitle}>
          当前选区 {stamp(range[0])} → {stamp(range[1])}
        </span>
      </div>
      <Tooltip tip={tip} />
    </section>
  );
}
