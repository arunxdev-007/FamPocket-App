import { useEffect, useRef, useState } from 'react';
import { Bell, CheckCheck } from 'lucide-react';
import { Popover, PopoverTrigger, PopoverContent } from '@/components/ui/popover';
import { Skeleton } from '@/components/ui/skeleton';
import { useNotifications, useUnreadNotificationCount, useCurrentUser } from '@/hooks/useFamilyData';
import { fampocket } from '@/api/famPocketClient';
import { useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { toast } from '@/components/ui/use-toast';

function timeAgo(iso) {
  const diff = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  return `${days}d ago`;
}

export default function NotificationBell({ className = '' }) {
  const { data: user } = useCurrentUser();
  const { data: notifications = [], isLoading } = useNotifications();
  const { data: unreadCount, isError: unreadCountError } = useUnreadNotificationCount();
  const bell = useRef(null);
  const previous = useRef();
  useEffect(() => {
    const prior = previous.current;
    previous.current = unreadCount;
    if (document.documentElement.dataset.quiet==='true'||!(unreadCount > prior) || !window.matchMedia('(prefers-reduced-motion: no-preference) and (update: fast)').matches) return;
    const swing = bell.current?.animate?.(
      [0, -7, 5, -2, 0].map(deg => ({ transform: 'rotate(' + deg + 'deg)' })),
      { duration: 260, easing: 'ease-out' }
    );
    return () => swing?.cancel();
  }, [unreadCount]);

  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);

  // Mark every currently-unread notification for this user as read.
  // 1. Optimistically update the cache so the badge drops instantly.
  // 2. Persist to the database so the state survives a refresh.
  // 3. Invalidate so the authoritative list is re-fetched and stays in sync
  //    across every place the bell renders (sidebar + mobile header).
  async function markAllRead() {
    if (!Number.isFinite(unreadCount) || unreadCount <= 0 || !user?.id) return;
    const queryKey = ['notifications', user.id];
    const previous = queryClient.getQueryData(queryKey);
    const notifications = /** @type {Array<{ read: boolean }>} */ (queryClient.getQueryData(queryKey) || []);
    queryClient.setQueryData(queryKey, notifications.map((n) => (n.read ? n : { ...n, read: true })));
    queryClient.setQueryData(['unreadNotificationCount', user.id], 0);
    try {
      await fampocket.entities.Notification.markAllRead();
    } catch (error) {
      queryClient.setQueryData(queryKey, previous);
      queryClient.invalidateQueries({ queryKey: ['unreadNotificationCount', user.id] });
      toast({ title: error?.message || 'Could not mark notifications as read', variant: 'destructive' });
    }
    queryClient.invalidateQueries({ queryKey: ['notifications'] });
  }

  // Opening the notifications panel marks everything viewed as read.
  function handleOpenChange(next) {
    setOpen(next);
    if (next && Number.isFinite(unreadCount) && unreadCount > 0) markAllRead();
  }

  // Clicking a notification navigates to the relevant screen.
  function handleNotificationClick(n) {
    setOpen(false);
    if (n.type === 'family_member_joined' || n.type === 'transaction') {
      navigate('/family');
    } else {
      navigate('/');
    }
  }

  return (
    <Popover open={open} onOpenChange={handleOpenChange}>
      <PopoverTrigger asChild>
        <button
          className={`relative inline-flex items-center justify-center rounded-xl border border-border/70 bg-card transition-colors hover:bg-muted ${className}`}
          aria-label="Notifications"
        >
          <Bell ref={bell} className="w-5 h-5 origin-top" />
          {Number.isFinite(unreadCount) && unreadCount > 0 && (
            <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-destructive text-destructive-foreground text-[10px] font-bold flex items-center justify-center">
              {unreadCount > 9 ? '9+' : unreadCount}
            </span>
          )}
        </button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-80 p-0">
        <div className="flex items-center justify-between px-4 py-3 border-b border-border">
          <h3 className="text-sm font-semibold">Notifications</h3>
          {notifications.length > 0 && !unreadCount && <button className="min-h-11 text-xs" onClick={async () => {
            if (!confirm('Clear read notifications?')) return;
            try {
              await fampocket.request('/notifications/read', { method: 'DELETE' });
              queryClient.setQueryData(['notifications', user.id], []);
              await queryClient.invalidateQueries({ queryKey: ['notifications'] });
            } catch { toast({ title: 'Could not clear notifications. Check your connection.' }); }
          }}>Clear read</button>}
          {Number.isFinite(unreadCount) && unreadCount > 0 && (
            <button
              onClick={markAllRead}
              className="text-xs text-primary flex items-center gap-1 hover:underline"
            >
              <CheckCheck className="w-3.5 h-3.5" /> Mark all read
            </button>
          )}
        </div>
        {unreadCountError && (
          <p className="border-b border-border px-4 py-2 text-xs text-destructive">
            Unread notification count is unavailable.
          </p>
        )}
        <div className="max-h-80 overflow-y-auto">
          {isLoading ? (
            <div className="p-3 space-y-2">
              <Skeleton className="h-12 w-full" />
              <Skeleton className="h-12 w-full" />
            </div>
          ) : notifications.length === 0 ? (
            <div className="px-4 py-10 text-center text-sm text-muted-foreground">
              <Bell className="w-6 h-6 mx-auto mb-2 opacity-40" />
              No notifications yet
            </div>
          ) : (
            notifications.slice(0, 30).map((n) => (
              <button
                key={n.id}
                onClick={() => handleNotificationClick(n)}
                className={`w-full text-left px-4 py-3 border-b border-border last:border-0 hover:bg-accent/60 transition-colors ${n.read ? '' : 'bg-accent/40'}`}
              >
                <div className="flex items-start gap-2">
                  {!n.read && <span className="mt-1.5 w-2 h-2 rounded-full bg-primary shrink-0" />}
                  <div className="min-w-0">
                    <p className="text-sm font-medium leading-snug">{n.title}</p>
                    <p className="text-xs text-muted-foreground leading-snug mt-0.5 break-words">{n.body}</p>
                    <p className="text-[10px] text-muted-foreground mt-1">{timeAgo(n.created_date)}</p>
                  </div>
                </div>
              </button>
            ))
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}