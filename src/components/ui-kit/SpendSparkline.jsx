const W = 220;
const H = 64;

function buildPath(values) {
  if (!values || values.length < 2) return '';
  const max = Math.max(...values, 1);
  const pad = 4;
  const step = (W - pad * 2) / (values.length - 1);
  const pts = values.map((v, i) => [pad + i * step, H - pad - (Math.max(v, 0) / max) * (H - pad * 2)]);

  let d = `M ${pts[0][0]},${pts[0][1]}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p1 = pts[i], p2 = pts[i + 1];
    const c1x = (p1[0] + p2[0]) / 2, c2x = c1x;
    const c1y = p1[1], c2y = p2[1];
    d += ` C ${c1x},${c1y} ${c2x},${c2y} ${p2[0]},${p2[1]}`;
  }
  return { line: d, area: `${d} L ${pts[pts.length - 1][0]},${H} L ${pts[0][0]},${H} Z` };
}

export default function SpendSparkline({ values = [], id = 'spark' }) {
  const path = buildPath(values);
  if (!path) return null;

  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      preserveAspectRatio="none"
      className="h-16 w-full"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={`${id}-fill`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="hsl(var(--primary))" stopOpacity="0.35" />
          <stop offset="100%" stopColor="hsl(var(--primary))" stopOpacity="0" />
        </linearGradient>
        <linearGradient id={`${id}-stroke`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="hsl(var(--primary))" stopOpacity="0.55" />
          <stop offset="55%" stopColor="hsl(var(--primary))" stopOpacity="1" />
          <stop offset="100%" stopColor="hsl(45 100% 88%)" stopOpacity="1" />
        </linearGradient>
      </defs>

      <path
        d={path.area}
        fill={`url(#${id}-fill)`}
      />
      <path
        key={path.line}
        d={path.line}
        fill="none"
        stroke={`url(#${id}-stroke)`}
        strokeWidth={2}
        strokeLinecap="round"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}