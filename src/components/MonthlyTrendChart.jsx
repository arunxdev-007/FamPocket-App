import { useId, useMemo, useState } from 'react';
import { formatCurrency } from '@/lib/format';
import './insightsCharts.css';

function plot(data, symbol) {
  const peak = Math.max(...data.map(d => d.total), 0);
  const floor = Math.min(...data.map(d => d.total), 0);
  const step = 100 / data.length;
  const points = data.map((d, i) => ({
    ...d, amount: formatCurrency(d.total, symbol),
    x: (i + 0.5) * step,
    y: 100 * (1 - (d.total - floor) / (peak - floor || 1)),
  }));

  // Horizontal tangents keep each segment between its two recorded amounts.
  const line = points.map(({ x, y }, i) => {
    if (!i) return `M${x} ${y}`;
    const mid = x - step / 2;
    return `C${mid} ${points[i - 1].y} ${mid} ${y} ${x} ${y}`;
  }).join(' ');
  return { points, line, step };
}

export default function MonthlyTrendChart({ data, symbol = '₹', selectedKey }) {
  // Changing the month window resets the inspected point. Refreshing values does not.
  return <TrendWindow key={selectedKey} data={data} symbol={symbol} selectedKey={selectedKey} />;
}

function TrendWindow({ data, symbol, selectedKey }) {
  const id = useId().replaceAll(':', '');
  const { points, line, step } = useMemo(() => plot(data, symbol), [data, symbol]);
  const [cursor, setCursor] = useState(() => data.findIndex(p => p.monthKey === selectedKey));
  const [hover, setHover] = useState(null);
  const last = points.length - 1;
  if (last < 0) return null;
  const index = hover ?? (points[cursor] ? cursor : last);
  const point = points[index] ?? points[last];
  const area = line + ` L${points[last].x} 100 H${points[0].x} Z`;

  return (
    <div className="astra-trend">
      <div className="chart-readout" aria-hidden={last > 0}>
        <span>{point.fullLabel}</span>
        <strong>{point.amount}</strong>
      </div>
      <div className="trend-plot" style={{ '--step': step + '%' }}>
        <div className="trend-field" aria-hidden="true">
          <svg viewBox="0 0 100 100" preserveAspectRatio="none">
            <defs>
              <linearGradient id={id} x1="0%" y1="0%" x2="0%" y2="100%">
                <stop stopColor="hsl(var(--chart-1))" stopOpacity=".28" />
                <stop offset="1" stopColor="hsl(var(--chart-1))" stopOpacity=".01" />
              </linearGradient>
            </defs>
            <path d={area} fill={`url(#${id})`} />
            <path d={line} stroke="hsl(var(--chart-1))" fill="none" strokeWidth="2.5" vectorEffect="non-scaling-stroke" />
          </svg>
          <i className="trend-guide" style={{ transform: `translateX(${index * 100}%)` }} />
          {points.map((p, i) => (
            <i key={p.monthKey} className="trend-point" data-active={index === i}
              style={{ left: p.x + '%', top: p.y + '%' }} />
          ))}
        </div>
        <div className="trend-labels" aria-hidden="true">
          {points.map((p, i) => <span key={p.monthKey} data-active={index === i}>{p.shortLabel.slice(0, 3)}</span>)}
        </div>
        {last > 0 && <input type="range" aria-label="Inspect monthly spending"
          min="0" max={last} step="1" value={index}
          aria-valuetext={point.fullLabel + ' · ' + point.amount + ' spent'}
          onPointerMove={event => {
            if (event.pointerType !== 'mouse' || event.buttons) return;
            const i = Math.floor(event.nativeEvent.offsetX / event.currentTarget.clientWidth * data.length);
            if (points[i] && i !== hover) setHover(i);
          }}
          onPointerLeave={() => setHover(null)}
          onPointerDown={() => { setCursor(index); setHover(null); }}
          onChange={event => { setHover(null); setCursor(event.currentTarget.valueAsNumber); }}
        />}
      </div>
    </div>
  );
}
