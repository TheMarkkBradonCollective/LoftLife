import { chromium } from 'playwright-core';
import fs from 'node:fs';
const jobs = JSON.parse(fs.readFileSync(process.argv[2],'utf8'));
const browser = await chromium.launch({ executablePath:'/usr/bin/google-chrome', args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'] });
const page = await browser.newPage();
page.on('console', m=>console.log('[page]', m.text())); page.on('pageerror', e=>console.log('[err]', e.message));
for (const job of jobs){
  await page.setViewportSize({width:job.w||1024,height:job.h||1024});
  await page.goto('http://127.0.0.1:'+(process.env.LL_PORT||8790)+'/'+(process.env.LL_PAGE||'index.html')+'?'+Math.random()+'#'+encodeURIComponent(JSON.stringify(job)));
  await page.waitForFunction('window.DONE===true',null,{timeout:180000});
  if (job.export){ const b64=await page.evaluate('window.EXPORT'); fs.writeFileSync(job.export, Buffer.from(b64,'base64')); console.log('exported', job.export); }
  await page.locator('canvas').screenshot({path: job.out});
  console.log('wrote', job.out);
}
await browser.close();
