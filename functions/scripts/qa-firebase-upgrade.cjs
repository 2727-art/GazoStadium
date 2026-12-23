"use strict";

// node functions/scripts/qa-firebase-upgrade.cjs [--reproduce]
// Exercise a release crossing in a single open tab. Route every script from
// Git or this checkout and never load an actual site key or project settings.
const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || path.join(os.homedir(),
  ".cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright"));

const root = path.resolve(__dirname, "../..");
const previous = "221ba7ac49380e34573ad0b53bcc0c50d0af88fc";
const origin = "http://127.0.0.1:4187";
const sources = new Map();
function source(version, file) {
  const key = version + "/" + file;
  if (!sources.has(key)) {
    assert.match(file, /^(?:assets\/firebase\/)?[a-zA-Z0-9-]+\.m?js$/);
    assert.notEqual(file, "firebase-config.js");
    sources.set(key, version === "previous"
      ? execFileSync("git", ["show", previous + ":" + file], { cwd:root, encoding:"utf8" })
      : fs.readFileSync(path.join(root, file), "utf8"));
  }
  return sources.get(key);
}
function dependency(version, file, moduleName) {
  const match = source(version, file).match(new RegExp('from ["\']\\./(' + moduleName + '\\.m?js\\?[^"\']+)["\']'));
  assert.ok(match, file + " must import " + moduleName);
  return "/" + match[1];
}

async function check(browser, landing, game, first = "account") {
  const page = await browser.newPage({ serviceWorkers:"block" });
  let version = landing || game;
  const requests = [];
  const db = dependency(version, "landing-presence.mjs", "firebase-database-client");
  const session = dependency(game, "auth-session.js", "firebase-session-services");
  const services = dependency(game, "account.js", "firebase-services");
  // Keep the launcher from the open tab and load Firebase dependencies only.
  // The real feature loader selects parallel or sequential module evaluation.
  const manifest = JSON.stringify({
    presence: { module:db },
    account: { module:services },
    online: { module:session, parallelModule:true },
  });
  try {
    await page.route("**/*", async route => {
      const url = new URL(route.request().url());
      if (url.origin !== origin) return route.abort();
      const file = url.pathname.slice(1);
      if (!file) return route.fulfill({
        contentType:"text/html",
        headers:{"Content-Security-Policy":"default-src 'none'; script-src 'self'"},
        body:`<!doctype html><html><body>
          <script id="featureManifest" type="application/json">${manifest}</script>
          <script src="/feature-loader.js"></script></body></html>`,
      });
      if (file === "favicon.ico") return route.abort();
      let body;
      if (file === "firebase-config.js") {
        body = 'export const appCheckRecaptchaEnterpriseSiteKey="offline", firebaseConfig={' +
          'apiKey:"demo",appId:"demo",projectId:"demo-local",databaseURL:"https://demo-local-default-rtdb.firebaseio.com"};';
      } else if (/^assets\/firebase\/firebase-app-check-[A-Z0-9]+\.js$/.test(file) && !url.search) {
        // Observe only the public lifecycle switches. The real SDK handles
        // instance ownership, duplicate options, and all listener setup.
        const sdk = JSON.stringify(url.pathname + "?real");
        body = `export * from ${sdk}; import * as sdk from ${sdk};
          export function initializeAppCheck(app, options) {
            const check = sdk.initializeAppCheck(app, options);
            window.refresh = !!options.isTokenAutoRefreshEnabled;
            window.promotions = 0;
            return check;
          }
          export function setTokenAutoRefreshEnabled(check, value) {
            sdk.setTokenAutoRefreshEnabled(check, value);
            window.refresh = value;
            window.promotions++;
          }`;
      } else {
        if (file === "firebase-client.js") requests.push(url.search);
        body = source(version, file);
        // Re-introduce the incompatible generation in memory for the
        // optional negative control. No checkout files are changed.
        if (version === "broken" && ["firebase-session-services.mjs", "firebase-database-client.mjs",
          "firebase-services.js"].includes(file)) {
          body = body.replace(/(firebase-client\.js\?v=[^"']+)/g, "$1-session-v2");
        }
      }
      return route.fulfill({ contentType:"text/javascript", body });
    });
    await page.goto(origin);
    if (landing) {
      const initial = await page.evaluate(async specifier => {
        await window.HariaiFeatures.load("presence");
        window.landingDB = (await import(specifier)).database;
        return window.refresh;
      }, db);
      assert.equal(initial, landing === "previous", "only legacy menus should proactively refresh");
    }
    version = game;
    const result = await page.evaluate(async ([session, services, first]) => {
      if (first) await window.HariaiFeatures.load(first);
      const loaded = await import(session);
      const gameRefresh = window.refresh;
      if (first) await window.HariaiFeatures.load(first === "account" ? "online" : "account");
      const all = await import(services);
      await loaded.auth.authStateReady();
      return {
        sameDatabase: !window.landingDB || window.landingDB === loaded.database,
        sameAuth: loaded.auth === all.auth,
        gameRefresh,
        promotions: window.promotions,
      };
    }, [session, services, landing ? first : null]);
    assert.equal(requests.length, 1, "Firebase client bootstrap must be unique per tab");
    assert.equal(result.sameDatabase, true);
    assert.equal(result.sameAuth, true);
    assert.equal(result.gameRefresh, true, "an active game must refresh without a reload");
    assert.equal(result.promotions, landing === "previous" ? 0 : 1);
    return result;
  } finally {
    await page.close();
  }
}

async function main() {
  const browser = await chromium.launch({
    executablePath:process.env.QA_CHROME || "C:/Program Files/Google/Chrome/Application/chrome.exe",
    headless:true, args:["--disable-background-networking", "--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1"],
  });
  try {
    if (process.argv.includes("--reproduce")) {
      await assert.rejects(check(browser, "previous", "broken"), /appCheck\/already-initialized/);
      console.log("Reproduced previous -> broken: appCheck/already-initialized");
    }
    for (const [landing, game, first] of [["previous","previous","account"], ["previous","current","account"],
      ["current","current","account"], [null,"current"], ["current","previous","account"],
      ["current","previous","online"]]) {
      const label = (landing || "direct") + " -> " + game + " " + (first || "session");
      try {
        const result = await check(browser, landing, game, first);
        console.log(label, result);
      } catch (error) {
        console.error(label, error.message);
        process.exitCode = 1;
      }
    }
  } finally {
    await browser.close();
  }
}

main().catch(error => { console.error(error); process.exitCode = 1; });
