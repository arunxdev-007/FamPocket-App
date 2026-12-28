import { useState, useEffect } from 'react';
import { useNavigate, useLocation, Navigate, useSearchParams } from 'react-router-dom';
import { fampocket } from '@/api/famPocketClient';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import {
  Wallet,
  Users,
  CheckCircle2,
  AlertCircle,
  Loader2,
  ArrowRight,
  Home,
} from 'lucide-react';

// Preserves the full /join?invite=TOKEN path through the login flow. Used as
// the ProtectedRoute's unauthenticatedElement for /join: an unauthenticated
// visitor is sent to /login?returnTo=/join?invite=TOKEN, and safeReturnTo()
// keeps the invite token when they come back after sign-in.
export function JoinRedirect() {
  const location = useLocation();
  const returnTo = location.pathname + location.search;
  return <Navigate to={`/login?returnTo=${encodeURIComponent(returnTo)}`} replace />;
}

export default function JoinFamily() {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [joining, setJoining] = useState(false);
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [joinError, setJoinError] = useState('');
  const [joined, setJoined] = useState(false);

  const [searchParams] = useSearchParams();
  const token = searchParams.get('invite') || '';

  useEffect(() => {
    // Reset for every token change so stale data never lingers between links.
    setLoading(true);
    setData(null);
    setError('');
    setJoined(false);
    if (!token) {
      setError('This invitation is no longer valid.');
      setLoading(false);
      return;
    }
    let active = true;
    (async () => {
      try {
        const res = await fampocket.functions.invoke('lookupInvitationByToken', { token });
        const d = res?.data || {};
        if (active) {
          if (d.error) {
            setError(d.error);
          } else {
            setData(d);
          }
        }
      } catch (e) {
        if (active)
          setError(e?.response?.data?.error || e?.message || 'Could not load invitation');
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [token]);

  async function handleJoin() {
    setJoining(true);
    setJoinError('');
    try {
      const res = await fampocket.functions.invoke('acceptFamilyInvitation', { token });
      const d = res?.data || {};
      if (d.error) {
        setJoinError(d.error);
      } else {
        setJoined(true);
      }
    } catch (e) {
      setJoinError(e?.response?.data?.error || e?.message || 'Could not join');
    } finally {
      setJoining(false);
    }
  }

  function goToFamily() {
    // Hard redirect: the user's family membership changed server-side, so a
    // full reload guarantees fresh auth/user state (no stale onboarding bounce).
    window.location.href = '/';
  }

  // Success screen
  if (joined) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center px-5 py-10">
        <div className="w-full max-w-md text-center">
          <div className="w-16 h-16 rounded-2xl bg-emerald-500 flex items-center justify-center mb-4 mx-auto shadow-lg shadow-emerald-500/30">
            <CheckCircle2 className="w-8 h-8 text-white" />
          </div>
          <h1 className="text-2xl font-bold tracking-tight">
            You're now a member of the {data?.family_name || 'family'} family!
          </h1>
          <p className="text-sm text-muted-foreground mt-2 mb-8">
            You can start tracking expenses together now.
          </p>
          <Button className="w-full h-12" onClick={goToFamily}>
            <Home className="w-4 h-4 mr-2" /> Go to Family
          </Button>
        </div>
      </div>
    );
  }

  // Loading
  if (loading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  // Error / invalid invitation
  if (error || !data) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center px-5 py-10">
        <div className="w-full max-w-md text-center">
          <div className="w-16 h-16 rounded-2xl bg-destructive/10 flex items-center justify-center mb-4 mx-auto">
            <AlertCircle className="w-8 h-8 text-destructive" />
          </div>
          <h1 className="text-xl font-bold tracking-tight">{error || 'Invitation unavailable'}</h1>
          <Button variant="outline" className="mt-8 w-full h-12" onClick={goToFamily}>
            Go to FamPocket
          </Button>
        </div>
      </div>
    );
  }

  // Already a member of this family
  if (data.already_member) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center px-5 py-10">
        <div className="w-full max-w-md text-center">
          <div className="w-16 h-16 rounded-2xl bg-accent flex items-center justify-center mb-4 mx-auto">
            <Users className="w-8 h-8 text-primary" />
          </div>
          <h1 className="text-xl font-bold tracking-tight">
            You're already a member of this family.
          </h1>
          <p className="text-sm text-muted-foreground mt-1 mb-8">{data.family_name}</p>
          <Button className="w-full h-12" onClick={goToFamily}>
            <Home className="w-4 h-4 mr-2" /> Go to Family
          </Button>
        </div>
      </div>
    );
  }

  // Invitation already used by someone else
  if (data.status === 'joined' || data.status === 'revoked' || data.status === 'expired') {
    const messages = {
      joined: 'This invitation has already been used.',
      revoked: 'This invitation has been revoked.',
      expired: 'This invitation has expired.',
    };
    return (
      <div className="min-h-screen bg-background flex items-center justify-center px-5 py-10">
        <div className="w-full max-w-md text-center">
          <div className="w-16 h-16 rounded-2xl bg-destructive/10 flex items-center justify-center mb-4 mx-auto">
            <AlertCircle className="w-8 h-8 text-destructive" />
          </div>
          <h1 className="text-xl font-bold tracking-tight">
            {messages[data.status] || 'This invitation is no longer valid.'}
          </h1>
          {data.family_name && (
            <p className="text-sm text-muted-foreground mt-1 mb-8">{data.family_name}</p>
          )}
          <Button variant="outline" className="w-full h-12" onClick={goToFamily}>
            Go to FamPocket
          </Button>
        </div>
      </div>
    );
  }

  // Valid pending invitation
  return (
    <div className="min-h-screen bg-background flex items-center justify-center px-5 py-10">
      <div className="w-full max-w-md">
        <div className="flex flex-col items-center text-center mb-6">
          <div className="w-16 h-16 rounded-2xl bg-primary flex items-center justify-center mb-4 shadow-lg shadow-primary/30">
            <Wallet className="w-8 h-8 text-primary-foreground" />
          </div>
          <h1 className="text-2xl font-bold tracking-tight">
            You've been invited to join {data.family_name} on FamPocket.
          </h1>
          <p className="text-sm text-muted-foreground mt-2">
            Invited by {data.invited_by_name || 'a family member'}
          </p>
        </div>
        <Card className="p-5 mb-6">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-xl bg-accent flex items-center justify-center text-primary font-semibold text-lg shrink-0">
              {(data.family_name || '?')[0].toUpperCase()}
            </div>
            <div className="flex-1 min-w-0">
              <p className="font-semibold truncate">{data.family_name}</p>
              <p className="text-xs text-muted-foreground">
                Role: {data.role || 'member'}
              </p>
            </div>
          </div>
        </Card>
        {joinError && (
          <div className="mb-4 p-3 rounded-lg bg-destructive/10 text-destructive text-sm">
            {joinError}
          </div>
        )}
        <Button className="w-full h-12 font-medium" onClick={handleJoin} disabled={joining}>
          {joining ? (
            <>
              <Loader2 className="w-4 h-4 mr-2 animate-spin" /> Joining...
            </>
          ) : (
            <>
              Join Family <ArrowRight className="w-4 h-4 ml-1" />
            </>
          )}
        </Button>
      </div>
    </div>
  );
}