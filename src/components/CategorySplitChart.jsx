import { useEffect, useMemo, useState, useId, useRef, useLayoutEffect } from 'react';
import './insightsCharts.css';
import { Card } from '@/components/ui/card';
import { formatCurrency } from '@/lib/format';

// Shows only this many legend rows by default; the rest live behind a toggle so
// the card stays compact when a family has many categories.
const LEGEND_PREVIEW = 6;

function colorFor(entry, i) {
  return i < 2 ? `hsl(var(--chart-${i + 1}))` : entry.color || 'hsl(var(--chart-3))';
}

// Use the same percentages for the arc and legend. The wider transparent stroke
// is a stationary hit target so lifting a segment cannot retrigger pointer entry.
function SpendingRing({ data, total, active, select, preview }) {
  const arcs = useMemo(() => {
    let start = 0;
    return data.map((entry, i) => {
      const percent = entry.value / total * 100;
      const offset = -start;
      start += percent;
      return {
        id: entry.id,
        stroke: colorFor(entry, i),
        geometry: {
          cx: 96, cy: 96, r: 68, fill: 'none', pathLength: 100,
          strokeDasharray: percent + ' 100', strokeDashoffset: offset,
        },
      };
    });
  }, [data, total]);

  return (
    <svg viewBox="0 0 192 192" className="astra-ring" onPointerLeave={() => preview(null)}>
      <g transform="rotate(-90 96 96)">
        {arcs.map(({ id, stroke, geometry }, i) => (
          <circle key={id} {...geometry} stroke={stroke} strokeWidth={24}
            className="ring-slice" data-active={active === i}
            opacity={active == null || active === i ? 1 : 0.38} />
        ))}
        {arcs.map(({ id, geometry }, i) => (
          <circle key={id} {...geometry} stroke="transparent" strokeWidth={44}
            className="recharts-sector cursor-pointer" onClick={event => select(event, i)}
            onPointerEnter={event => { if (event.pointerType === 'mouse') preview(i); }} />
        ))}
      </g>
    </svg>
  );
}

