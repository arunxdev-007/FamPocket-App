import { OAuth2Client } from 'google-auth-library';
import { installCloudAuth, changeCloudPassword } from './cloud-auth.js';
import express from 'express';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import helmet from 'helmet';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { createHash, randomUUID, randomBytes } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createNotification } from './notifications.js';

const envFile = path.resolve('.env');
if (fs.existsSync(envFile)) process.loadEnvFile(envFile);
const authSecret = process.env.JWT_SECRET;
if (!authSecret || Buffer.byteLength(authSecret) < 32) {
  throw new Error('JWT_SECRET must be set to a random value of at least 32 bytes');
}
const {default:db,transaction,nested:runTransaction,afterCommit}=await import('./database.js');
import {transactionalRoutes} from './routes.js';

const app = express();
const routes=transactionalRoutes(app);
const port = Number(process.env.PORT || 3001);
const frontendUrl = process.env.FRONTEND_URL || process.env.RENDER_EXTERNAL_URL || 'http://127.0.0.1:5173';
const allowedOrigins = new Set([frontendUrl]);
for (const origin of String(process.env.CORS_ALLOWED_ORIGINS || '').split(',').map((value) => value.trim()).filter(Boolean)) {
  allowedOrigins.add(origin);
}
allowedOrigins.add('http://localhost');
allowedOrigins.add('https://localhost');
allowedOrigins.add('capacitor://localhost');
if (process.env.NODE_ENV !== 'production') {
  allowedOrigins.add('http://127.0.0.1:5174');
}
const __dirname = path.dirname(fileURLToPath(import.meta.url));

app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
app.use(cors({ origin: [...allowedOrigins], credentials: true }));
app.use(express.json({ limit: '10mb' }));
app.use(cookieParser());
app.use((req, res, next) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    if (req.body !== undefined && (req.body === null || typeof req.body !== 'object' || Array.isArray(req.body))) {
      return res.status(400).json({ error: 'Request body must be a JSON object' });
    }
  }
  next();
});
const googleOnly = process.env.AUTH_PROVIDER === 'google';
if (googleOnly) {
  if (!process.env.GOOGLE_CLIENT_ID) throw Error('Google client ID is required');
  app.use(['/api/auth/login','/api/auth/register','/api/auth/password'],(_req,res)=>
    res.status(403).json({error:'Use Google to sign in.'}));
}
const cloud = process.env.AUTH_PROVIDER === 'supabase';
if (process.env.NODE_ENV === 'production') {
  if ((!cloud && !googleOnly) || !frontendUrl.startsWith('https://') || new URL(frontendUrl).origin !== frontendUrl)
    throw Error('Set AUTH_PROVIDER to google or supabase and an exact HTTPS FRONTEND_URL');
  app.set('trust proxy',process.env.RENDER_EXTERNAL_URL ? 1 : 'loopback');
}
app.use('/api', (_req,res,next)=>{res.set('Cache-Control','private, no-store');next();});
const attempts = new Map();
app.use(['/api/auth/login', '/api/auth/register', '/api/auth/google', '/api/auth/password','/api/families/join','/api/invitations'], (req, res, next) => {
  if (req.method !== 'POST') return next();
  const key = req.ip;
  const current = attempts.get(key);
  const bucket = current?.until > Date.now() ? current : { until: Date.now() + 60000, count: 0 };
  attempts.set(key, bucket);
  if (++bucket.count > 20) return res.status(429).json({ error: 'Try again in one minute.' });
  next();
});
setInterval(() => {
  for (const [key, value] of attempts) if (value.until <= Date.now()) attempts.delete(key);
  transaction(async()=>{  await db.prepare('DELETE FROM revoked_sessions WHERE expires <= ?').run(Math.floor(Date.now() / 1000));},true).catch(()=>console.error('Session cleanup failed'));
}, 60000).unref();

routes.get(['/uploads/:file', '/api/uploads/:file'], requireAuth, async (req, res) => {
  const file = req.params.file;
  const family = req.user.family_group_id;
  const uri = '/uploads/' + file;
  if (!family || !/^[a-f0-9-]{36}\.(png|jpeg|jpg|webp|gif|pdf)$/i.test(file) ||
      !await db.prepare('SELECT 1 FROM receipt_owners WHERE path = ? AND family_id = ?').get(uri, family)) {
    return res.status(404).json({ error: 'Receipt unavailable' });
  }
  res.set('Cache-Control', 'private, no-store');
  if (file.endsWith('.pdf')) res.attachment(file);
  const item=await db.prepare('SELECT content,mime FROM receipt_files WHERE path=?').get(uri);
  if(!item) return res.status(404).json({error:'Receipt unavailable'});
  res.type(item.mime).send(Buffer.from(item.content));
});
app.use((req, res, next) => {
  const origin = req.get('origin');
  if (origin && !allowedOrigins.has(origin) && ['POST', 'PATCH', 'PUT', 'DELETE'].includes(req.method)) {
    return res.status(403).json({ error: 'Request origin is not allowed' });
  }
  next();
});

const clients = new Map();
async function publish(event) {
  const payload = `data: ${JSON.stringify(event)}\n\n`;
  for (const [res, userId] of clients) {
    const user = await db.prepare('SELECT family_group_id FROM users WHERE id = ?').get(userId);
    if (!user) continue;
    const allowed = event.family_id
      ? (event.user_id
        ? event.user_id === userId
        : user.family_group_id === event.family_id)
      : (event.user_id && event.user_id === userId);
    if (allowed) {
      afterCommit(()=>{if(!res.destroyed)res.write(payload)});
    }
  }
}

function now() {
  return new Date().toISOString();
}


function publicUser(row) {
  if (!row) return null;
  return {
    id: row.id,
    email: row.email,
    display_name: row.display_name,
    full_name: row.full_name,
    family_group_id: row.family_group_id,
    family_role: row.family_role,
    family_revoked: !!row.family_revoked,
    theme: row.theme,
  };
}

async function tokenFor(user) {
  return jwt.sign({ sub: user.id, jti: randomUUID(), sv: await sessionVersion(user.id) }, authSecret, { expiresIn: '7d' });
}

async function sessionVersion(id) {
  return (await db.prepare('SELECT version FROM session_versions WHERE user_id = ?').get(id))?.version || 0;
}
function sessionId(token) { return createHash('sha256').update(token).digest('hex'); }
async function verifySession(token) {
  const payload = jwt.verify(token, authSecret, { algorithms: ['HS256'] });
  if ((payload.sv || 0) !== await sessionVersion(payload.sub) ||
      await db.prepare('SELECT 1 FROM revoked_sessions WHERE id = ?').get(sessionId(token))) throw Error('Session expired');
  return payload;
}

async function requireAuth(req, res, next) {
  const header = req.headers.authorization;
  const token = (header?.startsWith('Bearer ') && header.slice(7)) || req.cookies?.fampocket_token;
  if (!token) return res.status(401).json({ error: 'Authentication required' });
  try {
    const payload = await verifySession(token);
    const user = await db.prepare('SELECT * FROM users WHERE id = ?').get(payload.sub);
    if (!user) return res.status(401).json({ error: 'Session expired' });
    if (user.family_role === 'viewer' && !['GET', 'HEAD'].includes(req.method) &&
        !/^\/api\/(auth\/|notifications(?:\/|$)|account$|sync\/push$|families\/leave$)/.test(req.path)) {
      return res.status(403).json({ error: 'Viewers cannot change shared records' });
    }
    req.user = user;
    req.token = token;
    next();
  } catch {
    res.status(401).json({ error: 'Session expired' });
  }
}

function requireFamily(req, res, next) {
  const familyId = req.params.familyId || req.body?.family_group_id || req.query?.family_group_id || req.user.family_group_id;
  if (!familyId || req.user.family_group_id !== familyId) {
    return res.status(403).json({ error: 'You do not belong to this family' });
  }
  req.familyId = familyId;
  next();
}

async function requireFamilyAdmin(req, res, next) {
  const member = await db.prepare(
    'SELECT role FROM family_members WHERE family_group_id = ? AND user_id = ?',
  ).get(req.user.family_group_id, req.user.id);
  if (member?.role !== 'admin') return res.status(403).json({ error: 'Only a family admin can perform this action' });
  next();
}

function validDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(value || ''))) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function validMonth(value) {
  return /^\d{4}-(0[1-9]|1[0-2])$/.test(String(value || ''));
}

function validEmail(value) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(value || ''));
}

function validFiniteNumber(value, { allowNegative = false, max = null } = {}) {
  if (!['number', 'string'].includes(typeof value) || !/^-?\d+(?:\.\d{1,2})?$/.test(String(value))) return false;
  const number = Number(value);
  if (!Number.isFinite(number)) return false;
  if (!allowNegative && number < 0) return false;
  if (max !== null && number > max) return false;
  return true;
}

const DEFAULT_CATEGORIES = [
  ['Food', 'Utensils', '#f97316'],
  ['Transport', 'Car', '#3b82f6'],
  ['Shopping', 'ShoppingBag', '#a855f7'],
  ['Entertainment', 'Clapperboard', '#ec4899'],
  ['Bills', 'Receipt', '#ef4444'],
  ['Education', 'GraduationCap', '#14b8a6'],
];

function rowObject(row) {
  if (!row) return null;
  const out = { ...row };
  for (const key of Object.keys(out)) {
    if (/^(is_|read|family_revoked|notif_|used_|is_default)/.test(key) && typeof out[key] === 'number') {
      out[key] = !!out[key];
    }
  }
  if ('created_at' in out) out.created_date = out.created_at;
  if ('updated_at' in out) out.updated_date = out.updated_at;
  return out;
}

async function familyObject(row) {
  const family = rowObject(row);
  if (family?.currency === 'INR' && (!family.currency_symbol || family.currency_symbol === '?' || family.currency_symbol === '\u00e2\u201a\u00b9')) {
    family.currency_symbol = '\u20b9';
  }
  if (family) family.income = await rows('SELECT id, date, cents, account, user_id FROM income WHERE family_id = ? ORDER BY date DESC', [family.id]);
  return family;
}

async function rows(sql, params = []) {
  return (await db.prepare(sql).all(...params)).map(rowObject);
}

async function addNotification(event) {
  const id = await createNotification(db, event);
  await publish({ type: 'notification', action: 'created', user_id: event.user_id });
  return id;
}

async function notifyBudgetThreshold(familyId, category, date, previousAmount, currentAmount) {
  const monthKey = date.slice(0, 7);
  const budget = await db.prepare(
    'SELECT amount FROM category_budgets WHERE family_group_id = ? AND category_id = ? AND month_key <= ? ORDER BY month_key DESC, updated_at DESC LIMIT 1',
  ).get(familyId, category.id, monthKey);
  const limit = Math.max(0, Number(budget?.amount ?? category.budget_limit) || 0);
  if (!limit) return;
  const spent = Number((await db.prepare(
    "SELECT COALESCE(SUM(amount), 0) AS spent FROM expenses WHERE family_group_id = ? AND category_id = ? AND deleted_at IS NULL AND substr(date, 1, 7) = ?",
  ).get(familyId, category.id, monthKey)).spent);
  const before = Math.max(0, spent - currentAmount + previousAmount);
  const after = spent;
  let title = '';
  let body = '';
  if (before < limit && after >= limit) {
    title = `${category.name} budget reached`;
    body = `${after.toFixed(2)} spent of ${limit.toFixed(2)} budget this month.`;
  } else if (before < limit * 0.8 && after >= limit * 0.8) {
    title = `${category.name} budget warning`;
    body = `${after.toFixed(2)} spent of ${limit.toFixed(2)} budget this month.`;
  }
  if (!title) return;
  for (const member of await db.prepare('SELECT user_id FROM family_members WHERE family_group_id = ? AND notif_inapp = 1').all(familyId)) {
    await addNotification({ family_group_id: familyId, user_id: member.user_id, type: 'budget', title, body, related_id: category.id });
  }
}

async function addFamilyNotification(familyId, exceptUserId, event) {
  for (const member of await db.prepare('SELECT user_id FROM family_members WHERE family_group_id = ? AND user_id != ? AND notif_inapp = 1').all(familyId, exceptUserId)) {
    await addNotification({ ...event, family_group_id: familyId, user_id: member.user_id });
  }
}

routes.get('/api/health', async (_req, res) => {await db.prepare('SELECT 1 FROM users LIMIT 1').get(); res.json({ok:true});});

routes.get('/api/auth/google/config', (_req, res) => {
  res.json({ enabled: !!process.env.GOOGLE_CLIENT_ID, client_id: process.env.GOOGLE_CLIENT_ID || null });
});

if (cloud) installCloudAuth(routes, db, frontendUrl, async (res,user) => {
  const token=await tokenFor(user);
  res.cookie('fampocket_token',token,{httpOnly:true,sameSite:'lax',secure:process.env.NODE_ENV==='production',maxAge:604800000});
  res.json({user:publicUser(user),token});
});

