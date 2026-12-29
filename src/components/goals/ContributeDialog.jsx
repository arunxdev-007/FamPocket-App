import { useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

export default function ContributeDialog({ goal, symbol, open, onOpenChange, onContribute }) {
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const [sending,setSending]=useState(false)

  async function submit() {
    const amt = parseFloat(amount);
    if (sending || !amt || amt <= 0 || !Number.isFinite(amt)) return; setSending(true);
    const ok=await onContribute(amt, note.trim()); setSending(false);if(!ok)return;
    setAmount('');
    setNote('');
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Contribute to {goal?.name}</DialogTitle>
          <DialogDescription>Add to this shared savings goal.</DialogDescription>
        </DialogHeader>
        <div className="space-y-3 py-2">
          <div>
            <Label className="mb-1.5">Amount</Label>
            <div className="relative">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground">{symbol}</span>
              <Input type="number" value={amount} onChange={(e) => setAmount(e.target.value)} className="pl-7" placeholder="0" autoFocus />
            </div>
          </div>
          <div>
            <Label className="mb-1.5">Note (optional)</Label>
            <Input value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Monthly savings" />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button onClick={submit} disabled={!amount||sending||!/^\d+(?:\.\d{1,2})?$/.test(amount)||Number(amount)<=0}>Add contribution</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}