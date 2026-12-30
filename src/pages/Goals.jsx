import { Reservoir } from '../Liquid'
import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Target, Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { SkeletonPage } from '@/components/Skeleton';
import EmptyState from '@/components/EmptyState';
import { useCurrentUser, useFamilyGroup, useFamilyMembers } from '@/hooks/useFamilyData';
import { useGoals, useContributions, useRefreshGoals } from '@/hooks/useGoalsData';
import { fampocket } from '@/api/famPocketClient';
import { formatCurrency } from '@/lib/format';
import GoalCard from '@/components/goals/GoalCard';
import GoalForm from '@/components/goals/GoalForm';
import ContributeDialog from '@/components/goals/ContributeDialog';
import PageHeader from '@/components/ui-kit/PageHeader';
import SectionHeader from '@/components/ui-kit/SectionHeader';
import ProgressBar from '@/components/ui-kit/ProgressBar';

export default function Goals() {
  const { data: user } = useCurrentUser();
  const { data: group, isLoading: groupLoading } = useFamilyGroup(user?.family_group_id);
  const { data: members = [], isLoading: membersLoading } = useFamilyMembers(user?.family_group_id);
  const { data: goals = [], isLoading: goalsLoading } = useGoals(user?.family_group_id);
  const { data: contributions = [] } = useContributions(user?.family_group_id);
  const refresh = useRefreshGoals();
  const queryClient = useQueryClient();

  const [showForm, setShowForm] = useState(false);
  const [contributeGoal, setContributeGoal] = useState(null);

  const symbol = group?.currency_symbol || '₹';
  const isAdmin = members.some((member) => member.user_id === user?.id && member.role === 'admin');
  const loading = groupLoading || membersLoading || goalsLoading;

  async function createGoal(data) {
    try {
      await fampocket.entities.Goal.create({ family_group_id: user.family_group_id, ...data });
      refresh();
      setShowForm(false);
    } catch (err) {
      alert(err?.message || 'Could not create goal');
    }
  }

  async function contribute(amount, note) {
    const fgId = user.family_group_id;
    const contributionKey = ['contributions', fgId];
    /** @type {Array<{ id: string, goal_id: string, amount: number }>|undefined} */
    const previousContributions = queryClient.getQueryData(contributionKey);
    const optimisticContribution = {
      id: `optimistic-${Date.now()}`,
      family_group_id: fgId,
      goal_id: contributeGoal.id,
      goal_name: contributeGoal.name,
      amount,
      note: note || undefined,
      date: new Date().toISOString().slice(0, 10),
      created_date: new Date().toISOString(),
      created_by_id: user?.id,
    };
    // Optimistic update: reflect the contribution instantly, roll back on failure.
    queryClient.setQueryData(contributionKey, (/** @type {Array<object>|undefined} */ old) => [
      optimisticContribution,
      ...(old || []),
    ]);
    try {
      await fampocket.entities.Contribution.create({
        family_group_id: fgId,
        goal_id: contributeGoal.id,
        goal_name: contributeGoal.name,
        amount,
        note: note || undefined,
        date: new Date().toISOString().slice(0, 10),
      });
      refresh();
      setContributeGoal(null);
      window.dispatchEvent(new CustomEvent('liquid-saved',{detail:'Contribution added'}));return true
    } catch (err) {
      queryClient.setQueryData(contributionKey, previousContributions);
      alert(err?.message || 'Could not add contribution');
    }
  }

  async function deleteGoal(goal) {
    const saved = contributions.filter((c) => c.goal_id === goal.id).reduce((s, c) => s + c.amount, 0);
    if (!confirm(`Delete "${goal.name}"?${saved > 0 ? ` ${formatCurrency(saved, symbol)} already saved will be removed from tracking.` : ''}`)) return;
    try {
      if (saved > 0) await fampocket.entities.Contribution.deleteMany({ goal_id: goal.id });
      await fampocket.entities.Goal.delete(goal.id);
      refresh();
    } catch (err) {
      alert(err?.message || 'Could not delete goal');
    }
  }

  if (loading) return <SkeletonPage />;

  const totalSaved = contributions.reduce((s, c) => s + c.amount, 0);
  const totalTarget = goals.reduce((s, g) => s + (Number(g.target_amount) || 0), 0);
  const overallPct = totalTarget > 0 ? Math.min(100, (totalSaved / totalTarget) * 100) : 0;

  return (
    <div className="space-y-5">
      <PageHeader
        title="Savings goals"
        subtitle="Save together for what matters"
        actions={
          user?.family_role!=='viewer' && goals.length > 0 && !showForm ? (
            <Button onClick={() => setShowForm(true)} className="h-9 px-3 text-[12.5px]">
              <Plus className="h-3.5 w-3.5" /> New goal
            </Button>
          ) : undefined
        }
      />

      {goals.length === 0 && !showForm ? (
        <div className="surface-card rounded-[22px]">
          <EmptyState
            icon={Target}
            title="No goals yet"
            subtitle="Create a shared target like a vacation fund and watch everyone chip in."
            action={user?.family_role!=='viewer' && <Button onClick={() => setShowForm(true)}><Plus className="w-4 h-4" /> New goal</Button>}
          />
        </div>
      ) : (
        <>
          {/* Shared pot summary */}
          {goals.length > 0 && (
            <div className="surface-card goal-head rounded-[22px] p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="overline">Saved together</p>
                  <p className="amount-xl mt-1.5 text-[28px]">{formatCurrency(totalSaved, symbol)}</p>
                  <p className="mt-1 text-[11.5px] text-muted-foreground">
                    across {goals.length} {goals.length === 1 ? 'goal' : 'goals'} · target {formatCurrency(totalTarget, symbol)}
                  </p>
                </div>
                <Reservoir pct={overallPct}/>
              </div>
              <ProgressBar className="mt-3" value={overallPct} tone="primary" height="h-2" />
            </div>
          )}

          {showForm ? (
            <GoalForm onCreate={createGoal} onCancel={() => setShowForm(false)} />
          ) : null}

          <div className="space-y-3">
            {goals.length > 0 && (
              <SectionHeader title="Your goals" subtitle={`${goals.length} active`} />
            )}
            {goals.map((g) => (
              <GoalCard
                key={g.id}
                goal={g}
                contributions={contributions}
                members={members}
                user={user}
                symbol={symbol}
                onContribute={() => setContributeGoal(g)}
                onDelete={isAdmin ? () => deleteGoal(g) : null}
              />
            ))}
          </div>
        </>
      )}

      <ContributeDialog
        goal={contributeGoal}
        symbol={symbol}
        open={!!contributeGoal}
        onOpenChange={(v) => !v && setContributeGoal(null)}
        onContribute={contribute}
      />
    </div>
  );
}