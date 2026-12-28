import { chromium } from '@playwright/test';
import { mkdtempSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import http from 'node:http';
import express from 'express';
import assert from 'node:assert/strict';

const dir = mkdtempSync(join(tmpdir(), 'fp-mobile-'));
const dist = join(process.cwd(), 'dist');
assert(existsSync(join(dist, 'index.html')), 'Build the client first');
process.chdir(dir);
Object.assign(process.env, { AUTH_PROVIDER:'local', NODE_ENV:'test', GOOGLE_CLIENT_ID:'', HOST: '127.0.0.1', PORT: '0', JWT_SECRET: randomUUID(), DATA_DIR: dir, UPLOAD_DIR: dir });
const original = http.Server.prototype.listen;
let api;
http.Server.prototype.listen = function (...args) { api = this; return original.apply(this, args); };
await import(process.env.FP_PG_TEST==='memory'?'../server-pg/index.js':'../server/index.js');
http.Server.prototype.listen = original;
if (!api.listening) await once(api, 'listening');
let offline = false;
const app = express();
app.use((req,res,next) => {
  if (!req.url.startsWith('/api/')) return next();
  if (offline || req.url === '/api/events') return res.sendStatus(503);
  const proxy = http.request({ hostname:'127.0.0.1', port:api.address().port, path:req.url, method:req.method,
    headers:{...req.headers, origin:'http://127.0.0.1:5173'} }, upstream => {
    res.writeHead(upstream.statusCode, upstream.headers);
    upstream.pipe(res);
  });
  proxy.on('error', () => res.sendStatus(502));
  req.pipe(proxy);
});
app.use(express.static(dist));
app.get('/{*path}', (_, res) => res.sendFile(join(dist, 'index.html')));
const site = app.listen(0, '127.0.0.1');
await once(site, 'listening');
const origin = 'http://127.0.0.1:' + site.address().port;
const apiUrl = 'http://127.0.0.1:' + api.address().port;
let browser;
try {
  const password = randomUUID();
  const email = 'qa@example.invalid';
  const call = async (path, data, token) => fetch(apiUrl + '/api/' + path, {
    method: 'POST', headers: { 'Content-Type': 'application/json', ...(token ? {Authorization:'Bearer '+token} : {}) },
    body: JSON.stringify(data)
  });
  const { token } = await (await call('auth/register', { email, password, display_name: 'Nila' })).json();
  assert.equal((await call('families', { name: 'Demo family' }, token)).status, 201);
  browser = await chromium.launch({ ...(process.env.FP_BROWSER ? { executablePath: process.env.FP_BROWSER } : { channel: process.env.BROWSER_CHANNEL || 'msedge' }) });
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.setDefaultTimeout(9000);
  await page.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
  page.on('pageerror',error => console.log(error.message.slice(0,100)));
  page.on('response', res => {
    if (res.status() >= 400 && !res.url().endsWith('/events') && !offline) console.log(res.status(), new URL(res.url()).pathname);
  });
  await page.addInitScript(() => window.addEventListener('fampocket:sync-state', e => {
    if (e.detail?.error) document.body.dataset.lastSyncIssue = e.detail.error;
  }));
  const inviteEmail = 'guest@example.invalid';
  const invite = await (await call('invitations',{email:inviteEmail},token)).json();
  const guest = await browser.newPage({ viewport:{width:390,height:844} });
  guest.setDefaultTimeout(8000);
  await guest.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
  await guest.goto(origin+'/join?invite='+invite.token);
  await guest.getByRole('link',{name:'Create an account'}).click();
  await guest.getByRole('heading',{name:'Create your account'}).waitFor();
  await guest.locator('#email').fill(inviteEmail);
  await guest.locator('#password').fill(password);
  await guest.locator('#confirm').fill(password);
  await guest.locator('button[type=submit]').click();
  await guest.getByRole('button',{name:'Join Family'}).click().catch(async err=>{console.log(new URL(guest.url()).pathname,(await guest.locator('body').innerText()).slice(0,280));throw err});
  await guest.getByRole('button',{name:'Go to Family'}).waitFor();
  await guest.screenshot({path:join(dir,'joined.png')});
  await guest.close();
  console.log('Private invite via registration PASS');
  await page.goto(origin + '/login');
  await page.locator('#email').waitFor();
  await page.waitForTimeout(400);
  await page.screenshot({path:join(dir,'login.png')});
  await page.locator('#email').fill(email);
  await page.locator('#password').fill(password);
  await page.locator('button[type=submit]').click();
  await page.waitForURL(origin + '/');
  await page.waitForTimeout(1600);
  console.log((await page.locator('body').innerText()).slice(0,170));
  await page.waitForTimeout(700);
  await page.screenshot({path:join(dir,'home.png')});
  console.log('Signed in',dir, await page.locator('body').getAttribute('data-last-sync-issue'));
  await page.getByRole('button',{name:'Switch to light mode'}).last().click();
  await page.locator('html.light').waitFor({state:'attached'});
  await page.waitForTimeout(450);
  await page.screenshot({path:join(dir,'light.png')});
  await page.getByRole('button',{name:'Switch to dark mode'}).last().click();
  for(const label of ['Insights','Goals','Family','Settings','Home']) {
    await page.getByRole('navigation',{name:'Primary'}).getByRole('link',{name:label}).click();
    await page.locator('main h1').first().waitFor();
    await page.waitForTimeout(380);
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
    await page.screenshot({path:join(dir,label+'-tab.png')});
  }
  await page.setViewportSize({width:320,height:690});
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.getByRole('tab',{name:'Mine',exact:true}).click();
  await page.getByRole('button',{name:'Previous month'}).click();
  await page.getByRole('button',{name:'Next month'}).click();
  await page.getByRole('tab',{name:'Family',exact:true}).click();
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  await page.screenshot({path:join(dir,'narrow.png')});
  await page.setViewportSize({width:390,height:844});
  await page.emulateMedia({reducedMotion:'no-preference'});
  await page.getByRole('navigation',{name:'Primary'}).getByRole('button',{name:'Add expense'}).click();
  await page.getByLabel('Expense amount').fill('12.50');
  await page.getByText('Food',{exact:true}).first().click();
  await page.getByText('Cash',{exact:true}).first().click();
  offline = true;
  await page.evaluate(() => { Object.defineProperty(navigator,'onLine',{value:false,configurable:true}); window.dispatchEvent(new Event('offline')); });
  await page.locator('button[type=submit]').click();
  await page.waitForURL(origin + '/');
  await page.getByText('Food',{exact:true}).first().waitFor();
  offline = false;
  await page.evaluate(() => { delete navigator.onLine; window.dispatchEvent(new Event('online')); });
  await page.waitForTimeout(1200);
  const snapshot = await (await fetch(apiUrl + '/api/sync/snapshot',{headers:{Authorization:'Bearer '+token}})).json();
  assert.equal(snapshot.expenses.length,1);
  assert.equal(snapshot.family.cash_balance,-12.5);
  await page.screenshot({path:join(dir,'populated.png')});
  for (const ext of ['CSV','PDF']) {
    const download = page.waitForEvent('download');
    await page.getByLabel('Export expenses as ' + ext).click();
    const file = await download;
    assert(file.suggestedFilename().endsWith('.' + ext.toLowerCase()));
    const bytes = (await import('node:fs')).readFileSync(await file.path());
    if (ext === 'CSV') assert.match(bytes.toString(), /Food.*12.5/);
    else assert.equal(bytes.toString('ascii',0,4), '%PDF');
  }
  for (const path of ['insights','family','goals','settings','assistant']) {
    await page.goto(origin + '/' + path);
    await page.locator('h1').first().waitFor();
    assert.equal(new URL(page.url()).pathname, '/'+path);
    console.log('Opened',path);
  }
  await page.getByText('Analyze my spending').click();
  await page.getByText(/12.5/).first().waitFor();
  assert.deepEqual(errors,[]);
  console.log('Mobile smoke PASS');
} finally {
  await browser?.close();
  for (const server of [site,api]) { server.close(); server.closeAllConnections(); }
}

