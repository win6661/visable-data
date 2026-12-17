import { memo } from 'react';
import { GRAY_NA, RED, clamp } from '../lib/constants.js';
import { fmtFixed, fmtInt } from '../lib/format.js';

const VERDICT_OPTIONS = ['可用', '存疑', '低可信', '样本不足'];

function verdictClass(verdict) {
  if (verdict === '可用') return 'usable';
  if (verdict === '存疑') return 'doubt';
  if (verdict === '低可信') return 'low';
  return 'sample';
}

function SortMark({ active, dir }) {
  return (
    <svg className="sort-mark" width="10" height="14" viewBox="0 0 10 14" aria-hidden="true">
      <polygon
        points="0,5 10,5 5,0"
        fill={active && dir === 'asc' ? '#1d1d1d' : '#c9c6bf'}
      />
      <polygon
        points="0,9 10,9 5,14"
        fill={active && dir === 'desc' ? '#1d1d1d' : '#c9c6bf'}
      />
    </svg>
  );
}

function FunnelIcon() {
  return (
    <svg width="10" height="11" viewBox="0 0 12 12" aria-hidden="true">
      <path d="M0 1H12L7 6V11L5 10V6Z" fill="currentColor" />
    </svg>
  );
}

const VolumeSparkline = memo(function VolumeSparkline({ volume }) {
  const { counts, means, vmax } = volume;
  return (
    <svg
      className="mini-volume"
      viewBox="0 0 240 20"
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      {counts.map((v, j) => {
        if (!v) {
          return <rect key={j} x={j} y="17" width="1.05" height="3" fill={GRAY_NA} />;
        }
        const h = Math.max(2, Math.pow(Math.min(v / vmax, 1), 0.55) * 20);
        return (
          <rect
            key={j}
            x={j}
            y={20 - h}
            width="1.05"
            height={h}
            fill={RED[clamp(Math.round(means[j]), 0, 10)]}
          />
        );
      })}
    </svg>
  );
});

function ConfBars({ s }) {
  const bars = [
    ['#c9473a', s.c1, '分布一致性'],
    ['#e8a33d', s.c2, '时间新鲜度'],
    ['#9aa7b5', s.c3, '样本量'],
  ];
  return (
    <span className="conf-bars" aria-hidden="true">
      {bars.map(([color, value, label]) => (
        <span key={label} className="conf-track" title={`${label} ${fmtFixed(value, 3)}`}>
          <i style={{ width: `${clamp(value, 0, 1) * 100}%`, background: color }} />
        </span>
      ))}
    </span>
  );
}

function valueOf(s, key, adjusted) {
  if (key === 'name') return s.name;
  if (key === 'n') return adjusted ? s.density : s.n;
  if (key === 'sil') return s.silTotal;
  if (key === 'mean') return s.mean;
  if (key === 'conf') return s.conf;
  return null;
}

