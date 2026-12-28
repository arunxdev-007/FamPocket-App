import { Capacitor } from '@capacitor/core';
import { getSessionToken, saveSession, clearSession, getCachedUser } from '@/offline/sessionStore';
import {
  getPendingQueue,
  createLocalRecord,
  getLocalRecord,
  listLocalRecords,
  removeLocalRecord,
  replaceLocalRecords,
  saveLocalRecord,
  updateLocalRecord,
} from '@/repositories/localRepository';
import {
  createLocalExpense,
  deleteLocalExpense,
  getLocalExpense,
  listLocalExpenses,
  updateLocalExpense,
  upsertLocalExpense,
} from '@/repositories/expenseRepository';
import { synchronizeFamily } from '@/offline/syncEngine';
import { getFamilyBalance } from '@/repositories/balanceRepository';
import { isOnline } from '@/offline/networkStatus';

const native = Capacitor.isNativePlatform();
// Android development reaches the host machine through 10.0.2.2. Production
// builds should provide VITE_API_URL with the deployed HTTPS API origin.
const configuredApiUrl = String(
  import.meta.env?.VITE_API_URL
    || (native && import.meta.env?.DEV && localStorage.getItem('fp_api_origin'))
    || (native && import.meta.env?.DEV ? 'http://10.0.2.2:3002' : '')
).trim().replace(/\/$/, '');
if (native && import.meta.env?.PROD && (!configuredApiUrl.startsWith('https://') || new URL(configuredApiUrl).origin !== configuredApiUrl))
  throw new Error('Android release requires an HTTPS VITE_API_URL origin');
export const API_ROOT = configuredApiUrl ? `${configuredApiUrl}/api` : '/api';
let eventSource = null;
const eventSubscribers = new Set();

function hasActiveSession(token) {
  if (!token) return false;
  const encodedPayload = token.split('.')[1];
  if (!encodedPayload) return false;
  try {
    const normalized = encodedPayload.replace(/-/g, '+').replace(/_/g, '/');
    const payload = JSON.parse(atob(normalized.padEnd(Math.ceil(normalized.length / 4) * 4, '=')));
    return Number.isFinite(payload.exp) && payload.exp * 1000 > Date.now();
  } catch {
    return false;
  }
}

function subscribeToEvents(callback) {
  if (Capacitor.isNativePlatform()) return () => {};
  eventSubscribers.add(callback);
  if (!eventSource) {
    eventSource = new EventSource(`${API_ROOT}/events`, { withCredentials: true });
    eventSource.addEventListener('message', (event) => {
      let payload;
      try {
        payload = JSON.parse(event.data);
      } catch {
        payload = {};
      }
      eventSubscribers.forEach((subscriber) => subscriber(payload));
    });
  }
  return () => {
    eventSubscribers.delete(callback);
    if (eventSubscribers.size === 0) {
      eventSource?.close();
      eventSource = null;
    }
  };
}

async function request(path, options = {}) {
  const headers = { ...(options.headers || {}) };
  const token = await getSessionToken();
  if (token) headers.Authorization = `Bearer ${token}`;
  if (options.body && !(options.body instanceof FormData)) headers['Content-Type'] = 'application/json';
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), 20000);
  const response = await fetch(`${API_ROOT}${path}`, {
    signal: abort.signal,
    credentials: 'include',
    ...options,
    headers,
  }).finally(() => clearTimeout(timer));
  if (!response.headers.get('content-type')?.includes('application/json')) {
    throw new Error('FamPocket API unavailable. Check your server address or connection.');
  }
  const text = await response.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = text ? { error: text } : null; }
  if (!response.ok) {
    throw Object.assign(new Error(data?.error || `Request failed (${response.status})`), {
      status: response.status,
      data,
    });
  }
  return data;
}

function jsonBody(body) {
  return JSON.stringify(body);
}

function startFamilySync(familyId) {
  if (!familyId) return;
  synchronizeFamily(familyId).then((result) => {
    window.dispatchEvent(new CustomEvent('fampocket:sync-state', { detail: result }));
  }).catch((error) => {
    window.dispatchEvent(new CustomEvent('fampocket:sync-state', {
      detail: { status: 'failed', error: error?.message || 'Sync failed' },
    }));
  });
}

