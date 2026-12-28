import {AsyncLocalStorage} from 'node:async_hooks';
import {readFileSync} from 'node:fs';
import pg from 'pg';

const context=new AsyncLocalStorage();
const migration=new URL('../supabase/migrations/202612280001_fampocket.sql',import.meta.url);
const test=process.env.FP_PG_TEST==='memory';
let engine;
if (test) {
  const {PGlite}=await import('@electric-sql/pglite');
  engine=new PGlite();
  await engine.exec(readFileSync(migration,'utf8'));
} else {
  if (!process.env.FAMPOCKET_DATABASE_URL && process.env.FP_LOAD_LOCAL==='1')
    process.loadEnvFile('.env.supabase.local');
  let uri;
  try {uri=new URL(process.env.FAMPOCKET_DATABASE_URL)}
  catch {throw Error('Configure FAMPOCKET_DATABASE_URL with the Supabase session pooler URI.')}
  if (!['postgres:','postgresql:'].includes(uri.protocol) ||
      !/^(?:db\.vtopvvqonwpikvxdeiwj\.supabase\.co|[a-z0-9-]+\.pooler\.supabase\.com)$/.test(uri.hostname) ||
      (uri.hostname.endsWith('.pooler.supabase.com') && !uri.username.endsWith('.vtopvvqonwpikvxdeiwj')) ||
      !uri.password || uri.search || uri.hash) throw Error('Use the FamPocket direct or session pooler URI without query parameters.');
  if (process.env.NODE_ENV === 'production' && decodeURIComponent(uri.username).split('.')[0] !== 'fampocket_api')
    throw Error('A dedicated FamPocket runtime login is required');
  const ca=process.env.FP_CA_FILE ? readFileSync(process.env.FP_CA_FILE,'utf8') : readFileSync(new URL('./supabase-ca.crt',import.meta.url),'utf8');
  engine=new pg.Pool({host:uri.hostname,port:Number(uri.port||5432),database:'postgres',
    user:decodeURIComponent(uri.username),password:decodeURIComponent(uri.password),
    ssl:{rejectUnauthorized:true,ca},max:5,connectionTimeoutMillis:10000,idleTimeoutMillis:20000});
  engine.on('error',()=>console.error('Database connection lost'));
}
export async function migrate() {
  const sql=readFileSync(migration,'utf8');
  if(test) await engine.exec(sql);
  else await engine.query(sql);
}
async function session(fn) {
  if(test) return engine.transaction(fn);
  const client=await engine.connect();
  let discard=false;
  try {
    await client.query('BEGIN');
    const result=await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    try { await client.query('ROLLBACK'); } catch { discard=true; throw error; }
    throw error;
  } finally {
    client.release(discard);
  }
}
export async function transaction(fn,write=false) {
  const state={events:[]};
  const value=await session(async client=>{
    state.client=client;
    await client.query('SET LOCAL search_path TO fampocket, pg_catalog');
    await client.query("SET LOCAL statement_timeout = '15s'");
    if(write) await client.query('SELECT pg_advisory_xact_lock(84912731)');
    else await client.query('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY');
    return context.run(state,fn);
  });
  for(const send of state.events) send();
  return value;
}
export function afterCommit(send){context.getStore().events.push(send)}
export async function query(sql,params=[]) {
  const state=context.getStore();
  if(!state) throw Error('Missing database transaction');
  const result=await state.client.query(sql,params);
  const numbers=result.fields?.filter(f=>[20,1700].includes(f.dataTypeID)) || [];
  for(const row of result.rows) for(const {name} of numbers)
    if(row[name]!=null) row[name]=Number(row[name]);
  return result.rows;
}
export async function nested(callback) {
  const state=context.getStore();
  const mark=state.events.length;
  await query('SAVEPOINT app_operation');
  try {
    await callback();
    await query('RELEASE SAVEPOINT app_operation');
  } catch(error) {
    state.events.length=mark;
    await query('ROLLBACK TO SAVEPOINT app_operation');
    await query('RELEASE SAVEPOINT app_operation');
    throw error;
  }
}
export default {
  prepare(sql) {
    let n=0;
    const text=sql.replace(/\?/g,()=>'$'+(++n));
    return {
      get:async (...args)=>(await query(text,args))[0],
      all:(...args)=>query(text,args),
      run:(...args)=>query(text,args)
    };
  },
  close:()=>test?engine.close():engine.end()
};

