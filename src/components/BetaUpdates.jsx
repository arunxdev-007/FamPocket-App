import { useEffect, useRef, useState } from 'react';
import { App } from '@capacitor/app';
import { registerPlugin } from '@capacitor/core';
import { Button } from '@/components/ui/button';
import { betaEnabled, checkBeta, setBetaEnabled } from '@/lib/betaUpdate';

const packages = registerPlugin('BetaPackage');
const discard = () => packages.discard().catch(() => {});

export default function BetaUpdates({origin}) {
  const [opted, setOpted] = useState(() => betaEnabled());
  const [status, setStatus] = useState('');
  const [release, setRelease] = useState(null);
  const [verified, setVerified] = useState(false);
  const [busy, setBusy] = useState(false);
  const [installed, setInstalled] = useState('');
  const current = useRef(null);

  useEffect(() => {
    let mounted = true;
    App.getInfo().then(info => {
      if (mounted) setInstalled(info.version + ' (' + info.build + ')');
    }).catch(() => {});
    return () => {
      mounted = false;
      if (current.current) {
        current.current.abort();
        current.current = null;
      }
      discard();
    };
  }, []);

  function toggle(on) {
    if (!setBetaEnabled(on)) {
      setStatus('Could not save this preference. Please try again.');
      return;
    }
    current.current?.abort();
    current.current = null;
    discard();
    setRelease(null);
    setVerified(false);
    setBusy(false);
    setOpted(on);
    setStatus(on ? 'Beta checks enabled on this device.' : 'Stable only. Your installed version stays in place.');
  }

  async function run(action) {
    if (current.current || !betaEnabled()) return;
    const controller = new AbortController();
    current.current = controller;
    setBusy(true);
    const timer = action === 'check' ? setTimeout(() => controller.abort(), 15000) : null;
    try {
      if (action === 'check') {
        discard();
        setRelease(null);
        setVerified(false);
        setStatus('Checking for beta updates…');
        const info = await App.getInfo();
        const item = await checkBeta(origin, info, controller.signal);
        if (current.current !== controller) return;
        setRelease(item);
        setStatus(item ? 'Beta listed. Verify the download before installing.' : 'No newer beta is available.');
      } else if (action === 'verify' && release) {
        setStatus('Downloading and checking the package and signature…');
        await packages.verify(release);
        if (current.current !== controller) return;
        setVerified(true);
        setStatus('Verified against this app’s signature. Save the APK only if you want to install it.');
      } else if (action === 'save' && verified && release) {
        await packages.save({sha256:release.sha256});
        if (current.current !== controller) return;
        setStatus('Saved FamPocket-beta-' + release.sha256.slice(0,12) + '.apk. Open it in Downloads and confirm the update in Android. Keep FamPocket installed.');
        setRelease(null);
        setVerified(false);
      }
    } catch {
      if (current.current !== controller) return;
      setVerified(false);
      setStatus(action === 'check' ? 'Could not check for a beta. Check your connection and retry.' :
        action === 'save' ? 'Unable to save. Check storage and verify again.' :
        'Package unavailable or incompatible. Nothing was installed.');
    } finally {
      clearTimeout(timer);
      if (current.current === controller) {
        current.current = null;
        setBusy(false);
      }
    }
  }

  return <section className="space-y-3 border-t border-border pt-4">
    <label className="flex min-h-11 items-center justify-between gap-3 font-medium">
      Beta updates
      <input type="checkbox" className="size-5 accent-primary" checked={opted}
        disabled={busy && !!release} onChange={e => toggle(e.target.checked)} />
    </label>
    <p className="text-xs text-muted-foreground">{installed && 'Installed ' + installed + ' · '}
      {opted ? 'Stable + manual beta checks' : 'Stable only'}</p>
    <p className="text-xs text-muted-foreground">Optional previews may have bugs. Turning this off stops beta checks. Returning to stable requires a newer release. Verification requires Android 10 or later.</p>
    {opted && <Button variant="outline" disabled={busy} onClick={() => run('check')}>Check for beta update</Button>}
    <p role="status" className="break-words">{status}</p>
    {opted && release && <div className="space-y-2">
      <h3 className="font-semibold">Beta {release.version} · Build {release.code}</h3>
      <p className="whitespace-pre-line break-words">{release.notes}</p>
      <Button disabled={busy} onClick={() => run(verified ? 'save' : 'verify')}>
        {verified ? 'Save APK to install' : 'Download & verify · ' + (release.bytes / 1048576).toFixed(1) + ' MB'}
      </Button>
    </div>}
  </section>;
}
