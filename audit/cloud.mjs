import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import http from 'node:http';
import assert from 'node:assert/strict';
import { OAuth2Client } from 'google-auth-library';
import { project } from '../server/cloud-auth.js';

const dir = mkdtempSync(join(tmpdir(), 'family-cloud-'));
process.chdir(dir);
Object.assign(process.env, { JWT_SECRET:randomUUID(), HOST:'127.0.0.1', PORT:'0', DATA_DIR:dir,
  UPLOAD_DIR:dir, AUTH_PROVIDER:process.argv.includes('--google-only')?'google':'supabase', NODE_ENV:'production', FRONTEND_URL:'https://example.invalid', GOOGLE_CLIENT_ID:'mock' });
const email='owner@example.invalid', password=randomUUID();
const user={id:randomUUID(), email, email_confirmed_at:new Date().toISOString()};
const session={user,access_token:randomUUID(),refresh_token:randomUUID(),token_type:'bearer',expires_in:3600};
const localFetch=global.fetch;
global.fetch=async (input,options)=>{
  const url=new URL(input);
  assert.equal(url.origin,project);
  const body=JSON.parse(options.body || '{}');
  if(url.pathname.endsWith('/signup')) return Response.json({...user,email_confirmed_at:null});
  if(url.pathname.endsWith('/recover')) return Response.json({});
  if(url.pathname.endsWith('/verify') && body.token!=='123456') return Response.json({message:'invalid'},{status:400});
  if(url.pathname.endsWith('/user')) return Response.json(user);
  assert.match(url.pathname,/\/(token|verify)$/);
  return Response.json(session);
};
let googleEmail=email;
OAuth2Client.prototype.verifyIdToken=async ({audience})=>{
  assert.equal(audience,'mock');
  return {getPayload:()=>({sub:'test',email:googleEmail,email_verified:true})};
};
let api;
const listen=http.Server.prototype.listen;
http.Server.prototype.listen=function(...args){api=this;return listen.apply(this,args)};
await import(process.env.FP_PG_TEST==='memory'?'../server-pg/index.js':'../server/index.js');
http.Server.prototype.listen=listen;
if (!api.listening) await once(api,'listening');
try {
  const base='http://127.0.0.1:'+api.address().port+'/api/auth/';
  const post=(path,body={email,password})=>localFetch(base+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
  if (process.env.AUTH_PROVIDER === 'google') {
    for(const path of ['register','REGISTER','login','password/reset','password/change']) {
      assert.equal((await post(path)).status,403);
    }
    assert.equal((await post('google',{credential:'mock'})).status,200);
    console.log('Google-only sign-in simulation and password route blocks PASS');
  } else {
  const pending=await post('register');
  assert.equal(pending.status,202);
  assert.deepEqual(await pending.json(),{pending:true});
  const login=await post('login');
  assert.match(login.headers.get('set-cookie'),/Secure/);
  const account=await login.json();
  assert.equal(account.user.email,email);
  assert.equal((await (await post('login')).json()).user.id,account.user.id);
  assert.equal((await post('google',{credential:'test'})).status,409);
  googleEmail='other@example.invalid';
  assert.equal((await post('google',{credential:'test'})).status,200);
  const me=async()=> (await localFetch(base+'me',{headers:{Authorization:'Bearer '+account.token}})).json();
  assert.equal((await me()).id,account.user.id);
  assert.equal((await post('password/reset',{email})).status,200);
  assert.equal((await post('password/reset',{email,password,code:'000000'})).status,400);
  assert.equal((await post('password/reset',{email,password,code:'123456'})).status,200);
  assert.equal(await me(),null);
  console.log('Provider simulations, account isolation, recovery and session revocation PASS');
  }
} finally {
  api.close();
  api.closeAllConnections();
}
