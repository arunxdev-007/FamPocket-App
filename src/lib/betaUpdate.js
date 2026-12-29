// Beta is a per-install, manual channel. It never changes stable checks or snoozes.
const key = 'fp.betaUpdates';
export function betaEnabled(storage) {
  try { return (storage ?? window.localStorage).getItem(key) === 'on'; }
  catch { return false; }
}

export function setBetaEnabled(on, storage) {
  try {
    (storage ?? window.localStorage).setItem(key, on ? 'on' : 'off');
    return betaEnabled(storage) === on;
  } catch { return false; }
}

const digest = /^[a-f0-9]{64}$/;
export function candidate(release, installed) {
  if (release?.channel !== 'beta' || release.id !== installed.id ||
      release.id !== 'com.fampocket.app' ||
      !Number.isSafeInteger(release.code) || release.code < 1 || release.code > 2147483647 ||
      !Number.isSafeInteger(Number(installed.build)) || Number(installed.build) < 1 ||
      typeof release.version !== 'string' || !/^\d+(\.\d+){1,3}(-beta\.\d+)?$/.test(release.version) ||
      release.version.length > 50 || !Number.isSafeInteger(release.bytes) ||
      release.bytes < 1 || release.bytes > 104857600 ||
      typeof release.sha256 !== 'string' || !digest.test(release.sha256) ||
      typeof release.signerSha256 !== 'string' || !digest.test(release.signerSha256) ||
      typeof release.notes !== 'string' || !release.notes.trim() || release.notes.length > 1500)
    throw Error('Invalid beta manifest');
  if (release.code <= Number(installed.build)) return null;
  const {code, version, bytes, sha256, signerSha256, notes} = release;
  return {code, version, bytes, sha256, signerSha256, notes};
}

export async function checkBeta(origin, installed, signal, request = fetch) {
  const url = new URL('/android-beta.json', origin);
  if (url.protocol !== 'https:' || url.username || url.password) throw Error('Invalid update origin');
  const response = await request(url, {
    signal, cache:'no-store', credentials:'omit', redirect:'error', referrerPolicy:'no-referrer'
  });
  if ([204,404,410].includes(response.status)) return null;
  if (response.status !== 200) throw Error('Update check failed');
  const type = response.headers.get('content-type') || '';
  // Some SPA hosts return their index for unknown paths.
  if (type.startsWith('text/html')) return null;
  if (!/^application\/json\b/i.test(type)) throw Error('Invalid update response');
  const body = await response.text();
  if (body.length > 8192) throw Error('Invalid manifest size');
  return candidate(JSON.parse(body), installed);
}
