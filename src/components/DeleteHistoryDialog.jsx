import { useState } from 'react';
import { Trash2, AlertTriangle, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  AlertDialog,
  AlertDialogTrigger,
  AlertDialogContent,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogCancel,
  AlertDialogAction,
} from '@/components/ui/alert-dialog';
import { fampocket } from '@/api/famPocketClient';
import { useRefreshFamily } from '@/hooks/useFamilyData';
import { useToast } from '@/components/ui/use-toast';
import SettingRow from '@/components/settings/SettingRow';

// Two-step destructive confirmation for deleting the current user's own
// transaction history only. Deletion is enforced server-side by the
// deleteMyHistory backend function, which derives the user from the session
// and scopes deletes to created_by_id â€” so it can never touch another
// member's expenses.
export default function DeleteHistoryDialog() {
  const refresh = useRefreshFamily();
  const { toast } = useToast();
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState(1);
  const [deleting, setDeleting] = useState(false);

  function reset() {
    setStep(1);
    setDeleting(false);
  }

  async function handleDelete() {
    setDeleting(true);
    try {
      const res = await fampocket.functions.invoke('deleteMyHistory', {});
      const data = res?.data || {};
      if (data.error) {
        throw new Error(data.error);
      }
      refresh();
      setOpen(false);
      reset();
      toast({
        title: 'All your transaction history has been deleted.',
      });
    } catch (err) {
      setDeleting(false);
      toast({
        title: err?.message || 'Could not delete history. Please try again.',
        variant: 'destructive',
      });
    }
  }

  return (
    <SettingRow
      icon={Trash2}
      tone="danger"
      title="Delete my history"
      description="Permanently remove every expense you've added. Your account and family stay."
      action={
        <AlertDialog
          open={open}
          onOpenChange={(o) => {
            setOpen(o);
            if (!o) reset();
          }}
        >
          <AlertDialogTrigger asChild>
            <Button variant="ghost" size="sm" className="text-destructive hover:bg-destructive/10 hover:text-destructive">
              Delete
            </Button>
          </AlertDialogTrigger>
          <AlertDialogContent>
            {step === 1 ? (
              <>
                <AlertDialogHeader>
                  <AlertDialogTitle className="flex items-center gap-2">
                    <AlertTriangle className="w-5 h-5 text-destructive" />
                    Delete all your transaction history?
                  </AlertDialogTitle>
                  <AlertDialogDescription>
                    All of your expenses and transaction history will be permanently deleted. This cannot be undone.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel disabled={deleting}>Cancel</AlertDialogCancel>
                  <AlertDialogAction
                    onClick={(e) => {
                      e.preventDefault();
                      setStep(2);
                    }}
                  >
                    Continue
                  </AlertDialogAction>
                </AlertDialogFooter>
              </>
            ) : (
              <>
                <AlertDialogHeader>
                  <AlertDialogTitle className="flex items-center gap-2">
                    <AlertTriangle className="w-5 h-5 text-destructive" />
                    Are you absolutely sure?
                  </AlertDialogTitle>
                  <AlertDialogDescription>
                    This will permanently delete every expense you have added to your family. Other
                    family members&rsquo; expenses, the family group, your account, and your membership are
                    not affected. <strong>This cannot be undone.</strong>
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel disabled={deleting}>Cancel</AlertDialogCancel>
                  <AlertDialogAction
                    onClick={(e) => {
                      e.preventDefault();
                      handleDelete();
                    }}
                    disabled={deleting}
                    className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                  >
                    {deleting ? (
                      <>
                        <Loader2 className="w-4 h-4 mr-2 animate-spin" /> Deleting&hellip;
                      </>
                    ) : (
                      'Delete Everything'
                    )}
                  </AlertDialogAction>
                </AlertDialogFooter>
              </>
            )}
          </AlertDialogContent>
        </AlertDialog>
      }
    />
  );
}