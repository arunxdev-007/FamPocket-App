import React from 'react';
import { ShieldAlert } from 'lucide-react';

const UserNotRegisteredError = () => {
  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-background px-5 py-10">
      <div aria-hidden="true" className="pointer-events-none absolute inset-0">
        <div className="absolute -left-32 -top-32 h-[400px] w-[400px] rounded-full bg-primary/[0.08] blur-[110px]" />
      </div>

      <div className="surface-card relative w-full max-w-md rounded-[24px] p-7 text-center">
        <div className="mx-auto mb-5 flex h-14 w-14 items-center justify-center rounded-[18px] bg-primary/12">
          <ShieldAlert className="h-6 w-6 text-primary" strokeWidth={1.8} />
        </div>
        <h1 className="text-[22px] font-bold tracking-[-0.02em]">Access restricted</h1>
        <p className="mt-2 text-[13px] leading-relaxed text-muted-foreground">
          You are not registered to use this application. Please contact the app administrator to request access.
        </p>

        <div className="mt-5 rounded-2xl border border-border/70 bg-muted/40 p-3.5 text-left">
          <p className="text-[12px] font-medium text-foreground">If you believe this is an error:</p>
          <ul className="mt-2 space-y-1.5 text-[12px] leading-relaxed text-muted-foreground">
            <li>Â· Verify you are logged in with the correct account</li>
            <li>Â· Contact the app administrator for access</li>
            <li>Â· Try logging out and back in again</li>
          </ul>
        </div>
      </div>
    </div>
  );
};

export default UserNotRegisteredError;