import { useCopyFeedback } from '@/hooks/useCopyFeedback';
import { familyInviteLink } from '@/lib/inviteLink';
import { useState, useEffect } from 'react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Copy, Check, MessageCircle, Share2, Loader2, Users } from 'lucide-react';
import { fampocket } from '@/api/famPocketClient';
import { useQueryClient } from '@tanstack/react-query';

// Invite Family Member modal. On open it generates a fresh, secure invitation
// token via the backend (the inviter identity is taken from the session). The
// link is built on the client so it works on any connected domain. Copy,
// WhatsApp, and native Share are all backed by the same token.
export default function InviteMemberDialog({ open, onOpenChange, familyName }) {
  const queryClient = useQueryClient();
  const [loading, setLoading] = useState(false);
  const [link, setLink] = useState('');
  const { copy, state } = useCopyFeedback(open && link);
  const copied = state === 'done';
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);

  useEffect(() => {
    if (!open) return;
    let active = true;
    setLoading(true);
    setError('');
    setLink('');
    setPending(false);

    (async () => {
      try {
        const res = await fampocket.functions.invoke('createFamilyInvitation', {});
        const data = res?.data || {};
        if (active) {
          if (data.error) {
            setError(data.error);
          } else if (data.pending) {
            setPending(true);
            queryClient.invalidateQueries({ queryKey: ['familyInvitations'] });
          } else if (data.token) {
            setLink(familyInviteLink(data.token));
            // Refresh the invitation manager list so the new invite appears.
            queryClient.invalidateQueries({ queryKey: ['familyInvitations'] });
          }
        }
      } catch (e) {
        if (active) setError(e?.response?.data?.error || e?.message || 'Could not create invitation');
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [open]);

  const inviteText = 'Join ' + (familyName || 'our family') + ' on FamPocket: ' + link;

  const copyLink = () => copy(link);

  function shareWhatsApp() {
    if (!link) return;
    window.open(`https://wa.me/?text=${encodeURIComponent(inviteText)}`, '_blank', 'noopener');
  }

  async function nativeShare() {
    if (!link) return;
    if (navigator.share) {
      try {
        await navigator.share({
          title: 'Join our family on FamPocket',
          text: "You've been invited to join our family on FamPocket.",
          url: link,
        });
      } catch {
        /* user dismissed the share sheet */
      }
    } else {
      copyLink();
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Users className="w-5 h-5" /> Invite Family Member
          </DialogTitle>
          <DialogDescription>
            Invite someone to join your FamPocket family{familyName ? ` (${familyName})` : ''}.
          </DialogDescription>
        </DialogHeader>

        {loading ? (
          <div className="flex items-center justify-center py-10">
            <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
          </div>
        ) : error ? (
          <div role="alert" className="astra-issue p-3 rounded-lg bg-destructive/10 text-destructive text-sm">{error}</div>
        ) : pending ? (
            <div className="rounded-xl bg-muted px-4 py-4 text-sm text-muted-foreground">
              Invitation saved on this device. A secure link will be created after reconnecting.
            </div>
        ) : (
          <div className="space-y-4">
            <div className="rounded-xl bg-muted px-4 py-3 text-xs font-mono text-muted-foreground break-all">
              {link || 'Generating link...'}
            </div>
            <span role="status" className="block text-xs empty:hidden">{state === 'failed' ? 'Copy failed. Select the link above to copy manually.' : copied ? 'Link copied' : ''}</span>
            <div className="grid grid-cols-3 gap-2">
              <Button
                variant="outline"
                className="flex flex-col h-auto py-3 gap-1.5"
                onClick={copyLink}
                disabled={!link}
              >
                {copied ? <Check className="astra-check w-5 h-5 text-emerald-500" /> : <Copy className="w-5 h-5" />}
                <span className="text-xs">{copied ? 'Copied' : 'Copy Link'}</span>
              </Button>
              <Button
                variant="outline"
                className="flex flex-col h-auto py-3 gap-1.5"
                onClick={shareWhatsApp}
                disabled={!link}
              >
                <MessageCircle className="w-5 h-5 text-emerald-600" />
                <span className="text-xs">WhatsApp</span>
              </Button>
              <Button
                variant="outline"
                className="flex flex-col h-auto py-3 gap-1.5"
                onClick={nativeShare}
                disabled={!link}
              >
                <Share2 className="w-5 h-5" />
                <span className="text-xs">Share</span>
              </Button>
            </div>
            <p className="text-xs text-muted-foreground text-center">
              Anyone with this invitation link can request to join this family.
            </p>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}