const auth = {
  async me() {
    if (localStorage.getItem('fp_signed_out') === 'yes') return null;
    const token = await getSessionToken();
    if (!await isOnline()) {
      return hasActiveSession(token) ? await getCachedUser() : null;
    }
    try {
      const user = await request('/auth/me');
      if (localStorage.getItem('fp_signed_out') === 'yes') return null;
      if (user) {
        await saveSession(token, user);
        startFamilySync(user.family_group_id);
      } else await clearSession();
      return user;
    } catch (error) {
      if (!error.status) return hasActiveSession(token) ? await getCachedUser() : null;
      throw error;
    }
  },
  async updateMe(payload) { return request('/auth/me', { method: 'PATCH', body: jsonBody(payload) }); },
  async acknowledgeRevocation() { return request('/auth/acknowledge-revocation', { method: 'POST', body: '{}' }); },
  /** @param {string} [returnTo] */
  async logout(returnTo) {
    eventSource?.close();
    eventSource = null;
    localStorage.setItem('fp_signed_out', 'yes');
    try { await request('/auth/logout', { method: 'POST', body: '{}' }); } finally {
      await clearSession();
      window.dispatchEvent(new Event('fampocket:logout'));
      if (returnTo === '/login') window.location.assign(returnTo);
    }
  },
  async redirectToLogin(returnTo = '/login') { window.location.href = returnTo; },
  async loginViaEmailPassword(email, password) {
    const result = await request('/auth/login', { method: 'POST', body: jsonBody({ email, password }) });
    if (result.pending) throw new Error('Please confirm your email first.');
    await saveSession(result.token, result.user);
    startFamilySync(result.user?.family_group_id);
    return result.user;
  },
  async register(payload) {
    const result = await request('/auth/register', { method: 'POST', body: jsonBody(payload) });
    if (result.pending) return result;
    await saveSession(result.token, result.user);
    startFamilySync(result.user?.family_group_id);
    return result.user;
  },
  async changePassword(currentPassword, newPassword) {
    const changed = await request('/auth/password/change', {
      method: 'POST',
      body: jsonBody({ current_password: currentPassword, new_password: newPassword }),
    });
    await clearSession();
    location.assign('/login');
    return changed;
  },
  async resetPassword(payload) {
    return request('/auth/password/reset', {
      method: 'POST',
      body: jsonBody(payload || {}),
    });
  },
  async loginWithGoogle(credential) {
    const result = await request('/auth/google', {
      method: 'POST',
      body: jsonBody({ credential }),
    });
    await saveSession(result.token, result.user);
    startFamilySync(result.user?.family_group_id);
    return result.user;
  },
  async loginWithProvider() { throw new Error('Social login is not configured for this independent installation'); },
};

function entityRoutes(name) {
  const routes = {
    FamilyGroup: '/families',
    FamilyMember: '/family-members',
    Category: '/categories',
    Expense: '/expenses',
    CategoryBudget: '/category-budgets',
    Notification: '/notifications',
    Goal: '/goals',
    Contribution: '/contributions',
    FamilyInvitation: '/invitations',
  };
  return routes[name] || `/${name.toLowerCase()}s`;
}

function buildFilterQuery(filter = {}) {
  const params = new URLSearchParams();
  Object.entries(filter || {}).forEach(([key, value]) => {
    if (value !== undefined && value !== null) params.set(key, String(value));
  });
  return params.size ? `?${params}` : '';
}

