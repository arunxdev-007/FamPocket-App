import { useRef, useState, useEffect } from 'react';
import { ArrowRight, Loader2 } from 'lucide-react';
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
import { formatCurrency } from '@/lib/format';

// Moves money between Bank and Cash. Total balance is unchanged. This is NOT
// an expense â€” it never appears in totals, categories, or insights.
export default function TransferDialog({ returnFocus, open, onOpenChange, familyGroupId, symbol, bank, cash }) {
  const refresh = useRefreshFamily();
  const { toast } = useToast();
  const [amount, setAmount] = useState('');
  const [from, setFrom] = useState('bank');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) {
      setAmount('');
      setFrom('bank');
    }
  }, [open]);

  const to = from === 'bank' ? 'cash' : 'bank';
  const fromLabel = from === 'bank' ? 'Bank' : 'Cash';
  const toLabel = to === 'bank' ? 'Bank' : 'Cash';

  const pending=useRef(false);
  async function handleSubmit() {
    if(pending.current)return;
    const amt = parseFloat(amount);
    if (!/^\d+(?:\.\d{1,2})?$/.test(amount)||!Number.isFinite(amt)||amt <= 0){toast({title:'Use a positive amount with up to two decimal places'});return;}
    pending.current=true;
    setSaving(true);
    try {
      await applyBalanceDelta(familyGroupId, {
        bank: from === 'bank' ? -amt : amt,
        cash: from === 'cash' ? -amt : amt,
      });
      refresh();
      onOpenChange(false);
      toast({ title: `Moved ${symbol}${amt.toLocaleString('en-IN')} from ${fromLabel} to ${toLabel}` });
    } catch (err) {
      toast({ title: err?.message || 'Could not transfer', variant: 'destructive' });
    } finally {
      pending.current=false;
      setSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-sm" onCloseAutoFocus={event => {
        if (!returnFocus?.current?.isConnected) return;
        event.preventDefault();
        returnFocus.current.focus({ preventScroll: true });
      }}>
        <DialogHeader>
          <DialogTitle>Transfer</DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          <div>
            <Label className="mb-2">From</Label>
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                aria-pressed={from === 'bank'}
                onClick={() => setFrom('bank')}
                className={`rounded-2xl border p-3 text-sm font-medium transition-all ${from === 'bank' ? 'border-primary bg-accent text-accent-foreground' : 'border-border bg-card'}`}
              >
                Bank ({formatCurrency(bank, symbol)})
              </button>
              <button
                type="button"
                aria-pressed={from === 'cash'}
                onClick={() => setFrom('cash')}
                className={`rounded-2xl border p-3 text-sm font-medium transition-all ${from === 'cash' ? 'border-primary bg-accent text-accent-foreground' : 'border-border bg-card'}`}
              >
                Cash ({formatCurrency(cash, symbol)})
              </button>
            </div>
          </div>
          <div className="flex items-center justify-center text-muted-foreground">
            <span key={from} className="astra-flow" aria-hidden="true"><ArrowRight className="w-4 h-4 rotate-90" /></span>
          </div>
          <p className="text-center text-sm text-muted-foreground">
            To <span className="font-medium text-foreground">{toLabel}</span>
          </p>
          <div>
            <Label className="mb-2">Amount</Label>
            <Input
              type="number"
              inputMode="decimal"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="0.00"
              className="text-2xl font-bold h-14"
            />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={saving}>Cancel</Button>
          <Button onClick={handleSubmit} disabled={saving || !amount}>
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Transfer'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}