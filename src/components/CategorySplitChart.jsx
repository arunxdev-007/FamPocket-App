import { useEffect, useMemo, useRef, useState } from 'react';
import { PieChart, Pie, Cell, Sector, ResponsiveContainer } from 'recharts';
import { motion } from 'framer-motion';
import { Card } from '@/components/ui/card';
import { formatCurrency } from '@/lib/format';
import { staggerContainer, staggerItem, EASE } from '@/lib/motion';

// Shows only this many legend rows by default; the rest live behind a toggle so
// the card stays compact when a family has many categories.
const LEGEND_PREVIEW = 6;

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

// Smoothly tweens a currency value from its previous target to the new one,
// formatting with the same rules as formatCurrency (no fabricated amounts).
function AnimatedCurrency({ value, symbol = '₹', duration = 600, reduced }) {
  const [display, setDisplay] = useState(Number(value) || 0);
  const fromRef = useRef(Number(value) || 0);
  const rafRef = useRef(null);

  useEffect(() => {
    const from = fromRef.current;
    const to = Number(value) || 0;
    if (reduced || from === to) {
      setDisplay(to);
      fromRef.current = to;
      return;
    }
    const start = performance.now();
    const tick = (now) => {
      const p = Math.min((now - start) / duration, 1);
      const eased = 1 - Math.pow(1 - p, 3);
      setDisplay(from + (to - from) * eased);
      if (p < 1) rafRef.current = requestAnimationFrame(tick);
      else {
        setDisplay(to);
        fromRef.current = to;
      }
    };
    rafRef.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafRef.current);
  }, [value, duration, reduced]);

  const formatted = (Number(display) || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 });
  return <>{symbol}{formatted}</>;
}

// Custom active sector: same geometry, slightly larger outer radius.
function renderActiveShape(props) {
  return <Sector {...props} outerRadius={(props.outerRadius || 0) + 7} cornerRadius={6} />;
}