function makeEntity(name) {
  const route = entityRoutes(name);
  const localEntity = {
    FamilyGroup: 'family_group',
    FamilyMember: 'family_member',
    Category: 'category',
    Expense: 'expense',
    CategoryBudget: 'category_budget',
    Notification: 'notification',
    Goal: 'goal',
    Contribution: 'contribution',
    FamilyInvitation: 'invitation',
  }[name];
  const localList = async (filter = {}) => name === 'Expense'
    ? listLocalExpenses(filter.family_group_id)
    : listLocalRecords(localEntity, filter);
  const refreshLocal = async (filter = {}, limit) => {
    const records = name === 'FamilyGroup' && filter.id
      ? [await request(`${route}/${encodeURIComponent(filter.id)}`)].filter(Boolean)
      : await request(`${route}${buildFilterQuery({ ...filter, ...(limit ? { limit } : {}) })}`);
    const before = (await localList(filter)).filter((item) => item.sync_status !== 'pending');
    const hasChanged = records.length !== before.length || records.some((record) => {
      const cached = before.find((item) => item.id === record.id);
      return !cached || [
        'updated_at', 'read', 'amount', 'bank_balance', 'cash_balance', 'monthly_budget',
        'name', 'target_amount', 'saved_amount', 'role', 'notif_inapp', 'notif_email',
        'user_name', 'deleted_at', 'month_key', 'status', 'used_at', 'icon', 'color',
        'is_default', 'budget_limit', 'target_date', 'currency', 'currency_symbol',
        'email', 'token', 'expires_at',
      ].some((field) => (field !== 'updated_at' || record[field] != null) && cached[field] !== record[field]);
    });
    if (name === 'Expense') {
      for (const record of records) await upsertLocalExpense({ ...record, sync_status: 'synced' });
    } else {
      await replaceLocalRecords(localEntity, records, {
        familyId: filter.family_group_id,
        userId: filter.user_id,
      });
    }
    if (hasChanged) {
      window.dispatchEvent(new CustomEvent('fampocket:local-data-updated', { detail: { entity: localEntity } }));
    }
    return records;
  };
  const kickSync = startFamilySync;
  return {
    async filter(filter = {}, _sort, limit) {
      const local = await localList(filter);
      if (navigator.onLine) {
        refreshLocal(filter, limit).then(() => {
          kickSync(filter.family_group_id || filter.id);
        }).catch((error) => {
          window.dispatchEvent(new CustomEvent('fampocket:sync-state', {
            detail: { status: 'failed', error: error?.message || 'Refresh failed' },
          }));
        });
      }
      if (local.length) return local;
      if (!navigator.onLine) return local;
      return local;
    },
    async get(id) {
      const local = name === 'Expense'
        ? await getLocalExpense((await getCachedUser())?.family_group_id, id)
        : name === 'FamilyGroup'
          ? await getFamilyBalance(id)
          : await getLocalRecord(localEntity, id);
      if (navigator.onLine) {
        refreshLocal(name === 'FamilyGroup'
          ? { id }
          : { family_group_id: (await getCachedUser())?.family_group_id }).catch((error) => {
          window.dispatchEvent(new CustomEvent('fampocket:sync-state', {
            detail: { status: 'failed', error: error?.message || 'Refresh failed' },
          }));
        });
      }
      return local;
    },
    async create(payload) {
      if (name === 'FamilyGroup') {
        const record = await request('/families', { method: 'POST', body: jsonBody(payload) });
        await saveLocalRecord(localEntity, record);
        kickSync(record.id);
        return record;
      }
      if (name === 'FamilyInvitation') {
        const record = await request(route, { method: 'POST', body: jsonBody(payload) });
        await saveLocalRecord(localEntity, record);
        return record;
      }
      if (name === 'Expense') {
        const record = await createLocalExpense(payload, await getCachedUser());
        kickSync(payload.family_group_id);
        return record;
      }
      const record = await createLocalRecord(localEntity, payload, {
        familyId: payload.family_group_id,
        userId: payload.user_id,
      });
      kickSync(payload.family_group_id || (await getCachedUser())?.family_group_id);
      return record;
    },
    async bulkCreate(payloads) {
      const out = [];
      for (const payload of payloads) out.push(await this.create(payload));
      return out;
    },
    async update(id, payload) {
      if (name === 'Expense') {
        const record = await updateLocalExpense(
          (await getCachedUser())?.family_group_id,
          id,
          payload,
        );
        kickSync(record.family_group_id);
        return record;
      }
      const record = await updateLocalRecord(localEntity, id, payload);
      kickSync(record.family_group_id || (await getCachedUser())?.family_group_id);
      return record;
    },
    async updateMany(filter, payload) {
      const records = await this.filter(filter);
      return Promise.all(records.map((record) => this.update(record.id, payload)));
    },
    async delete(id) {
      if (name === 'Expense') {
        const familyId = (await getCachedUser())?.family_group_id;
        await deleteLocalExpense(familyId, id);
        kickSync(familyId);
        return { ok: true };
      }
      const record = await getLocalRecord(localEntity, id);
      if (!record) throw new Error(`${name} record is not available locally`);
      await removeLocalRecord(localEntity, record, { enqueue: true });
      kickSync(record.family_group_id || (await getCachedUser())?.family_group_id);
      return { ok: true };
    },
    async deleteMany(filter) {
      const records = await this.filter(filter);
      return Promise.all(records.map((record) => this.delete(record.id)));
    },
    subscribe(callback) {
      return subscribeToEvents(callback);
    },
  };
}

