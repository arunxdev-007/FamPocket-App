import { Card } from '@/components/ui/card';
import CountUp from '@/components/CountUp';

export default function StatCard({ label, value, prefix = '', icon: Icon, accent = 'primary', decimals = 0 }) {
  const accents = {
    primary: 'bg-primary/10 text-primary',
    emerald: 'bg-emerald-100 text-emerald-600',
    amber: 'bg-amber-100 text-amber-600',
    violet: 'bg-violet-100 text-violet-600',
  };
  return (
    <Card className="p-4 border-border">
      <div className="flex items-start justify-between">
        <div>
          <p className="text-xs text-muted-foreground mb-1">{label}</p>
          <p className="text-xl font-bold tracking-tight">
            <CountUp value={value} prefix={prefix} decimals={decimals} />
          </p>
        </div>
        {Icon && (
          <div className={`w-9 h-9 rounded-xl flex items-center justify-center ${accents[accent]}`}>
            <Icon className="w-5 h-5" />
          </div>
        )}
      </div>
    </Card>
  );
}