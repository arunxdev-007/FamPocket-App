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
import {
  useCurrentUser,
  useFamilyGroup,
} from '@/hooks/useFamilyData';
import SettingRow from '@/components/settings/SettingRow';

export default function DeleteAccountDialog() {
  const { data: user } = useCurrentUser();
  const { data: group } = useFamilyGroup(user?.family_group_id);

  const [deleting, setDeleting] = useState(false);
  const isOwner = group?.created_by_id === user?.id;

  async function handleDelete() {
    if (!user?.family_group_id) return;
    setDeleting(true);
    try {
      // The server derives the user's family and distinguishes owners from members.
      const res = await fampocket.functions.invoke('deleteAccountAndFamily', {});
      const data = res?.data || {};
      if (data.error) {
        throw new Error(data.error);
      }
      window.location.replace('/login');
    } catch (err) {
      setDeleting(false);
      alert(err?.message || 'Could not delete account data. Please try again.');
    }
  }

  return (
    <SettingRow
      icon={Trash2}
      tone="danger"
      title="Delete account & family data"
      description={isOwner
        ? 'Remove the whole family group and all its expenses. This cannot be undone.'
        : 'Delete your account and expenses you added to the family. This cannot be undone.'}
      action={
        <AlertDialog>
          <AlertDialogTrigger asChild>
            <Button variant="destructive" size="sm">
              Delete
            </Button>
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle className="flex items-center gap-2">
                <AlertTriangle className="w-5 h-5 text-destructive" />
                {isOwner ? 'Delete account and family data?' : 'Delete your account?'}
              </AlertDialogTitle>
              <AlertDialogDescription>
                {isOwner ? (
                  <>
                    As the family owner, this will <strong>permanently delete</strong> the entire family
                    group <strong>&ldquo;{group?.name || 'your family'}&rdquo;</strong>, every recorded
                    expense, all categories, and remove every member. Everyone in your family will lose
                    access immediately.
                  </>
                ) : (
                  <>
                    This will <strong>permanently delete</strong> all expenses you have added to the
                    family and remove you as a member. Other members&rsquo; expenses and the family group
                    itself remain.
                  </>
                )}{' '}
                You will be signed out right away. <strong>This action cannot be undone.</strong>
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
                  'Yes, delete everything'
                )}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      }
    />
  );
}