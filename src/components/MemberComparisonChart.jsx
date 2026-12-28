import { useEffect, useMemo, useState } from 'react';
import { ResponsiveContainer, BarChart, Bar, Cell, XAxis, YAxis, CartesianGrid, Tooltip, LabelList } from 'recharts';
import { formatCurrency } from '@/lib/format';

// Premium palette. The highest-spending member always gets the orange gradient;
// the rest get distinct complementary accents. Zero-spend members stay muted.
const TOP_COLOR = { from: '#FFB067', to: '#F2681F' };
const ACCENTS = [
  { from: '#4FD1C5', to: '#2C9C90' }, // teal
  { from: '#7C8CF8', to: '#5468E8' }, // indigo
  { from: '#B48CF0', to: '#8E5FE0' }, // violet
  { from: '#F0A8C0', to: '#DE6E9A' }, // pink
  { from: '#F0C86A', to: '#D9A32A' }, // gold
];
const MUTED = { from: '#8A93A6', to: '#5B6473' };

function usePrefersReducedMotion() {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setReduced(mq.matches);
    update();
    mq.addEventListener?.('change', update);
    return () => mq.removeEventListener?.('change', update);
  }, []);
  return reduced;
}

function truncate(str, max) {
  const s = String(str ?? '');
  return s.length > max ? `${s.slice(0, max - 1)}â€¦` : s;
}

/**
 * @param {{
 *   active?: boolean,
 *   payload?: Array<{ payload: { full?: string, name?: string, total: number, pct?: number | null } }>,
 *   symbol: string
 * }} props
 */
function MemberTooltip({ active, payload, symbol }) {
  if (!active || !payload || !payload.length) return null;
  const d = payload[0].payload;
  return (
    <div className="rounded-xl border border-border/60 bg-popover px-3 py-2 shadow-xl">
      <p className="text-xs font-medium">{d.full || d.name}</p>
      <p className="text-sm font-semibold tabular-nums">{formatCurrency(d.total, symbol)}</p>
      {d.pct != null && (
        <p className="text-[11px] text-muted-foreground">{d.pct.toFixed(1)}% of family spending</p>
      )}
    </div>
  );
}

// Amount above each bar, in Indian currency. Zero bars render muted.
/**
 * @param {{ x?: number, y?: number, width?: number, value?: number, symbol: string }} props
 */
function BarValueLabel({ x, y, width, value, symbol }) {
  if (value == null || x == null) return null;
  const zero = !(Number(value) > 0);
  return (
    <text
      x={x + width / 2}
      y={y - 7}
      textAnchor="middle"
      fontSize={10}
      fontWeight={600}
      className="tabular-nums"
      fill={zero ? 'hsl(var(--muted-foreground))' : 'hsl(var(--foreground))'}
    >
      {formatCurrency(value, symbol)}
    </text>
  );
}

export default function MemberComparisonChart({ data = [], symbol = '₹', monthKey }) {
  const reduced = usePrefersReducedMotion();

  const total = useMemo(() => data.reduce((s, d) => s + (Number(d.total) || 0), 0), [data]);
  const maxTotal = useMemo(() => Math.max(0, ...data.map((d) => Number(d.total) || 0)), [data]);

  const chartData = useMemo(() => {
    const maxIndex = maxTotal > 0 ? data.findIndex((d) => (Number(d.total) || 0) === maxTotal) : -1;
    let accentCursor = 0;
    return data.map((d, i) => {
      const value = Number(d.total) || 0;
      const pct = total > 0 ? (value / total) * 100 : null;
      let color;
      if (value <= 0) color = MUTED;
      else if (i === maxIndex) color = TOP_COLOR;
      else {
        color = ACCENTS[accentCursor % ACCENTS.length];
        accentCursor++;
      }
      return { ...d, total: value, pct, color, isTop: i === maxIndex && maxTotal > 0 };
    });
  }, [data, total, maxTotal]);

  return (
    <div className="w-full h-[210px] sm:h-[250px]">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={chartData} margin={{ top: 26, right: 6, bottom: 2, left: -12 }} barCategoryGap="28%">
          <defs>
            {chartData.map((d, i) => (
              <linearGradient key={i} id={`memberBar-${monthKey || 'm'}-${i}`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={d.color.from} />
                <stop offset="100%" stopColor={d.color.to} />
              </linearGradient>
            ))}
          </defs>

          {/* Thin, subtle grid lines (no heavy dashes). */}
          <CartesianGrid vertical={false} stroke="hsl(var(--border))" strokeOpacity={0.35} />

          <XAxis
            dataKey="name"
            tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 11 }}
            tickLine={false}
            axisLine={{ stroke: 'hsl(var(--border))', strokeOpacity: 0.6 }}
            tickMargin={8}
            interval={0}
            tickFormatter={(v) => truncate(v, 10)}
          />
          <YAxis
            tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 10 }}
            tickLine={false}
            axisLine={false}
            width={46}
            tickFormatter={(v) => `${symbol}${v}`}
            allowDecimals={false}
          />

          <Tooltip
            content={<MemberTooltip symbol={symbol} />}
            cursor={{ fill: 'hsl(var(--muted-foreground) / 0.07)' }}
          />

          <Bar
            dataKey="total"
            radius={[8, 8, 0, 0]}
            maxBarSize={64}
            isAnimationActive={!reduced}
            animationDuration={650}
            animationEasing="ease-out"
          >
            {chartData.map((d, i) => (
              <Cell
                key={i}
                fill={`url(#memberBar-${monthKey || 'm'}-${i})`}
                style={
                  d.isTop
                    ? { filter: 'drop-shadow(0 0 6px rgba(242,104,31,0.30))', transition: 'filter 200ms ease-out' }
                    : undefined
                }
              />
            ))}
            <LabelList dataKey="total" content={<BarValueLabel symbol={symbol} />} />
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}