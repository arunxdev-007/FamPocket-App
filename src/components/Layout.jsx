import { NavLink, useNavigate, useLocation, useNavigationType } from 'react-router-dom';
import { Wallet } from 'lucide-react';
import { useCurrentUser } from '@/hooks/useFamilyData';
import ThemeModeButton from '@/components/ThemeModeButton';
import NotificationBell from '@/components/NotificationBell';
import AnimatedOutlet from '@/components/AnimatedOutlet';
import SpotlightBottomNav, { navItems } from '@/components/SpotlightBottomNav';
import { useEffect, useRef } from 'react';
import { getDisplayName } from '@/lib/displayName';
import SyncStatus from '@/components/SyncStatus';

export default function Layout() {
  const { data: user, isLoading } = useCurrentUser();
  const navigate = useNavigate();
  const location = useLocation();
  const navigation = useNavigationType();
  const previous = useRef(null);
  const opener = useRef(null);

  // Restore only on a genuine return to the exact Add launcher history entry.
  // Never move focus away from a dialog, a newly focused field or a deep link.
  useEffect(() => {
    const last = previous.current;
    previous.current = location;
    if (location.pathname === '/add-expense') {
      opener.current = location.state?.returnTab === last?.pathname ? last?.key : null;
      return;
    }
    const restore = navigation === 'POP' && opener.current === location.key;
    opener.current = null;
    if (!restore || document.activeElement !== document.body) return;
    const buttons = document.querySelectorAll('[data-expense-launcher], .astra-add');
    const visible = Array.from(buttons).find(button => button.getClientRects().length);
    visible?.focus({ preventScroll: true });
  }, [location, navigation]);

  useEffect(() => {
    if (!isLoading && user && !user.family_group_id) {
      navigate('/onboarding', { replace: true });
    }
  }, [isLoading, user, navigate]);

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-muted border-t-primary" />
      </div>
    );
  }

  if (!user || !user.family_group_id) {
    return null;
  }

  const isSubRoute = ['/add-expense', '/edit-expense'].some((p) => location.pathname.startsWith(p));
  const isAssistantRoute = location.pathname.startsWith('/assistant');
  const showFab = user.family_role !== 'viewer' && !isSubRoute && !isAssistantRoute;
  const showBottomNav = !isSubRoute;
  const displayName = getDisplayName(user);

  return (
    <div onPointerDown={e=>{
      const button=e.target.closest('button,a')
      if(!button||document.documentElement.dataset.quiet==='true')return
      const b=button.getBoundingClientRect()
      button.style.setProperty('--shine',(e.clientX-b.left)+'px '+(e.clientY-b.top)+'px')
    }} className={`astra-shell relative min-h-screen bg-background ${showBottomNav ? 'pb-24 md:pb-0' : ''}`}>
      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-[236px] flex-col border-r border-white/[0.05] bg-[hsl(var(--card)/0.55)] px-3.5 py-6 backdrop-blur-xl md:flex">
        <div className="flex items-center gap-2.5 px-2 pb-7">
          <div className="rounded-xl bg-primary p-2 text-primary-foreground"><Wallet size={22} /></div>
          <div className="min-w-0">
            <p className="truncate text-[15px] font-bold leading-none tracking-tight">FamPocket</p>
            <p className="mt-1 truncate text-[10.5px] uppercase tracking-[0.1em] text-muted-foreground">
              Family finance
            </p>
          </div>
        </div>

        <nav className="flex flex-col gap-0.5">
          {navItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                `group relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-[13px] font-medium transition-colors ${
                  isActive
                    ? 'bg-primary/[0.10] text-primary'
                    : 'text-muted-foreground hover:bg-muted/70 hover:text-foreground'
                }`
              }
            >
              {({ isActive }) => (
                <>
                  {isActive && (
                    <span className="absolute left-0 top-1/2 h-5 w-[2.5px] -translate-y-1/2 rounded-full bg-primary shadow-[0_0_10px_0_hsl(var(--primary)/0.8)]" />
                  )}
                  <item.icon className="h-[18px] w-[18px] shrink-0" strokeWidth={isActive ? 2.4 : 2} />
                  {item.label}
                </>
              )}
            </NavLink>
          ))}
        </nav>
        {showFab && <button data-expense-launcher type="button" onClick={()=>navigate('/add-expense',{state:{returnTab:location.pathname}})} className="mt-5 bg-primary text-primary-foreground rounded-2xl py-3 font-semibold">+ Add expense</button>}

        <div className="mt-auto space-y-2 border-t border-white/[0.06] pt-4">
          <div className="flex items-center justify-between rounded-xl px-1 py-1">
            <span className="text-[11px] uppercase tracking-[0.08em] text-muted-foreground">Alerts</span>
            <NotificationBell className="h-9 w-9" />
          </div>
          <ThemeModeButton showLabel className="h-10 w-full" />
          <div className="flex items-center gap-2.5 px-1 pt-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-full bg-primary/12 text-[12px] font-semibold text-primary">
              {(displayName || '?')[0]?.toUpperCase()}
            </div>
            <div className="min-w-0">
              <p className="truncate text-[12.5px] font-medium leading-none">{displayName}</p>
              <p className="mt-1 truncate text-[10.5px] text-muted-foreground">{user?.email}</p>
            </div>
          </div>
        </div>
      </aside>

      {/* Mobile + desktop content */}
      <div className="relative md:pl-[236px]">
        <main className="safe-top overflow-x-clip mx-auto w-full max-w-[720px] px-4 pb-4 sm:px-5 md:pb-12">
          <SyncStatus familyId={user.family_group_id} />
          <AnimatedOutlet />
        </main>
      </div>

      {/* Mobile floating navigation + raised Add Expense button */}
      {showBottomNav && (
        <SpotlightBottomNav showFab={showFab} onAddExpense={() => navigate('/add-expense',{state:{returnTab:location.pathname}})} />
      )}
    </div>
  );
}