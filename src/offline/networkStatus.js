import { Network } from '@capacitor/network';

export async function isOnline() {
  const browserOnline = Boolean(globalThis.navigator?.onLine);
  if (!browserOnline) return false;
  try {
    const status = await Network.getStatus();
    return status.connected;
  } catch {
    return browserOnline;
  }
}

export function subscribeNetworkStatus(callback) {
  let removeListener = null;
  let active = true;
  Network.addListener('networkStatusChange', callback).then((handle) => {
    if (active) removeListener = () => handle.remove();
    else handle.remove();
  });
  const browserHandler = (event) => callback({ connected: event.type === 'online' });
  window.addEventListener('online', browserHandler);
  window.addEventListener('offline', browserHandler);
  return () => {
    active = false;
    removeListener?.();
    window.removeEventListener('online', browserHandler);
    window.removeEventListener('offline', browserHandler);
  };
}