export default function CategorySplitChart({ expenses=[], data, symbol = '₹', monthKey }) {
  const [choice, choose] = useState(null);
  const index = data.findIndex(c=>c.id===choice)
  const selected = index<0 ? null : index
  const panelId = useId();
  const legend = useRef(null);
  const heading = useRef(null);
  const focusDetails = useRef(false);
  const category = data[index];
  const matches = useMemo(() => category
    ? expenses.filter(e => e.category_id === category.id) : [], [expenses, category]);
  const [hover, setHover] = useState(null);
  const [legendExpanded, setLegendExpanded] = useState(false);

  const total = useMemo(() => data.reduce((s, c) => s + c.value, 0), [data]);
  const hasData = data.length > 0 && total > 0;

  useEffect(() => {
    choose(null);
    setHover(null);
    setLegendExpanded(false);
  }, [monthKey]);

  useEffect(() => {
    if (choice != null && index < 0) choose(null);
  }, [choice, index]);

  useLayoutEffect(() => {
    if (focusDetails.current && heading.current) {
      heading.current.focus({ preventScroll: true });
      heading.current.scrollIntoView({ block: 'center', behavior: 'instant' });
    }
    focusDetails.current = false;
  }, [choice]);

  function dismiss() {
    const trigger = legend.current?.querySelector('[aria-pressed=true]');
    choose(null);
    setHover(null);
    trigger?.focus({ preventScroll: true });
    trigger?.scrollIntoView({ block: 'center', behavior: 'instant' });
  }

  function handleSegmentClick(_, i) {
    if (i === selected) return dismiss();
    if (!data[i]) return;
    if (i >= LEGEND_PREVIEW) setLegendExpanded(true);
    setHover(null);
    focusDetails.current = true;
    choose(data[i].id);
  }

  function moveFocus(event) {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    if (event.key === 'Escape' && category) { event.preventDefault(); dismiss(); return; }
    const buttons = Array.from(legend.current.querySelectorAll('button[aria-pressed]'));
    const i = buttons.indexOf(event.target);
    if (i === -1) return;
    const next = { ArrowDown: i+1, ArrowRight: i+1, ArrowUp: i-1, ArrowLeft: i-1,
      Home: 0, End: buttons.length-1 }[event.key];
    if (!Number.isInteger(next)) return;
    event.preventDefault();
    const button = buttons[(next + buttons.length) % buttons.length];
    button.focus({ preventScroll: true });
    button.scrollIntoView({ block: 'nearest', behavior: 'instant' });
  }

  const activeIndex = selected ?? (data[hover] ? hover : null);
  const activeCat = activeIndex != null ? data[activeIndex] : null;
  const activePct = activeCat ? (activeCat.value / total) * 100 : 0;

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
      <p className="mt-0.5 text-[11px] text-muted-foreground">Select a category to see its transactions</p>
      <div className="mt-3 flex flex-col items-center gap-5 md:flex-row">
        <div aria-hidden="true" className="w-48 h-48 relative shrink-0">
          <SpendingRing data={data} total={total} active={activeIndex}
            select={handleSegmentClick} preview={setHover} />

          {/* Center total / active category */}
          <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
            {activeCat ? (
              <div className="flex flex-col items-center text-center">
                <span className="text-[11px] text-muted-foreground max-w-[106px] truncate">{activeCat.name}</span>
                <span className="max-w-[106px] break-all text-base font-bold tabular-nums leading-tight">{formatCurrency(activeCat.value, symbol)}</span>
                <span className="text-[10px] text-muted-foreground">{activePct.toFixed(1)}% of total</span>
              </div>
            ) : (
              <>
                <span className="text-[10px] uppercase tracking-[0.1em] text-muted-foreground">Total</span>
                <span className="amount-lg mt-0.5 max-w-[106px] break-all text-center leading-tight">{formatCurrency(total, symbol)}</span>
              </>
            )}
          </div>
        </div>

        <ul ref={legend} onKeyDown={moveFocus} aria-label={'Spending by category, total ' + formatCurrency(total, symbol)} className="drill-legend flex-1 space-y-0.5 w-full">
          {legendRows.map((c, i) => {
            const isActive = activeIndex === i;
            const pct = (c.value / total) * 100;
            return (
              <li key={c.id}>
                <button type="button" aria-pressed={selected === i}
                aria-expanded={selected === i} aria-controls={panelId}
                onPointerEnter={event => { if (event.pointerType === 'mouse' && !category) setHover(i); }}
                onPointerLeave={() => setHover(null)}
                onFocus={() => { if (!category) setHover(i); }}
                onBlur={() => setHover(null)}
                onClick={event => handleSegmentClick(event, i)}
                className={`flex min-h-11 w-full text-left cursor-pointer select-none items-center gap-2 rounded-xl px-2 py-1.5 text-[12.5px] transition-colors ${
                  isActive ? 'bg-muted' : 'hover:bg-muted/60'
                }`}
              >
                <span
                  className="w-2.5 h-2.5 rounded-full shrink-0 transition-opacity"
                  style={{ backgroundColor:colorFor(c, i), opacity: activeIndex == null || isActive ? 1 : 0.4 }}
                />
                <span className="flex-1 truncate">{c.name}</span>
                <span className="font-medium tabular-nums">{formatCurrency(c.value, symbol)}</span>
                <span className="text-xs text-muted-foreground tabular-nums w-9 text-right">{pct.toFixed(0)}%</span>
                </button>
              </li>
            );
          })}
          {hiddenCount > 0 && (
            <li className="pt-1">
              <button
                aria-expanded={legendExpanded}
                onClick={() => {
                  if (legendExpanded && index >= LEGEND_PREVIEW) choose(null);
                  setLegendExpanded(v => !v);
                }}
                className="text-xs font-medium text-primary hover:underline"
              >
                {legendExpanded ? 'Show less' : `+${hiddenCount} more`}
              </button>
            </li>
          )}
        </ul>
      </div>
      <section id={panelId} hidden={!category} aria-labelledby={category ? panelId+'-title' : undefined}
        onKeyDown={event => {
          if (event.key === 'Escape') { event.preventDefault(); dismiss(); }
        }}>
        {category && <div className="drill fold">
          <h3 ref={heading} tabIndex={-1} id={panelId+'-title'}>
            {category.name} · {formatCurrency(category.value, symbol)}
            <small>{matches.length} matching {matches.length === 1 ? 'expense' : 'expenses'}</small>
          </h3>
          <button type="button" className="return-category" onClick={dismiss}>Back to categories</button>
          <ol>{matches.map(e => <li key={e.id}>
            <span>{e.note || e.category_name}<small>{e.date}</small></span>
            <b>{formatCurrency(e.amount, symbol)}</b>
          </li>)}</ol>
        </div>}
      </section>
    </Card>
  );
}
