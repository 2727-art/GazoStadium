// Verify the very same offline HTML that the user opens.
const assert=require('node:assert/strict');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const {resolve}=require('node:path');
const {pathToFileURL}=require('node:url');
const dir=resolve(__dirname,'../preview');
const url=pathToFileURL(resolve(dir,'quest-new-year.html')).href;
const sleepFrame=page=>page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(()=>done())))));

async function verify(browser,width,height) {
  const mobile=width<570;
  const page=await browser.newPage({viewport:{width,height},deviceScaleFactor:mobile?3:1,
    hasTouch:mobile,isMobile:mobile,reducedMotion:mobile?'reduce':'no-preference'});
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message.slice(0,190)));
  page.on('console',msg=>{if(msg.type()==='error') errors.push(msg.text().slice(0,190));});
  page.on('request',req=>{if(/^https?:/.test(req.url())) errors.push(req.url());});
  const press=selector=>mobile?page.locator(selector).tap():page.locator(selector).click();
  const shot=async name=>{
    if (process.argv.includes('--shots')) await page.screenshot({path:resolve(dir,name+'.png'),scale:'css',fullPage:true});
  };
  try {
    await page.goto(url);
    await page.locator('#loading').waitFor({state:'hidden',timeout:6000});
    await sleepFrame(page);
    const canvas=page.locator('#field');
    const pixels=()=>canvas.evaluate(c=>{
      const buf=document.createElement('canvas');buf.width=48;buf.height=32;
      const ctx=buf.getContext('2d');ctx.drawImage(c,0,0,48,32);
      return Array.from(ctx.getImageData(0,0,48,32).data);
    });
    const diff=(a,b)=>a.reduce((sum,v,i)=>sum+Math.abs(v-b[i]),0)/a.length;
    async function layout() {
      const dim=await canvas.evaluate(c=>[document.body.scrollWidth,innerWidth,
        c.width/c.height,c.clientWidth/c.clientHeight]);
      assert.ok(dim[0]<=dim[1],'horizontal overflow '+dim);
      assert.ok(Math.abs(dim[2]-dim[3])<.013,'stretched canvas '+dim);
    }
    await layout();
    if(mobile){
      if(width===390)await shot('phone');
      await press('#zoom');
      await sleepFrame(page);await layout();
    }
    const full=await pixels();
    if(!mobile)await shot('day');
    const phases=[full];
    for(const period of ['morning','dusk','night']) {
      await press('[data-period='+period+']');await sleepFrame(page);
      const current=await pixels();
      for(const past of phases)assert.ok(diff(current,past)>3,period+' did not change');
      phases.push(current);
      if(!mobile)await shot(period);
    }
    await press('[data-look=normal]');await sleepFrame(page);
    assert.ok(diff(await pixels(),phases[3])>1,'missing winter comparison');
    assert.match(await page.locator('#fortune').innerText(),/噴水/);
    await press('[data-look=new]');await sleepFrame(page);
    assert.ok(diff(await pixels(),phases[3])<1,'unstable comparison');
    const tapWorld=async(x,y)=>{
      const box=await canvas.boundingBox();
      const point=[box.x+x*box.width/768,box.y+y*box.height/512];
      if(mobile)await page.touchscreen.tap(...point);
      else await page.mouse.click(...point);
    };
    await tapWorld(369,211);
    await page.locator('dialog[open]').waitFor({timeout:2500});
    assert.ok(['吉','小吉','中吉','大吉'].includes(await page.locator('#rank').innerText()));
    await press('dialog button');
    await press('#bridge');
    const notice=text=>page.locator('#info').filter({hasText:text}).waitFor({timeout:6500});
    await notice('鳥居');
    await press('[data-look=normal]');await press('#fortune');
    await notice('噴水広場');
    assert.equal(await page.locator('dialog').isVisible(),false);
    await press('[data-look=new]');
    await tapWorld(624,178);await notice('洞窟の入口');
    assert.equal(page.url(),url);
    await press('#zoom');await sleepFrame(page);await layout();
    const before=await pixels();
    // At the east edge the camera remains clamped for the first few tiles.
    for(let i=0;i<4;i++){
      await page.keyboard.press('ArrowLeft');await page.waitForTimeout(210);
    }
    assert.ok(diff(await pixels(),before)>1,'walking did not move camera at '+width);
    await press('#fortune');
    await page.locator('dialog[open]').waitFor({timeout:5000});
    await page.keyboard.press('Escape');
    await page.locator('dialog').waitFor({state:'hidden'});
    assert.deepEqual(errors,[]);
    console.log('PASS',width,height,'offline, layout, 4 periods, winter, walk, bridge, cave, fortune');
  } finally {await page.close();}
}
(async()=>{
  const browser=await chromium.launch({channel:'chrome',headless:true});
  try{await Promise.all([[1440,900],[390,844],[320,640]].map(d=>verify(browser,...d)));}
  finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
