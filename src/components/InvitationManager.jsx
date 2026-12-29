import { familyInviteLink } from '@/lib/inviteLink';
import { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { fampocket } from '@/api/famPocketClient';
import { Copy, Check, Trash2, UserPlus, Loader2 } from 'lucide-react';

// Only admins can manage invitation links; joined and expired ones are hidden.
function useFamilyInvitations(familyGroupId, isAdmin) {
  return useQuery({
    queryKey: ['familyInvitations', familyGroupId],
    queryFn: () =>
      fampocket.entities.FamilyInvitation.filter(
        { family_group_id: familyGroupId },
        '-created_date',
        50
      ),
    enabled: !!familyGroupId && isAdmin,
  });
}

export default function InvitationManager({ familyGroupId, isAdmin, onInvite }) {
  const { data: invitations = [], isLoading } = useFamilyInvitations(familyGroupId, isAdmin);
  const queryClient = useQueryClient();
  const [revoking, setRevoking] = useState(null);
  const [copiedId, setCopiedId] = useState(null);

  useEffect(() => {
    if (!familyGroupId || !isAdmin) return;
    const handleLocalUpdate = (event) => {
      if (!event.detail?.familyId || event.detail.familyId === familyGroupId) {
        queryClient.invalidateQueries({ queryKey: ['familyInvitations', familyGroupId] });
      }
    };
    window.addEventListener('fampocket:local-data-updated', handleLocalUpdate);
    const unsubscribe = fampocket.entities.FamilyInvitation.subscribe((event) => {
      if (event.family_id === familyGroupId && event.type === 'invitation') {
        queryClient.invalidateQueries({ queryKey: ['familyInvitations', familyGroupId] });
      }
    });
    return () => {
      window.removeEventListener('fampocket:local-data-updated', handleLocalUpdate);
      unsubscribe();
    };
  }, [familyGroupId, isAdmin, queryClient]);

  async function revoke(id) {
    if (!confirm('Revoke this invitation? The link will no longer work.')) return;
    setRevoking(id);
    try {
      const res = await fampocket.functions.invoke('revokeFamilyInvitation', { invitation_id: id });
      if (res?.data?.error) {
        alert(res.data.error);
        return;
      }
      queryClient.invalidateQueries({ queryKey: ['familyInvitations', familyGroupId] });
    } catch (e) {
      alert(e?.response?.data?.error || e?.message || 'Could not revoke');
    } finally {
      setRevoking(null);
    }
  }

  async function copyLink(token, id) {
    try { await navigator.clipboard.writeText(familyInviteLink(token)); }
    catch { window.prompt('Copy this invitation link',familyInviteLink(token)); return; }
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  }

  if (!isAdmin) return null;

  const active = invitations.filter((i) => i.status === 'pending' || i.status === 'pending_sync');

  return (
    <div>
      <div className="flex items-center justify-between mb-3">
        <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wide">
          Invitations ({active.length})
        </h2>
        {isAdmin && (
          <Button size="sm" variant="outline" onClick={onInvite} className="h-8">
            <UserPlus className="w-4 h-4 mr-1" /> Invite
          </Button>
        )}
      </div>
      {isLoading ? (
        <div className="space-y-2">
          <Skeleton className="h-16 w-full" />
          <Skeleton className="h-16 w-full" />
        </div>
      ) : active.length === 0 ? (
        <Card className="p-5 text-center text-sm text-muted-foreground">
          No active invitations. Tap Invite to create a link.
        </Card>
      ) : (
        <div className="space-y-2.5">
          {active.map((inv) => (
            <Card key={inv.id} className="p-4 flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-accent flex items-center justify-center text-primary shrink-0">
                <UserPlus className="w-4 h-4" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium truncate">
                  {inv.status === 'pending_sync'
                    ? `Invitation for ${inv.email || 'a family member'} is waiting to sync`
                    : `Invited by ${inv.invited_by_name || 'a member'}`}
                </p>
                <p className="text-xs text-muted-foreground">
                  {inv.status === 'pending_sync'
                    ? 'Secure link will be created when online'
                    : `${new Date(inv.created_date).toLocaleDateString()} Â· ${inv.role || 'member'}`}
                  {inv.expires_at
                    ? ` Â· expires ${new Date(inv.expires_at).toLocaleDateString()}`
                    : ''}
                </p>
              </div>
              <Button
                variant="ghost"
                size="icon"
                onClick={() => copyLink(inv.token, inv.id)}
                disabled={!inv.token}
                className="text-muted-foreground hover:text-primary shrink-0"
                aria-label={copiedId === inv.id ? 'Invitation link copied' : 'Copy invitation link'}
              >
                {copiedId === inv.id ? (
                  <Check className="astra-check w-4 h-4 text-emerald-500" />
                ) : (
                  <Copy className="w-4 h-4" />
                )}
              </Button>
              {isAdmin && (
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() => revoke(inv.id)}
                  disabled={revoking === inv.id}
                  className="text-muted-foreground hover:text-destructive shrink-0"
                  aria-label="Revoke invitation"
                >
                  {revoking === inv.id ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Trash2 className="w-4 h-4" />
                  )}
                </Button>
              )}
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}