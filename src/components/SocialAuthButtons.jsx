import { Capacitor, registerPlugin } from '@capacitor/core';
import React, { useEffect, useRef, useState, useCallback } from "react";
import { fampocket } from "@/api/famPocketClient";

const native = Capacitor.isNativePlatform();
const google = registerPlugin('GoogleLogin');
export default function SocialAuthButtons({ returnTo }) {
  const containerRef = useRef(null);
  const initializedClientIdRef = useRef('');
  const [googleClientId, setGoogleClientId] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;

    fampocket.request('/auth/google/config')
      .then((config) => {
        if (active && !config.enabled) setError("Google sign-in is unavailable.");
        if (active) setGoogleClientId(config.enabled ? config.client_id : '');
      })
      .catch(() => {
        if (active) setError('Cannot reach the server. Check your connection and reload.');
      });
    return () => { active = false; };
  }, []);

  const initializeGoogleButton = useCallback(() => {
    if (
      !googleClientId
      || initializedClientIdRef.current === googleClientId
      || !containerRef.current
      || !window.google?.accounts?.id
    ) return;
    window.google.accounts.id.initialize({
      client_id: googleClientId,
      callback: async ({ credential }) => {
        setError('');
        try {
          await fampocket.auth.loginWithGoogle(credential);
          window.location.href = returnTo || '/';
        } catch (err) {
          setError(err?.message || 'Could not sign in with Google');
        }
      },
    });
    initializedClientIdRef.current = googleClientId;
    containerRef.current.innerHTML = '';
    window.google.accounts.id.renderButton(containerRef.current, {
      type: 'standard',
      theme: 'outline',
      size: 'large',
      width: Math.min(320, containerRef.current.clientWidth),
      text: 'continue_with',
      shape: 'pill',
    });
  }, [googleClientId, returnTo]);

  useEffect(() => {
    // If GIS is already loaded (e.g. hot-reload or second mount), initialize immediately.
    if (window.google?.accounts?.id) {
      initializeGoogleButton();
      return;
    }
  }, [initializeGoogleButton]);

  useEffect(() => {
    if (native) return;
    if (!googleClientId || document.querySelector('script[data-fampocket-google-identity]')) {
      // Script already in DOM – try initializing in case it finished loading before this effect.
      if (googleClientId && window.google?.accounts?.id) initializeGoogleButton();
      return;
    }
    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.defer = true;
    script.dataset.fampocketGoogleIdentity = 'true';
    // Initialize the button once the GIS script has finished loading.
    script.onload = () => initializeGoogleButton();
    script.onerror = () => setError('Google sign-in could not load. Reload to try again.');
    document.head.appendChild(script);
  }, [googleClientId, initializeGoogleButton]);

  if (!googleClientId) return import.meta.env.VITE_GOOGLE_ONLY === 'true' ?
    <p role="status">{error || 'Connecting to Google...'}</p> : null;
  if (native) return <div className="mb-4">
    <button type="button" className="w-full rounded-xl border bg-card p-3 font-medium" onClick={async () => {
      try {
        const result = await google.signIn({ clientId: googleClientId });
        await fampocket.auth.loginWithGoogle(result.credential);
        location.assign(returnTo || '/');
      } catch (err) { setError(err.message); }
    }}>Continue with Google</button>
    {error && <p role="alert">{error}</p>}
  </div>;
  return (
    <div className="mb-6">
      <div ref={containerRef} className="flex justify-center" />
      {error && <p className="mt-2 text-center text-[12px] text-destructive">{error}</p>}
    </div>
  );
}