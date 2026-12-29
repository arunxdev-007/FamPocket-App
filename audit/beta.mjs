import assert from 'node:assert/strict';
import { betaEnabled, setBetaEnabled, checkBeta, candidate } from '../src/lib/betaUpdate.js';

const memory = new Map();
const prefs = { getItem:k=>memory.get(k), setItem:(k,v)=>memory.set(k,v) };
assert.equal(betaEnabled(prefs),false);
for (const value of [true,false]) {
  assert(setBetaEnabled(value,prefs));
  assert.equal(betaEnabled({...prefs}),value);
  assert(!memory.has('fp.autoUpdate'));
}
assert.equal(setBetaEnabled(true,{setItem(){throw Error()}}),false);
const info = {id:'com.fampocket.app',build:'5'};
const item = {channel:'beta',id:info.id,code:6,version:'1.5-beta.1',notes:'Release notes',
  sha256:'a'.repeat(64),signerSha256:'b'.repeat(64),bytes:100};
for (const code of [4,5]) assert.equal(candidate({...item,code},info),null);
for (const patch of [{code:1.2},{code:0},{code:2**32},{id:'other'},{channel:'stable'},
  {version:'1.5?'},{sha256:null},{signerSha256:''},{notes:''},{bytes:104857601}]) {
  assert.throws(()=>candidate({...item,...patch},info));
}
const check = request => checkBeta('https://example.invalid',info,undefined,request);
for (const status of [404,410,204]) assert.equal(await check(()=>new Response(null,{status})),null);
await assert.rejects(check(()=>new Response(null,{status:500})));
await assert.rejects(check(()=>Promise.reject(Error('offline'))));
await assert.rejects(checkBeta('http://example.invalid',info,null,()=>assert.fail()));
assert.equal((await check((url,options)=>{
  assert.equal(url.href,'https://example.invalid/android-beta.json');
  assert.equal(options.redirect,'error');
  assert.equal(options.credentials,'omit');
  return Response.json(item);
})).code,6);
console.log('Beta preference, origin, manifest, version ordering and failure checks passed');
