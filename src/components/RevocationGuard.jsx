import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { fampocket } from '@/api/famPocketClient';

// Detects users whose family access has been revoked (removed from a family by
// an admin) and force-logs them out to the login screen. Access itself is
// revoked on the backend (family_group_id cleared -> RLS denies all family
// data); this guard turns that into an explicit logout on the client.
//
// It re-checks on mount, on every navigation, on window focus, and on a short
// interval â€” so a currently-logged-in removed user is signed out on their next
// activity, not only on a full refresh.
const CHECK_INTERVAL = 15000;

export default function RevocationGuard() {
  const location = useLocation();

  useEffect(() => {
    let cancelled = false;

    async function check() {
      try {
        const me = await fampocket.auth.me();
        if (cancelled) return;
        if (me && me.family_revoked) {
          await fampocket.auth.acknowledgeRevocation();
          // Clear the FamPocket session token and force the login screen.
          try { fampocket.auth.logout(); } catch (_) { /* best effort */ }
          window.location.href = '/login';
        }
      } catch (_) {
        // Not authenticated or transient error â€” nothing to do.
      }
    }

    check();
    const id = setInterval(check, CHECK_INTERVAL);
    const onFocus = () => check();
    window.addEventListener('focus', onFocus);
    return () => {
      cancelled = true;
      clearInterval(id);
      window.removeEventListener('focus', onFocus);
    };
  }, [location.pathname]);

  return null;
}