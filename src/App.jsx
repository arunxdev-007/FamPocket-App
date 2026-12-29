import AppUpdate from '@/components/AppUpdate';
import {Liquid} from './Liquid'
import { Toaster } from "@/components/ui/toaster"
import { QueryClientProvider } from '@tanstack/react-query'
import { queryClientInstance } from '@/lib/query-client'
import { BrowserRouter as Router, Route, Routes, Navigate } from 'react-router-dom';
import { ThemeProvider } from 'next-themes';
import { MotionConfig } from 'framer-motion';
import PageNotFound from './lib/PageNotFound';
import { AuthProvider, useAuth } from '@/lib/AuthContext';
import UserNotRegisteredError from '@/components/UserNotRegisteredError';
import ScrollToTop from './components/ScrollToTop';
import ProtectedRoute from '@/components/ProtectedRoute';
import RevocationGuard from '@/components/RevocationGuard';
import { AppThemeProvider } from '@/lib/ThemeContext';
import Login from '@/pages/Login';
const Register = lazy(() => import('@/pages/Register'));
const ForgotPassword = lazy(() => import('@/pages/ForgotPassword'));
import Layout from '@/components/Layout';
const Onboarding = lazy(() => import('@/pages/Onboarding'));
import JoinFamily, { JoinRedirect } from '@/pages/JoinFamily';
import Home from '@/pages/Home';
const AddExpense = lazy(() => import('@/pages/AddExpense'));
const Family = lazy(() => import('@/pages/Family'));
const Insights = lazy(() => import('@/pages/Insights'));
const Goals = lazy(() => import('@/pages/Goals'));
const Settings = lazy(() => import('@/pages/Settings'));
const Assistant = lazy(() => import('@/pages/Assistant'));
import { App as CapacitorApp } from '@capacitor/app';
import { lazy, Suspense, useEffect } from 'react';
import { Capacitor, SystemBars, SystemBarsStyle, SystemBarType } from '@capacitor/core';
import { Haptics } from '@capacitor/haptics';
import { StatusBar, Style } from '@capacitor/status-bar';

const AuthenticatedApp = () => {
  const { isLoadingAuth, isLoadingPublicSettings, authError } = useAuth();

  if (isLoadingPublicSettings || isLoadingAuth) {
    return (
      <div className="fixed inset-0 flex items-center justify-center">
        <div className="w-8 h-8 border-4 border-slate-200 border-t-slate-800 rounded-full animate-spin"></div>
      </div>
    );
  }

  if (authError?.type === 'user_not_registered') {
    return <UserNotRegisteredError />;
  }

  return (
    <AppThemeProvider><Liquid>
      <RevocationGuard />
      <Routes>
        <Route path="/login" element={<Login />} />
      <Route path="/register" element={import.meta.env.VITE_GOOGLE_ONLY === "true" ? <Login /> : <Register />} />
      <Route path="/forgot-password" element={import.meta.env.VITE_GOOGLE_ONLY === "true" ? <Login /> : <ForgotPassword />} />
      <Route element={<ProtectedRoute unauthenticatedElement={<Navigate to="/login" replace />} />}>
        <Route path="/onboarding" element={<Onboarding />} />
        <Route element={<Layout />}>
          <Route path="/" element={<Home />} />
          <Route path="/add-expense" element={<AddExpense />} />
          <Route path="/edit-expense/:id" element={<AddExpense />} />
          <Route path="/family" element={<Family />} />
          <Route path="/insights" element={<Insights />} />
          <Route path="/goals" element={<Goals />} />
          <Route path="/settings" element={<Settings />} />
          <Route path="/assistant" element={<Assistant />} />
        </Route>
      </Route>
      <Route element={<ProtectedRoute unauthenticatedElement={<JoinRedirect />} />}>
        <Route path="/join" element={<JoinFamily />} />
      </Route>
      <Route path="*" element={<PageNotFound />} />
    </Routes>
    </Liquid></AppThemeProvider>
  );
};


function App() {
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    const back = CapacitorApp.addListener('backButton', ({ canGoBack }) => {
      const dialog = document.querySelector('[role="dialog"],[role="alertdialog"],[role="menu"]');
      if (dialog) document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      else if (canGoBack && location.pathname !== '/') window.history.back();
      else CapacitorApp.minimizeApp();
    });
    const resume = CapacitorApp.addListener('resume', () => window.dispatchEvent(new Event('fp:resume')));
    const tap = event => {
      if(document.documentElement.dataset.quiet==='true')return;
      if (event.target.closest('nav a,button[type=submit],button[data-category],.astra-ring .recharts-sector')) Haptics.selectionChanged().catch(() => {});
    };
    const update = () => {
      const dark = document.documentElement.classList.contains('dark');
      SystemBars.setStyle({ bar: SystemBarType.NavigationBar, style: SystemBarsStyle.Dark }).catch(() => {});
      StatusBar.setBackgroundColor({ color: document.querySelector('meta[name=theme-color]')?.content || (dark ? '#111111' : '#FFFFFF') }).catch(() => {});
      StatusBar.setStyle({ style: dark ? Style.Dark : Style.Light }).catch(() => {});
    };
    StatusBar.setOverlaysWebView({ overlay: false }).then(update).catch(() => {});
    const observer = new MutationObserver(update);
    const themeMeta = document.querySelector('meta[name=theme-color]');
    if (themeMeta) observer.observe(themeMeta, {attributes: true, attributeFilter: ['content']});
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class','data-palette'] });
    update();
    document.addEventListener('click', tap);
    return () => {
      observer.disconnect();
      document.removeEventListener('click', tap);
      for (const handle of [back, resume]) handle.then(h => h.remove());
    };
  }, []);
  return (
    <AuthProvider>
      <QueryClientProvider client={queryClientInstance}>
        <ThemeProvider attribute="class" defaultTheme="dark" enableSystem>
          <Router>
            <ScrollToTop />
            <MotionConfig reducedMotion="user">
              <Suspense fallback={<div role="status" className="p-8 safe-top">Opening…</div>}>
                <AuthenticatedApp />
              </Suspense>
            </MotionConfig>
          </Router>
        </ThemeProvider>
        <Toaster />
        <AppUpdate />
      </QueryClientProvider>
    </AuthProvider>
  )
}

export default App
