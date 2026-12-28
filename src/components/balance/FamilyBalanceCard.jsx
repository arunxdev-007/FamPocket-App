import { useState } from 'react';
import { Landmark, Banknote, Plus, ArrowLeftRight, Pencil } from 'lucide-react';
import { Button } from '@/components/ui/button';
import CountUp from '@/components/CountUp';
import AddMoneyDialog from './AddMoneyDialog';
import TransferDialog from './TransferDialog';
import ManageBalanceDialog from './ManageBalanceDialog';

// Shared family Bank/Cash balance overview â€” the "account" of the family.
// Independent of the Home month selector: these are current balances, not
// monthly stats. Balances are stored on the FamilyGroup and synced in realtime
// (see useFamilyGroup subscription) so every member sees the same numbers.
export default function FamilyBalanceCard({ group, isAdmin = false }) {
  const [addOpen, setAddOpen] = useState(false);
  const [transferOpen, setTransferOpen] = useState(false);
  const [manageOpen, setManageOpen] = useState(false);

  const symbol = group?.currency_symbol || '₹';
  const bank = Number(group?.bank_balance) || 0;
  const cash = Number(group?.cash_balance) || 0;
  const total = bank + cash;
  const decimals = symbol === '₹' ? 0 : 2;

  return (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between">
        <h2 className="overline">Family balance</h2>
        {isAdmin && (
          <button
            onClick={() => setManageOpen(true)}
            className="flex items-center gap-1 text-[11.5px] font-medium text-primary transition-opacity hover:opacity-80"
          >
            <Pencil className="h-3 w-3" /> Manage
          </button>
        )}
      </div>

      <div className="surface-hero relative overflow-hidden rounded-[24px] p-5">
        <div
          aria-hidden="true"
          className="glow-drift pointer-events-none absolute -right-16 -top-24 h-56 w-56 rounded-full bg-primary/30 blur-[68px]"
        />
        <div className="relative">
          <p className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-white/85">
            Total balance
          </p>
          <p className="amount-xl mt-1.5 text-[34px] text-white">
            <CountUp value={total} prefix={symbol} decimals={decimals} />
          </p>

          <div className="mt-4 grid grid-cols-2 gap-2">
            <div className="rounded-2xl border border-white/[0.07] bg-white/[0.045] px-3 py-2.5">
              <p className="flex items-center gap-1.5 text-[13px] font-medium tracking-normal text-white/85">
                <Landmark className="h-3 w-3" /> Bank
              </p>
              <p className="amount-lg mt-1 text-[16px] text-white">
                <CountUp value={bank} prefix={symbol} decimals={decimals} />
              </p>
            </div>
            <div className="rounded-2xl border border-white/[0.07] bg-white/[0.045] px-3 py-2.5">
              <p className="flex items-center gap-1.5 text-[13px] font-medium tracking-normal text-white/85">
                <Banknote className="h-3 w-3" /> Cash
              </p>
              <p className="amount-lg mt-1 text-[16px] text-white">
                <CountUp value={cash} prefix={symbol} decimals={decimals} />
              </p>
            </div>
          </div>
        </div>
      </div>

      {isAdmin && (
        <>
          <div className="grid grid-cols-2 gap-2.5">
            <Button onClick={() => setAddOpen(true)} variant="outline" className="h-10">
              <Plus className="h-4 w-4" /> Add money
            </Button>
            <Button onClick={() => setTransferOpen(true)} variant="outline" className="h-10">
              <ArrowLeftRight className="h-4 w-4" /> Transfer
            </Button>
          </div>

          <AddMoneyDialog open={addOpen} onOpenChange={setAddOpen} familyGroupId={group?.id} symbol={symbol} />
          <TransferDialog open={transferOpen} onOpenChange={setTransferOpen} familyGroupId={group?.id} symbol={symbol} bank={bank} cash={cash} />
          <ManageBalanceDialog open={manageOpen} onOpenChange={setManageOpen} familyGroupId={group?.id} symbol={symbol} bank={bank} cash={cash} />
        </>
      )}
    </div>
  );
}