export default function Ranking({
  stats,
  selectedId,
  onSelect,
  adjusted,
  onAdjustedChange,
  sortKey,
  sortDir,
  onSort,
  filter,
  onFilter,
  timelines,
}) {
  const rows = stats
    .filter((s) => !filter || s.verdict === filter)
    .sort((a, b) => {
      const x = valueOf(a, sortKey, adjusted);
      const y = valueOf(b, sortKey, adjusted);
      const xNull = x === null || x === undefined || Number.isNaN(x);
      const yNull = y === null || y === undefined || Number.isNaN(y);
      if (xNull || yNull) {
        if (xNull && yNull) return a.id - b.id;
        return xNull ? 1 : -1;
      }
      const cmp = typeof x === 'string' ? x.localeCompare(y) : x - y;
      return (sortDir === 'asc' ? cmp : -cmp) || a.id - b.id;
    });

  const header = (key, label) => (
    <button
      type="button"
      className={`sort-button${sortKey === key ? ' active' : ''}`}
      onClick={() => onSort(key)}
      title={`按${label}排序`}
    >
      {label}
      <SortMark active={sortKey === key} dir={sortDir} />
    </button>
  );
  const ariaSort = (key) =>
    sortKey === key ? (sortDir === 'asc' ? 'ascending' : 'descending') : 'none';

  return (
    <section className="panel ranking-panel" aria-labelledby="ranking-title">
      <div className="panel-head">
        <div className="panel-title">
          <h2 id="ranking-title">③ 街区排行 · 可滚动</h2>
          <span className="panel-sub">点表头排序 · 默认供电均值降序</span>
        </div>
        <div className="seg" role="group" aria-label="统计口径">
          <button
            type="button"
            aria-pressed={!adjusted}
            onClick={() => onAdjustedChange(false)}
          >
            纯报告
          </button>
          <button
            type="button"
            aria-pressed={adjusted}
            onClick={() => onAdjustedChange(true)}
          >
            按人口折算
          </button>
        </div>
      </div>

      <div className="rank-scroll">
        <table className="rank-table">
          <colgroup>
            <col style={{ width: 34 }} />
            <col style={{ width: 178 }} />
            <col style={{ width: 60 }} />
            <col style={{ width: 64 }} />
            <col style={{ width: 118 }} />
            <col style={{ width: 82 }} />
            <col style={{ width: 72 }} />
            <col />
          </colgroup>
          <thead>
            <tr>
              <th scope="col">#</th>
              <th scope="col" aria-sort={ariaSort('name')}>
                {header('name', '街区')}
              </th>
              <th scope="col" aria-sort={ariaSort('mean')}>
                {header('mean', '均值')}
              </th>
              <th scope="col" aria-sort={ariaSort('n')}>
                {header('n', adjusted ? '上报倍率' : '条数')}
              </th>
              <th scope="col" aria-sort={ariaSort('conf')}>
                {header('conf', '置信度')}
              </th>
              <th scope="col" aria-sort={ariaSort('sil')}>
                {header('sil', '不可信时长')}
              </th>
              <th scope="col">
                <label className={`filter-label${filter ? ' active' : ''}`} title="按判定筛选">
                  <span>判定</span>
                  <FunnelIcon />
                  <select
                    value={filter}
                    onChange={(event) => onFilter(event.target.value)}
                    aria-label="按判定筛选"
                  >
                    <option value="">全部</option>
                    {VERDICT_OPTIONS.map((v) => (
                      <option key={v} value={v}>
                        {v}
                      </option>
                    ))}
                  </select>
                </label>
              </th>
              <th scope="col">报告量流图</th>
            </tr>
          </thead>
          <tbody>
            {rows.length ? (
              rows.map((s) => (
                <tr
                  key={s.id}
                  className={s.id === selectedId ? 'selected' : ''}
                  onClick={() => onSelect(s.id)}
                >
                  <td className="rank-no">{s.rank ?? '—'}</td>
                  <td>
                    <button
                      type="button"
                      className="row-link"
                      aria-pressed={s.id === selectedId}
                      onClick={(event) => {
                        event.stopPropagation();
                        onSelect(s.id);
                      }}
                    >
                      {s.id} {s.name}
                    </button>
                  </td>
                  <td className={`mean${s.mean !== null && s.mean > 7 ? ' severity' : ''}`}>
                    {fmtFixed(s.mean, 2)}
                  </td>
                  <td
                    title={
                      adjusted
                        ? `选区 ${fmtInt(s.n)} 条，按预震基线折算为 ×${
                            s.density === null ? '—' : fmtFixed(s.density, 1)
                          }`
                        : `选区内原始上报 ${fmtInt(s.n)} 条`
                    }
                  >
                    {adjusted
                      ? s.density === null
                        ? '—'
                        : `×${fmtFixed(s.density, 1)}`
                      : fmtInt(s.n)}
                  </td>
                  <td>
                    <span className="conf-cell">
                      <span className="conf-num" title="置信度 = 0.45×一致性 + 0.35×新鲜度 + 0.20×样本量">
                        {fmtFixed(s.conf, 2)}
                      </span>
                      <ConfBars s={s} />
                    </span>
                  </td>
                  <td className={s.silTotal ? 'sil' : 'muted'}>
                    {s.silTotal ? `${fmtFixed(s.silTotal / 60, 1)}h` : '—'}
                  </td>
                  <td>
                    <span className={`verdict ${verdictClass(s.verdict)}`}>{s.verdict}</span>
                  </td>
                  <td className="spark-cell">
                    <VolumeSparkline volume={timelines.volumes[s.id - 1]} />
                  </td>
                </tr>
              ))
            ) : (
              <tr>
                <td colSpan="8" className="empty-row">
                  当前筛选没有匹配街区
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <div className="rank-foot">
        <div className="conf-legend">
          <span>置信度三段小条：</span>
          <i style={{ background: '#c9473a' }} />
          <span>分布一致性</span>
          <i style={{ background: '#e8a33d' }} />
          <span>时间新鲜度</span>
          <i style={{ background: '#9aa7b5' }} />
          <span>样本量（条越满越好）</span>
          <span className="row-count">{rows.length} / 19 个街区</span>
        </div>
        <p>
          人口代理＝预震期（4/6–4/8）平均上报/时；切「按人口折算」后，条数与样本分项按该基线归一，并按上报倍率排序。
        </p>
      </div>
    </section>
  );
}
