import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.jsx';
import './styles.css';

function DataGate() {
  const data = typeof window !== 'undefined' ? window.MC1_DATA : null;
  if (!data) {
    return (
      <div className="data-missing">
        <h1>未找到页面数据</h1>
        <p>
          请确认已把 <code>mc1-reports-data.csv</code> 与 <code>StHimark.json</code> 放入
          <code> data/</code>，并运行 <code>python scripts/build_data.py</code> 生成
          <code> public/data/dashboard-data.js</code>，然后刷新页面。
        </p>
      </div>
    );
  }
  return <App data={data} />;
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <DataGate />
  </StrictMode>,
);
