import { useEffect, useMemo, useRef, useState } from 'react';
import { streamLayout } from '../lib/chart.js';
import { fmtFixed, fmtInt } from '../lib/format.js';

function PairStream({ stat }) {
  const layout = useMemo(
    () =>
      streamLayout(stat.flow, {
        x0: 0,
        x1: 514,
        y0: 0,
        y1: 87,
        symmetric: true,
      }),
    [stat.flow],
  );
  return (
    <svg
      className="pair-stream"
      viewBox="0 0 514 87"
      preserveAspectRatio="none"
      role="img"
      aria-label={`${stat.name} 供电评分流图`}
    >
      {layout.bands.map((band) => (
        <path key={band.v} d={band.d} fill={band.fill} />
      ))}
      <path
        d={`M0 ${layout.mid}H514`}
        stroke="#6b6b6b"
        strokeWidth="1"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}

export default function CompareList({ pair, stats, onReorder, onRemove, onAdd }) {
  const [drag, setDrag] = useState(null);
  const [addId, setAddId] = useState('');
  const listRef = useRef(null);
  const dragRef = useRef(null);
  const prevLength = useRef(pair.length);

  useEffect(() => {
    if (pair.length > prevLength.current && listRef.current) {
      listRef.current.scrollTop = listRef.current.scrollHeight;
    }
    prevLength.current = pair.length;
  }, [pair.length]);

  const available = stats.filter((s) => !pair.includes(s.id));

  const onGripDown = (event, id) => {
    if (event.button !== 0 || dragRef.current) return;
    event.preventDefault();
    const from = pair.indexOf(id);
    dragRef.current = { id, pointerId: event.pointerId, from, over: from };
    event.currentTarget.setPointerCapture(event.pointerId);
    event.currentTarget.focus();
    setDrag({ id, overId: id });
  };
  const onGripMove = (event) => {
    const d = dragRef.current;
    if (!d || d.pointerId !== event.pointerId || !listRef.current) return;
    const list = listRef.current;
    const listRect = list.getBoundingClientRect();
    if (event.clientY < listRect.top + 30) list.scrollTop -= 8;
    else if (event.clientY > listRect.bottom - 30) list.scrollTop += 8;
    const rows = [...list.querySelectorAll('.pair-row')];
    let over = d.over;
    let best = Infinity;
    rows.forEach((el, index) => {
      const rect = el.getBoundingClientRect();
      const dist = Math.abs(event.clientY - (rect.top + rect.bottom) / 2);
      if (dist < best) {
        best = dist;
        over = index;
      }
    });
    if (over !== d.over) {
      d.over = over;
      setDrag({ id: d.id, overId: pair[over] });
    }
  };
  const finishGripDrag = (event) => {
    const d = dragRef.current;
    if (!d || d.pointerId !== event.pointerId) return;
    dragRef.current = null;
    try {
      event.currentTarget.releasePointerCapture(event.pointerId);
    } catch {
      /* pointer capture may already be released */
    }
    setDrag(null);
    if (d.over !== d.from) onReorder(d.from, d.over);
  };
  const cancelGripDrag = () => {
    dragRef.current = null;
    setDrag(null);
  };
  const handleKey = (event, id) => {
    if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
    event.preventDefault();
    const from = pair.indexOf(id);
    const to = from + (event.key === 'ArrowUp' ? -1 : 1);
    if (to >= 0 && to < pair.length) onReorder(from, to);
  };

  return (
    <section className="panel compare-a" aria-labelledby="compare-a-title">
      <div className="panel-head">
        <div className="panel-title">
          <h2 id="compare-a-title">A · 对比清单（拖动手柄排序）</h2>
          <span className="panel-sub">顺序＝优先级 · 条数不限 · 滚轮查看更多</span>
        </div>
        <div className="compare-add">
          <select
            value={addId}
            onChange={(event) => setAddId(event.target.value)}
            aria-label="选择要加入对比的街区"
          >
            <option value="">{available.length ? '加入街区…' : '已全部加入'}</option>
            {available.map((s) => (
              <option key={s.id} value={s.id}>
                {s.id} · {s.name}
              </option>
            ))}
          </select>
          <button
            type="button"
            disabled={!addId}
            onClick={() => {
              onAdd(Number(addId));
              setAddId('');
            }}
          >
            添加
          </button>
        </div>
      </div>

      <div className="pair-head" aria-hidden="true">
        <span>优先 · 街区</span>
        <span>供电评分流（轴上方 6–10、下方 0–4；厚度＝log 条数，每行各自归一）</span>
        <span>中位 / 条数 / 失联</span>
        <span />
      </div>

      <div className="pair-list" ref={listRef} aria-label="对比街区清单">
        {pair.map((id, index) => {
          const s = stats[id - 1];
          return (
            <div
              key={id}
              className={`pair-row${drag?.id === id ? ' dragging' : ''}${
                drag && drag.id !== id && drag.overId === id ? ' over' : ''
              }`}
            >
              <button
                type="button"
                className="grip"
                onPointerDown={(event) => onGripDown(event, id)}
                onPointerMove={onGripMove}
                onPointerUp={finishGripDrag}
                onPointerCancel={cancelGripDrag}
                onKeyDown={(event) => handleKey(event, id)}
                title={`拖动排序（聚焦后可按 ↑ ↓）：${s.name}`}
                aria-label={`拖动排序 ${s.name}`}
              >
                ⠿
              </button>
              <span className="pair-order">{index + 1}</span>
              <span className={`pair-name${index < 2 ? ' top-two' : ''}`}>
                {id}　{s.name}
              </span>
              <PairStream stat={s} />
              <span className="pair-info">
                <span>
                  中位 {fmtFixed(s.median, 0)}　{fmtInt(s.n)} 条
                </span>
                <span>
                  失联 {fmtFixed(s.silTotal / 60, 1)}h　置信 {fmtFixed(s.conf, 2)}
                </span>
              </span>
              <button
                type="button"
                className="pair-remove"
                onClick={() => onRemove(id)}
                title={`移出对比：${s.name}`}
                aria-label={`移出对比 ${s.name}`}
              >
                ×
              </button>
            </div>
          );
        })}
        {!pair.length ? (
          <p className="compare-empty">清单为空。可从上方选择街区，或直接点击地图加入。</p>
        ) : null}
      </div>

      <div className="pair-foot">
        <span>共选中 {pair.length} 个 · 拖动手柄排序，滚轮查看更多</span>
        <span>{pair.length ? `1–${Math.min(2.5, pair.length)} / ${pair.length}` : '0 / 0'}</span>
      </div>
    </section>
  );
}
