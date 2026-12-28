import PocketArt from '@/components/PocketArt';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Users, ArrowRight } from 'lucide-react';
import { fampocket } from '@/api/famPocketClient';
import { useCurrentUser, useRefreshFamily } from '@/hooks/useFamilyData';
import SegmentedControl from '@/components/ui-kit/SegmentedControl';

const CURRENCIES = [
  { c: 'INR', s: '₹' },
  { c: 'USD', s: '$' },
  { c: 'EUR', s: '€' },
  { c: 'GBP', s: '£' },
];

export default function Onboarding() {
  const navigate = useNavigate();
  const { data: user } = useCurrentUser();
  const refresh = useRefreshFamily();
  const [mode, setMode] = useState('create');
  const [familyName, setFamilyName] = useState('');
  const [inviteCode, setInviteCode] = useState('');
  const [currency, setCurrency] = useState('INR');
  const [symbol, setSymbol] = useState('₹');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function handleCreate() {
    setError('');
    if (!familyName.trim()) {
      setError('Give your family a name');
      return;
    }
    setBusy(true);
    try {
      const group = await fampocket.entities.FamilyGroup.create({
        name: familyName.trim(),
        currency,
        currency_symbol: symbol,
        monthly_budget: 0,
        created_by_id: user.id,
      });
      await refresh();
      navigate('/', { replace: true });
    } catch (err) {
      setError(err?.message || 'Could not create family');
    } finally {
      setBusy(false);
    }
  }

  async function handleJoin() {
    setError('');
    if (!inviteCode.trim()) {
      setError('Enter an invite code');
      return;
    }
    setBusy(true);
    try {
      const res = await fampocket.functions.invoke('lookupFamilyByInviteCode', { invite_code: inviteCode.trim().toUpperCase() });
      const group = res?.data;
      if (!group || group.error || !group.id) {
        setError(group?.error || 'No family found with that code');
        setBusy(false);
        return;
      }
      await refresh();
      navigate('/', { replace: true });
    } catch (err) {
      setError(err?.message || 'Could not join family');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-background px-5 py-10">
      <div aria-hidden="true" className="pointer-events-none absolute inset-0">
        <div className="absolute -left-32 -top-32 h-[420px] w-[420px] rounded-full bg-primary/[0.10] blur-[110px]" />
        <div className="absolute -right-32 bottom-0 h-[360px] w-[360px] rounded-full bg-[hsl(var(--chart-3)/0.08)] blur-[120px]" />
      </div>

      <div className="auth-panel relative w-full max-w-[420px]">
        <div className="mb-7 flex flex-col items-center text-center">
          <div className="w-24 mb-3"><PocketArt /></div>
          <h1 className="text-[26px] font-bold leading-tight tracking-[-0.025em]">Welcome to FamPocket</h1>
          <p className="mt-1.5 text-[13px] leading-snug text-muted-foreground">
            Create a family or join one to start tracking expenses.
          </p>
        </div>

        <SegmentedControl
          className="mb-5"
          options={[
            { value: 'create', label: 'Create family' },
            { value: 'join', label: 'Join with code' },
          ]}
          value={mode}
          onChange={setMode}
        />

        {mode === 'create' ? (
          <div className="surface-card space-y-4 rounded-[24px] p-5">
            <div>
              <Label className="mb-2 text-[12px] text-muted-foreground">Family name</Label>
              <Input value={familyName} onChange={(e) => setFamilyName(e.target.value)} placeholder="The Sharmas" />
            </div>
            <div>
              <Label className="mb-2 text-[12px] text-muted-foreground">Currency</Label>
              <div className="grid grid-cols-4 gap-2">
                {CURRENCIES.map((cur) => {
                  const active = currency === cur.c;
                  return (
                    <button
                      key={cur.c}
                      type="button"
                      onClick={() => {
                        setCurrency(cur.c);
                        setSymbol(cur.s);
                      }}
                      aria-pressed={active}
                      className={`press flex flex-col items-center gap-1 rounded-xl border py-2.5 transition-all ${
                        active ? 'border-primary/60 bg-primary/10 text-primary' : 'border-border/70 text-muted-foreground hover:bg-muted'
                      }`}
                    >
                      <span className="text-[15px] font-semibold leading-none">{cur.s}</span>
                      <span className="text-[10px] font-medium uppercase tracking-wide">{cur.c}</span>
                    </button>
                  );
                })}
              </div>
            </div>
            {error && <p className="text-[12px] font-medium text-destructive">{error}</p>}
            <Button className="h-12 w-full" onClick={handleCreate} disabled={busy}>
              {busy ? 'Creating…' : 'Create family'} <ArrowRight className="h-4 w-4" />
            </Button>
          </div>
        ) : (
          <div className="surface-card space-y-4 rounded-[24px] p-5">
            <div>
              <Label className="mb-2 text-[12px] text-muted-foreground">Invite code</Label>
              <Input
                value={inviteCode}
                onChange={(e) => setInviteCode(e.target.value.toUpperCase())}
                placeholder="ABC123"
                className="text-center font-mono text-[17px] font-semibold tracking-[0.2em]"
              />
            </div>
            {error && <p className="text-[12px] font-medium text-destructive">{error}</p>}
            <Button className="h-12 w-full" onClick={handleJoin} disabled={busy}>
              {busy ? 'Joining…' : 'Join family'} <Users className="h-4 w-4" />
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}