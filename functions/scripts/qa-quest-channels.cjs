"use strict";

// Use an empty loopback demo with the AnjuPay test ledger initialized.
const assert = require("node:assert/strict");
const {chromium} = require(process.env.PLAYWRIGHT_MODULE || "playwright");
const {openPlayer, probeSdk, setupMatch, finishMatch} = require("./qa-quest-town.cjs");

function waitChannel(page, number, population) {
  return page.waitForFunction(([number, population]) => {
    const text = document.querySelector("[data-town-channel]")?.textContent || "";
    const match = text.match(/Ch\.\s*(\d+).*?(\d+)\s*\/\s*10/i);
    return match && Number(match[1])===number && (population===null || Number(match[2])===population);
  }, [number, population], {timeout:60000});
}

async function run() {
  const browser = await chromium.launch({channel:"chrome",headless:true});
  const players = [];
  async function enter(name, mobile=false) {
    const player=await openPlayer(browser,name,mobile);
    players.push(player);
    player.failedAssets = [];
    player.page.on("requestfailed", request => {
      const url = new URL(request.url());
      if (url.hostname === "127.0.0.1" && /\.(?:css|m?js)$/.test(url.pathname))
        player.failedAssets.push(url.pathname + " " + request.failure()?.errorText);
    });
    await probeSdk(player.page);
    await player.page.waitForFunction(()=>document.querySelector("#town-count")?.textContent==="オンライン",null,{timeout:60000});
    return player.page;
  }
  try {
    const a = await enter("対戦受付の旅人");
    await waitChannel(a,1,1);
    for(let i=0;i<9;i++) {
      const guest=await enter("広場の旅人"+(i+1));
      await waitChannel(guest,1,null);
    }
    const b = await enter("遠方の旅人",true);
    await Promise.all([waitChannel(a,1,10), waitChannel(b,2,1)]);
    await a.waitForFunction(()=>document.querySelector("[data-pop-town]")?.textContent==="11" && document.querySelectorAll("#town-peers [data-peer]").length===9);
    assert.equal(await b.locator("#town-peers [data-peer]").count(),0);
    console.log("PASS 11 visitors share the global total; the maps show 10 and 1");

    await a.locator("#town-match-list summary").click();
    await b.locator("#town-match-list summary").click();
    const seeker = a.getByRole("button",{name:"遠方の旅人さんに通常1on1を申し込む"});
    assert.equal(await seeker.count(),0);
    await b.locator("#town-seeking").click();
    await seeker.waitFor({timeout:45000});
    await b.locator("#town-seeking").click();
    await seeker.waitFor({state:"hidden",timeout:45000});
    await b.locator("#town-seeking").click();
    await seeker.click({timeout:45000});
    await b.locator("#town-decline:visible").click();
    await a.locator("#town-offer").waitFor({state:"hidden"});
    await seeker.click({timeout:45000});
    await b.locator("#town-accept:visible").click();
    await Promise.all([a,b].map(page=>page.waitForURL(url=>url.searchParams.has("questDuel"))));
    console.log("PASS opt-in, opt-out, decline and mutual acceptance across channels");

    await waitChannel(players[1].page,1,9);
    const replacement=await enter("新入りの旅人");
    await waitChannel(replacement,1,10);
    console.log("PASS the vacant slot in channel 1 was reused");
    await Promise.all([setupMatch(a),setupMatch(b)]);
    await Promise.all([finishMatch(a,10),finishMatch(b,1)]);
    await Promise.all([a,b].map(page=>page.locator("#onlineGameoverHome").click()));
    await Promise.all([a,b].map(page=>waitChannel(page,2,2)));
    await a.locator("#town-peers button").filter({hasText:"遠方の旅人"}).waitFor();
    console.log("PASS normal duel completion and return with both preferred and full former channels");
    await players[1].context.close();
    await waitChannel(replacement,1,9);
    await b.locator('[data-place="gate"]').click();
    await b.locator('[data-place="up"]').waitFor();
    await waitChannel(a,2,1);
    await a.waitForFunction(()=>document.querySelector("[data-pop-dungeon]")?.textContent==="1");
    await b.locator('[data-place="up"]').click();
    await waitChannel(b,2,2);
    console.log("PASS dungeon exit prefers the former channel even when another has more players");
    for(const player of players)assert.deepEqual(player.errors,[]);
  } catch(error) {
    console.error(error);
    for (const player of [players[0], players[10]]) {
      if (!player || player.page.isClosed()) continue;
      const page = player.page;
      const screen = await page.locator("body").innerText({timeout:3000}).catch(()=>"(unavailable)");
      console.error("Player screen",page.url(),screen.slice(0,650),player.errors,player.failedAssets);
    }
    throw error;
  } finally {
    await Promise.race([browser.close(),new Promise(resolve=>setTimeout(resolve,10000))]);
  }
}
run().then(()=>process.exit(0),()=>process.exit(1));