if (!cloud && !googleOnly) routes.post('/api/auth/register', async (req, res) => {
  const email = String(req.body.email || '').trim().toLowerCase();
  const password = String(req.body.password || '');
  const displayName = String(req.body.display_name || req.body.full_name || '').trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return res.status(400).json({ error: 'Enter a valid email address' });
  if (password.length < 8) return res.status(400).json({ error: 'Password must be at least 8 characters' });
  if (await db.prepare('SELECT id FROM users WHERE email = ?').get(email)) return res.status(409).json({ error: 'Email is already registered' });
  const id = randomUUID();
  await db.prepare(
    'INSERT INTO users (id, email, password_hash, display_name, full_name, created_at) VALUES (?, ?, ?, ?, ?, ?)',
  ).run(id, email, bcrypt.hashSync(password, 12), displayName, displayName, now());
  const user = await db.prepare('SELECT * FROM users WHERE id = ?').get(id);
  await db.prepare('INSERT INTO activity (id, user_id, action, details, created_at) VALUES (?, ?, ?, ?, ?)')
    .run(randomUUID(), id, 'login', 'User registered', now());
  const token = await tokenFor(user);
  res.cookie('fampocket_token', token, { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', maxAge: 7 * 24 * 60 * 60 * 1000 });
  res.status(201).json({ user: publicUser(user), token });
});

if (!cloud && !googleOnly) routes.post('/api/auth/login', async (req, res) => {
  const email = String(req.body.email || '').trim().toLowerCase();
  const password = String(req.body.password || '');
  const user = await db.prepare('SELECT * FROM users WHERE email = ?').get(email);
  if (!user || !bcrypt.compareSync(password, user.password_hash)) return res.status(401).json({ error: 'Invalid email or password' });
  await db.prepare('INSERT INTO activity (id, user_id, action, details, created_at) VALUES (?, ?, ?, ?, ?)')
    .run(randomUUID(), user.id, 'login', 'User logged in', now());
  const token = await tokenFor(user);
  res.cookie('fampocket_token', token, { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', maxAge: 7 * 24 * 60 * 60 * 1000 });
  res.json({ user: publicUser(user), token });
});

routes.post('/api/auth/logout', requireAuth, async (req, res) => {
  await db.prepare('INSERT INTO activity (id, user_id, action, details, created_at) VALUES (?, ?, ?, ?, ?)')
    .run(randomUUID(), req.user.id, 'logout', 'User logged out', now());
  await db.prepare('INSERT INTO revoked_sessions VALUES (?, ?) ON CONFLICT DO NOTHING').run(sessionId(req.token), jwt.decode(req.token).exp);
  res.clearCookie('fampocket_token', { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production' });
  res.json({ ok: true });
});

routes.get('/api/auth/me', async (req, res) => {
  const header = req.headers.authorization;
  const token = (header?.startsWith('Bearer ') && header.slice(7)) || req.cookies?.fampocket_token;
  if (!token) return res.json(null);
  try {
    const payload = await verifySession(token);
    const user = await db.prepare('SELECT * FROM users WHERE id = ?').get(payload.sub);
    res.json(user ? publicUser(user) : null);
  } catch {
    res.json(null);
  }
});

routes.patch('/api/auth/me', requireAuth, async (req, res) => {
  const fields = [];
  const values = [];
  for (const key of ['display_name', 'full_name', 'theme']) {
    if (Object.prototype.hasOwnProperty.call(req.body, key)) {
      fields.push(`${key} = ?`);
      values.push(typeof req.body[key] === 'boolean' ? (req.body[key] ? 1 : 0) : req.body[key]);
    }
  }
  if (typeof req.body.display_name === 'string' && req.body.display_name.trim().length > 50) {
    return res.status(400).json({ error: 'Display name must be 50 characters or fewer' });
  }
  if (typeof req.body.full_name === 'string' && req.body.full_name.trim().length > 100) {
    return res.status(400).json({ error: 'Full name must be 100 characters or fewer' });
  }
  if (fields.length) {
    values.push(req.user.id);
    await db.prepare(`UPDATE users SET ${fields.join(', ')} WHERE id = ?`).run(...values);
  }
  const user = await db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);
  res.json(publicUser(user));
  await publish({ type: 'auth', action: 'updated', user_id: user.id });
});

routes.post('/api/auth/acknowledge-revocation', requireAuth, async (req, res) => {
  if (req.user.family_group_id) return res.status(409).json({ error: 'Family access has not been revoked' });
  await db.prepare('UPDATE users SET family_revoked = 0 WHERE id = ?').run(req.user.id);
  res.json({ ok: true });
});

routes.post('/api/auth/password/reset', (req, res) => {
  res.status(501).json({ error: 'Password reset requires email configuration' });
});

routes.post('/api/auth/password/change', requireAuth, async (req, res) => {
  const currentPassword = String(req.body.current_password || '');
  const newPassword = String(req.body.new_password || '');
  if (!currentPassword) return res.status(400).json({ error: 'Current password is required' });
  if (newPassword.length < 8) return res.status(400).json({ error: 'New password must be at least 8 characters' });
  if (cloud ? !(await changeCloudPassword(db,req.user,currentPassword,newPassword)) : !bcrypt.compareSync(currentPassword, req.user.password_hash)) {
    return res.status(401).json({ error: 'Current password is incorrect' });
  }
  const hash = cloud ? req.user.password_hash : bcrypt.hashSync(newPassword, 12);
  await runTransaction(async () => {
    await db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(hash, req.user.id);
    await db.prepare('INSERT INTO session_versions VALUES (?, 1) ON CONFLICT(user_id) DO UPDATE SET version=session_versions.version+1').run(req.user.id);
  });
  await db.prepare('INSERT INTO activity (id, user_id, action, details, created_at) VALUES (?, ?, ?, ?, ?)')
    .run(randomUUID(), req.user.id, 'password_change', 'Password changed', now());
  res.json({ ok: true });
});

const verifier = new OAuth2Client();
routes.post('/api/auth/google', async (req, res) => {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  if (!clientId) return res.status(501).json({ error: 'Google Sign-In is not configured' });
  const idToken = String(req.body?.credential || '');
  if (!idToken) return res.status(400).json({ error: 'Google credential is required' });
  try {
    let identity;
    try {
      identity = (await verifier.verifyIdToken({idToken,audience:clientId})).getPayload();
    } catch (error) {
      if (error.code || error.response) throw error;
      return res.status(401).json({error:'Invalid Google credential'});
    }
    if (identity.email_verified !== 'true' && identity.email_verified !== true) {
      return res.status(401).json({ error: 'Google email is not verified' });
    }
    if (!identity.sub || !identity.email) return res.status(401).json({ error: 'Invalid Google identity' });
    const email = String(identity.email).trim().toLowerCase();
    let user = await db.prepare('SELECT * FROM users WHERE google_subject = ?').get(identity.sub);
    if (!user) {
      user = await db.prepare('SELECT * FROM users WHERE email = ?').get(email);
      if (user) {
        return res.status(409).json({error:'Use your existing sign-in method to access this account.'});
      } else {
        const id = randomUUID();
        await db.prepare(
          'INSERT INTO users (id, email, password_hash, display_name, full_name, google_subject, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
        ).run(id, email, bcrypt.hashSync(randomBytes(32).toString('hex'), 12), identity.name || '', identity.name || '', identity.sub, now());
        user = await db.prepare('SELECT * FROM users WHERE id = ?').get(id);
      }
    }
    await db.prepare('INSERT INTO activity (id, user_id, action, details, created_at) VALUES (?, ?, ?, ?, ?)')
      .run(randomUUID(), user.id, 'login', 'User logged in with Google', now());
    const token = await tokenFor(user);
    res.cookie('fampocket_token', token, { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', maxAge: 7 * 24 * 60 * 60 * 1000 });
    res.json({ user: publicUser(await db.prepare('SELECT * FROM users WHERE id = ?').get(user.id)), token });
  } catch {
    res.status(502).json({ error: 'Could not verify Google credential' });
  }
});

routes.post('/api/uploads', requireAuth, async (req, res) => {
  const match = String(req.body.data || '').match(/^data:(.+);base64,(.*)$/);
  if (!match) return res.status(400).json({ error: 'Invalid file data' });
  const mime = match[1];
  if (!req.user.family_group_id || !/^(image\/(jpeg|png|webp|gif)|application\/pdf)$/.test(mime)) return res.status(400).json({ error: 'Unsupported file type' });
  const buffer = Buffer.from(match[2], 'base64');
  if (buffer.length > 8 * 1024 * 1024) return res.status(400).json({ error: 'File is too large' });
  const signatures = {'image/png':'89504e470d0a1a0a','image/jpeg':'ffd8ff','application/pdf':'255044462d','image/gif':'47494638','image/webp':'52494646'};
  if (!buffer.subarray(0,8).toString('hex').startsWith(signatures[mime]) ||
      (mime==='image/webp' && buffer.toString('ascii',8,12)!=='WEBP'))
    return res.status(400).json({error:'File content does not match its type'});
  const ext = mime.includes('pdf') ? 'pdf' : (mime.split('/')[1] || 'bin').replace(/[^a-z0-9]/gi, '');
  const name = `${randomUUID()}.${ext}`;
  await db.prepare('INSERT INTO receipt_owners VALUES (?, ?)').run('/uploads/' + name, req.user.family_group_id);
  await db.prepare('INSERT INTO receipt_files(path,content,mime) VALUES (?,?,?)').run('/uploads/'+name,buffer,mime);
  res.status(201).json({ file_url: `/uploads/${name}` });
});

routes.get('/api/events', requireAuth, (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders();
  res.write(`data: ${JSON.stringify({ type: 'connected' })}\n\n`);
  clients.set(res, req.user.id);
  req.on('close', () => clients.delete(res));
});

routes.post('/api/families', requireAuth, async (req, res) => {
  const name = String(req.body.name || '').trim();
  if (!name || name.length > 100) return res.status(400).json({ error: 'Family name must be between 1 and 100 characters' });
  if (req.user.family_group_id) return res.status(409).json({ error: 'You already belong to a family' });
  const currency = req.body.currency || 'INR';
  const currencySymbol = req.body.currency_symbol || '₹';
  if (!['INR', 'USD', 'EUR', 'GBP'].includes(currency) || String(currencySymbol).length > 5) {
    return res.status(400).json({ error: 'Invalid currency' });
  }
  const id = randomUUID();
  const inviteCode = randomBytes(6).toString('hex').toUpperCase();
  await runTransaction(async () => {
    await db.prepare(
      'INSERT INTO families (id, name, invite_code, currency, currency_symbol, monthly_budget, bank_balance, cash_balance, created_by_id, created_at) VALUES (?, ?, ?, ?, ?, 0, 0, 0, ?, ?)',
    ).run(id, name, inviteCode, currency, currencySymbol, req.user.id, now());
    await db.prepare('INSERT INTO family_members (id, family_group_id, user_id, user_name, user_email, role, created_at) VALUES (?, ?, ?, ?, ?, ?, ?) ON CONFLICT (family_group_id,user_id) DO NOTHING')
      .run(randomUUID(), id, req.user.id, req.user.display_name || req.user.full_name || req.user.email, req.user.email, 'admin', now());
    await db.prepare('UPDATE users SET family_group_id = ?, family_role = ?, family_revoked = 0 WHERE id = ?').run(id, 'admin', req.user.id);
    for (const [categoryName, icon, color] of DEFAULT_CATEGORIES) {
      await db.prepare('INSERT INTO categories (id, family_group_id, name, icon, color, is_default, budget_limit, created_at) VALUES (?, ?, ?, ?, ?, 1, 0, ?)')
        .run(randomUUID(), id, categoryName, icon, color, now());
    }
    await db.prepare('INSERT INTO activity (id, user_id, family_group_id, action, details, created_at) VALUES (?, ?, ?, ?, ?, ?)')
      .run(randomUUID(), req.user.id, id, 'family_create', name, now());
  });
  const family = await familyObject(await db.prepare('SELECT * FROM families WHERE id = ?').get(id));
  res.status(201).json(family);
  await publish({ type: 'family', action: 'created', family_id: id });
});

routes.get('/api/families/:familyId', requireAuth, requireFamily, async (req, res) => {
  const family = await familyObject(await db.prepare('SELECT * FROM families WHERE id = ?').get(req.params.familyId));
  const membership = await db.prepare('SELECT role FROM family_members WHERE family_group_id = ? AND user_id = ?')
    .get(req.params.familyId, req.user.id);
  if (membership?.role !== 'admin') family.invite_code = null;
  res.json(family);
});

routes.patch('/api/families/:familyId', requireAuth, requireFamily, requireFamilyAdmin, async (req, res) => {
  const allowed = ['name', 'currency', 'currency_symbol', 'monthly_budget', 'bank_balance', 'cash_balance'];
  const fields = []; const values = [];
  for (const key of allowed) {
    if (!Object.prototype.hasOwnProperty.call(req.body, key)) continue;
    const value = req.body[key];
    if (['monthly_budget', 'bank_balance', 'cash_balance'].includes(key)) {
      if (!validFiniteNumber(value, { max: 1000000000000 })) return res.status(400).json({ error: `${key} must be a non-negative number` });
      fields.push(`${key} = ?`); values.push(Number(value));
    } else if (key === 'name') {
      if (typeof value !== 'string' || !value.trim() || value.trim().length > 100) return res.status(400).json({ error: 'Family name must be between 1 and 100 characters' });
      fields.push(`${key} = ?`); values.push(value.trim());
    } else if (key === 'currency') {
      if (!['INR', 'USD', 'EUR', 'GBP'].includes(value)) return res.status(400).json({ error: 'Invalid currency' });
      fields.push(`${key} = ?`); values.push(value);
    } else {
      if (typeof value !== 'string' || !value.trim() || value.length > 5) return res.status(400).json({ error: 'Invalid currency symbol' });
      fields.push(`${key} = ?`); values.push(value);
    }
  }
  if (!fields.length) return res.json(await familyObject(await db.prepare('SELECT * FROM families WHERE id = ?').get(req.params.familyId)));
  values.push(req.params.familyId);
  await db.prepare(`UPDATE families SET ${fields.join(', ')} WHERE id = ?`).run(...values);
  const family = await familyObject(await db.prepare('SELECT * FROM families WHERE id = ?').get(req.params.familyId));
  res.json(family);
  await publish({ type: 'family', action: 'updated', family_id: req.params.familyId });
});

routes.post('/api/families/:familyId/balance', requireAuth, requireFamily, requireFamilyAdmin, async (req, res) => {
  const family = await db.prepare('SELECT * FROM families WHERE id = ?').get(req.params.familyId);
  if (!family) return res.status(404).json({ error: 'Family not found' });

  if (!['set', 'delta'].includes(req.body.mode)) {
    return res.status(400).json({ error: 'Invalid balance operation mode' });
  }
  const mode = req.body.mode;
  const bankInput = mode === 'set' ? req.body.bank_balance : req.body.bank;
  const cashInput = mode === 'set' ? req.body.cash_balance : req.body.cash;
  if (bankInput === undefined && cashInput === undefined) {
    return res.status(400).json({ error: 'At least one balance amount is required' });
  }

  let bankBalance = Number(family.bank_balance) || 0;
  let cashBalance = Number(family.cash_balance) || 0;
  if (bankInput !== undefined) {
    if (!validFiniteNumber(bankInput, { allowNegative: mode === 'delta', max: 1000000000000 })) {
      return res.status(400).json({ error: 'Invalid bank balance' });
    }
    bankBalance = mode === 'set' ? Number(bankInput) : bankBalance + Number(bankInput);
  }
  if (cashInput !== undefined) {
    if (!validFiniteNumber(cashInput, { allowNegative: mode === 'delta', max: 1000000000000 })) {
      return res.status(400).json({ error: 'Invalid cash balance' });
    }
    cashBalance = mode === 'set' ? Number(cashInput) : cashBalance + Number(cashInput);
  }
  if (bankBalance < 0 || cashBalance < 0) {
    return res.status(400).json({ error: 'Balance cannot be negative' });
  }

  await runTransaction(async () => {
    await db.prepare('UPDATE families SET bank_balance = ROUND(?,2), cash_balance = ROUND(?,2) WHERE id = ?')
      .run(bankBalance, cashBalance, req.params.familyId);
  });
  const updated = await familyObject(await db.prepare('SELECT * FROM families WHERE id = ?').get(req.params.familyId));
  res.json(updated);
  await publish({ type: 'family', action: 'balance_updated', family_id: req.params.familyId });
});

routes.post('/api/families/leave', requireAuth, async (req, res) => {
  const familyId = req.user.family_group_id;
  if (!familyId || (await db.prepare('SELECT created_by_id FROM families WHERE id=?').get(familyId))?.created_by_id === req.user.id)
    return res.status(409).json({ error: 'Family owners cannot leave their family.' });
  await runTransaction(async () => {
    await db.prepare('DELETE FROM family_members WHERE family_group_id=? AND user_id=?').run(familyId, req.user.id);
    await db.prepare('UPDATE users SET family_group_id=NULL, family_role=NULL WHERE id=?').run(req.user.id);
  });
  await publish({ type: 'family', action: 'left', family_id: familyId });
  res.json({ ok: true });
});

routes.post('/api/families/join', requireAuth, async (req, res) => {
  const code = String(req.body.invite_code || '').trim().toUpperCase();
  if (!/^[A-F0-9]{12}$/.test(code)) return res.status(404).json({ error: 'No family found with that code' });
  const family = await db.prepare('SELECT * FROM families WHERE invite_code = ?').get(code);
  if (!family) return res.status(404).json({ error: 'No family found with that code' });
  if (req.user.family_group_id && req.user.family_group_id !== family.id) return res.status(409).json({ error: 'You already belong to another family' });
  const existingMembership = await db.prepare('SELECT role FROM family_members WHERE family_group_id = ? AND user_id = ?')
    .get(family.id, req.user.id);
  if (req.user.family_group_id === family.id && existingMembership) {
    return res.json(await familyObject(family));
  }
  const role = existingMembership?.role || 'member';
  await runTransaction(async () => {
    await db.prepare('UPDATE users SET family_group_id = ?, family_role = ?, family_revoked = 0 WHERE id = ?').run(family.id, role, req.user.id);
    await db.prepare('INSERT INTO family_members (id, family_group_id, user_id, user_name, user_email, role, created_at) VALUES (?, ?, ?, ?, ?, ?, ?) ON CONFLICT (family_group_id,user_id) DO NOTHING')
      .run(randomUUID(), family.id, req.user.id, req.user.display_name || req.user.full_name || req.user.email, req.user.email, role, now());
  });
  res.json(await familyObject({ ...family, invite_code: role === 'admin' ? family.invite_code : null }));
  await publish({ type: 'family', action: 'member_joined', family_id: family.id });
});

routes.get('/api/families/:familyId/members', requireAuth, requireFamily, async (req, res) => {
  res.json(await rows('SELECT * FROM family_members WHERE family_group_id = ? ORDER BY created_at ASC', [req.params.familyId]));
});

routes.get('/api/family-members', requireAuth, async (req, res) => {
  const familyId = req.query.family_group_id;
  if (!familyId || familyId !== req.user.family_group_id) return res.status(403).json({ error: 'Forbidden' });
  res.json(await rows('SELECT * FROM family_members WHERE family_group_id = ? ORDER BY created_at ASC', [familyId]));
});

routes.patch('/api/family-members/:id', requireAuth, async (req, res) => {
  const member = await db.prepare('SELECT * FROM family_members WHERE id = ?').get(req.params.id);
  if (!member || member.family_group_id !== req.user.family_group_id) return res.status(404).json({ error: 'Member not found' });
  const isAdmin = (await db.prepare('SELECT role FROM family_members WHERE family_group_id = ? AND user_id = ?').get(member.family_group_id, req.user.id))?.role === 'admin';
  if (Object.prototype.hasOwnProperty.call(req.body, 'role') && !isAdmin) return res.status(403).json({ error: 'Only a family admin can change member roles' });
  if (member.user_id !== req.user.id && !isAdmin) return res.status(403).json({ error: 'You can only update your own member settings' });
  if (req.body.role !== undefined && !['admin', 'member', 'viewer'].includes(req.body.role)) return res.status(400).json({ error: 'Invalid family role' });
  if (['member', 'viewer'].includes(req.body.role) &&
      (await db.prepare('SELECT created_by_id FROM families WHERE id = ?').get(member.family_group_id))?.created_by_id === member.user_id) {
    return res.status(409).json({ error: 'The family owner must remain an admin' });
  }
  if (req.body.user_name !== undefined && (typeof req.body.user_name !== 'string' || !req.body.user_name.trim() || req.body.user_name.trim().length > 50)) {
    return res.status(400).json({ error: 'Member name must be between 1 and 50 characters' });
  }
  for (const key of ['notif_inapp', 'notif_email']) {
    if (Object.prototype.hasOwnProperty.call(req.body, key) && typeof req.body[key] !== 'boolean') {
      return res.status(400).json({ error: `${key} must be a boolean` });
    }
  }
  if (member.role === 'admin' && ['member', 'viewer'].includes(req.body.role) &&
      (await db.prepare('SELECT COUNT(*) AS count FROM family_members WHERE family_group_id = ? AND role = ?').get(member.family_group_id, 'admin')).count <= 1) {
    return res.status(409).json({ error: 'A family must have at least one admin' });
  }
  const fields = []; const values = [];
  for (const key of ['user_name', 'role', 'notif_inapp', 'notif_email']) {
    if (Object.prototype.hasOwnProperty.call(req.body, key)) {
      fields.push(`${key} = ?`);
      values.push(key === 'user_name' ? req.body[key].trim() : typeof req.body[key] === 'boolean' ? (req.body[key] ? 1 : 0) : req.body[key]);
    }
  }
  if (fields.length || req.body.role !== undefined) {
    await runTransaction(async () => {
      if (fields.length) {
        values.push(member.id);
        await db.prepare(`UPDATE family_members SET ${fields.join(', ')} WHERE id = ?`).run(...values);
      }
      if (req.body.role !== undefined) await db.prepare('UPDATE users SET family_role = ? WHERE id = ?').run(req.body.role, member.user_id);
    });
  }
  res.json(rowObject(await db.prepare('SELECT * FROM family_members WHERE id = ?').get(member.id)));
  await publish({ type: 'family', action: 'member_updated', family_id: member.family_group_id });
});

routes.delete('/api/family-members/:id', requireAuth, async (req, res) => {
  const member = await db.prepare('SELECT * FROM family_members WHERE id = ?').get(req.params.id);
  if (!member || member.family_group_id !== req.user.family_group_id) return res.status(404).json({ error: 'Member not found' });
  if (member.user_id === req.user.id) return res.status(400).json({ error: 'Use account settings to leave or delete the family' });
  const remover = await db.prepare('SELECT role FROM family_members WHERE family_group_id = ? AND user_id = ?').get(member.family_group_id, req.user.id);
  if (remover?.role !== 'admin') return res.status(403).json({ error: 'Only a family admin can remove members' });
  if ((await db.prepare('SELECT created_by_id FROM families WHERE id = ?').get(member.family_group_id))?.created_by_id === member.user_id) {
    return res.status(409).json({ error: 'The family owner cannot be removed' });
  }
  await runTransaction(async () => {
    await db.prepare('UPDATE users SET family_group_id = NULL, family_role = NULL, family_revoked = 1 WHERE id = ?').run(member.user_id);
    await db.prepare('DELETE FROM family_members WHERE id = ?').run(member.id);
  });
  res.json({ ok: true });
  await publish({ type: 'family', action: 'member_removed', family_id: member.family_group_id });
});

routes.get('/api/categories', requireAuth, async (req, res) => {
  const familyId = req.query.family_group_id;
  if (!familyId || familyId !== req.user.family_group_id) return res.status(403).json({ error: 'Forbidden' });
  res.json(await rows('SELECT * FROM categories WHERE family_group_id = ? ORDER BY name ASC', [familyId]));
});

routes.post('/api/categories/ensure-default', requireAuth, async (req, res) => {
  const familyId = req.body.family_group_id;
  if (!familyId || familyId !== req.user.family_group_id) return res.status(403).json({ error: 'Forbidden' });
  if (await db.prepare('SELECT 1 FROM categories WHERE family_group_id = ? LIMIT 1').get(familyId)) {
    return res.json({ ok: true, created: false });
  }
  await runTransaction(async () => {
    for (const [name, icon, color] of DEFAULT_CATEGORIES) {
      await db.prepare('INSERT INTO categories (id, family_group_id, name, icon, color, is_default, budget_limit, created_at) VALUES (?, ?, ?, ?, ?, 1, 0, ?)')
        .run(randomUUID(), familyId, name, icon, color, now());
    }
  });
  res.json({ ok: true, created: true });
  await publish({ type: 'categories', action: 'created', family_id: familyId });
});

routes.post('/api/categories', requireAuth, requireFamilyAdmin, async (req, res) => {
  if (!req.body.family_group_id || req.body.family_group_id !== req.user.family_group_id) return res.status(403).json({ error: 'Forbidden' });
  const name = String(req.body.name || '').trim();
  if (!name || name.length > 50) return res.status(400).json({ error: 'Category name must be between 1 and 50 characters' });
  const budgetLimit = req.body.budget_limit === undefined ? 0 : Number(req.body.budget_limit);
  if (!Number.isFinite(budgetLimit) || budgetLimit < 0) return res.status(400).json({ error: 'Category budget must be a non-negative number' });
  const id = randomUUID();
  await db.prepare('INSERT INTO categories (id, family_group_id, name, icon, color, is_default, budget_limit, created_at) VALUES (?, ?, ?, ?, ?, 0, ?, ?)')
    .run(id, req.body.family_group_id, name, req.body.icon || null, req.body.color || null, budgetLimit, now());
  res.status(201).json(rowObject(await db.prepare('SELECT * FROM categories WHERE id = ?').get(id)));
  await publish({ type: 'categories', action: 'created', family_id: req.body.family_group_id });
});

routes.delete('/api/categories/:id', requireAuth, requireFamilyAdmin, async (req, res) => {
  const category = await db.prepare('SELECT * FROM categories WHERE id = ?').get(req.params.id);
  if (!category || category.family_group_id !== req.user.family_group_id) return res.status(404).json({ error: 'Category not found' });
  if (await db.prepare('SELECT 1 FROM expenses WHERE category_id = ? LIMIT 1').get(category.id)) {
    return res.status(409).json({ error: 'Category is linked to expenses and cannot be deleted' });
  }
  await runTransaction(async () => {
    await db.prepare('DELETE FROM category_budgets WHERE category_id = ?').run(category.id);
    await db.prepare('DELETE FROM categories WHERE id = ?').run(category.id);
  });
  res.json({ ok: true });
  await publish({ type: 'categories', action: 'deleted', family_id: category.family_group_id });
});

function balanceBucket(method) {
  return method === 'cash' ? 'cash' : 'bank';
}

routes.get('/api/expenses', requireAuth, async (req, res) => {
  const familyId = req.query.family_group_id;
  if (!familyId || familyId !== req.user.family_group_id) return res.status(403).json({ error: 'Forbidden' });
  res.json(await rows('SELECT * FROM expenses WHERE family_group_id = ? AND deleted_at IS NULL ORDER BY date DESC, created_at DESC, id DESC', [familyId]));
});

routes.get('/api/expenses/:id', requireAuth, async (req, res) => {
  const expense = await db.prepare('SELECT * FROM expenses WHERE id = ?').get(req.params.id);
  if (!expense || expense.family_group_id !== req.user.family_group_id) return res.status(404).json({ error: 'Expense not found' });
  res.json(rowObject(expense));
});

routes.post('/api/expenses', requireAuth, async (req, res) => {
  const data = req.body;
  const familyId = data.family_group_id;
  if (!familyId || familyId !== req.user.family_group_id) return res.status(403).json({ error: 'Forbidden' });
  if (!validFiniteNumber(data.amount, { max: 1000000000000 })) return res.status(400).json({ error: 'Amount must be greater than zero' });
  const amount = Number(data.amount);
  if (amount <= 0) return res.status(400).json({ error: 'Amount must be greater than zero' });
  if (!validDate(data.date)) return res.status(400).json({ error: 'Valid date required' });
  if (!['upi', 'card', 'cash', 'bank_transfer', 'other'].includes(data.payment_method || 'upi')) return res.status(400).json({ error: 'Invalid payment method' });
  if (data.category_id && !await db.prepare('SELECT id FROM categories WHERE id = ? AND family_group_id = ?').get(data.category_id, familyId)) {
    return res.status(400).json({ error: 'Category does not belong to this family' });
  }
  if (String(data.note || '').length > 1000) return res.status(400).json({ error: 'Note must be 1000 characters or fewer' });
  const id = randomUUID();
  const bucket = balanceBucket(data.payment_method);
  await runTransaction(async () => {
    await db.prepare(
      'INSERT INTO expenses (id, family_group_id, category_id, category_name, amount, note, date, payment_method, receipt_url, is_recurring, created_by_id, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
    ).run(id, familyId, data.category_id || null, data.category_name || '', amount, data.note || '', data.date, data.payment_method || 'upi', data.receipt_url || null, data.is_recurring ? 1 : 0, req.user.id, now(), now());
    await db.prepare(`UPDATE families SET ${bucket === 'cash' ? 'cash_balance' : 'bank_balance'} = ROUND(${bucket === 'cash' ? 'cash_balance' : 'bank_balance'} - ?, 2) WHERE id = ?`).run(amount, familyId);
  });
  const expense = rowObject(await db.prepare('SELECT * FROM expenses WHERE id = ?').get(id));
  await addFamilyNotification(familyId, req.user.id, {
    type: 'transaction',
    title: 'Expense added',
    body: `${req.user.display_name || req.user.email} spent ${amount}`,
    related_id: id,
  });
  const category = await db.prepare('SELECT * FROM categories WHERE id = ?').get(data.category_id);
  if (category) await notifyBudgetThreshold(familyId, category, data.date, 0, amount);
  await db.prepare('INSERT INTO activity (id, user_id, family_group_id, action, details, created_at) VALUES (?, ?, ?, ?, ?, ?)')
    .run(randomUUID(), req.user.id, familyId, 'expense_create', `${amount} ${data.category_name || ''}`, now());
  res.status(201).json(expense);
  await publish({ type: 'expense', action: 'created', family_id: familyId, expense_id: id });
});

routes.patch('/api/expenses/:id', requireAuth, async (req, res) => {
  const old = await db.prepare('SELECT * FROM expenses WHERE id = ?').get(req.params.id);
  if (!old || old.family_group_id !== req.user.family_group_id) return res.status(404).json({ error: 'Expense not found' });
  const member = await db.prepare('SELECT role FROM family_members WHERE family_group_id = ? AND user_id = ?').get(old.family_group_id, req.user.id);
  if (old.created_by_id !== req.user.id && member?.role !== 'admin') return res.status(403).json({ error: 'You can only edit your own expenses' });
  if (req.body.amount !== undefined && !validFiniteNumber(req.body.amount, { max: 1000000000000 })) {
    return res.status(400).json({ error: 'Amount must be greater than zero' });
  }
  const amount = req.body.amount === undefined ? old.amount : Number(req.body.amount);
  if (amount <= 0) return res.status(400).json({ error: 'Amount must be greater than zero' });
  const data = { ...rowObject(old), ...req.body, amount };
  if (!validDate(data.date)) return res.status(400).json({ error: 'Valid date required' });
  if (!['upi', 'card', 'cash', 'bank_transfer', 'other'].includes(data.payment_method || 'upi')) return res.status(400).json({ error: 'Invalid payment method' });
  if (data.category_id && !await db.prepare('SELECT id FROM categories WHERE id = ? AND family_group_id = ?').get(data.category_id, old.family_group_id)) {
    return res.status(400).json({ error: 'Category does not belong to this family' });
  }
  if (String(data.note || '').length > 1000) return res.status(400).json({ error: 'Note must be 1000 characters or fewer' });
  const oldBucket = balanceBucket(old.payment_method);
  const newBucket = balanceBucket(data.payment_method);
  await runTransaction(async () => {
    await db.prepare(
    'UPDATE expenses SET category_id = ?, category_name = ?, amount = ?, note = ?, date = ?, payment_method = ?, receipt_url = ?, is_recurring = ?, updated_at = ?, version = version + 1 WHERE id = ?',
    ).run(data.category_id || null, data.category_name || '', amount, data.note || '', data.date || old.date, data.payment_method || 'upi', data.receipt_url || null, data.is_recurring ? 1 : 0, now(), old.id);
    await db.prepare(`UPDATE families SET ${oldBucket === 'cash' ? 'cash_balance' : 'bank_balance'} = ROUND(${oldBucket === 'cash' ? 'cash_balance' : 'bank_balance'} + ?, 2) WHERE id = ?`).run(old.amount, old.family_group_id);
    await db.prepare(`UPDATE families SET ${newBucket === 'cash' ? 'cash_balance' : 'bank_balance'} = ROUND(${newBucket === 'cash' ? 'cash_balance' : 'bank_balance'} - ?, 2) WHERE id = ?`).run(amount, old.family_group_id);
  });
  await db.prepare('INSERT INTO activity (id, user_id, family_group_id, action, details, created_at) VALUES (?, ?, ?, ?, ?, ?)')
    .run(randomUUID(), req.user.id, old.family_group_id, 'expense_update', `${amount}`, now());
  const category = data.category_id ? await db.prepare('SELECT * FROM categories WHERE id = ?').get(data.category_id) : null;
  if (category) {
    const samePeriod = old.category_id === data.category_id && old.date.slice(0, 7) === data.date.slice(0, 7);
    await notifyBudgetThreshold(
      old.family_group_id,
      category,
      data.date,
      samePeriod ? old.amount : 0,
      amount,
    );
  }
  res.json(rowObject(await db.prepare('SELECT * FROM expenses WHERE id = ?').get(old.id)));
  await publish({ type: 'expense', action: 'updated', family_id: old.family_group_id, expense_id: old.id });
});

routes.delete('/api/expenses/:id', requireAuth, async (req, res) => {
  const old = await db.prepare('SELECT * FROM expenses WHERE id = ?').get(req.params.id);
  if (!old || old.deleted_at || old.family_group_id !== req.user.family_group_id) return res.status(404).json({ error: 'Expense not found' });
  const member = await db.prepare('SELECT role FROM family_members WHERE family_group_id = ? AND user_id = ?').get(old.family_group_id, req.user.id);
  if (old.created_by_id !== req.user.id && member?.role !== 'admin') return res.status(403).json({ error: 'You can only delete your own expenses' });
  const bucket = balanceBucket(old.payment_method);
  await runTransaction(async () => {
    await db.prepare(`UPDATE families SET ${bucket === 'cash' ? 'cash_balance' : 'bank_balance'} = ROUND(${bucket === 'cash' ? 'cash_balance' : 'bank_balance'} + ?, 2) WHERE id = ?`).run(old.amount, old.family_group_id);
    const deletedAt = now();
    await db.prepare('UPDATE expenses SET deleted_at = ?, updated_at = ?, version = version + 1 WHERE id = ?')
      .run(deletedAt, deletedAt, old.id);
  });
  await db.prepare('INSERT INTO activity (id, user_id, family_group_id, action, details, created_at) VALUES (?, ?, ?, ?, ?, ?)')
    .run(randomUUID(), req.user.id, old.family_group_id, 'expense_delete', `${old.amount}`, now());
  res.json({ ok: true });
  await publish({ type: 'expense', action: 'deleted', family_id: old.family_group_id, expense_id: old.id });
});

routes.get('/api/sync/snapshot', requireAuth, async (req, res) => {
  const familyId = req.user.family_group_id;
  if (!familyId) return res.status(400).json({ error: 'Family required' });
  const family = await db.prepare('SELECT * FROM families WHERE id = ?').get(familyId);
  const member = await db.prepare('SELECT role FROM family_members WHERE family_group_id = ? AND user_id = ?').get(familyId, req.user.id);
  const snapshot = {
    family: await familyObject({
      ...family,
      invite_code: member?.role === 'admin' ? family.invite_code : null,
    }),
    family_members: await rows('SELECT * FROM family_members WHERE family_group_id = ? ORDER BY created_at ASC', [familyId]),
    categories: await rows('SELECT * FROM categories WHERE family_group_id = ? ORDER BY name ASC', [familyId]),
    expenses: await rows('SELECT * FROM expenses WHERE family_group_id = ? ORDER BY date DESC, created_at DESC, id DESC', [familyId]),
    category_budgets: await rows('SELECT * FROM category_budgets WHERE family_group_id = ? ORDER BY month_key DESC, category_name ASC', [familyId]),
    goals: await rows('SELECT * FROM goals WHERE family_group_id = ? ORDER BY created_at DESC', [familyId]),
    contributions: await rows('SELECT * FROM contributions WHERE family_group_id = ? ORDER BY date DESC', [familyId]),
    notifications: await rows('SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 100', [req.user.id]),
    invitations: member?.role === 'admin'
      ? await rows(
        `SELECT i.*, u.display_name AS invited_by_name,
          CASE WHEN i.used_at IS NOT NULL THEN 'joined'
               WHEN i.expires_at <= ? THEN 'expired'
               ELSE 'pending' END AS status
         FROM invitations i LEFT JOIN users u ON u.id = i.created_by_id
         WHERE i.family_group_id = ? ORDER BY i.created_at DESC`,
        [now(), familyId],
      )
      : [],
    cursor: now(),
  };
  res.json(snapshot);
});

routes.post('/api/sync/push', requireAuth, async (req, res) => {
  const familyId = req.user.family_group_id;
  if (!familyId) return res.status(400).json({ error: 'Family required' });
  const operations = Array.isArray(req.body?.operations) ? req.body.operations : [];
  const results = [];

  for (const operation of operations) {
    if (!operation || typeof operation !== 'object') {
      results.push({ status: 'failed', reason: 'Invalid operation' });
      continue;
    }
    const entity = operation.entity;
    const action = operation.action;
    if (req.user.family_role === 'viewer' && entity !== 'notification') {
      results.push({ status: 'failed', reason: 'Read-only family access', code: 403 });
      continue;
    }
    if (!['expense', 'family_group', 'family_balance', 'category', 'category_budget', 'goal', 'contribution', 'notification', 'family_member', 'invitation'].includes(entity)) {
      results.push({ id: operation.id, status: 'ignored', reason: 'Unsupported entity' });
      continue;
    }
    const id = String(operation.id || '');
    if (!id) {
      results.push({ id: '', status: 'rejected', reason: 'Missing record id' });
      continue;
    }
    const data = operation.data || {};
    if ((operation.owner_id && operation.owner_id !== req.user.id) ||
        (operation.family_group_id && operation.family_group_id !== familyId) ||
        (data.family_group_id && data.family_group_id !== familyId)) {
      results.push({ id, status: 'rejected', reason: 'Account or family changed' });
      continue;
    }
    const incomingVersion = Number(operation.version || data.version || 1);
    const baseVersion = Number(operation.base_version || data._sync_base?.version || 0);
    if (!Number.isSafeInteger(incomingVersion) || incomingVersion < 1 || !Number.isSafeInteger(baseVersion) || baseVersion < 0 ||
        (entity !== 'family_balance' && !['create', 'update', 'delete'].includes(action))) {
      results.push({ status: 'failed', code: 400, reason: 'Invalid version or action' });
      continue;
    }
    const incomingTimestamp = now();
    try {
      if (entity === 'family_balance') {
        const operationId = String(operation.operation_id || id);
        const alreadyApplied = await db.prepare('SELECT * FROM sync_applied_ops WHERE operation_id = ?').get(operationId);
        if (alreadyApplied && (alreadyApplied.user_id !== req.user.id || alreadyApplied.family_group_id !== familyId)) throw new Error('Balance operation belongs to another account');
        if (!alreadyApplied) {
          const member = await db.prepare('SELECT role FROM family_members WHERE family_group_id = ? AND user_id = ?').get(familyId, req.user.id);
          if (member?.role !== 'admin') throw Object.assign(new Error('Only a family admin can change balances'), { status: 403 });
          const family = await db.prepare('SELECT * FROM families WHERE id = ?').get(familyId);
          let bankBalance = Number(family.bank_balance) || 0;
          let cashBalance = Number(family.cash_balance) || 0;
          if (data.mode === 'delta') {
            if (![data.bank ?? 0, data.cash ?? 0].every(v => validFiniteNumber(v, { allowNegative: true, max: 1e12 }))) throw new Error('Invalid balance amount');
            bankBalance += Number(data.bank || 0);
            cashBalance += Number(data.cash || 0);
          } else if (data.mode === 'set') {
            bankBalance = Number(data.bank_balance);
            cashBalance = Number(data.cash_balance);
          } else {
            throw Object.assign(new Error('Invalid balance operation mode'), { status: 400 });
          }
          if (!Number.isFinite(bankBalance) || !Number.isFinite(cashBalance) || bankBalance < 0 || cashBalance < 0) {
            throw Object.assign(new Error('Balance cannot be negative'), { status: 400 });
          }
          await runTransaction(async () => {
            await db.prepare('UPDATE families SET bank_balance = ROUND(?,2), cash_balance = ROUND(?,2) WHERE id = ?').run(bankBalance, cashBalance, familyId);
            if (data.income_date) {
              const bank = Number(data.bank || 0), cash = Number(data.cash || 0);
              if (data.mode !== 'delta' || !validDate(data.income_date) || bank < 0 || cash < 0 || (bank > 0) === (cash > 0)) throw new Error('Invalid income');
              await db.prepare('INSERT INTO income VALUES (?, ?, ?, ?, ?, ?)').run(operationId, familyId, req.user.id,
                data.income_date, Math.round((bank + cash) * 100), bank ? 'bank' : 'cash');
            }
            await db.prepare('INSERT INTO sync_applied_ops (operation_id, user_id, family_group_id, entity, applied_at) VALUES (?, ?, ?, ?, ?)')
              .run(operationId, req.user.id, familyId, entity, now());
          });
        }
        const familyRecord = await db.prepare('SELECT * FROM families WHERE id = ?').get(familyId);
        const familyRole = (await db.prepare('SELECT role FROM family_members WHERE family_group_id = ? AND user_id = ?').get(familyId, req.user.id))?.role;
        if (familyRole !== 'admin') familyRecord.invite_code = null;
        results.push({ id, status: 'synced', record: await familyObject(familyRecord) });
        await publish({ type: 'family', action: 'balance_updated', family_id: familyId });
        continue;
      }

      if (entity !== 'expense') {
        await runTransaction(async () => {
        const changed = data.__changed_fields && typeof data.__changed_fields === 'object'
          ? data.__changed_fields
          : data;
        const isAdmin = (await db.prepare('SELECT role FROM family_members WHERE family_group_id = ? AND user_id = ?').get(familyId, req.user.id))?.role === 'admin';
        let record = null;
        if (entity === 'family_group') {
          if (!isAdmin) throw Object.assign(new Error('Only a family admin can update family settings'), { status: 403 });
          const allowed = ['name', 'currency', 'currency_symbol', 'monthly_budget'];
          const fields = [];
          const values = [];
          for (const field of allowed) {
            if (!Object.prototype.hasOwnProperty.call(changed, field)) continue;
            const value = changed[field];
            if (field === 'monthly_budget' && !validFiniteNumber(value, { max: 1000000000000 })) {
              throw Object.assign(new Error('monthly_budget must be a non-negative number'), { status: 400 });
            }
            if (field === 'name' && (typeof value !== 'string' || !value.trim() || value.trim().length > 100)) {
              throw Object.assign(new Error('Family name must be between 1 and 100 characters'), { status: 400 });
            }
            if (field === 'currency' && !['INR', 'USD', 'EUR', 'GBP'].includes(value)) {
              throw Object.assign(new Error('Invalid currency'), { status: 400 });
            }
            if (field === 'currency_symbol' && (typeof value !== 'string' || !value.trim() || value.length > 5)) {
              throw Object.assign(new Error('Invalid currency symbol'), { status: 400 });
            }
            fields.push(`${field} = ?`);
            values.push(field === 'monthly_budget' ? Number(value) : field === 'name' ? value.trim() : value);
          }
          if (fields.length) await db.prepare(`UPDATE families SET ${fields.join(', ')} WHERE id = ?`).run(...values, familyId);
          record = await familyObject(await db.prepare('SELECT * FROM families WHERE id = ?').get(familyId));
        } else if (entity === 'family_member') {
          const member = await db.prepare('SELECT * FROM family_members WHERE id = ? AND family_group_id = ?').get(id, familyId);
          if (!member) throw Object.assign(new Error('Member not found'), { status: 404 });
          if (action === 'delete') {
            if (!isAdmin) throw Object.assign(new Error('Only a family admin can remove members'), { status: 403 });
            if (member.user_id === req.user.id) throw Object.assign(new Error('Use account settings to leave or delete the family'), { status: 400 });
            if ((await db.prepare('SELECT created_by_id FROM families WHERE id = ?').get(familyId))?.created_by_id === member.user_id) {
              throw Object.assign(new Error('The family owner cannot be removed'), { status: 409 });
            }
            await db.prepare('UPDATE users SET family_group_id = NULL, family_role = NULL, family_revoked = 1 WHERE id = ?').run(member.user_id);
            await db.prepare('DELETE FROM family_members WHERE id = ?').run(id);
            results.push({ id, status: 'synced', record: null });
            await publish({ type: 'family', action: 'member_removed', family_id: familyId });
            return;
          }
          if (member.user_id !== req.user.id && !isAdmin) throw Object.assign(new Error('You can only update your own member settings'), { status: 403 });
          if (changed.role !== undefined && !isAdmin) throw Object.assign(new Error('Only a family admin can change member roles'), { status: 403 });
          if (changed.role !== undefined && !['admin', 'member', 'viewer'].includes(changed.role)) {
            throw Object.assign(new Error('Invalid family role'), { status: 400 });
          }
          if (['member', 'viewer'].includes(changed.role) &&
              (await db.prepare('SELECT created_by_id FROM families WHERE id = ?').get(familyId))?.created_by_id === member.user_id) {
            throw Object.assign(new Error('The family owner must remain an admin'), { status: 409 });
          }
          if (member.role === 'admin' && ['member', 'viewer'].includes(changed.role) &&
              (await db.prepare('SELECT COUNT(*) AS count FROM family_members WHERE family_group_id = ? AND role = ?').get(familyId, 'admin')).count <= 1) {
            throw Object.assign(new Error('A family must have at least one admin'), { status: 409 });
          }
          if (changed.user_name !== undefined && (typeof changed.user_name !== 'string' || !changed.user_name.trim() || changed.user_name.trim().length > 50)) {
            throw Object.assign(new Error('Member name must be between 1 and 50 characters'), { status: 400 });
          }
          for (const field of ['notif_inapp', 'notif_email']) {
            if (Object.prototype.hasOwnProperty.call(changed, field) && typeof changed[field] !== 'boolean') {
              throw Object.assign(new Error(`${field} must be a boolean`), { status: 400 });
            }
          }
          const allowed = ['user_name', 'role', 'notif_inapp', 'notif_email'];
          const fields = [];
          const values = [];
          for (const field of allowed) {
            if (!Object.prototype.hasOwnProperty.call(changed, field)) continue;
            fields.push(`${field} = ?`);
            values.push(typeof changed[field] === 'boolean' ? Number(changed[field]) : field === 'user_name' ? changed[field].trim() : changed[field]);
          }
          if (fields.length) await db.prepare(`UPDATE family_members SET ${fields.join(', ')} WHERE id = ?`).run(...values, id);
          if (changed.role !== undefined) await db.prepare('UPDATE users SET family_role = ? WHERE id = ?').run(changed.role, member.user_id);
          record = rowObject(await db.prepare('SELECT * FROM family_members WHERE id = ?').get(id));
        } else if (entity === 'category') {
          if (!isAdmin) throw Object.assign(new Error('Only a family admin can manage categories'), { status: 403 });
          const existing = await db.prepare('SELECT * FROM categories WHERE id = ? AND family_group_id = ?').get(id, familyId);
          if (action === 'delete') {
            if (existing && await db.prepare('SELECT 1 FROM expenses WHERE category_id = ? LIMIT 1').get(id)) {
              throw Object.assign(new Error('Category is linked to expenses and cannot be deleted'), { status: 409 });
            }
            await db.prepare('DELETE FROM category_budgets WHERE category_id = ? AND family_group_id = ?').run(id, familyId);
            await db.prepare('DELETE FROM categories WHERE id = ? AND family_group_id = ?').run(id, familyId);
          } else if (!existing) {
            const name = String(data.name || '').trim();
            if (!name || name.length > 50) throw Object.assign(new Error('Category name must be between 1 and 50 characters'), { status: 400 });
            const budgetLimit = data.budget_limit === undefined ? 0 : Number(data.budget_limit);
            if (!Number.isFinite(budgetLimit) || budgetLimit < 0) throw Object.assign(new Error('Category budget must be a non-negative number'), { status: 400 });
            await db.prepare('INSERT INTO categories (id, family_group_id, name, icon, color, is_default, budget_limit, created_at) VALUES (?, ?, ?, ?, ?, 0, ?, ?)')
              .run(id, familyId, name, data.icon || null, data.color || null, budgetLimit, incomingTimestamp);
          }
          record = await db.prepare('SELECT * FROM categories WHERE id = ? AND family_group_id = ?').get(id, familyId);
        } else if (entity === 'category_budget') {
          if (!isAdmin) throw Object.assign(new Error('Only a family admin can manage budgets'), { status: 403 });
          const existing = await db.prepare('SELECT * FROM category_budgets WHERE id = ? AND family_group_id = ?').get(id, familyId)
            || await db.prepare('SELECT * FROM category_budgets WHERE family_group_id = ? AND category_id = ? AND month_key = ?').get(familyId, data.category_id, data.month_key);
          if (action === 'delete') {
            if (existing) await db.prepare('DELETE FROM category_budgets WHERE id = ?').run(existing.id);
          } else {
            const category = await db.prepare('SELECT * FROM categories WHERE id = ? AND family_group_id = ?').get(data.category_id || existing?.category_id, familyId);
            const monthKey = data.month_key || existing?.month_key;
            const amount = Number(data.amount ?? existing?.amount);
            if (!category || !validMonth(monthKey) || !Number.isFinite(amount) || amount < 0) {
              throw Object.assign(new Error('Invalid category budget'), { status: 400 });
            }
            if (existing) {
              await db.prepare('UPDATE category_budgets SET category_name = ?, month_key = ?, amount = ?, updated_at = ? WHERE id = ?')
                .run(category.name, monthKey, amount, incomingTimestamp, existing.id);
            } else {
              await db.prepare('INSERT INTO category_budgets (id, family_group_id, category_id, category_name, month_key, amount, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
                .run(id, familyId, category.id, category.name, monthKey, amount, incomingTimestamp, incomingTimestamp);
            }
          }
          record = await db.prepare('SELECT * FROM category_budgets WHERE id = ? AND family_group_id = ?').get(existing?.id || id, familyId);
        } else if (entity === 'goal') {
          const existing = await db.prepare('SELECT * FROM goals WHERE id = ? AND family_group_id = ?').get(id, familyId);
          if (action === 'delete') {
            if (!isAdmin) throw Object.assign(new Error('Only a family admin can delete goals'), { status: 403 });
            await db.prepare('DELETE FROM contributions WHERE goal_id = ? AND family_group_id = ?').run(id, familyId);
            await db.prepare('DELETE FROM goals WHERE id = ? AND family_group_id = ?').run(id, familyId);
          } else if (!existing) {
            const name = String(data.name || '').trim();
            const target = Number(data.target_amount);
            if (!name || name.length > 100 || !Number.isFinite(target) || target <= 0) {
              throw Object.assign(new Error('Goal name and a positive target amount are required'), { status: 400 });
            }
            await db.prepare('INSERT INTO goals (id, family_group_id, name, target_amount, saved_amount, target_date, color, icon, created_by_id, created_at, updated_at) VALUES (?, ?, ?, ?, 0, ?, ?, ?, ?, ?, ?)')
              .run(id, familyId, name, target, data.target_date || null, data.color || null, data.icon || null, req.user.id, incomingTimestamp, incomingTimestamp);
          } else {
            if (!isAdmin) throw Object.assign(new Error('Only a family admin can update goals'), { status: 403 });
            const name = String(changed.name ?? existing.name).trim();
            const target = Number(changed.target_amount ?? existing.target_amount);
            if (!name || name.length > 100 || !Number.isFinite(target) || target <= 0) {
              throw Object.assign(new Error('Invalid goal name or amount'), { status: 400 });
            }
            await db.prepare('UPDATE goals SET name = ?, target_amount = ?, target_date = ?, color = ?, icon = ?, updated_at = ? WHERE id = ?')
              .run(name, target, changed.target_date ?? existing.target_date, changed.color ?? existing.color, changed.icon ?? existing.icon, incomingTimestamp, id);
          }
          record = await db.prepare('SELECT * FROM goals WHERE id = ? AND family_group_id = ?').get(id, familyId);
        } else if (entity === 'contribution') {
          const existing = await db.prepare('SELECT * FROM contributions WHERE id = ? AND family_group_id = ?').get(id, familyId);
          if (action === 'delete') {
            if (existing) {
              const isAdmin = (await db.prepare('SELECT role FROM family_members WHERE family_group_id = ? AND user_id = ?').get(familyId, req.user.id))?.role === 'admin';
              if (!isAdmin && existing.user_id !== req.user.id) {
                throw Object.assign(new Error('You can only remove your own contribution'), { status: 403 });
              }
              const goal = await db.prepare('SELECT id FROM goals WHERE id = ? AND family_group_id = ?').get(existing.goal_id, familyId);
              if (goal) await db.prepare('UPDATE goals SET saved_amount = GREATEST(0, ROUND(saved_amount - ?, 2)), updated_at = ? WHERE id = ?').run(existing.amount, now(), goal.id);
              await db.prepare('DELETE FROM contributions WHERE id = ?').run(id);
            }
          } else if (!existing) {
            const goal = await db.prepare('SELECT id FROM goals WHERE id = ? AND family_group_id = ?').get(data.goal_id, familyId);
            const amount = Number(data.amount);
            if (!goal || !validFiniteNumber(amount, { max: 1e12 }) || amount <= 0 || !validDate(data.date || incomingTimestamp.slice(0, 10))) {
              throw Object.assign(new Error('Invalid contribution'), { status: 400 });
            }
            await db.prepare('INSERT INTO contributions (id, family_group_id, goal_id, user_id, amount, date, note, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
              .run(id, familyId, goal.id, req.user.id, amount, data.date || incomingTimestamp.slice(0, 10), data.note || null, incomingTimestamp);
            await db.prepare('UPDATE goals SET saved_amount = ROUND(saved_amount + ?, 2), updated_at = ? WHERE id = ?').run(amount, incomingTimestamp, goal.id);
          }
          record = await db.prepare('SELECT * FROM contributions WHERE id = ? AND family_group_id = ?').get(id, familyId);
        } else if (entity === 'notification') {
          const notification = await db.prepare('SELECT * FROM notifications WHERE id = ? AND user_id = ?').get(id, req.user.id);
          if (!notification) throw Object.assign(new Error('Notification not found'), { status: 404 });
          if (typeof changed.read !== 'boolean') throw Object.assign(new Error('Read state must be a boolean'), { status: 400 });
          await db.prepare('UPDATE notifications SET read = ? WHERE id = ?').run(Number(changed.read), id);
          record = await db.prepare('SELECT * FROM notifications WHERE id = ? AND user_id = ?').get(id, req.user.id);
        } else if (entity === 'invitation') {
          if (!isAdmin) throw Object.assign(new Error('Only a family admin can manage invitations'), { status: 403 });
          if (action === 'delete') {
            await db.prepare('DELETE FROM invitations WHERE id = ? AND family_group_id = ?').run(id, familyId);
          } else if (!await db.prepare('SELECT id FROM invitations WHERE id = ?').get(id)) {
            const email = data.email == null || data.email === '' ? null : String(data.email).trim().toLowerCase();
            const role = data.role || 'member';
            if (email && !validEmail(email)) throw Object.assign(new Error('Enter a valid email address'), { status: 400 });
            if (role !== 'member') throw Object.assign(new Error('Invalid invitation role'), { status: 400 });
            if (email && await db.prepare('SELECT 1 FROM invitations WHERE family_group_id=? AND email=? AND used_at IS NULL AND expires_at>?').get(familyId,email,now()))
              throw Object.assign(new Error('Invitation already pending'),{status:409});
            const token = randomBytes(24).toString('hex');
            const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
            await db.prepare('INSERT INTO invitations (id, family_group_id, token, email, role, expires_at, created_by_id, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
              .run(id, familyId, token, email, role, expiresAt, req.user.id, incomingTimestamp);
          }
          record = await db.prepare(
            `SELECT i.*, u.display_name AS invited_by_name,
              CASE WHEN i.used_at IS NOT NULL THEN 'joined'
                   WHEN i.expires_at <= ? THEN 'expired'
                   ELSE 'pending' END AS status
             FROM invitations i LEFT JOIN users u ON u.id = i.created_by_id
             WHERE i.id = ? AND i.family_group_id = ?`,
          ).get(now(), id, familyId);
        }
        if (record) {
          record = rowObject(record);
          if (entity === 'family_group') {
            if (!isAdmin) record.invite_code = null;
            record = await familyObject(record);
          }
        }
        results.push({ id, status: 'synced', record: record || null });
        });
        await publish({ type: entity === 'category_budget' ? 'budget' : entity === 'goal' ? 'goals' : entity === 'contribution' ? 'contributions' : entity, action, family_id: familyId, user_id: entity === 'notification' ? req.user.id : undefined });
        continue;
      }

      await runTransaction(async () => {
        const existing = await db.prepare('SELECT * FROM expenses WHERE id = ? AND family_group_id = ?').get(id, familyId);
        const sameContent = existing && Number(existing.amount) === Number(data.amount)
          && existing.category_id === (data.category_id || null)
          && existing.category_name === (data.category_name || '')
          && existing.note === (data.note || '')
          && existing.date === data.date
          && existing.payment_method === (data.payment_method || 'upi')
          && existing.receipt_url === (data.receipt_url || null)
          && Number(existing.is_recurring) === (data.is_recurring ? 1 : 0);

        if (action === 'delete') {
          if (!existing) {
            await db.prepare(
              'INSERT INTO expenses (id, family_group_id, category_id, category_name, amount, note, date, payment_method, receipt_url, is_recurring, created_by_id, created_at, updated_at, deleted_at, version, source_device) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
            ).run(id, familyId, null, '', 0, '', incomingTimestamp.slice(0, 10), 'other', null, 0, req.user.id, incomingTimestamp, incomingTimestamp, incomingTimestamp, Math.max(1, incomingVersion), String(operation.source_device || ''));
          } else if (!existing.deleted_at && baseVersion > 0 && Number(existing.version || 1) > baseVersion) {
            throw Object.assign(new Error('Expense changed on another device'), { status: 409 });
          } else if (!existing.deleted_at && incomingVersion >= Number(existing.version || 1)) {
            const member = await db.prepare('SELECT role FROM family_members WHERE family_group_id = ? AND user_id = ?').get(familyId, req.user.id);
            if (existing.created_by_id !== req.user.id && member?.role !== 'admin') throw Object.assign(new Error('You can only delete your own expenses'), { status: 403 });
            const bucket = balanceBucket(existing.payment_method);
            await db.prepare(`UPDATE families SET ${bucket === 'cash' ? 'cash_balance' : 'bank_balance'} = ROUND(${bucket === 'cash' ? 'cash_balance' : 'bank_balance'} + ?, 2) WHERE id = ?`).run(existing.amount, familyId);
            await db.prepare('UPDATE expenses SET deleted_at = ?, updated_at = ?, version = ?, source_device = ? WHERE id = ?')
              .run(incomingTimestamp, incomingTimestamp, Math.max(Number(existing.version || 1), incomingVersion), String(operation.source_device || existing.source_device || ''), id);
          }
          return;
        }

        if (!validFiniteNumber(data.amount, { max: 1000000000000 }) || Number(data.amount) <= 0) {
          throw Object.assign(new Error('Amount must be greater than zero'), { status: 400 });
        }
        if (!validDate(data.date)) throw Object.assign(new Error('Valid date required'), { status: 400 });
        if (!['upi', 'card', 'cash', 'bank_transfer', 'other'].includes(data.payment_method || 'upi')) {
          throw Object.assign(new Error('Invalid payment method'), { status: 400 });
        }
        if (data.category_id && !await db.prepare('SELECT id FROM categories WHERE id = ? AND family_group_id = ?').get(data.category_id, familyId)) {
          throw Object.assign(new Error('Category does not belong to this family'), { status: 400 });
        }
        if (existing && action === 'update' && baseVersion > 0 &&
          Number(existing.version || 1) > baseVersion && !sameContent) {
        throw Object.assign(new Error('Expense changed on another device'), { status: 409 });
        }

        if (existing && !sameContent && (existing.deleted_at || incomingVersion < Number(existing.version))) {
          throw Object.assign(new Error('Expense changed on another device'), { status: 409 });
        }
        if (!existing) {
          await db.prepare(
            'INSERT INTO expenses (id, family_group_id, category_id, category_name, amount, note, date, payment_method, receipt_url, is_recurring, created_by_id, created_at, updated_at, deleted_at, version, source_device) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?)',
          ).run(id, familyId, data.category_id || null, data.category_name || '', Number(data.amount), data.note || '', data.date, data.payment_method || 'upi', data.receipt_url || null, data.is_recurring ? 1 : 0, req.user.id, incomingTimestamp, incomingTimestamp, Math.max(1, incomingVersion), String(operation.source_device || ''));
          await db.prepare(`UPDATE families SET ${balanceBucket(data.payment_method) === 'cash' ? 'cash_balance' : 'bank_balance'} = ROUND(${balanceBucket(data.payment_method) === 'cash' ? 'cash_balance' : 'bank_balance'} - ?, 2) WHERE id = ?`)
            .run(Number(data.amount), familyId);
        } else if (!sameContent && incomingVersion >= Number(existing.version || 1) && !existing.deleted_at) {
          const member = await db.prepare('SELECT role FROM family_members WHERE family_group_id = ? AND user_id = ?').get(familyId, req.user.id);
          if (existing.created_by_id !== req.user.id && member?.role !== 'admin') throw Object.assign(new Error('You can only edit your own expenses'), { status: 403 });
          const oldBucket = balanceBucket(existing.payment_method);
          const newBucket = balanceBucket(data.payment_method);
          await db.prepare(`UPDATE families SET ${oldBucket === 'cash' ? 'cash_balance' : 'bank_balance'} = ROUND(${oldBucket === 'cash' ? 'cash_balance' : 'bank_balance'} + ?, 2) WHERE id = ?`).run(existing.amount, familyId);
          await db.prepare(`UPDATE families SET ${newBucket === 'cash' ? 'cash_balance' : 'bank_balance'} = ROUND(${newBucket === 'cash' ? 'cash_balance' : 'bank_balance'} - ?, 2) WHERE id = ?`).run(Number(data.amount), familyId);
          await db.prepare(
            'UPDATE expenses SET category_id = ?, category_name = ?, amount = ?, note = ?, date = ?, payment_method = ?, receipt_url = ?, is_recurring = ?, updated_at = ?, deleted_at = NULL, version = ?, source_device = ? WHERE id = ?',
          ).run(data.category_id || null, data.category_name || '', Number(data.amount), data.note || '', data.date, data.payment_method || 'upi', data.receipt_url || null, data.is_recurring ? 1 : 0, incomingTimestamp, Math.max(Number(existing.version || 1) + 1, incomingVersion), String(operation.source_device || existing.source_device || ''), id);
        }
        if (!sameContent && data.category_id) {
          const category = await db.prepare('SELECT * FROM categories WHERE id = ? AND family_group_id = ?').get(data.category_id, familyId);
          const prior = existing?.category_id === data.category_id && existing.date.slice(0,7) === data.date.slice(0,7) ? existing.amount : 0;
          if (category) await notifyBudgetThreshold(familyId, category, data.date, prior, Number(data.amount));
        }
      });
      const record = await db.prepare('SELECT * FROM expenses WHERE id = ? AND family_group_id = ?').get(id, familyId);
      await publish({ type: 'expense', action, family_id: familyId, expense_id: id });
      results.push({ id, status: 'synced', record: record ? rowObject(record) : null });
    } catch (error) {
      results.push({ id, status: 'failed', reason: error?.code ? 'Database operation failed' : error?.message || 'Sync failed', code: error?.status || 500 });
    }
  }

  res.json({ results });
});

routes.get('/api/sync/pull', requireAuth, async (req, res) => {
  const familyId = req.user.family_group_id;
  if (!familyId) return res.status(400).json({ error: 'Family required' });
  const rawCursor = String(req.query.cursor || '');
  let cursorState = { updated_at: '', id: '' };
  if (rawCursor) {
    try {
      const parsed = JSON.parse(rawCursor);
      if (typeof parsed.updated_at === 'string') cursorState = { updated_at: parsed.updated_at, id: String(parsed.id || '') };
      else cursorState.updated_at = rawCursor;
    } catch {
      cursorState.updated_at = rawCursor;
    }
  }
  let records;
  if (cursorState.updated_at && cursorState.id) {
    records = await db.prepare(
      'SELECT * FROM expenses WHERE family_group_id = ? AND (updated_at > ? OR (updated_at = ? AND id > ?)) ORDER BY updated_at ASC, id ASC',
    ).all(familyId, cursorState.updated_at, cursorState.updated_at, cursorState.id);
  } else if (cursorState.updated_at) {
    records = await db.prepare(
      'SELECT * FROM expenses WHERE family_group_id = ? AND updated_at > ? ORDER BY updated_at ASC, id ASC',
    ).all(familyId, cursorState.updated_at);
  } else {
    records = await db.prepare(
      'SELECT * FROM expenses WHERE family_group_id = ? ORDER BY updated_at ASC, id ASC',
    ).all(familyId);
  }
  const nextCursor = records.length
    ? JSON.stringify({ updated_at: records[records.length - 1].updated_at, id: records[records.length - 1].id })
    : rawCursor;
  res.json({
    cursor: nextCursor,
    server_time: now(),
    changes: records.map((record) => ({ entity: 'expense', record: rowObject(record) })),
  });
});

routes.get('/api/category-budgets', requireAuth, async (req, res) => {
  const familyId = req.query.family_group_id;
  if (!familyId || familyId !== req.user.family_group_id) return res.status(403).json({ error: 'Forbidden' });
  res.json(await rows('SELECT * FROM category_budgets WHERE family_group_id = ? ORDER BY month_key DESC, category_name ASC', [familyId]));
});

routes.post('/api/category-budgets', requireAuth, requireFamilyAdmin, async (req, res) => {
  if (!req.body.family_group_id || req.body.family_group_id !== req.user.family_group_id) return res.status(403).json({ error: 'Forbidden' });
  const { category_id: categoryId, month_key: monthKey } = req.body;
  const amount = Number(req.body.amount);
  const category = await db.prepare('SELECT * FROM categories WHERE id = ? AND family_group_id = ?').get(categoryId, req.user.family_group_id);
  if (!category) return res.status(400).json({ error: 'Category does not belong to this family' });
  if (!validMonth(monthKey)) return res.status(400).json({ error: 'Month must use YYYY-MM format' });
  if (!Number.isFinite(amount) || amount < 0) return res.status(400).json({ error: 'Budget amount must be a non-negative number' });
  const existing = await db.prepare('SELECT * FROM category_budgets WHERE family_group_id = ? AND category_id = ? AND month_key = ?')
    .get(req.user.family_group_id, categoryId, monthKey);
  if (existing) {
    await db.prepare('UPDATE category_budgets SET category_name = ?, amount = ?, updated_at = ? WHERE id = ?')
      .run(category.name, amount, now(), existing.id);
    const updated = rowObject(await db.prepare('SELECT * FROM category_budgets WHERE id = ?').get(existing.id));
    res.json(updated);
    await publish({ type: 'budget', action: 'updated', family_id: req.user.family_group_id });
    return;
  }
  const id = randomUUID();
  await db.prepare('INSERT INTO category_budgets (id, family_group_id, category_id, category_name, month_key, amount, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
    .run(id, req.user.family_group_id, categoryId, category.name, monthKey, amount, now(), now());
  res.status(201).json(rowObject(await db.prepare('SELECT * FROM category_budgets WHERE id = ?').get(id)));
  await publish({ type: 'budget', action: 'created', family_id: req.body.family_group_id });
});

routes.patch('/api/category-budgets/:id', requireAuth, requireFamilyAdmin, async (req, res) => {
  const budget = await db.prepare('SELECT * FROM category_budgets WHERE id = ?').get(req.params.id);
  if (!budget || budget.family_group_id !== req.user.family_group_id) return res.status(404).json({ error: 'Budget not found' });
  const amount = req.body.amount === undefined ? budget.amount : Number(req.body.amount);
  const monthKey = req.body.month_key === undefined ? budget.month_key : req.body.month_key;
  if (!Number.isFinite(amount) || amount < 0) return res.status(400).json({ error: 'Budget amount must be a non-negative number' });
  if (!validMonth(monthKey)) return res.status(400).json({ error: 'Month must use YYYY-MM format' });
  await db.prepare('UPDATE category_budgets SET amount = ?, month_key = ?, updated_at = ? WHERE id = ?')
    .run(amount, monthKey, now(), budget.id);
  res.json(rowObject(await db.prepare('SELECT * FROM category_budgets WHERE id = ?').get(budget.id)));
  await publish({ type: 'budget', action: 'updated', family_id: budget.family_group_id });
});

routes.delete('/api/category-budgets/:id', requireAuth, requireFamilyAdmin, async (req, res) => {
  const budget = await db.prepare('SELECT * FROM category_budgets WHERE id = ?').get(req.params.id);
  if (!budget || budget.family_group_id !== req.user.family_group_id) return res.status(404).json({ error: 'Budget not found' });
  await db.prepare('DELETE FROM category_budgets WHERE id = ?').run(budget.id);
  res.json({ ok: true });
  await publish({ type: 'budget', action: 'deleted', family_id: budget.family_group_id });
});

routes.delete('/api/notifications/read', requireAuth, async (req, res) => {
  await db.prepare('DELETE FROM notifications WHERE user_id = ? AND read = 1').run(req.user.id);
  await publish({ type: 'notification', action: 'cleared', user_id: req.user.id });
  res.json({ ok: true });
});

routes.get('/api/notifications', requireAuth, async (req, res) => {
  const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 50));
  res.json(await rows('SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT ?', [req.user.id, limit]));
});

routes.get('/api/notifications/unread-count', requireAuth, async (req, res) => {
  const count = (await db.prepare('SELECT COUNT(*) AS count FROM notifications WHERE user_id = ? AND read = 0').get(req.user.id)).count;
  res.json({ count });
});

routes.post('/api/notifications/read-all', requireAuth, async (req, res) => {
  await db.prepare('UPDATE notifications SET read = 1 WHERE user_id = ?').run(req.user.id);
  res.json({ ok: true });
  await publish({ type: 'notification', action: 'read_all', user_id: req.user.id });
});

routes.patch('/api/notifications/:id', requireAuth, async (req, res) => {
  const notification = await db.prepare('SELECT * FROM notifications WHERE id = ?').get(req.params.id);
  if (!notification || notification.user_id !== req.user.id) return res.status(404).json({ error: 'Notification not found' });
  if (typeof req.body.read !== 'boolean') return res.status(400).json({ error: 'Read state must be a boolean' });
  await db.prepare('UPDATE notifications SET read = ? WHERE id = ?').run(req.body.read ? 1 : 0, notification.id);
  res.json(rowObject(await db.prepare('SELECT * FROM notifications WHERE id = ?').get(notification.id)));
  await publish({ type: 'notification', action: 'updated', user_id: req.user.id });
});

routes.post('/api/invitations', requireAuth, requireFamilyAdmin, async (req, res) => {
  if (!req.user.family_group_id) return res.status(400).json({ error: 'Create or join a family first' });
  const email = req.body.email == null || req.body.email === '' ? null : String(req.body.email).trim().toLowerCase();
  const role = req.body.role || 'member';
  if (email && !validEmail(email)) return res.status(400).json({ error: 'Enter a valid email address' });
  if (role !== 'member') return res.status(400).json({error:'Invite as a member, then promote after joining.'});
  if (email && await db.prepare('SELECT 1 FROM invitations WHERE family_group_id=? AND email=? AND used_at IS NULL AND expires_at>?').get(req.user.family_group_id,email,now()))
    return res.status(409).json({error:'A link already exists for this email. Copy it from pending invitations.'});
  const token = randomBytes(24).toString('hex');
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
  const id = randomUUID();
  await db.prepare('INSERT INTO invitations (id, family_group_id, token, email, role, expires_at, created_by_id, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
    .run(id, req.user.family_group_id, token, email, role, expiresAt, req.user.id, now());
  await db.prepare('INSERT INTO activity (id, user_id, family_group_id, action, details, created_at) VALUES (?, ?, ?, ?, ?, ?)')
    .run(randomUUID(), req.user.id, req.user.family_group_id, 'invitation_create', 'Invitation created', now());
  const invitation = rowObject(await db.prepare('SELECT * FROM invitations WHERE id = ?').get(id));
  const family = await db.prepare('SELECT name FROM families WHERE id = ?').get(req.user.family_group_id);
  if (email) {
    const invitee = await db.prepare('SELECT id FROM users WHERE email = ?').get(email);
    if (invitee) await addNotification({
      family_group_id: req.user.family_group_id,
      user_id: invitee.id,
      type: 'invitation',
      title: 'Family invitation',
      body: `You've been invited to join ${family.name}.`,
      related_id: id,
    });
  }
  res.status(201).json({ ...invitation, family_name: family.name });
  await publish({ type: 'invitation', action: 'created', family_id: req.user.family_group_id });
});

routes.get('/api/invitations', requireAuth, requireFamilyAdmin, async (req, res) => {
  if (!req.user.family_group_id) return res.json([]);
  res.json(await rows(
    `SELECT i.*, u.display_name AS invited_by_name,
      CASE WHEN i.used_at IS NOT NULL THEN 'joined'
           WHEN i.expires_at <= ? THEN 'expired'
           ELSE 'pending' END AS status
     FROM invitations i LEFT JOIN users u ON u.id = i.created_by_id
     WHERE i.family_group_id = ? ORDER BY i.created_at DESC`,
    [now(), req.user.family_group_id],
  ));
});

routes.delete('/api/invitations/:id', requireAuth, requireFamilyAdmin, async (req, res) => {
  const invitation = await db.prepare('SELECT * FROM invitations WHERE id = ?').get(req.params.id);
  if (!invitation || invitation.family_group_id !== req.user.family_group_id) return res.status(404).json({ error: 'Invitation not found' });
  await db.prepare('DELETE FROM invitations WHERE id = ?').run(invitation.id);
  res.json({ ok: true });
  await publish({ type: 'invitation', action: 'revoked', family_id: invitation.family_group_id });
});

routes.get('/api/invitations/token/:token', requireAuth, async (req, res) => {
  const invitation = await db.prepare(
    'SELECT i.family_group_id, i.email, i.role, i.expires_at, i.used_at, f.name as family_name, u.display_name as invited_by_name FROM invitations i JOIN families f ON f.id = i.family_group_id LEFT JOIN users u ON u.id = i.created_by_id WHERE i.token = ?',
  ).get(req.params.token);
  if (!invitation) return res.status(404).json({ error: 'Invitation not found' });
  if (invitation.used_at) return res.status(410).json({ error: 'Invitation already used' });
  if (new Date(invitation.expires_at).getTime() <= Date.now()) return res.status(410).json({ error: 'Invitation has expired' });
  if (invitation.email && invitation.email.toLowerCase() !== req.user.email.toLowerCase()) return res.status(403).json({error:'Sign in with the invited email address.'});
  res.json({
    already_member: req.user.family_group_id === invitation.family_group_id,
    role: invitation.role,
    expires_at: invitation.expires_at,
    family_name: invitation.family_name,
    invited_by_name: invitation.invited_by_name,
  });
});

routes.post('/api/invitations/:token/accept', requireAuth, async (req, res) => {
  const invitation = await db.prepare('SELECT * FROM invitations WHERE token = ?').get(req.params.token);
  if (!invitation) return res.status(404).json({ error: 'Invitation not found' });
  if (invitation.used_at) return res.status(410).json({ error: 'Invitation already used' });
  if (new Date(invitation.expires_at).getTime() <= Date.now()) return res.status(410).json({ error: 'Invitation has expired' });
  if (req.user.family_group_id && req.user.family_group_id !== invitation.family_group_id) return res.status(409).json({ error: 'You already belong to another family' });
  if (invitation.email && invitation.email.toLowerCase() !== req.user.email.toLowerCase()) {
    return res.status(403).json({ error: 'This invitation was sent to a different email address' });
  }
  if (!['member', 'admin'].includes(invitation.role)) return res.status(400).json({ error: 'Invitation has an invalid role' });
  const existingMembership = await db.prepare('SELECT role FROM family_members WHERE family_group_id = ? AND user_id = ?')
    .get(invitation.family_group_id, req.user.id);
  if (req.user.family_group_id === invitation.family_group_id && existingMembership) {
    return res.json({ ok: true, family_group_id: invitation.family_group_id, already_member: true });
  }
  const role = existingMembership?.role || invitation.role;
  await runTransaction(async () => {
    await db.prepare('UPDATE invitations SET used_at = ? WHERE id = ?').run(now(), invitation.id);
    await db.prepare('UPDATE users SET family_group_id = ?, family_role = ?, family_revoked = 0 WHERE id = ?').run(invitation.family_group_id, role, req.user.id);
    await db.prepare('INSERT INTO family_members (id, family_group_id, user_id, user_name, user_email, role, created_at) VALUES (?, ?, ?, ?, ?, ?, ?) ON CONFLICT (family_group_id,user_id) DO NOTHING')
      .run(randomUUID(), invitation.family_group_id, req.user.id, req.user.display_name || req.user.full_name || req.user.email, req.user.email, role, now());
    await db.prepare('INSERT INTO activity (id, user_id, family_group_id, action, details, created_at) VALUES (?, ?, ?, ?, ?, ?)')
      .run(randomUUID(), req.user.id, invitation.family_group_id, 'invitation_accept', 'Invitation accepted', now());
  });
  await addFamilyNotification(invitation.family_group_id, req.user.id, {
    type: 'family_member_joined',
    title: 'New family member',
    body: `${req.user.display_name || req.user.email} joined the family.`,
    related_id: req.user.id,
  });
  res.json({ ok: true, family_group_id: invitation.family_group_id });
  await publish({ type: 'family', action: 'member_joined', family_id: invitation.family_group_id });
});

routes.get('/api/goals', requireAuth, async (req, res) => {
  const familyId = req.query.family_group_id;
  if (!familyId || familyId !== req.user.family_group_id) return res.status(403).json({ error: 'Forbidden' });
  res.json(await rows('SELECT * FROM goals WHERE family_group_id = ? ORDER BY created_at DESC', [familyId]));
});

routes.post('/api/goals', requireAuth, async (req, res) => {
  if (!req.body.family_group_id || req.body.family_group_id !== req.user.family_group_id) return res.status(403).json({ error: 'Forbidden' });
  const name = String(req.body.name || '').trim();
  const targetAmount = Number(req.body.target_amount);
  if (!name || name.length > 100 || !Number.isFinite(targetAmount) || targetAmount <= 0) {
    return res.status(400).json({ error: 'Goal name and a positive target amount are required' });
  }
  const id = randomUUID();
  await db.prepare('INSERT INTO goals (id, family_group_id, name, target_amount, saved_amount, target_date, color, icon, created_by_id, created_at, updated_at) VALUES (?, ?, ?, ?, 0, ?, ?, ?, ?, ?, ?)')
    .run(id, req.body.family_group_id, name, targetAmount, req.body.target_date || null, req.body.color || null, req.body.icon || null, req.user.id, now(), now());
  res.status(201).json(rowObject(await db.prepare('SELECT * FROM goals WHERE id = ?').get(id)));
  await publish({ type: 'goals', action: 'created', family_id: req.user.family_group_id });
});

routes.patch('/api/goals/:id', requireAuth, requireFamilyAdmin, async (req, res) => {
  const goal = await db.prepare('SELECT * FROM goals WHERE id = ?').get(req.params.id);
  if (!goal || goal.family_group_id !== req.user.family_group_id) return res.status(404).json({ error: 'Goal not found' });
  const name = req.body.name === undefined ? goal.name : String(req.body.name).trim();
  const targetAmount = Number(req.body.target_amount ?? goal.target_amount);
  const savedAmount = Number(req.body.saved_amount ?? goal.saved_amount);
  if (!name || name.length > 100 || !Number.isFinite(targetAmount) || targetAmount <= 0 ||
      !Number.isFinite(savedAmount) || savedAmount < 0) {
    return res.status(400).json({ error: 'Invalid goal name or amount' });
  }
  await db.prepare('UPDATE goals SET name = ?, target_amount = ?, saved_amount = ?, target_date = ?, updated_at = ? WHERE id = ?')
    .run(name, targetAmount, savedAmount, req.body.target_date || goal.target_date, now(), goal.id);
  res.json(rowObject(await db.prepare('SELECT * FROM goals WHERE id = ?').get(goal.id)));
  await publish({ type: 'goals', action: 'updated', family_id: goal.family_group_id });
});

routes.delete('/api/goals/:id', requireAuth, requireFamilyAdmin, async (req, res) => {
  const goal = await db.prepare('SELECT * FROM goals WHERE id = ?').get(req.params.id);
  if (!goal || goal.family_group_id !== req.user.family_group_id) return res.status(404).json({ error: 'Goal not found' });
  await db.prepare('DELETE FROM contributions WHERE goal_id = ?').run(goal.id);
  await db.prepare('DELETE FROM goals WHERE id = ?').run(goal.id);
  res.json({ ok: true });
  await publish({ type: 'goals', action: 'deleted', family_id: goal.family_group_id });
});

routes.get('/api/contributions', requireAuth, async (req, res) => {
  const familyId = req.query.family_group_id;
  if (!familyId || familyId !== req.user.family_group_id) return res.status(403).json({ error: 'Forbidden' });
  res.json(await rows('SELECT * FROM contributions WHERE family_group_id = ? ORDER BY date DESC', [familyId]));
});

routes.post('/api/contributions', requireAuth, async (req, res) => {
  if (!req.body.family_group_id || req.body.family_group_id !== req.user.family_group_id) return res.status(403).json({ error: 'Forbidden' });
  const goal = await db.prepare('SELECT id FROM goals WHERE id = ? AND family_group_id = ?').get(req.body.goal_id, req.user.family_group_id);
  if (!goal) return res.status(400).json({ error: 'Goal does not belong to this family' });
  const id = randomUUID();
  const amount = Number(req.body.amount);
  if (!Number.isFinite(amount) || amount <= 0) return res.status(400).json({ error: 'Invalid contribution amount' });
  if (!validDate(req.body.date || new Date().toISOString().slice(0, 10))) return res.status(400).json({ error: 'Valid contribution date required' });
  if (String(req.body.note || '').length > 1000) return res.status(400).json({ error: 'Note must be 1000 characters or fewer' });
  await runTransaction(async () => {
    await db.prepare('INSERT INTO contributions (id, family_group_id, goal_id, user_id, amount, date, note, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
      .run(id, req.body.family_group_id, goal.id, req.user.id, amount, req.body.date || new Date().toISOString().slice(0, 10), req.body.note || '', now());
    await db.prepare('UPDATE goals SET saved_amount = ROUND(saved_amount + ?, 2) WHERE id = ? AND family_group_id = ?').run(amount, goal.id, req.user.family_group_id);
  });
  res.status(201).json(rowObject(await db.prepare('SELECT * FROM contributions WHERE id = ?').get(id)));
  await publish({ type: 'contributions', action: 'created', family_id: req.user.family_group_id });
});

routes.delete('/api/activity/me', requireAuth, async (req, res) => {
  const familyId = req.user.family_group_id;
  await runTransaction(async () => {
    if (familyId) {
      const expenses = await db.prepare(
        'SELECT payment_method, amount FROM expenses WHERE family_group_id = ? AND created_by_id = ? AND deleted_at IS NULL',
      ).all(familyId, req.user.id);
      for (const expense of expenses) {
        const bucket = balanceBucket(expense.payment_method);
        await db.prepare(`UPDATE families SET ${bucket === 'cash' ? 'cash_balance' : 'bank_balance'} = ROUND(${bucket === 'cash' ? 'cash_balance' : 'bank_balance'} + ?, 2) WHERE id = ?`)
          .run(expense.amount, familyId);
      }
      await db.prepare(`UPDATE expenses SET deleted_at = CURRENT_TIMESTAMP::text, updated_at = to_char(clock_timestamp() AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
          version = version + 1, category_id = NULL, category_name = '', amount = 0, note = '', payment_method = 'other',
          receipt_url = NULL, is_recurring = 0, source_device = NULL, created_by_id = NULL
          WHERE family_group_id = ? AND created_by_id = ?`)
        .run(familyId, req.user.id);
    }
    await db.prepare('DELETE FROM activity WHERE user_id = ?').run(req.user.id);
  });
  res.json({ ok: true });
  if (familyId) await publish({ type: 'expense', action: 'history_deleted', family_id: familyId });
});

routes.delete('/api/account', requireAuth, async (req, res) => {
  const familyId = req.user.family_group_id;
  if (familyId && await db.prepare('SELECT 1 FROM families f JOIN family_members m ON f.id=m.family_group_id WHERE f.id=? AND f.created_by_id=? AND m.user_id<>?').get(familyId,req.user.id,req.user.id))
    return res.status(409).json({error:'Resolve shared family membership before deleting the owner account.'});
  const formerMemberIds = [];
  let leftFamily = false;
  await runTransaction(async () => {
    if (familyId) {
      const family = await db.prepare('SELECT * FROM families WHERE id = ?').get(familyId);
      if (family?.created_by_id === req.user.id) {
        formerMemberIds.push(...(await db.prepare('SELECT user_id FROM family_members WHERE family_group_id = ? AND user_id != ?').all(familyId, req.user.id)).map((row) => row.user_id));
        await db.prepare('UPDATE users SET family_group_id = NULL, family_role = NULL, family_revoked = 1 WHERE family_group_id = ? AND id != ?').run(familyId, req.user.id);
        await db.prepare('DELETE FROM expenses WHERE family_group_id = ?').run(familyId);
        await db.prepare('DELETE FROM categories WHERE family_group_id = ?').run(familyId);
        await db.prepare('DELETE FROM category_budgets WHERE family_group_id = ?').run(familyId);
        await db.prepare('DELETE FROM notifications WHERE family_group_id = ?').run(familyId);
        await db.prepare('DELETE FROM invitations WHERE family_group_id = ?').run(familyId);
        await db.prepare('DELETE FROM family_members WHERE family_group_id = ?').run(familyId);
        await db.prepare('DELETE FROM contributions WHERE family_group_id = ?').run(familyId);
        await db.prepare('DELETE FROM goals WHERE family_group_id = ?').run(familyId);
        // Receipt metadata has no family foreign key. Its files cascade on owner deletion.
        await db.prepare('DELETE FROM receipt_owners WHERE family_id = ?').run(familyId);
        await db.prepare('DELETE FROM families WHERE id = ?').run(familyId);
      } else {
        const expenses = await db.prepare('SELECT payment_method, amount FROM expenses WHERE family_group_id = ? AND created_by_id = ? AND deleted_at IS NULL')
          .all(familyId, req.user.id);
        for (const expense of expenses) {
          const bucket = balanceBucket(expense.payment_method);
          await db.prepare(`UPDATE families SET ${bucket === 'cash' ? 'cash_balance' : 'bank_balance'} = ROUND(${bucket === 'cash' ? 'cash_balance' : 'bank_balance'} + ?, 2) WHERE id = ?`)
            .run(expense.amount, familyId);
        }
        await db.prepare(
          'DELETE FROM notifications WHERE family_group_id = ? AND related_id IN (SELECT id FROM expenses WHERE family_group_id = ? AND created_by_id = ?)',
        ).run(familyId, familyId, req.user.id);
        await db.prepare(`UPDATE expenses SET deleted_at = CURRENT_TIMESTAMP::text, updated_at = to_char(clock_timestamp() AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
          version = version + 1, category_id = NULL, category_name = '', amount = 0, note = '', payment_method = 'other',
          receipt_url = NULL, is_recurring = 0, source_device = NULL, created_by_id = NULL
          WHERE family_group_id = ? AND created_by_id = ?`).run(familyId, req.user.id);
        await db.prepare('DELETE FROM family_members WHERE family_group_id = ? AND user_id = ?').run(familyId, req.user.id);
        await db.prepare('UPDATE users SET family_group_id = NULL, family_role = NULL, family_revoked = 1 WHERE id = ?').run(req.user.id);
        leftFamily = true;
      }
    }
    await db.prepare('DELETE FROM notifications WHERE user_id = ?').run(req.user.id);
    await db.prepare('DELETE FROM activity WHERE user_id = ?').run(req.user.id);
    await db.prepare('DELETE FROM users WHERE id = ?').run(req.user.id);
  });
  await db.prepare('INSERT INTO revoked_sessions VALUES (?, ?) ON CONFLICT DO NOTHING').run(sessionId(req.token), jwt.decode(req.token).exp);
  res.clearCookie('fampocket_token', { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production' });
  res.json({ ok: true });
  await publish({ type: 'account', action: 'deleted', user_id: req.user.id });
  for (const userId of formerMemberIds) await publish({type:'family', action:'deleted', family_id:familyId,user_id:userId});
  if (leftFamily) await publish({ type: 'family', action: 'member_removed', family_id: familyId });
});

routes.delete('/api/contributions/:id', requireAuth, async (req, res) => {
  const contribution = await db.prepare('SELECT * FROM contributions WHERE id = ?').get(req.params.id);
  if (!contribution || contribution.family_group_id !== req.user.family_group_id) return res.status(404).json({ error: 'Contribution not found' });
  const isAdmin = (await db.prepare('SELECT role FROM family_members WHERE family_group_id = ? AND user_id = ?').get(contribution.family_group_id, req.user.id))?.role === 'admin';
  if (!isAdmin && contribution.user_id !== req.user.id) return res.status(403).json({ error: 'You can only remove your own contribution' });
  await runTransaction(async () => {
    await db.prepare('UPDATE goals SET saved_amount = ROUND(saved_amount - ?, 2) WHERE id = ? AND family_group_id = ?').run(contribution.amount, contribution.goal_id, contribution.family_group_id);
    await db.prepare('DELETE FROM contributions WHERE id = ?').run(contribution.id);
  });
  res.json({ ok: true });
  await publish({ type: 'contributions', action: 'deleted', family_id: contribution.family_group_id });
});

app.use((err, _req, res, _next) => {
  if (err?.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'Malformed JSON request body' });
  }
  if(process.env.FP_PG_TEST==='memory')console.error(err.message,err.position);
  console.error(JSON.stringify({ event: 'request_error', code: err.code || 'internal' }));
  res.status(500).json({ error: 'Internal server error' });
});

if(process.env.FP_SERVE_WEB==='1') {
  const root=path.resolve('dist-public');
  app.use(express.static(root,{index:false}));
  app.get('/{*path}',(req,res)=>{
    if (/^\/(api|uploads)(\/|$)/.test(req.path)) return res.sendStatus(404);
    res.set({'Referrer-Policy':'no-referrer','Cross-Origin-Opener-Policy':'same-origin-allow-popups'});
    res.set('Content-Security-Policy',"default-src 'self'; script-src 'self' 'unsafe-inline' https://accounts.google.com/gsi/client; frame-src https://accounts.google.com; connect-src 'self' https://accounts.google.com; img-src 'self' data: blob: https://*.googleusercontent.com; style-src 'self' 'unsafe-inline' https://accounts.google.com; object-src 'none'; base-uri 'self'; frame-ancestors 'none'");
    res.sendFile(path.join(root,'index.html'));
  });
}
const server = app.listen(port, process.env.HOST || '127.0.0.1', () => {
  console.log(JSON.stringify({ event: 'listening', port }));
});

function shutdown() {
  for (const res of clients.keys()) res.end();
  server.close(() => db.close());
}
process.once('SIGINT', shutdown);
process.once('SIGTERM', shutdown);

