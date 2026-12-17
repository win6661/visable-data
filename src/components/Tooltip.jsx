export default function Tooltip({ tip }) {
  if (!tip) return null;
  const maxW = 300;
  const left = Math.min(tip.x + 14, window.innerWidth - maxW - 10);
  const top = Math.min(tip.y + 14, window.innerHeight - 120);
  return (
    <div
      className="chart-tooltip"
      role="tooltip"
      style={{ left: Math.max(8, left), top: Math.max(8, top), maxWidth: maxW }}
    >
      {tip.lines.map((line, i) => (
        <div key={i} className={i === 0 ? 'tt-title' : ''}>
          {line}
        </div>
      ))}
    </div>
  );
}
