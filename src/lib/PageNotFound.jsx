import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft } from 'lucide-react';
import { fampocket } from '@/api/famPocketClient';
import { Button } from '@/components/ui/button';

export default function PageNotFound({}) {
  const location = useLocation();
  const pageName = location.pathname.substring(1);

  const { data: authData, isFetched } = useQuery({
    queryKey: ['user'],
    queryFn: async () => {
      try {
        const user = await fampocket.auth.me();
        return { user, isAuthenticated: true };
      } catch (error) {
        return { user: null, isAuthenticated: false };
      }
    }
  });

  // Tell crawlers this route really is missing, so it is never indexed as a page.
  useEffect(() => {
    const meta = document.createElement('meta');
    meta.name = 'prerender-status-code';
    meta.content = '404';
    document.head.appendChild(meta);
    return () => document.head.removeChild(meta);
  }, []);

  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-background p-6">
      <div aria-hidden="true" className="pointer-events-none absolute inset-0">
        <div className="absolute -left-32 -top-32 h-[380px] w-[380px] rounded-full bg-primary/[0.08] blur-[110px]" />
      </div>

      <div className="surface-card relative w-full max-w-md rounded-[24px] p-7 text-center">
        <p className="amount-xl text-[56px] text-primary/25">404</p>
        <h1 className="mt-2 text-[22px] font-bold tracking-[-0.02em]">Page not found</h1>
        <p className="mt-2 text-[13px] leading-relaxed text-muted-foreground">
          The page{' '}
          <span className="font-medium text-foreground">"{pageName}"</span>{' '}
          could not be found in this application.
        </p>

        {isFetched && authData?.isAuthenticated && authData.user?.role === 'admin' && (
          <div className="mt-5 rounded-2xl border border-border/70 bg-muted/40 p-3.5 text-left">
            <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">Admin note</p>
            <p className="mt-1 text-[12px] leading-relaxed text-muted-foreground">
              This page may not be implemented yet. Ask for it in the chat to have it built.
            </p>
          </div>
        )}

        <Button className="mt-6 w-full" onClick={() => { window.location.href = '/'; }}>
          <ArrowLeft className="h-4 w-4" /> Go home
        </Button>
      </div>
    </div>
  );
}