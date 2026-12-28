import { useState, useEffect } from 'react';
import { Landmark, Banknote, Loader2 } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { applyBalanceDelta } from '@/lib/familyBalance';
import { useRefreshFamily } from '@/hooks/useFamilyData';
import { useToast } from '@/components/ui/use-toast';

const ACCOUNTS = [
  { value: 'bank', label: 'Bank', icon: Landmark },
  { value: 'cash', label: 'Cash', icon: Banknote },
];

// Adds money to one balance. This is NOT an expense â€” it does not affect
// monthly totals, categories, insights, or entry counts.
export default function AddMoneyDialog({ open, onOpenChange, familyGroupId, symbol }) {
  const refresh = useRefreshFamily();
  const { toast } = useToast();
  const [amount, setAmount] = useState('');
  const [account, setAccount] = useState('bank');
  const [income, setIncome] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) {
      setAmount('');
      setIncome(false);
      setAccount('bank');
    }
  }, [open]);

  async function handleSubmit() {
    const amt = parseFloat(amount);
    if (!amt || amt <= 0 || !/^\d+(?:\.\d{1,2})?$/.test(amount)) return toast({ title: 'Enter a positive amount with up to two decimals.' });
    setSaving(true);
    try {
      await applyBalanceDelta(familyGroupId, {
        ...(account === 'cash' ? { cash: amt } : { bank: amt }),
        income_date: income ? new Date().toLocaleDateString('sv-SE') : undefined,
      });
      refresh();
      onOpenChange(false);
      toast({ title: `Added ${symbol}${amt.toLocaleString('en-IN')} to ${account === 'cash' ? 'Cash' : 'Bank'}` });
    } catch (err) {
      toast({ title: err?.message || 'Could not add money', variant: 'destructive' });
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>Add Money</DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          <div>
            <Label className="mb-2">Amount</Label>
            <Input
              type="number"
              inputMode="decimal"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="0.00"
              className="text-2xl font-bold h-14"
              autoFocus
            />
          </div>
          <div>
            <Label className="mb-2">Where?</Label>
            <div className="grid grid-cols-2 gap-3">
              {ACCOUNTS.map((a) => {
                const Icon = a.icon;
                const active = account === a.value;
                return (
                  <button
                    key={a.value}
                    type="button"
                    onClick={() => setAccount(a.value)}
                    className={`flex flex-col items-center gap-1.5 rounded-2xl border p-4 transition-all ${
                      active ? 'border-primary bg-accent scale-[1.02]' : 'border-border bg-card hover:border-primary/40'
                    }`}
                  >
                    <Icon className="w-5 h-5 text-primary" />
                    <span className="text-sm font-medium">{a.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
        <label className="flex min-h-11 items-center gap-3 text-sm">
          <input type="checkbox" checked={income} onChange={e => setIncome(e.target.checked)} /> Record as income today
        </label>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={saving}>Cancel</Button>
          <Button onClick={handleSubmit} disabled={saving || !amount}>
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Add Money'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}