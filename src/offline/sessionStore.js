import { Capacitor } from '@capacitor/core';
import { SecureStorage } from '@aparajita/capacitor-secure-storage';

let scope = '';
export function storageScope() {
  if (!scope) throw new Error('Sign in to access offline data');
  return scope;
}

function selectUser(user) {
  scope = user?.id ? [user.id, user.family_group_id || 'new'].join('_').replace(/-/g, '') : '';
  return user;
}

const TOKEN_KEY = 'fampocket_session_token';
const USER_KEY = 'fampocket_session_user';

async function setValue(key, value) {
  if (Capacitor.isNativePlatform()) {
    await SecureStorage.set(key, value);
  } else {
    localStorage.setItem(key, JSON.stringify(value));
  }
}

async function getValue(key) {
  if (Capacitor.isNativePlatform()) {
    return await SecureStorage.get(key);
  }
  const value = localStorage.getItem(key);
  if (!value) return null;
  try {
    return JSON.parse(value);
  } catch {
    return null;
  }
}

async function removeValue(key) {
  if (Capacitor.isNativePlatform()) {
    await SecureStorage.remove(key);
  } else {
    localStorage.removeItem(key);
  }
}

export async function saveSession(token, user) {
  selectUser(user);
  localStorage.removeItem('fp_signed_out');
  await Promise.all([setValue(TOKEN_KEY, token), setValue(USER_KEY, user)]);
}

export async function getSessionToken() {
  const token = await getValue(TOKEN_KEY);
  return typeof token === 'string' ? token : null;
}

export async function getCachedUser() {
  const user = await getValue(USER_KEY);
  return selectUser(user && typeof user === 'object' ? user : null);
}

export async function clearSession() {
  selectUser(null);
  localStorage.setItem('fp_signed_out', 'yes');
  await Promise.all([removeValue(TOKEN_KEY), removeValue(USER_KEY)]);
}
