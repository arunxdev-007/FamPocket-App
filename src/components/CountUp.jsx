// Show the exact amount on the first frame, including after a filter change.
export default function CountUp({ value, prefix = '', decimals = 0 }) {
  const formatted = (Number(value) || 0).toLocaleString('en-IN', {
    minimumFractionDigits: decimals, maximumFractionDigits: decimals
  });
  return <span key={formatted} className="money-change">{prefix}{formatted}</span>;
}