const entities = {
  FamilyGroup: makeEntity('FamilyGroup'),
  FamilyMember: makeEntity('FamilyMember'),
  Category: makeEntity('Category'),
  Expense: makeEntity('Expense'),
  CategoryBudget: makeEntity('CategoryBudget'),
  Notification: makeEntity('Notification'),
  Goal: makeEntity('Goal'),
  Contribution: makeEntity('Contribution'),
  FamilyInvitation: makeEntity('FamilyInvitation'),
};
entities.Notification.markAllRead = async () => {
  const user = await getCachedUser();
  if (await isOnline()) {
    try { await request('/notifications/read-all', { method: 'POST', body: '{}' }); }
    catch (error) { if (error.status) throw error; }
  }
  const notifications = await listLocalRecords('notification', { user_id: user?.id });
  for (const notification of notifications) {
    if (!notification.read) await updateLocalRecord('notification', notification.id, { read: true });
  }
  if (user?.family_group_id) synchronizeFamily(user.family_group_id).catch(() => {});
  return { ok: true };
};
entities.Notification.unreadCount = async () => {
  const user = await getCachedUser();
  return (await listLocalRecords('notification', { user_id: user?.id })).filter((item) => !item.read).length;
};

async function createInvitation(payload = {}) {
  const user = await getCachedUser();
  if (!await isOnline()) {
    const record = await createLocalRecord('invitation', {
      family_group_id: user?.family_group_id,
      email: payload.email || null,
      role: payload.role || 'member',
      token: null,
      status: 'pending_sync',
      invited_by_name: user?.display_name || user?.email,
    }, { familyId: user?.family_group_id, action: 'create' });
    if (user?.family_group_id) synchronizeFamily(user.family_group_id).catch(() => {});
    return { ...record, pending: true };
  }
  try {
    const record = await request('/invitations', { method: 'POST', body: jsonBody(payload) });
    await saveLocalRecord('invitation', record);
    window.dispatchEvent(new CustomEvent('fampocket:local-data-updated', {
      detail: { familyId: record.family_group_id },
    }));
    return record;
  } catch (error) {
    if (error.status) throw error;
    const record = await createLocalRecord('invitation', {
      family_group_id: user?.family_group_id,
      email: payload.email || null,
      role: payload.role || 'member',
      token: null,
      status: 'pending_sync',
      invited_by_name: user?.display_name || user?.email,
    }, { familyId: user?.family_group_id, action: 'create' });
    if (user?.family_group_id) synchronizeFamily(user.family_group_id).catch(() => {});
    return { ...record, pending: true };
  }
}

