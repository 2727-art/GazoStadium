"use strict";

// Isolated Firebase Auth browser run, or --wallet for the real callable and
// security rules tests. Never copy project settings or credentials.
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const {findTools, run, isolatedEnv, prepare} = require("./run-fishing-v2-local.cjs");
const wallet = process.argv[2] === "--wallet";
if (process.argv[2] && !wallet) throw Error("Expected --wallet or no arguments.");
const tmp = path.resolve(__dirname, "../../.firebase");
fs.mkdirSync(tmp, {recursive:true});
const dir = fs.mkdtempSync(path.join(tmp, "auth-session-"));
const host = "127.0.0.1";
const project = "demo-gazostadium";
const cache = process.env.FIREBASE_EMULATORS_PATH || path.join(os.homedir(), ".cache/firebase/emulators");
const env = isolatedEnv(dir, cache);
env.NO_PROXY = "127.0.0.1,localhost,::1";
// The CLI applies HTTP_PROXY even to its own loopback RTDB trigger endpoint.
if (!wallet) env.HTTPS_PROXY = env.HTTP_PROXY = "http://127.0.0.1:1";
const args = [findTools(), "emulators:exec", "--non-interactive", "--config", "firebase.json",
  "--project", project, "--only"];
if (wallet) {
  prepare(dir);
  fs.writeFileSync(path.join(dir, "functions/.env.local"), "ANJU_PAY_LEDGER_REQUIRED=true\n", {flag:"wx"});
  env.RUN_FIRESTORE_EMULATOR_TESTS = "1";
  env.ANJU_PAY_FIRESTORE_TEST_PROJECT_ID = project;
  run([...args, "auth,database,firestore,functions",
    "node --test --test-reporter=spec --test-force-exit --test-concurrency=1 " +
    "../../functions/test/anju-pay-functions-integration-emulator.test.js " +
    "../../functions/test/anju-pay-firestore-emulator.test.js"], dir, env);
  return;
}
const emulators = {ui:{enabled:false}, auth:{host,port:9198}, hub:{host,port:4418}, logging:{host,port:4518}};
fs.writeFileSync(path.join(dir, "firebase.json"), JSON.stringify({emulators}));
env.PLAYWRIGHT_MODULE = process.env.PLAYWRIGHT_MODULE || path.join(os.homedir(),
  ".cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright");
env.QA_CHROME = process.env.QA_CHROME || "C:/Program Files/Google/Chrome/Application/chrome.exe";
for (const key of ["USERPROFILE","APPDATA","LOCALAPPDATA","ProgramFiles","ProgramFiles(x86)","ProgramW6432","ALLUSERSPROFILE","ProgramData"])
  if (process.env[key]) env["QA_BROWSER_"+key] = process.env[key];
run([...args, "auth", "node ../../functions/scripts/qa-auth-session.cjs"], dir, env);
