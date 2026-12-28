import PocketArt from './PocketArt';
import React from "react";

/**
 * @param {{
 *   icon: import("lucide-react").LucideIcon,
 *   title: import("react").ReactNode,
 *   subtitle?: import("react").ReactNode,
 *   footer?: import("react").ReactNode,
 *   children: import("react").ReactNode
 * }} props
 */
export default function AuthLayout({ title, subtitle, footer, children }) {
  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-background px-4 py-10">
      <div className="auth-panel relative w-full max-w-[420px]">
        <div className="mb-8 text-center">
          <div className="auth-brand"><PocketArt />FamPocket</div>
          <h1 className="text-[27px] font-bold leading-tight tracking-[-0.025em] text-foreground">{title}</h1>
          {subtitle && <p className="mt-1.5 text-[13px] leading-snug text-muted-foreground">{subtitle}</p>}
        </div>

        <div className="surface-card rounded-[24px] p-6 sm:p-7">{children}</div>

        {footer && <p className="mt-6 text-center text-[12.5px] text-muted-foreground">{footer}</p>}
      </div>
    </div>
  );
}