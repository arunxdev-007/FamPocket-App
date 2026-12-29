import { useEffect, useState } from 'react';
import BetaUpdates from './BetaUpdates';
import { App } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import { Dialog, DialogContent, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';

const origin = import.meta.env.VITE_API_URL;
const android = Capacitor.getPlatform() === 'android' && /^https:\/\//.test(origin);
const enabled = () => localStorage.getItem('fp.autoUpdate') !== 'off';

export function UpdateSettings() {
  const [auto,setAuto] = useState(enabled);
  if (!android) return null;
  return <div className="space-y-3 px-3 pb-4 text-sm">
    <label className="flex items-center justify-between gap-3">Check for updates on opening
      <input className="size-5 accent-primary" type="checkbox" checked={auto} onChange={e=>{
        setAuto(e.target.checked);
        localStorage.setItem('fp.autoUpdate', e.target.checked ? 'on' : 'off');
      }}/>
    </label>
    <Button variant="outline" onClick={()=>window.dispatchEvent(new Event('fp:check-update'))}>Check for updates</Button>
    <BetaUpdates origin={origin} />
  </div>;
}

export default function AppUpdate() {
  const [notice,show] = useState(null);
  useEffect(()=>{
    if (!android) return;
    let pending, manual = false, disposed = false;
    async function check(event) {
      const requested = event?.type === 'fp:check-update';
      if (!requested && !enabled()) return;
      manual ||= requested;
      if (pending) return;
      pending = new AbortController();
      const timer = setTimeout(()=>pending.abort(),15000);
      try {
        const info = await App.getInfo();
        const response = await fetch(new URL('/android-update.json', origin), {
          cache:'no-store', credentials:'omit', redirect:'error', signal:pending.signal
        });
        if (!response.ok) throw Error();
        const release = await response.json();
        if (release.id !== info.id || !Number.isSafeInteger(release.code) || release.code < 1 ||
            !/^\d+(\.\d+){1,3}$/.test(release.version)) throw Error();
        if (disposed) return;
        if (release.code > Number(info.build)) {
          if (manual || Number(localStorage.getItem('fp.later.'+release.code)) < Date.now())
            show({title:'FamPocket '+release.version+' is ready', code:release.code,
              text:'Download the latest APK and open it to update FamPocket. Android will ask you to confirm. Keep your current app installed.'});
        } else if (manual) show({title:'You’re up to date', text:'Installed version '+info.version});
      } catch {
        if (manual && !disposed) show({title:'Couldn’t check for updates',text:'Check your connection and try again.'});
      } finally { clearTimeout(timer); pending = null; manual = false; }
    }
    check();
    const events = ['fp:check-update','fp:resume','online'];
    events.forEach(e=>window.addEventListener(e,check));
    return ()=>{ disposed=true; pending?.abort(); events.forEach(e=>window.removeEventListener(e,check)); };
  },[]);
  if (!notice) return null;
  function dismiss() {
    if (notice.code) localStorage.setItem('fp.later.'+notice.code, String(Date.now()+86400000));
    show(null);
  }
  return <Dialog open onOpenChange={open=>{ if (!open) dismiss(); }}>
    <DialogContent className="w-[90vw] max-w-sm rounded-2xl">
      <DialogTitle className="pr-4">{notice.title}</DialogTitle>
      <DialogDescription>{notice.text}</DialogDescription>
      <div className="flex justify-end gap-2">
        <Button variant="outline" onClick={dismiss}>{notice.code ? 'Later' : 'Close'}</Button>
        {notice.code && <Button onClick={()=>{
          dismiss();
          window.location.assign(new URL('/FamPocket-Release.apk?v='+notice.code,origin).href);
        }}>Update now</Button>}
      </div>
    </DialogContent>
  </Dialog>;
}
