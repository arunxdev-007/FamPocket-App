import SectionHeader from '@/components/ui-kit/SectionHeader';
import ProgressBar from '@/components/ui-kit/ProgressBar';
import { formatCurrency, monthFullLabel } from '@/lib/format';

// Per-member split of the month â€” who spent what, relative to the family total.
export default function MemberBreakdown({ members = [], familyTotal = 0, symbol = '₹', month }) {
  return (
    <div className="space-y-2.5">
      <SectionHeader
        title="Member breakdown"
        subtitle={`${monthFullLabel(month)} Â· ${formatCurrency(familyTotal, symbol)} total`}
      />
      {members.map((m) => {
        const pct = familyTotal > 0 ? (m.total / familyTotal) * 100 : 0;
        return (
          <div key={m.user_id} className="surface-card motion-card rounded-[20px] p-3.5">
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-white/[0.06] bg-primary/10 text-[12.5px] font-semibold text-primary">
                {(m.user_name || '?')[0].toUpperCase()}
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-[13px] font-medium">{m.user_name}</p>
                <p className="text-[11px] capitalize text-muted-foreground">{m.role}</p>
              </div>
              <div className="text-right">
                <p className="amount-lg text-[13.5px]">{formatCurrency(m.total, symbol)}</p>
                <p className="text-[10.5px] text-muted-foreground">{pct.toFixed(0)}% of total</p>
              </div>
            </div>
            <ProgressBar
              className="mt-2.5"
              value={pct}
              height="h-1.5"
              tone={pct > 45 ? 'primary' : 'neutral'}
            />
          </div>
        );
      })}
    </div>
  );
}