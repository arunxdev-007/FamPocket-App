import { useEffect, useState } from 'react';
import { Cloud, CloudOff, Loader2, RefreshCw } from 'lucide-react';
import { synchronizeFamily } from '@/offline/syncEngine';
import { isOnline, subscribeNetworkStatus } from '@/offline/networkStatus';
import { resolveConflict, reviewConflict } from '@/offline/conflictResolver';
import { legacyPending } from '@/offline/database';
import { getPendingQueue } from '@/repositories/localRepository';

async function pendingCount() {
  return (await getPendingQueue()).length;
}

export default function SyncStatus({ familyId }) {
  const [legacy, setLegacy] = useState(false);
  const [conflict, setConflict] = useState(null);
  async function resolve(useLocal) {
    if (!confirm(useLocal ? 'Apply your change in place of the server version?' : 'Discard this pending change and use the server version?')) return;
    try {
      await resolveConflict(conflict, useLocal);
      setConflict(null);
      await refresh();
    } catch (error) { setIssue(error.message); }
  }
  const [issue, setIssue] = useState('');
  const [state, setState] = useState({ online: true, pending: 0, syncing: false, failed: false });

  async function refresh(statusOverride) {
    setState((current) => ({ ...current, syncing: true }));
    const online = statusOverride?.connected ?? await isOnline();
    const pending = await pendingCount();
    if (online && familyId) {
      const result = await synchronizeFamily(familyId);
      setState({
        online,
        pending: result.pending ?? await pendingCount(),
        syncing: false,
        failed: result.status === 'failed',
      });
    } else {
      setState({ online, pending, syncing: false, failed: false });
    }
  }

  useEffect(() => {
    legacyPending().then(setLegacy).catch(() => setLegacy(true));
    refresh().catch(() => setState(s => ({ ...s, failed: true, syncing: false })));
    const unsubscribe = subscribeNetworkStatus(() => refresh());
    const handleSyncState = (event) => {
      if (event.detail?.status === 'failed') getPendingQueue().then(q => setIssue(q.find(i => i.last_error)?.last_error || 'Check your server connection.'));
      else setIssue('');
      setState((current) => ({
        ...current,
        syncing: event.detail?.status === 'syncing',
        failed: event.detail?.status === 'failed',
        pending: event.detail?.pending ?? current.pending,
      }));
    };
    window.addEventListener('fampocket:sync-state', handleSyncState);
    const foreground = () => { if (!document.hidden) refresh().catch(() => setState(s => ({ ...s, failed: true, syncing: false }))); };
    window.addEventListener('fp:resume', foreground);
    const interval = window.setInterval(foreground, 60000);
    return () => {
      unsubscribe();
      window.removeEventListener('fampocket:sync-state', handleSyncState);
      window.removeEventListener('fp:resume', foreground);
      window.clearInterval(interval);
    };
  }, [familyId]);

  const label = state.syncing
    ? 'Syncing...'
    : !state.online
      ? 'Offline'
      : state.failed
        ? 'Sync failed'
        : state.pending > 0
          ? `${state.pending} pending`
        : 'Synced';
  const Icon = state.syncing ? Loader2 : !state.online ? CloudOff : (state.pending > 0 || state.failed) ? RefreshCw : Cloud;

  const notice = legacy && <p className="mb-3 rounded-xl border p-3 text-sm" role="alert">Older offline changes need ownership review. They remain on this device. Keep the app installed and contact your administrator.</p>;
  if (state.online && !state.failed && !state.pending) return notice || null;
  return (
    <>{notice}
    {issue === 'Expense changed on another device' && !conflict && <button className="min-h-11 text-primary" onClick={() => reviewConflict(familyId).then(setConflict).catch(err => setIssue(err.message))}>Review conflicting expense</button>}
    {conflict && <div className="mb-3 space-y-2 rounded-xl border p-4 text-sm">
      <h2 className="font-semibold">Choose an expense version</h2>
      {[conflict.item.payload, conflict.remote].map((e, i) => <p key={i}>{i ? 'Server' : 'This device'} · {e.deleted_at ? 'Deleted' : [e.date, e.category_name, e.amount, e.payment_method, e.note].filter(Boolean).join(' · ')}</p>)}
      <div className="flex flex-wrap gap-4">
        {!conflict.remote.deleted_at && <button className="min-h-11 text-primary" onClick={() => resolve(true)}>Apply my change</button>}
        <button className="min-h-11 text-primary" onClick={() => resolve(false)}>Use server version</button>
        <button className="min-h-11" onClick={() => setConflict(null)}>Later</button>
      </div>
    </div>}
    {issue && <p className="mb-2 text-sm" role="alert">{issue}</p>}<button
      type="button"
      onClick={() => refresh()}
      className="sync-strip mb-3 flex min-h-11 w-full items-center gap-2 rounded-xl bg-muted px-3 text-xs font-medium text-foreground"
      aria-label={`${label}. ${state.failed ? 'Retry sync' : 'Check connection'}`}
    >
      <Icon className={`h-3.5 w-3.5 ${state.syncing ? 'animate-spin' : ''}`} />
      <span role="status">{label}</span>
      <span className="ml-auto">{state.failed ? 'Retry sync' : 'Check connection'}</span>
    </button></>
  );
}
