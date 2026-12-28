import PocketArt from '../PocketArt';
import { TrendingDown, TrendingUp } from 'lucide-react';
import CountUp from '@/components/CountUp';
import SpendSparkline from '@/components/ui-kit/SpendSparkline';

// The single most important number in the app, with its trend and history.
export default function SpendHeroCard({ label, total, symbol, delta, share, sparkValues }) {
  return (
    <div className="surface-hero spending-pocket relative overflow-hidden rounded-[24px] p-5">
      <PocketArt /><div className="relative">
        <div className="flex items-start justify-between gap-3">
          <p className="text-sm font-semibold text-white/90">{label}</p>
          
        </div>

        <p className="amount-xl mt-1 text-[clamp(1.7rem,9vw,2.75rem)] break-words text-white">
          <CountUp value={total} prefix={symbol} decimals={2} />
        </p>

        <div className="mt-6 flex flex-wrap items-center gap-x-2 gap-y-1">
          {delta !== null ? (
            <span
              className={`inline-flex items-center gap-1 rounded-full px-2 py-[3px] text-[11px] font-semibold ${
                delta <= 0 ? 'bg-black/20 text-white' : 'bg-black/20 text-white'
              }`}
            >
              {delta <= 0 ? <TrendingDown className="h-3 w-3" /> : <TrendingUp className="h-3 w-3" />}
              {Math.abs(delta).toFixed(0)}%
            </span>
          ) : (
            <span className="rounded-full bg-white/[0.06] px-2 py-[3px] text-[11px] font-medium text-white/90">
              No spend last month
            </span>
          )}
          {delta !== null && <span className="text-[11.5px] text-white/75">
            {delta !== null ? (delta <= 0 ? 'less' : 'more') : ''} vs last month
          </span>}
          {share && <span className="ml-auto text-[11.5px] text-white/90">{share}</span>}
        </div>
      </div>

      {sparkValues.some(value => value > 0) && <div className="relative -mx-1 mt-3">
        <SpendSparkline values={sparkValues} id="home-spark" />
      </div>}
    </div>
  );
}