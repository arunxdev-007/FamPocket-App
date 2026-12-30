import { useMemo, useState } from 'react';
import { formatCurrency } from '@/lib/format';
import './insightsCharts.css';

function compare(data, symbol) {
  const total = data.reduce((sum, d) => sum + Number(d.total || 0), 0);
  const max = Math.max(0, ...data.map(d => d.total));
  const top = max > 0 ? data.findIndex(d => d.total === max) : -1;
  const bars = data.map((d, i) => ({
    amount: formatCurrency(d.total, symbol),
    full: d.full || d.name,
    name: d.name,
    pct: total > 0 ? (d.total / total * 100).toFixed(1) + '%' : '',
    height: max > 0 ? d.total / max * 100 + '%' : '0%',
    top: i === top,
  }));
  return { bars, top };
}

export default function MemberComparisonChart({ data = [], symbol = '₹', monthKey }) {
  return <Comparison key={monthKey} data={data} symbol={symbol} />;
}

function Comparison({ data, symbol }) {
  const { bars, top } = useMemo(() => compare(data, symbol), [data, symbol]);
  const [choice, choose] = useState(null);
  const [hover, preview] = useState(null);
  const selected = bars[choice] ? choice : Math.max(0, top);
  const active = bars[hover] ? hover : selected;
  const member = bars[active];
  if (!member) return null;

  return (
    <div className="astra-bars">
      <div className="chart-readout" aria-hidden="true">
        <span>{member.full}</span>
        <strong>{member.amount}{member.pct && ' · ' + member.pct}</strong>
      </div>
      <div className="member-plot" onPointerLeave={() => preview(null)}>
        {bars.map((bar, i) => (
          <button key={i} type="button" data-top={bar.top} data-active={active === i}
            aria-pressed={selected === i}
            aria-label={[bar.full, bar.amount, bar.pct && bar.pct + ' of family spending',
              bar.top && 'Highest spender'].filter(Boolean).join(', ')}
            onPointerEnter={e => { if (e.pointerType === 'mouse') preview(i); }}
            onFocus={() => preview(null)}
            onClick={() => { choose(i); preview(null); }}>
            <span className="member-amount">{bar.amount}</span>
            <span className="member-column">
              <i style={{ height: bar.height, '--index': Math.min(i, 5) }} />
            </span>
            <span className="member-name">{bar.name}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
