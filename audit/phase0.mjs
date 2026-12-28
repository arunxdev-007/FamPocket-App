// Run from the project root with Node 26. All records are synthetic.
// Use the real API and web repository with in-memory browser storage.
import { tmpdir } from 'node:os';
import { pathToFileURL } from 'node:url';
import { build } from 'esbuild';
import http from 'node:http';
import { once } from 'node:events';
import { mkdtempSync } from 'node:fs';
import { resolve } from 'node:path';
import { randomUUID } from 'node:crypto';
const root = process.cwd();
const dir = mkdtempSync(resolve(tmpdir(), 'fampocket-test-'));
process.chdir(dir); // Keep the API away from the project .env and real database.
Object.assign(process.env, { AUTH_PROVIDER:'local', NODE_ENV:'test', DATA_DIR: dir, UPLOAD_DIR: dir + '/uploads', JWT_SECRET: randomUUID() });
let server;
const listen = http.Server.prototype.listen;
http.Server.prototype.listen = function () { server = this; return listen.call(this, 0, '127.0.0.1'); };
await import(pathToFileURL(resolve(root, process.env.FP_PG_TEST==='memory'?'server-pg/index.js':'server/index.js')));
if (!server.listening)
    await once(server, 'listening');
try {
    const url = 'http://127.0.0.1:' + server.address().port;
    const request = global.fetch;
    global.fetch = (p, o) => {
        const target = new URL(p, url);
        if (target.origin !== url)
            throw Error('Only the fixture server is permitted');
        return request(target, o);
    };
    const mem = new Map();
    Object.defineProperty(global, 'localStorage', { value: { getItem: k => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v), removeItem: k => mem.delete(k) } });
    global.window = new EventTarget();
    const online = v => Object.defineProperty(navigator, 'onLine', { value: v, configurable: true });
    online(true);
    await build({ stdin: { contents: ['repositories/expenseRepository', 'repositories/localRepository', 'offline/sessionStore', 'offline/syncEngine', 'offline/conflictResolver', 'api/famPocketClient'].map(p => "export * from './src/" + p + ".js'").join('\n'), resolveDir: root }, alias: { '@': resolve(root, 'src') }, bundle: true, platform: 'node', format: 'esm', outfile: resolve(dir, 'client.mjs') });
    const clientUrl = pathToFileURL(resolve(dir, 'client.mjs')).href;
    let c = await import(clientUrl);
    const credentials = new Map();
    async function account(n) {
        const password = randomUUID();
        credentials.set(n, password);
        const { user, token } = await (await fetch('/api/auth/register', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: n + '@example.invalid', password, display_name: n }) })).json();
        await c.saveSession(token, user);
        await fetch('/api/families', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token }, body: JSON.stringify({ name: n }) });
        const f = (await c.fampocket.sync.snapshot()).family.id;
        user.family_group_id = f;
        await c.saveSession(token, user);
        return user;
    }
    const a = await account('alpha'), f = a.family_group_id;
    const goal = { id: randomUUID(), entity: 'goal', action: 'create', data: { name: 'Goal', target_amount: 100 } };
    const payment = { id: randomUUID(), entity: 'contribution', action: 'create', data: { goal_id: goal.id, amount: 15, date: '2026-12-01' } };
    await c.fampocket.sync.push([goal, payment, payment]);
    const saved = async () => (await c.fampocket.sync.snapshot()).goals[0]?.saved_amount;
    const before = await saved();
    await c.fampocket.sync.push([{ ...payment, action: 'delete' }]);
    const after = await saved();
    console.log('goal retry and reversal', before, after);
    if (before !== 15 || after !== 0)
        process.exitCode = 1;
    const op = { entity: 'family_balance', id: randomUUID(), action: 'delta', data: { mode: 'delta', bank: 100, cash: 50 } };
    const expected = { 'seed retry': [100, 50, 0], create: [88, 50, 1], edit: [100, 43, 1], delete: [100, 50, 0], 'switch before': [0, 0, 0], 'switch after': [0, 0, 0] };
    async function check(label) {
        const s = await c.fampocket.sync.snapshot();
        const actual = [s.family.bank_balance, s.family.cash_balance, s.expenses.filter(e => !e.deleted_at).length];
        const ok = JSON.stringify(actual) === JSON.stringify(expected[label]);
        console.log(label, ok ? 'PASS' : 'FAIL', actual, 'expected', expected[label]);
        if (!ok)
            process.exitCode = 1;
    }
    await c.fampocket.sync.push([op, op]);
    await check('seed retry');
    const row = { amount: 12, date: '2026-12-01', payment_method: 'upi', family_group_id: f };
    async function reconnect(label) {
        if ((await c.synchronizeFamily(f)).status !== 'offline')
            throw Error('Expected offline status');
        online(true);
        if ((await c.synchronizeFamily(f)).status !== 'synced')
            throw Error('Expected successful sync');
        await check(label);
    }
    online(false);
    const e = await c.createLocalExpense(row, a);
    await reconnect('create');
    await c.fampocket.sync.push([{ id: e.id, entity: 'expense', action: 'create', version: 1, data: e }]);
    await check('create');
    online(false);
    await c.updateLocalExpense(f, e.id, { amount: 7, payment_method: 'cash' });
    await reconnect('edit');
    online(false);
    await c.deleteLocalExpense(f, e.id);
    await reconnect('delete');
    online(false);
    await c.createLocalExpense(row, a);
    online(true);
    // Sign out before the component's network listener can drain the pending queue.
    await c.fampocket.auth.logout();
    c = await import(clientUrl + '?reloaded');
    const b = await account('beta');
    await check('switch before');
    if ((await c.synchronizeFamily(b.family_group_id)).status !== 'synced')
        throw Error('Expected an independent sync for the new account');
    await check('switch after');
    await c.fampocket.auth.logout();
    const login = await fetch('/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'alpha@example.invalid', password: credentials.get('alpha') }) });
    const restored = await login.json();
    await c.saveSession(restored.token, restored.user);
    if ((await c.getPendingQueue()).length !== 1) throw Error('Lost pending expense');
    await c.synchronizeFamily(f);
    await check('create');
    const auth = { Authorization: 'Bearer ' + restored.token, 'Content-Type': 'application/json' };
    const post = (route, body, headers = auth, method = 'POST') => fetch('/api/' + route, { method, headers, body: JSON.stringify(body) });
    const assert = (await import('node:assert/strict')).default;
    const push = async operations => (await c.fampocket.sync.push(operations)).results;
    const income = { entity:'family_balance', id:randomUUID(), action:'delta', data:{mode:'delta',income_date:'2026-12-01',bank:10.25} };
    const transfer = { entity:'family_balance', id:randomUUID(), action:'delta', data:{mode:'delta',bank:-3.25,cash:3.25} };
    await push([income, income, transfer, transfer]);
    let snapshot = await c.fampocket.sync.snapshot();
    assert.equal(snapshot.family.income.length,1);
    assert.equal(snapshot.family.income[0].cents,1025);
    assert.equal(snapshot.family.bank_balance,95);
    assert.equal(snapshot.family.cash_balance,53.25);
    const category = { entity:'category', id:randomUUID(), action:'create', data:{name:'School'} };
    const budget = { entity:'category_budget', id:randomUUID(), action:'create', data:{category_id:category.id,month_key:'2026-12',amount:10} };
    const spend = { entity:'expense',id:randomUUID(),action:'create',data:{...row,category_id:category.id,amount:8} };
    const edit = { ...spend, action:'update',version:2,base_version:1,data:{...spend.data,amount:10} };
    const results = await push([category,budget,spend,edit]);
    assert(results.every(r => r.status === 'synced'));
    assert.equal((await push([{...edit,data:{...edit.data,amount:11}}]))[0].code,409);
    snapshot = await c.fampocket.sync.snapshot();
    assert.equal(snapshot.notifications.filter(n => n.type === 'budget').length,2);
    assert.equal(snapshot.family.bank_balance,85);
    assert.equal((await post('notifications/read-all',{})).status,200);
    assert.equal((await post('notifications/read',{},auth,'DELETE')).status,200);
    assert.equal((await c.fampocket.sync.snapshot()).notifications.length,0);
    const other = await (await post('auth/register',{email:'view@example.invalid',password:randomUUID()})).json();
    const viewer = {...auth,Authorization:'Bearer '+other.token};
    const target = {email:'view@example.invalid'};
    if (process.env.FP_PG_TEST==='memory') {
      const old=await (await post('invitations',target)).json();
      const {transaction,query}=await import('../server-pg/database.js');
      await transaction(()=>query('UPDATE invitations SET expires_at=$1 WHERE token=$2',['2001-01-01T00:00:00.000Z',old.token]),true);
      assert.equal((await fetch('/api/invitations/token/'+old.token,{headers:viewer})).status,410);
      assert.equal((await post('invitations/'+old.token+'/accept',{},viewer)).status,410);
      console.log('Expired link blocked at preview and acceptance PASS');
    }
    const invite = await (await post('invitations',target)).json();
    assert.ok(invite.token);
    assert.equal((await post('invitations',target)).status,409);
    const preview='/api/invitations/token/'+invite.token;
    assert.equal((await fetch(preview,{headers: viewer})).status,200);
    for (const name of ['third','fourth']) {
      const extra=await (await post('auth/register',{email:name+'@example.invalid',password:randomUUID()})).json();
      const outsider={...auth,Authorization:'Bearer '+extra.token};
      assert.equal((await fetch(preview,{headers:outsider})).status,403);
      assert.equal((await post('invitations/'+invite.token+'/accept',{},outsider)).status,403);
      assert.equal((await post('families',{name},outsider)).status,201);
      const isolated=await (await fetch('/api/sync/snapshot',{headers:outsider})).json();
      assert.notEqual(isolated.family.id,snapshot.family.id);
      assert.equal(isolated.expenses.length,0);
    }
    console.log('Four-account invite and snapshot isolation PASS');
    const accept='invitations/'+invite.token+'/accept';
    assert.equal((await post(accept,{},auth)).status,403);
    assert.equal((await post(accept,{},viewer)).status,200);
    assert.equal((await post(accept,{},viewer)).status,410);
    assert.equal((await post('account',{},auth,'DELETE')).status,409);
    assert.equal((await post('families/leave',{},viewer)).status,200);
    const join = await post('families/join',{invite_code:snapshot.family.invite_code},viewer);
    assert.equal(join.status,200);
    const member = (await c.fampocket.sync.snapshot()).family_members.find(m=>m.user_id===other.user.id);
    assert.equal((await post('family-members/'+member.id,{role:'viewer'},auth,'PATCH')).status,200);
    assert.equal((await post('expenses',row,viewer)).status,403);
    const denied = await (await post('sync/push',{operations:[spend]},viewer)).json();
    assert.equal(denied.results[0].code,403);
    assert.equal((await post('families/leave',{},viewer)).status,200);
    assert.equal((await post('uploads',{data:'data:image/png;base64,AA=='})).status,400);
    const receipt = await (await post('uploads',{data:'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+kkycAAAAASUVORK5CYII='})).json();
    assert.equal((await fetch('/api'+receipt.file_url,{headers:auth})).status,200);
    assert.equal((await fetch('/api'+receipt.file_url,{headers:viewer})).status,404);
    assert.equal((await fetch(receipt.file_url)).status,401);
    await c.synchronizeFamily(f);
    const remote = { ...edit, base_version:2, version:3, data:{...edit.data,amount:9} };
    await push([remote]);
    await c.updateLocalExpense(f,edit.id,{amount:7});
    assert.equal((await c.synchronizeFamily(f)).status,'failed');
    const conflict = await c.reviewConflict(f);
    assert.equal(conflict.remote.amount,9);
    assert.equal(conflict.item.payload.amount,7);
    await c.resolveConflict(conflict,true);
    assert.equal((await c.synchronizeFamily(f)).status,'synced');
    assert.equal((await c.fampocket.sync.snapshot()).family.bank_balance,88);
    console.log('Conflict review and explicit local resolution PASS');
    const clearHistory = () => post('activity/me',{},auth,'DELETE');
    assert.equal((await clearHistory()).status,200);
    assert.equal((await clearHistory()).status,200);
    snapshot = await c.fampocket.sync.snapshot();
    assert.equal(snapshot.family.bank_balance,107);
    assert.equal(snapshot.family.cash_balance,53.25);
    assert.equal(snapshot.expenses.filter(row=>!row.deleted_at).length,0);
    console.log('History reversal and repeat PASS');
    console.log('Income, transfers, budgets, conflicts, roles, receipt permissions and inbox PASS');
    if(process.env.FP_PG_TEST==='memory'){
      const newcomer=await (await post('auth/register',{email:'remove@example.invalid',password:randomUUID()})).json();
      const bearer={...auth,Authorization:'Bearer '+newcomer.token};
      const link=await (await post('invitations',{email:'remove@example.invalid'})).json();
      assert.equal((await post('invitations/'+link.token+'/accept',{},bearer)).status,200);
      const added=(await c.fampocket.sync.snapshot()).family_members.find(m=>m.user_id===newcomer.user.id);
      assert.equal((await post('family-members/'+added.id,{},auth,'DELETE')).status,200);
      assert.equal((await post('account',{},bearer,'DELETE')).status,200);
      assert.equal(await (await fetch('/api/auth/me',{headers:bearer})).json(),null);
      assert.equal((await fetch('/api/sync/snapshot',{headers:bearer})).status,401);
      console.log('Member removal, account deletion and revoked access PASS');
      const disposable=await (await post('auth/register',{email:'disposable@example.invalid',password:randomUUID()})).json();
      const owner={...auth,Authorization:'Bearer '+disposable.token};
      assert.equal((await post('families',{name:'Disposable'},owner)).status,201);
      const image=await (await post('uploads',{data:'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+kkycAAAAASUVORK5CYII='},owner)).json();
      assert.ok(image.file_url);
      assert.equal((await post('account',{},owner,'DELETE')).status,200);
      const {transaction,query}=await import('../server-pg/database.js');
      await transaction(async()=>{
        for(const table of ['receipt_owners','receipt_files']){
          assert.equal((await query('SELECT path FROM '+table+' WHERE path=$1',[image.file_url])).length,0);
          assert.equal((await query('SELECT path FROM '+table+' WHERE path=$1',[receipt.file_url])).length,1);
        }
      });
      console.log('Family deletion clears its receipt and preserves the other family receipt PASS');
    }
    await c.fampocket.auth.logout();
    const expired = await fetch('/api/sync/snapshot', { headers: { Authorization: 'Bearer ' + restored.token } });
    if (expired.status !== 401) throw Error('Session was not revoked');
    console.log('Recovery and logout PASS');
}
finally {
    server.close();
    server.closeAllConnections();
}