export default function CategorySplitChart({ data, symbol = '₹', monthKey }) {
  const reduced = usePrefersReducedMotion();
  const [selected, setSelected] = useState(null);
  const [hover, setHover] = useState(null);
  const [legendExpanded, setLegendExpanded] = useState(false);

  const total = useMemo(() => data.reduce((s, c) => s + c.value, 0), [data]);
  const hasData = data.length > 0 && total > 0;

  // Reset selection when the data set changes (month switch) so a stale
  // highlight never points at a category that no longer exists.
  useEffect(() => {
    setSelected(null);
    setHover(null);
  }, [monthKey]);

  const activeIndex = hover ?? selected;
  const activeCat = activeIndex != null ? data[activeIndex] : null;
  const activePct = activeCat ? (activeCat.value / total) * 100 : 0;

  function handleSegmentClick(_, index) {
    setSelected((s) => (s === index ? null : index));
  }

  if (!hasData) {
    return (
      <Card className="rounded-[22px] p-4">
        <h2 className="text-[13px] font-semibold">Category split</h2>
        <div className="flex flex-col items-center gap-3 py-3">
          <svg width="124" height="124" viewBox="0 0 124 124" className="text-muted-foreground/30">
            <circle cx="62" cy="62" r="48" fill="none" stroke="currentColor" strokeWidth="16" />
          </svg>
          <span className="text-base font-bold tabular-nums">{symbol}0</span>
          <p className="text-xs text-muted-foreground text-center">No expenses recorded for this month yet.</p>
        </div>
      </Card>
    );
  }

  const legendRows = legendExpanded ? data : data.slice(0, LEGEND_PREVIEW);
  const hiddenCount = data.length - LEGEND_PREVIEW;

  return (
    <Card className="rounded-[22px] p-4">
      <h2 className="text-[13px] font-semibold">Category split</h2>
      <p className="mt-0.5 text-[11px] text-muted-foreground">Tap a slice to inspect it</p>
      <div className="mt-3 flex flex-col items-center gap-5 md:flex-row">
        <div className="w-48 h-48 relative shrink-0">
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie
                data={data}
                dataKey="value"
                nameKey="name"
                innerRadius={56}
                outerRadius={80}
                paddingAngle={2}
                cornerRadius={6}
                stroke="none"
                startAngle={90}
                endAngle={-270}
                isAnimationActive={!reduced}
                animationDuration={850}
                animationEasing="ease-out"
                activeIndex={activeIndex != null ? [activeIndex] : undefined}
                activeShape={renderActiveShape}
                onClick={handleSegmentClick}
                onMouseEnter={(_, i) => setHover(i)}
                onMouseLeave={() => setHover(null)}
              >
                {data.map((entry, i) => (
                  <Cell
                    key={i}
                    fill={entry.color}
                    fillOpacity={activeIndex == null ? 1 : i === activeIndex ? 1 : 0.3}
                    style={{ transition: 'fill-opacity 250ms ease-out' }}
                  />
                ))}
              </Pie>
            </PieChart>
          </ResponsiveContainer>

          {/* Center total / active category */}
          <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
            <motion.div
              initial={reduced ? false : { opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.5, ease: EASE, delay: reduced ? 0 : 0.25 }}
              className="relative flex flex-col items-center justify-center text-center"
            >
              <motion.div
                animate={{ opacity: activeCat ? 0 : 1 }}
                transition={{ duration: 0.18, ease: EASE }}
                className="flex flex-col items-center"
              >
                <span className="text-[10px] uppercase tracking-[0.1em] text-muted-foreground">Total</span>
                <span className="amount-lg mt-0.5 text-[18px] leading-tight">
                  <AnimatedCurrency value={total} symbol={symbol} reduced={reduced} />
                </span>
              </motion.div>
              {activeCat && (
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  transition={{ duration: 0.18, ease: EASE }}
                  className="absolute inset-0 flex flex-col items-center justify-center"
                >
                  <span className="text-[11px] text-muted-foreground max-w-[112px] truncate">{activeCat.name}</span>
                  <span className="text-base font-bold tabular-nums leading-tight">{formatCurrency(activeCat.value, symbol)}</span>
                  <span className="text-[10px] text-muted-foreground">{activePct.toFixed(1)}% of total</span>
                </motion.div>
              )}
            </motion.div>
          </div>
        </div>

        {/* Legend */}
        <motion.ul
          variants={staggerContainer(0.04)}
          initial="initial"
          animate="animate"
          className="flex-1 space-y-0.5 w-full"
        >
          {legendRows.map((c, i) => {
            const isActive = activeIndex === i;
            const pct = (c.value / total) * 100;
            return (
              <motion.li
                key={c.name}
                variants={staggerItem}
                onClick={() => setSelected((s) => (s === i ? null : i))}
                className={`flex cursor-pointer select-none items-center gap-2 rounded-xl px-2 py-1.5 text-[12.5px] transition-colors ${
                  isActive ? 'bg-muted' : 'hover:bg-muted/60'
                }`}
              >
                <span
                  className="w-2.5 h-2.5 rounded-full shrink-0 transition-opacity"
                  style={{ backgroundColor: c.color, opacity: activeIndex == null || isActive ? 1 : 0.4 }}
                />
                <span className="flex-1 truncate">{c.name}</span>
                <span className="font-medium tabular-nums">{formatCurrency(c.value, symbol)}</span>
                <span className="text-xs text-muted-foreground tabular-nums w-9 text-right">{pct.toFixed(0)}%</span>
              </motion.li>
            );
          })}
          {hiddenCount > 0 && (
            <li className="pt-1">
              <button
                onClick={() => setLegendExpanded((v) => !v)}
                className="text-xs font-medium text-primary hover:underline"
              >
                {legendExpanded ? 'Show less' : `+${hiddenCount} more`}
              </button>
            </li>
          )}
        </motion.ul>
      </div>
    </Card>
  );
}