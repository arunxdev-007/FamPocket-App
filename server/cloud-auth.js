import { createClient } from '@supabase/supabase-js';
import { randomUUID, randomBytes } from 'node:crypto';
import bcrypt from 'bcryptjs';

export const project = 'https://vtopvvqonwpikvxdeiwj.supabase.co';
const key = 'sb_publishable_elxETz8gEEgp7v63x9LHAQ_2YU2F-vJ';
// Use a separate client for each request. Never share auth state between households.
function client() {
  return createClient(project, key, {auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
}
export function installCloudAuth(app, db, frontendUrl, finish) {
  db.exec('CREATE TABLE IF NOT EXISTS cloud_accounts (subject TEXT PRIMARY KEY, user_id TEXT UNIQUE NOT NULL REFERENCES users(id) ON DELETE CASCADE)');
  app.post('/api/auth/password/reset', async (req,res) => {
    const email = String(req.body?.email || '').trim().toLowerCase();
    if (!email || email.length > 254) return res.sendStatus(400);
    const auth = client().auth;
    if (!('code' in req.body)) {
      const { error } = await auth.resetPasswordForEmail(email);
      if (error && (!error.status || error.status >= 500))
        return res.status(503).json({error:'Recovery service unavailable.'});
      return res.json({pending:true});
    }
    const {code,password} = req.body;
    if (!/^[0-9]{6,10}$/.test(code) || typeof password !== 'string' || password.length < 8 || password.length > 256)
      return res.status(400).json({error:'Check the recovery code and password length.'});
    const {data,error} = await auth.verifyOtp({email,token:String(code),type:'recovery'});
    if (error || !data.session || data.user?.email?.toLowerCase() !== email)
      return res.status(400).json({error:'Invalid or expired recovery code.'});
    const account = db.prepare('SELECT user_id FROM cloud_accounts WHERE subject=?').get(data.user.id);
    const updated = await auth.updateUser({password});
    if (updated.error) return res.status(400).json({error:'Choose another password and request a new code.'});
    if (account) db.prepare('INSERT INTO session_versions VALUES (?,1) ON CONFLICT(user_id) DO UPDATE SET version=version+1').run(account.user_id);
    return res.json({ok:true});
  });
  app.post('/api/auth/:action', async (req,res,next) => {
    const action = req.params.action;
    if (!['login','register'].includes(action)) return next();
    const email = String(req.body?.email || '').trim().toLowerCase();
    const password = req.body?.password;
    if (!email || typeof password !== 'string' || password.length < 8 || password.length > 256)
      return res.status(400).json({error:'Enter an email and a password of 8–256 characters.'});
    const auth = client().auth;
    const {data,error} = action === 'register'
      ? await auth.signUp({email,password,options:{emailRedirectTo:frontendUrl+'/login'}})
      : await auth.signInWithPassword({email,password});
    if (error) {
      if (error.status === 429) return res.status(429).json({error:'Too many requests. Please try again later.'});
      if (!error.status || error.status >= 500) return res.status(503).json({error:'Email sign-in is temporarily unavailable.'});
      return res.status(400).json({error:action==='register'?'Unable to register. Check your email and password or use Google.':'Check your login details and confirm your email first.'});
    }
    if (!data.session || !data.user?.email_confirmed_at) return res.status(202).json({pending:true});
    const subject = data.user.id;
    if (data.user.email?.toLowerCase() !== email) return res.sendStatus(403);
    let user = db.prepare('SELECT u.* FROM users u JOIN cloud_accounts c ON u.id=c.user_id WHERE c.subject=?').get(subject);
    if (!user) {
      const hash = await bcrypt.hash(randomBytes(32).toString('hex'),12);
      if (db.prepare('SELECT 1 FROM users WHERE email=?').get(email))
        return res.status(409).json({error:'Use the sign-in method originally used for this account.'});
      const id = randomUUID();
      db.exec('BEGIN IMMEDIATE');
      try {
        db.prepare('INSERT INTO users(id,email,password_hash,display_name,full_name,created_at) VALUES(?,?,?,?,?,?)').run(id,email,hash,email.split('@')[0],'',new Date().toISOString());
        db.prepare('INSERT INTO cloud_accounts VALUES(?,?)').run(subject,id);
        db.exec('COMMIT');
      } catch (err) { db.exec('ROLLBACK'); throw err; }
      user = db.prepare('SELECT * FROM users WHERE id=?').get(id);
    }
    if(user.email!==email) return res.status(409).json({error:'Account email changed. Contact support.'});
    finish(res,user);
  });
}

export async function changeCloudPassword(db,user,current,password) {
  const account=db.prepare('SELECT subject FROM cloud_accounts WHERE user_id=?').get(user.id);
  if (!account) return false;
  const auth=client().auth;
  const {data,error}=await auth.signInWithPassword({email:user.email,password:current});
  if(error || data.user?.id!==account.subject) return false;
  const updated=await auth.updateUser({password});
  return !updated.error;
}
