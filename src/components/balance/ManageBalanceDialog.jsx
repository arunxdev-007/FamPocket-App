import { useState, useEffect } from 'react';
import { Loader2 } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { setFamilyBalances } from '@/lib/familyBalance';
import { useRefreshFamily } from '@/hooks/useFamilyData';
import { useToast } from '@/components/ui/use-toast';

// Sets the absolute Bank and Cash balances. Distinct from "Add Money": this
// configures the current balances (e.g. the initial starting amounts), while
// Add Money increments them.
export default function ManageBalanceDialog({ open, onOpenChange, familyGroupId, symbol, bank, cash }) {
  const refresh = useRefreshFamily();
  const { toast } = useToast();
  const [bankVal, setBankVal] = useState('');
  const [cashVal, setCashVal] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) {
      setBankVal(String(bank || 0));
      setCashVal(String(cash || 0));
    }
  }, [open, bank, cash]);

  async function handleSubmit() {
    setSaving(true);
    try {
      await setFamilyBalances(familyGroupId, bankVal, cashVal);
      refresh();
      onOpenChange(false);
      toast({ title: 'Balances updated' });
    } catch (err) {
      toast({ title: err?.message || 'Could not update balances', variant: 'destructive' });
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>Manage Balance</DialogTitle>
          <DialogDescription>Set the current Bank and Cash balances for your family.</DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div>
            <Label className="mb-2">{symbol} Bank Balance</Label>
            <Input
              type="number"
              inputMode="decimal"
              value={bankVal}
              onChange={(e) => setBankVal(e.target.value)}
              placeholder="0"
              className="h-12"
            />
          </div>
          <div>
            <Label className="mb-2">{symbol} Cash Balance</Label>
            <Input
              type="number"
              inputMode="decimal"
              value={cashVal}
              onChange={(e) => setCashVal(e.target.value)}
              placeholder="0"
              className="h-12"
            />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={saving}>Cancel</Button>
          <Button onClick={handleSubmit} disabled={saving}>
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Save'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}