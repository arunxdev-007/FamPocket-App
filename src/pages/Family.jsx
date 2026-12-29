import { Activity } from '../Liquid'
import { useCopyFeedback } from '@/hooks/useCopyFeedback';
import { familyInviteLink } from '@/lib/inviteLink';
import { getPendingQueue } from '@/repositories/localRepository';
import { useState } from 'react';
import { UserPlus, Copy, Check, Crown, Trash2, Mail } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { SkeletonPage } from '@/components/Skeleton';
import InviteMemberDialog from '@/components/InviteMemberDialog';
import InvitationManager from '@/components/InvitationManager';
import FamilyBalanceCard from '@/components/balance/FamilyBalanceCard';
import { fampocket } from '@/api/famPocketClient';
import { useCurrentUser, useFamilyGroup, useFamilyMembers, useExpenses, useRefreshFamily } from '@/hooks/useFamilyData';
import { formatCurrency, inCurrentMonth } from '@/lib/format';
import PageHeader from '@/components/ui-kit/PageHeader';
import SectionHeader from '@/components/ui-kit/SectionHeader';

export default function Family() {
  const { data: user } = useCurrentUser();
  const { data: group, isLoading } = useFamilyGroup(user?.family_group_id);
  const { data: members = [] } = useFamilyMembers(user?.family_group_id);
  const { data: expenses = [] } = useExpenses(user?.family_group_id);
  const refresh = useRefreshFamily();
  const { copy, state } = useCopyFeedback(group?.invite_code);
  const copied = state === 'done';
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviting, setInviting] = useState(false);
  const [inviteMsg, setInviteMsg] = useState('');
  const [inviteOpen, setInviteOpen] = useState(false);

  const symbol = group?.currency_symbol || '₹';
  const isAdmin = members.some((member) => member.user_id === user?.id && member.role === 'admin');

  const memberStats = members.map((m) => {
    const mine = expenses.filter((e) => e.created_by_id === m.user_id);
    const monthTotal = mine.filter((e) => inCurrentMonth(e.date)).reduce((s, e) => s + e.amount, 0);
    return { ...m, monthTotal, count: mine.length };
  });

  async function leave() {
    if ((await getPendingQueue()).length) return alert('Sync pending changes before leaving.');
    if (!confirm('Leave this family? Your shared transactions will stay with the family.')) return;
    try {
      await fampocket.request('/families/leave', { method: 'POST', body: '{}' });
      location.assign('/onboarding');
    } catch (error) { alert(error.message); }
  }
  async function changeRole(member, role) {
    if (!confirm(`Change ${member.user_name} to ${role}?`)) return;
    try {
      await fampocket.request('/family-members/' + member.id, { method: 'PATCH', body: JSON.stringify({ role }) });
      await refresh();
    } catch (error) { alert(error.message); }
  }
  async function handleInvite() {
    setInviteMsg('');
    if (!inviteEmail.trim()) return;
    setInviting(true);
    try {
      const res = await fampocket.functions.invoke('sendFamilyInvite', { email: inviteEmail.trim() });
      const data = res?.data || {};
      if (data.error) {
        setInviteMsg(data.error);
        return;
      }
      if (data.pending) {
        setInviteMsg(`Invitation for ${inviteEmail.trim()} will be created when the device reconnects.`);
        setInviteEmail('');
        return;
      }
      const link = familyInviteLink(data.token);
      setInviteMsg(`Invitation link created for ${inviteEmail.trim()}. Share this link with them: ${link}`);
      setInviteEmail('');
    } catch (err) {
      setInviteMsg(err?.response?.data?.error || err?.message || 'Could not send invite');
    } finally {
      setInviting(false);
    }
  }

  async function removeMember(m) {
    if (!confirm(`Remove ${m.user_name} from the family? They will immediately lose access to this family.`)) return;
    try {
      const res = await fampocket.functions.invoke('removeFamilyMember', { member_id: m.id });
      const data = res?.data || {};
      if (data.error) {
        alert(data.error);
        return;
      }
      refresh();
    } catch (err) {
      alert(err?.response?.data?.error || err?.message || 'Could not remove member');
    }
  }

  if (isLoading) return <SkeletonPage />;

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow={group?.name}
        title="Family"
        subtitle="Manage your family finances together"
        actions={isAdmin ? (
          <Button size="icon" onClick={() => setInviteOpen(true)} aria-label="Invite member">
            <UserPlus className="h-4 w-4" />
          </Button>
        ) : undefined}
      />

      {/* Shared Bank / Cash account */}
      <FamilyBalanceCard group={group} isAdmin={isAdmin} />

      {/* Invite */}
      {isAdmin && <div className="surface-card rounded-[22px] p-4">
        <SectionHeader title="Invite to family" subtitle={'Share a code or create a private link'} />

        <div className="mt-3 flex items-stretch gap-2">
          <div className="flex min-w-0 flex-1 items-center justify-center rounded-xl border border-border/70 bg-muted/40 px-3 py-3">
            <span className="select-all truncate font-mono text-[19px] font-bold tracking-[0.18em] text-foreground">
              {group?.invite_code}
            </span>
          </div>
          <button
            type="button"
            onClick={() => copy(group?.invite_code)}
            disabled={!group?.invite_code || state === 'busy'}
            aria-label="Copy invite code"
            className="press flex w-12 shrink-0 items-center justify-center rounded-xl border border-border/70 bg-card transition-colors hover:bg-muted"
          >
            {copied ? <Check className="astra-check h-5 w-5 text-emerald-400" /> : <Copy className="h-5 w-5 text-muted-foreground" />}
          </button>
        </div>
        <p role="status" className="mt-2 text-xs text-muted-foreground">
          {state === 'failed' ? 'Could not copy. Select the code above to copy manually.' : state === 'busy' ? 'Copying…' : copied ? 'Copied to clipboard' : 'Anyone with this code can join your family.'}
        </p>

        {isAdmin && (
          <div className="mt-4 border-t border-border/60 pt-4">
            <p className="flex items-center gap-1.5 text-[12px] font-medium">
              <Mail className="h-3.5 w-3.5 text-muted-foreground" /> Limit a link to one email address
            </p>
            <div className="mt-2 flex gap-2">
              <Input
                type="email"
                value={inviteEmail}
                onChange={(e) => setInviteEmail(e.target.value)}
                placeholder="name@email.com"
                className="min-w-0 flex-1"
              />
              <Button onClick={handleInvite} disabled={inviting} className="shrink-0">
                {inviting ? 'Creating...' : 'Create link'}
              </Button>
            </div>
            {inviteMsg && <p className="mt-2 break-words text-[11px] leading-snug text-muted-foreground">{inviteMsg}</p>}
          </div>
        )}
      </div>}

      {/* Pending invitations */}
      {<InvitationManager
        familyGroupId={user?.family_group_id}
        isAdmin={isAdmin}
        onInvite={() => setInviteOpen(true)}
      />}

      {/* Members */}
      <div className="space-y-2.5">
        <SectionHeader
          title="Family members"
          subtitle={`${members.length} ${members.length === 1 ? 'person' : 'people'} sharing this pocket`}
        />
        <div className="surface-card rounded-[22px] p-2">
          {memberStats.map((m) => (
            <div key={m.user_id} className="flex items-center gap-3 rounded-2xl px-2 py-2.5 transition-colors hover:bg-muted/40">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-white/[0.06] bg-primary/10 text-[14px] font-semibold text-primary">
                {(m.user_name || '?')[0].toUpperCase()}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <p className="truncate text-[13.5px] font-medium">{m.user_name}</p>
                  {m.role === 'admin' && <Crown className="h-3.5 w-3.5 shrink-0 text-amber-400" />}
                </div>
                <p className="truncate text-[11px] text-muted-foreground">{m.user_email || m.role}</p>
                {isAdmin && m.user_id !== user?.id && m.user_id !== group?.created_by_id &&
                  <select className="h-11 max-w-full bg-card text-sm" value={m.role} aria-label={`Role for ${m.user_name}`} onChange={event => changeRole(m, event.target.value)}>
                    <option value="admin">Admin</option><option value="member">Member</option><option value="viewer">Viewer</option>
                  </select>}
              </div>
              <div className="shrink-0 text-right">
                <p className="amount-lg text-[13px]">{formatCurrency(m.monthTotal, symbol)}</p>
                <p className="text-[10px] text-muted-foreground">this month</p>
              </div>
              {isAdmin && m.user_id !== user?.id && (
                <button
                  type="button"
                  onClick={() => removeMember(m)}
                  aria-label={`Remove ${m.user_name}`}
                  className="press flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-muted-foreground/60 transition-colors hover:bg-destructive/10 hover:text-destructive"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          ))}
        </div>
      </div>

      {group?.created_by_id && group.created_by_id !== user?.id && <Button variant="outline" onClick={leave}>Leave family</Button>}
      {isAdmin && <InviteMemberDialog open={inviteOpen} onOpenChange={setInviteOpen} familyName={group?.name} />}
      <Activity expenses={expenses} members={members} symbol={symbol}/>
    </div>
  );
}