import assert from 'node:assert/strict';
const origin=process.argv[2];
if(!origin || !/^https:\/\/[a-z0-9-]+\.onrender\.com$/.test(origin)) throw Error('Supply the exact Render HTTPS origin without a trailing slash');
const get=async (path,status)=>{
 const response=await fetch(origin+path,{signal:AbortSignal.timeout(100000),redirect:'error'});
 assert.equal(response.status,status,path);
 console.log(path,status);
 return response;
};
assert.equal((await (await get('/api/health',200)).json()).ok,true);
assert.match(await (await get('/login',200)).text(),/id="root"/);
const config=await (await get('/api/auth/google/config',200)).json();
assert.equal(config.enabled,true);
assert.equal(config.client_id,'809216697844-qmc8ln4vo966a16pufodjonfs89j8eur.apps.googleusercontent.com');
await get('/api/sync/snapshot',401);
