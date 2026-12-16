import { fmtFixed, fmtInt, fmtSigned } from '../lib/format.js';

function buildRows(a, b) {
  const specs = [
    {
      label: '中位数',
      value: (s) => s.median,
      show: (v) => fmtFixed(v, 0),
      digits: 0,
    },
    {
      label: '均值',
      value: (s) => s.mean,
      show: (v) => fmtFixed(v, 2),
      digits: 2,
    },
    {
      label: '报告条数',
      value: (s) => s.n,
      show: (v) => fmtInt(v),
      digits: 0,
      integer: true,
    },
    {
      label: '累计失联',
      value: (s) => s.silTotal / 60,
      show: (v) => `${fmtFixed(v, 1)}h`,
      digits: 1,
      unit: 'h',
    },
    {
      label: '置信度',
      value: (s) => s.conf,
      show: (v) => fmtFixed(v, 2),
      digits: 2,
    },
    {
      label: '排名',
      value: (s) => s.rank,
      show: (v) => (v === null || v === undefined ? '—' : String(v)),
      digits: 0,
    },
  ];
  return specs.map((spec) => {
    const x = spec.value(a);
    const y = spec.value(b);
    const diff =
      x === null || x === undefined || y === null || y === undefined ? null : x - y;
    let diffText = '—';
    if (diff !== null) {
      if (spec.integer) {
        diffText = `${diff > 0 ? '+' : ''}${fmtInt(diff)}`;
      } else {
        diffText = `${fmtSigned(diff, spec.digits)}${spec.unit ?? ''}`;
      }
    }
    return {
      label: spec.label,
      a: spec.show(x),
      b: spec.show(y),
      diff,
      diffText,
    };
  });
}

export default function MetricsTable({ a, b }) {
  const rows = buildRows(a, b);
  return (
    <section className="panel metrics-panel" aria-labelledby="metrics-title">
      <div className="panel-head">
        <div className="panel-title">
          <h2 id="metrics-title">C · 指标对照</h2>
          <span className="panel-sub">
            {a.id} 号 vs {b.id} 号
          </span>
        </div>
      </div>
      <table className="metrics-table">
        <thead>
          <tr>
            <th scope="col">指标</th>
            <th scope="col">{a.id} 号</th>
            <th scope="col">{b.id} 号</th>
            <th scope="col">差</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.label}>
              <td>{row.label}</td>
              <td className="num">{row.a}</td>
              <td className="num">{row.b}</td>
              <td
                className={`num diff ${
                  row.diff === null ? 'muted' : row.diff > 0 ? 'pos' : row.diff < 0 ? 'neg' : 'muted'
                }`}
              >
                {row.diffText}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="metrics-notes">
        <p>差值列：红＝左边更高/更多，蓝＝右边更高/更多。</p>
        <p>B、C 永远跟着 A 的前两行走；调整优先级顺序，</p>
        <p>对比对象也跟着换——这就是拖拽排序的用处。</p>
      </div>
    </section>
  );
}