const functions = {
  async invoke(name, payload = {}) {
    if (name === 'lookupFamilyByInviteCode') {
      return { data: await request('/families/join', { method: 'POST', body: jsonBody({ invite_code: payload.invite_code }) }) };
    }
    if (name === 'createFamilyInvitation') {
      return { data: await createInvitation(payload) };
    }
    if (name === 'sendFamilyInvite') {
      return { data: await createInvitation(payload) };
    }
    if (name === 'lookupInvitationByToken') {
      return { data: await request(`/invitations/token/${encodeURIComponent(payload.token)}`) };
    }
    if (name === 'acceptFamilyInvitation') {
      return { data: await request(`/invitations/${encodeURIComponent(payload.token)}/accept`, { method: 'POST', body: '{}' }) };
    }
    if (name === 'revokeFamilyInvitation') {
      const id = String(payload.invitation_id || '');
      const invitation = await getLocalRecord('invitation', id);
      if (!await isOnline()) {
        if (!invitation) throw new Error('Invitation is not available on this device');
        await removeLocalRecord('invitation', invitation, { enqueue: true });
        if (invitation.family_group_id) synchronizeFamily(invitation.family_group_id).catch(() => {});
        return { data: { ok: true, pending: true } };
      }
      try {
        const result = await request(`/invitations/${encodeURIComponent(id)}`, { method: 'DELETE' });
        if (invitation) {
          await removeLocalRecord('invitation', invitation);
          window.dispatchEvent(new CustomEvent('fampocket:local-data-updated', {
            detail: { familyId: invitation.family_group_id },
          }));
        }
        return { data: result };
      } catch (error) {
        if (error.status || !invitation) throw error;
        await removeLocalRecord('invitation', invitation, { enqueue: true });
        if (invitation.family_group_id) synchronizeFamily(invitation.family_group_id).catch(() => {});
        return { data: { ok: true, pending: true } };
      }
    }
    if (name === 'removeFamilyMember') {
      const id = String(payload.member_id || '');
      const member = await getLocalRecord('family_member', id);
      if (!member) throw new Error('Family member is not available on this device');
      if (!await isOnline()) {
        await removeLocalRecord('family_member', member, { enqueue: true });
        startFamilySync(member.family_group_id);
        return { data: { ok: true, pending: true } };
      }
      try {
        const result = await request(`/family-members/${encodeURIComponent(id)}`, { method: 'DELETE' });
        await removeLocalRecord('family_member', member);
        window.dispatchEvent(new CustomEvent('fampocket:local-data-updated', {
          detail: { familyId: member.family_group_id },
        }));
        return { data: result };
      } catch (error) {
        if (error.status) throw error;
        await removeLocalRecord('family_member', member, { enqueue: true });
        startFamilySync(member.family_group_id);
        return { data: { ok: true, pending: true } };
      }
    }
    if (name === 'ensureDefaultCategories') {
      return { data: await request('/categories/ensure-default', { method: 'POST', body: jsonBody(payload) }) };
    }
    if (['deleteMyHistory', 'deleteAccountAndFamily'].includes(name) && (await getPendingQueue()).length) {
      throw new Error('Sync pending changes before deleting data.');
    }
    if (name === 'deleteMyHistory') {
      return { data: await request('/activity/me', { method: 'DELETE' }) };
    }
    if (name === 'deleteAccountAndFamily') {
      const data = await request('/account', { method: 'DELETE' });
      await clearSession();
      return { data };
    }
    throw new Error(`Function "${name}" is not available in this installation`);
  },
};

const integrations = {
  Core: {
    async UploadFile({ file }) {
      const data = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = () => reject(reader.error);
        reader.readAsDataURL(file);
      });
      const result = await request('/uploads', { method: 'POST', body: jsonBody({ data }) });
      return { file_url: result.file_url };
    },
  },
};

const sync = {
  /**
   * @param {Array<{
   *   id: string,
   *   operation_id: string,
   *   entity: string,
   *   action: string,
   *   data: object,
   *   version?: number,
   *   base_version?: number,
   *   source_device?: string,
   *   updated_at?: string
   * }>} operations
   */
  async push(operations) {
    return request('/sync/push', { method: 'POST', body: jsonBody({ operations }) });
  },
  async pull(cursor) {
    const query = cursor ? `?cursor=${encodeURIComponent(cursor)}` : '';
    return request(`/sync/pull${query}`);
  },
  async snapshot() {
    return request('/sync/snapshot');
  },
};

export const fampocket = { auth, entities, functions, integrations, sync, request };
export default fampocket;
