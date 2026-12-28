import {chromium} from '@playwright/test';
import assert from 'node:assert/strict';
import express from 'express';
import {once} from 'node:events';
const s=express().use(express.static('dist-public')).listen(0,'127.0.0.1');
await once(s,'listening');
const browser=await chromium.launch({executablePath:process.env.FP_BROWSER});
try {
for(const width of [320,390,1280]){
const page=await browser.newPage({viewport:{width,height:820},colorScheme:width===390?'dark':'light'});
for(const pageName of ['about','terms','privacy','delete']){
 const r=await page.goto('http://127.0.0.1:'+s.address().port+'/'+pageName+'.html');
 assert.equal(r.status(),200);
 assert.equal(await page.locator('main h1').count(),1);
 assert.equal(await page.locator('footer a').count(),4);
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
}
console.log(width,'public pages PASS');
await page.close();
}
}finally{await browser.close();s.close()}
