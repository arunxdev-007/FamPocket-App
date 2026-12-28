import { Capacitor } from '@capacitor/core';
import { API_ROOT } from '@/api/famPocketClient';

export function familyInviteLink(token) {
  const origin = import.meta.env?.VITE_PUBLIC_WEB_URL ||
    (Capacitor.isNativePlatform() ? new URL(API_ROOT).origin : window.location.origin);
  if (!token || (Capacitor.isNativePlatform() && !origin.startsWith('https://')))
    throw new Error('A public HTTPS address is required to share invitations.');
  const url = new URL('/join', origin);
  url.searchParams.set('invite', token);
  return url.href;
}
