import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import { formatCurrency } from '@/lib/format';

/**
 * @param {{
 *   active?: boolean,
 *   payload?: Array<{ payload: { fullLabel: string, total: number } }>,
 *   symbol: string
 * }} props
 */
function TrendTooltip({ active, payload, symbol }) {
  if (!active || !payload || !payload.length) return null;
  const p = payload[0].payload;
  return (
    <div className="rounded-xl border border-border/80 bg-popover px-3 py-2 shadow-xl">
      <p className="text-[10.5px] uppercase tracking-wide text-muted-foreground">{p.fullLabel}</p>
      <p className="amount-lg mt-0.5 text-[13px]">{formatCurrency(p.total, symbol)} spent</p>
    </div>
  );
}

function TrendDot(props) {
  const { cx, cy, payload, opacity, selectedKey } = props;
  if (cx == null || cy == null) return null;
  const isSelected = payload?.monthKey === selectedKey;
  return (
    <circle
      key={payload?.monthKey}
      cx={cx}
      cy={cy}
      r={isSelected ? 5.5 : 3}
      fill="hsl(var(--primary))"
      stroke="hsl(var(--card))"
      strokeWidth={isSelected ? 3 : 2}
      style={{ opacity: opacity ?? 1, transition: 'r 200ms ease-out' }}
    />
  );
}

export default function MonthlyTrendChart({ data, symbol = '₹', selectedKey }) {
  // Single month: show one point on a subtle baseline instead of forcing a line.
  if (data.length === 1) {
    const value = data[0].total;
    return (
      <div className="relative flex h-[220px] items-center">
        <div className="absolute inset-x-0 top-1/2 border-t border-dashed border-border" />
        <div className="relative mx-auto flex flex-col items-center">
          <span className="h-3 w-3 rounded-full bg-primary ring-4 ring-card" />
          <span className="mt-2 text-[11px] text-muted-foreground">{data[0].fullLabel}</span>
          <span className="amount-lg text-[13px]">{formatCurrency(value, symbol)}</span>
        </div>
      </div>
    );
  }

  return (
    <ResponsiveContainer width="100%" height={210}>
      <AreaChart data={data} margin={{ top: 10, right: 10, bottom: 2, left: -10 }}>
        <defs>
          <linearGradient id="trendFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="hsl(var(--primary))" stopOpacity={0.34} />
            <stop offset="70%" stopColor="hsl(var(--primary))" stopOpacity={0.05} />
            <stop offset="100%" stopColor="hsl(var(--primary))" stopOpacity={0} />
          </linearGradient>
          <linearGradient id="trendStroke" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="hsl(var(--primary))" stopOpacity={0.65} />
            <stop offset="100%" stopColor="hsl(28 100% 72%)" stopOpacity={1} />
          </linearGradient>
        </defs>

        <CartesianGrid strokeDasharray="2 6" stroke="hsl(var(--border))" strokeOpacity={0.55} vertical={false} />
        <XAxis
          dataKey="shortLabel"
          tick={{ fontSize: 10.5, fill: 'hsl(var(--muted-foreground))' }}
          tickLine={false}
          axisLine={false}
          tickMargin={8}
          interval={0}
        />
        <YAxis
          tick={{ fontSize: 10.5, fill: 'hsl(var(--muted-foreground))' }}
          tickLine={false}
          axisLine={false}
          width={46}
          tickFormatter={(v) => `${symbol}${v}`}
          domain={[0, 'auto']}
          allowDataOverflow={false}
        />
        <Tooltip
          content={<TrendTooltip symbol={symbol} />}
          cursor={{ stroke: 'hsl(var(--primary))', strokeWidth: 1, strokeDasharray: '3 4' }}
        />
        <Area
          type="monotone"
          dataKey="total"
          stroke="url(#trendStroke)"
          strokeWidth={2.5}
          strokeLinecap="round"
          strokeLinejoin="round"
          fill="url(#trendFill)"
          isAnimationActive
          animationDuration={800}
          animationEasing="ease-out"
          dot={(p) => <TrendDot cx={p.cx} cy={p.cy} payload={p.payload} opacity={p.opacity} selectedKey={selectedKey} />}
          activeDot={{ r: 6, strokeWidth: 3, stroke: 'hsl(var(--card))', fill: 'hsl(var(--primary))' }}
        />
      </AreaChart>
    </ResponsiveContainer>
  );
}