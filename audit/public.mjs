import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import http from 'node:http';
import { once } from 'node:events';
Object.assign(process.env,{FP_PG_TEST:'memory',FP_SERVE_WEB:'1',NODE_ENV:'production',FRONTEND_URL:'https://example.invalid',AUTH_PROVIDER:'google',GOOGLE_CLIENT_ID:'mock',JWT_SECRET:randomUUID(),HOST:'127.0.0.1',PORT:'0'});
let server;
const listen=http.Server.prototype.listen;
http.Server.prototype.listen=function(...args){server=this;return listen.apply(this,args)};
await import('../server-pg/index.js');
http.Server.prototype.listen=listen;
if(!server.listening)await once(server,'listening');
try{
 const base='http://127.0.0.1:'+server.address().port;
 for(const [path,code] of Object.entries({'/api/health':200,'/login':200,'/api/auth/google/config':200,'/api/sync/snapshot':401,'/api/unknown':404})){
  const r=await fetch(base+path);
  assert.equal(r.status,code,path);
  if(path==='/login')assert.match(await r.text(),/id="root"/);
  if(path.endsWith('config'))assert.equal((await r.json()).enabled,true);
  console.log(path,code);
 }
 const {transaction,query}=await import('../server-pg/database.js');
 await transaction(async()=>{
  const rows=await query("select relrowsecurity from pg_class where relnamespace='fampocket'::regnamespace and relkind='r'");
  assert.equal(rows.length,18);
  assert.ok(rows.every(r=>r.relrowsecurity));
  console.log('18 tables with RLS enabled in local migration');
 });
}finally{server.close();server.closeAllConnections()}
