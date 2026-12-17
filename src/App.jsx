import { useCallback, useEffect, useMemo, useState } from 'react';
import Timeline from './components/Timeline.jsx';
import MapChart from './components/MapChart.jsx';
import Ranking from './components/Ranking.jsx';
import Detail from './components/Detail.jsx';
import CompareList from './components/CompareList.jsx';
import DiffChart from './components/DiffChart.jsx';
import MetricsTable from './components/MetricsTable.jsx';
import Method from './components/Method.jsx';
import { DEFAULT_PAIR, DEFAULT_RANGE } from './lib/constants.js';
import { analyze, baselineRates, buildTimeline } from './lib/model.js';
import { buildMapFeatures } from './lib/topo.js';

const TABS = [
  ['overview', '总览'],
  ['compare', '区块对比'],
  ['method', '方法 & 说明'],
];
const TAB_KEYS = new Set(TABS.map(([key]) => key));

function readTabFromHash() {
  if (typeof window === 'undefined') return 'overview';
  const key = window.location.hash.replace(/^#/, '');
  return TAB_KEYS.has(key) ? key : 'overview';
}

export default function App({ data }) {
  const { series, topology, total } = data;
  const [tab, setTab] = useState(readTabFromHash);
  const [range, setRange] = useState(() => [...DEFAULT_RANGE]);
  const [selectedId, setSelectedId] = useState(1);
  const [adjusted, setAdjusted] = useState(false);
  const [sortKey, setSortKey] = useState('mean');
  const [sortDir, setSortDir] = useState('desc');
  const [filter, setFilter] = useState('');
  const [pair, setPair] = useState(() => [...DEFAULT_PAIR]);

  useEffect(() => {
    const onHashChange = () => setTab(readTabFromHash());
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);
  const selectTab = (key) => {
    setTab(key);
    if (window.location.hash !== `#${key}`) window.location.hash = key;
  };

  const { rates, typicalRate } = useMemo(() => baselineRates(series), [series]);
  const timeline = useMemo(() => buildTimeline(series), [series]);
  const features = useMemo(
    () => buildMapFeatures(topology, 688, 464, 12),
    [topology],
  );
  const stats = useMemo(
    () => analyze(series, range[0], range[1], adjusted, rates, typicalRate),
    [series, range, adjusted, rates, typicalRate],
  );
  const windowMinutes = (range[1] - range[0] + 1) * 5;
  const selected = stats[selectedId - 1];
  const pairStats = pair.length >= 2 ? [stats[pair[0] - 1], stats[pair[1] - 1]] : null;

  const onRangeChange = useCallback((next) => {
    setRange([Math.max(0, next[0]), Math.min(1440, next[1])]);
  }, []);
  const onSelect = useCallback((id) => setSelectedId(id), []);
  const onSort = (key) => {
    if (sortKey === key) setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    else {
      setSortKey(key);
      setSortDir(key === 'name' ? 'asc' : 'desc');
    }
  };
  const onAdjustedChange = (next) => {
    if (next === adjusted) return;
    setAdjusted(next);
    if (next) {
      setSortKey('n');
      setSortDir('desc');
    } else if (sortKey === 'n') {
      setSortKey('mean');
      setSortDir('desc');
    }
  };
  const onTogglePair = useCallback((id) => {
    setPair((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }, []);
  const onReorderPair = useCallback((from, to) => {
    setPair((prev) => {
      if (from < 0 || to < 0 || from >= prev.length || to >= prev.length || from === to) return prev;
      const next = [...prev];
      const [id] = next.splice(from, 1);
      next.splice(to, 0, id);
      return next;
    });
  }, []);
  const onAddPair = useCallback((id) => {
    setPair((prev) => (prev.includes(id) ? prev : [...prev, id]));
  }, []);
  const onRemovePair = useCallback((id) => {
    setPair((prev) => prev.filter((x) => x !== id));
  }, []);

  const analysisTabs = tab === 'overview' || tab === 'compare';
  return (
    <div className="app-shell">
      <header className="masthead">
        <div>
          <h1>St. Himark 震后供电受损分析</h1>
          <p className="subtitle">
            {total.toLocaleString('zh-CN')} 条居民上报 · 19 街区 · 2020-04-06 ~ 04-11
          </p>
        </div>
        {tab === 'overview' ? (
          <span className="header-note">顺序红阶：越深＝供电受损越重</span>
        ) : null}
      </header>

      <nav className="tabs" role="tablist" aria-label="分析页面">
        {TABS.map(([key, label]) => (
          <button
            key={key}
            type="button"
            role="tab"
            id={`tab-${key}`}
            aria-selected={tab === key}
            aria-controls={`panel-${key}`}
            className={tab === key ? 'active' : ''}
            onClick={() => selectTab(key)}
          >
            {label}
          </button>
        ))}
      </nav>

      <main className="content">
        {analysisTabs ? (
          <div id={`panel-${tab}`} role="tabpanel" aria-labelledby={`tab-${tab}`}>
            <Timeline
              range={range}
              onRangeChange={onRangeChange}
              timeline={timeline}
              stats={stats}
              selectedId={selectedId}
            />
            <div className="workspace">
              <MapChart
                stats={stats}
                features={features}
                selectedId={selectedId}
                onSelect={onSelect}
                mode={tab}
                pair={pair}
                onTogglePair={onTogglePair}
                baseRate7={rates[6]}
              />
              {tab === 'overview' ? (
                <div className="right-col">
                  <Ranking
                    stats={stats}
                    selectedId={selectedId}
                    onSelect={onSelect}
                    adjusted={adjusted}
                    onAdjustedChange={onAdjustedChange}
                    sortKey={sortKey}
                    sortDir={sortDir}
                    onSort={onSort}
                    filter={filter}
                    onFilter={setFilter}
                    timelines={timeline}
                  />
                  <Detail stat={selected} windowMinutes={windowMinutes} />
                </div>
              ) : (
                <div className="right-col compare-col">
                  <CompareList
                    pair={pair}
                    stats={stats}
                    onReorder={onReorderPair}
                    onRemove={onRemovePair}
                    onAdd={onAddPair}
                  />
                  {pairStats ? (
                    <div className="compare-bottom">
                      <DiffChart a={pairStats[0]} b={pairStats[1]} />
                      <MetricsTable a={pairStats[0]} b={pairStats[1]} />
                    </div>
                  ) : (
                    <div className="compare-empty-panel">
                      请至少保留（或加入）两个街区，才能显示 B 与 C 的对比。
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        ) : (
          <div id="panel-method" role="tabpanel" aria-labelledby="tab-method">
            <Method total={total} />
          </div>
        )}
      </main>

      <footer className="app-footer">
        <div>
          <strong>缺失 ≠ 0</strong>
          <i>｜</i>
          <strong>估计 ≠ 观测</strong>
          <i>｜</i>
          <strong>延迟 ≠ 发生</strong>
          <span>静默留白不插值；单点选中自动展开为一格（30 分钟）。</span>
        </div>
        <span className="footer-right">VAST Challenge 2019 MC1 · React + Vite</span>
      </footer>
    </div>
  );
}
