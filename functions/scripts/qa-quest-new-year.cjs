"use strict";
// Uses only demo-gazostadium emulators. Run during the event, or with an
// emulator host clock inside its window. The end-of-event clock is page-local.
const {chromium}=require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const assert=require('node:assert/strict');
const path=require('node:path');
const http=require('node:http');
const fs=require('node:fs');
const root=path.resolve(__dirname,'../..');
const origin='http://127.0.0.1:4178';
const docs='http://127.0.0.1:8080/v1/projects/demo-gazostadium/databases/(default)/documents';
const assets=['/quest/','/assets/'];
const shots=process.argv.includes('--shots');
const server=http.createServer((req,res)=>{
  const url=new URL(req.url,origin);
  const name=url.pathname==='/quest/'?'/quest/index.html':url.pathname;
  const file=path.resolve(root,'.'+name);
  if(!file.startsWith(root+path.sep)||(!assets.some(prefix=>name.startsWith(prefix))&&!/^\/[\w-]+\.m?js$/.test(name))){
    res.writeHead(404);res.end();return;
  }
  const type={'.mjs':'text/javascript','.js':'text/javascript','.html':'text/html','.css':'text/css',
    '.png':'image/png','.webp':'image/webp','.svg':'image/svg+xml','.json':'application/json'}[path.extname(file)];
  if(type)res.setHeader('content-type',type+'; charset=utf-8');
  fs.createReadStream(file).on('error',()=>{res.writeHead(404);res.end();}).pipe(res);
});
async function test(browser,width,classic=false){
  const touch=width<600;
  const page=await browser.newPage({viewport:{width,height:touch?844:930},deviceScaleFactor:touch?2:1,
    isMobile:touch,hasTouch:touch,timezoneId:touch?'America/Los_Angeles':'Asia/Tokyo'});
  const errors=[];
  if(process.argv.includes('--verbose')){
    page.on('console',msg=>{if(msg.type()==='error'||msg.type()==='warning')console.log(msg.text().slice(0,160));});
    page.on('requestfailed',req=>console.log('failed',new URL(req.url()).pathname.slice(0,95)));
    page.on('pageerror',err=>console.log(err.message.slice(0,180)));
  }
  page.setDefaultTimeout(12000);
  page.on('pageerror',err=>errors.push(err.message));
  page.on('response',res=>{if(res.status()>=400 && res.url().includes('questShopAction'))errors.push('shop '+res.status());});
  await page.route('**/*',async route=>{
    const url=new URL(route.request().url());
    return ['127.0.0.1','localhost'].includes(url.hostname)?route.continue():route.abort();
  });
  const action=type=>page.waitForResponse(res=>res.url().endsWith('/questShopAction') && res.request().method()==='POST' &&
    res.request().postDataJSON().data.action===type,{timeout:35000}).then(async res=>{
      const reply=await res.json();assert.equal(res.status(),200,reply.error?.message);
      return reply.result;
    });
  async function snapshot(name){
    if(!shots)return;
    await page.screenshot({path:path.join(root,'tmp/diorama/'+width+(classic?'-pixel':'')+'-'+name+'.png'),scale:'css'});
  }
  const click=selector=>touch?page.locator(selector).tap():page.locator(selector).click();
  const status=page.locator('#new-year-status');
  const dialog=page.locator('#new-year-dialog');
  const place='[data-place="fountain"]';
  const shift=async date=>page.evaluate(async iso=>{
    const {syncTownClock}=await import('./town-time.mjs?v=town-seasons-v1');
    syncTownClock(Date.parse(iso));
  },date);
  try {
    const initial=action('state');
    await page.goto(origin+'/quest/?firebaseEmulators'+(classic?'&graphics=pixel':''));
    const first=await initial;
    assert.equal(first.newYear.rank,null);
    await status.waitFor();
    await page.locator('#loading').waitFor({state:'hidden'});
    await page.waitForTimeout(500);
    await snapshot('start');
    const full=first.adventure.hp;
    // Lower only this guest's health in the isolated emulator.
    const patch=await fetch(docs+'/questInventories/'+encodeURIComponent(first.ownerUid)+'?updateMask.fieldPaths=adventure.hp',{
      method:'PATCH',headers:{Authorization:'Bearer owner','Content-Type':'application/json'},
      body:JSON.stringify({fields:{adventure:{mapValue:{fields:{hp:{integerValue:'1'}}}}}})
    });
    assert.ok(patch.ok);
    const drawing=action('newYear');
    if(touch)await click(place);
    else{
      const box=await page.locator('#field').boundingBox();
      await page.mouse.click(box.x+box.width*368/768,box.y+box.height*230/512);
    }
    const draw=await drawing;
    assert.equal(draw.event.drawn,true);
    assert.equal(draw.event.amount,full-1);
    assert.equal(draw.adventure.hp,full);
    assert.equal(draw.newYear.rank,draw.event.rank);
    await dialog.waitFor();
    await page.waitForTimeout(420);
    await snapshot('draw');
    assert.equal(await dialog.getAttribute('data-draw'),draw.newYear.rank);
    await click('#new-year-dialog form button');
    const healing=action('newYear');
    await click(place);
    const healed=await healing;
    assert.equal(healed.event.drawn,false);
    assert.equal(healed.newYear.rank,draw.newYear.rank);
    await page.locator('#new-year-heal').waitFor();
    const reload=action('state');
    await page.reload();
    assert.equal((await reload).newYear.rank,draw.newYear.rank);
    await status.filter({hasText:'本日の運勢'}).waitFor();
    await click('#new-year-status');
    await dialog.waitFor();
    await shift('2027-01-07T23:59:57+09:00');
    await page.locator('#town-period').filter({hasText:'正月・夜'}).waitFor();
    await status.waitFor();
    await page.waitForTimeout(500);
    if(!classic)await page.waitForFunction(()=>performance.getEntriesByType('resource')
      .some(r=>r.name.includes('/new-year/winter-night.webp') && r.responseEnd));
    await click('#new-year-status');
    await dialog.waitFor();
    await page.locator('#town-period').filter({hasText:'冬・夜'}).waitFor({timeout:6500});
    await dialog.waitFor({state:'hidden'});
    assert.equal(await status.isVisible(),false);
    assert.equal(await page.locator(place).count(),0);
    await page.evaluate(()=>window.scrollTo(0,0));
    await snapshot('after');
    assert.deepEqual(errors,[]);
    console.log('PASS',width,classic?'pixel':'2.5D','first heal, repeat, reload, open tab automatic JST expiry');
  } catch(e) {
    console.error(width,errors,await page.locator('#message').innerText().catch(()=>null));
    await snapshot('failure');
    throw e;
  } finally {await page.close();}
}
(async()=>{
  const initializer=await fetch(docs+'/systemConfig/anjuPayLedger?currentDocument.exists=false',{
    method:'PATCH',headers:{Authorization:'Bearer owner','Content-Type':'application/json'},
    body:JSON.stringify({fields:{enabled:{booleanValue:true},activatedAt:{integerValue:'1'},schemaVersion:{integerValue:'1'}}})
  });
  assert.ok(initializer.ok || initializer.status===409,'emulator ledger');
  const browser=await chromium.launch({channel:'chrome',headless:true});
  await new Promise(resolve=>server.listen(4178,'127.0.0.1',resolve));
  try {for(const width of [1400,390,320])await test(browser,width,width===320);}
  finally{await browser.close();server.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
