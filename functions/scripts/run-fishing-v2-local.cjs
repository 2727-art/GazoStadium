"use strict";

// Run from the repository with Node 24, Java 21, functions dependencies and
// firebase-tools 15.36.0 (either installed locally or already in the npx cache).
// The demo ID and ports are fixed by quest-shop-emulator.test.js.
// node functions/scripts/run-fishing-v2-local.cjs [--legacy|--v2|--voyage|--release|--demo|--play|--browser]
// With no arguments run all three Firebase integration suites.
const {spawnSync} = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const root = path.resolve(__dirname, "../..");
const project = "demo-gazostadium";
const cliVersion = "15.36.0";
const host = "127.0.0.1";
const ports = {auth:9099, database:9000, firestore:8080, functions:5001};
const inside = process.argv[2] === "--inside";
const mode = process.argv[inside ? 3 : 2];
if (require.main===module && mode !== undefined && !["--legacy","--v2","--demo","--voyage","--release","--play","--browser"].includes(mode)) {
  throw new Error("Expected --legacy, --v2, --demo, --voyage, --release, --play, --browser or no arguments.");
}

function run(args, cwd, env = process.env) {
  const child = spawnSync(process.execPath, args, {cwd, env, stdio:"inherit", windowsHide:true});
  if (child.error) throw child.error;
  if (child.status !== 0) throw new Error("Local Firebase check failed (" + (child.signal || child.status) + ")");
}

function findTools() {
  const caches = [process.env.npm_config_cache, path.join(os.homedir(), "AppData/Local/npm-cache"),
    path.join(os.homedir(), ".npm")].filter(Boolean);
  const paths = [path.join(root, "functions/node_modules"), path.join(root, "node_modules")];
  for (const cache of caches) {
    const npx = path.join(cache, "_npx");
    if (fs.existsSync(npx)) {
      for (const dir of fs.readdirSync(npx)) paths.push(path.join(npx, dir, "node_modules"));
    }
  }
  for (const modules of paths) {
    const folder = path.join(modules, "firebase-tools");
    const manifest = path.join(folder, "package.json");
    if (fs.existsSync(manifest) && JSON.parse(fs.readFileSync(manifest, "utf8")).version === cliVersion) {
      return path.join(folder, "lib/bin/firebase.js");
    }
  }
  throw new Error("Cache firebase-tools@" + cliVersion + " before running this offline check.");
}

function prepare(dir) {
  // Do not copy .firebaserc, .env files, developer credentials or production hosting settings.
  fs.writeFileSync(path.join(dir, ".gitignore"), "*\n");
  const copy = file => fs.copyFileSync(path.join(root, file), path.join(dir, file));
  for (const file of ["database.rules.json","firestore.rules","firestore.indexes.json"]) copy(file);
  fs.mkdirSync(path.join(dir, "functions"));
  copy("functions/package.json");
  fs.writeFileSync(path.join(dir,"functions/index.js"),
    'module.exports = require("../../../functions/index.js");\n');
  const emulators = {ui:{enabled:false}, singleProjectMode:true};
  for (const [name,port] of Object.entries(ports)) emulators[name] = {host,port};
  const config = {
    functions:{source:"functions", runtime:"nodejs24"},
    firestore:{rules:"firestore.rules", indexes:"firestore.indexes.json"},
    database:{rules:"database.rules.json"}, emulators,
  };
  fs.writeFileSync(path.join(dir, "firebase.json"), JSON.stringify(config));
}

function start() {
  const cli = findTools();
  const cache = process.env.FIREBASE_EMULATORS_PATH || path.join(os.homedir(), ".cache/firebase/emulators");
  for (const file of ["cloud-firestore-emulator-v1.22.0.jar", "firebase-database-emulator-v4.11.2.jar"]) {
    if (!fs.existsSync(path.join(cache, file))) throw new Error("Emulator is not cached: " + file);
  }
  const tmp = path.join(root, "tmp");
  fs.mkdirSync(tmp, {recursive:true});
  const dir = fs.mkdtempSync(path.join(tmp, "fishing-v2-"));
  prepare(dir);
  console.log("Isolated demo directory:",dir);
  const env=isolatedEnv(dir,cache);
  run([cli, "emulators:exec", "--non-interactive", "--config", "firebase.json",
    "--project", project, "--only", Object.keys(ports).join(","),
    "node ../../functions/scripts/run-fishing-v2-local.cjs --inside" + (mode ? " " + mode : "")], dir, env);
}

function isolatedEnv(dir,cache){
  // The CLI records its environment in firebase-debug.log. Pass only runtime essentials.
  const env = {};
  for (const name of ["PATHEXT", "ComSpec", "SystemRoot", "windir", "SystemDrive",
    "TEMP", "TMP", "TMPDIR", "JAVA_HOME", "LANG", "LC_ALL", "SHELL", "CODEX_SANDBOX_NETWORK_DISABLED"]) {
    if (process.env[name]) env[name] = process.env[name];
  }
  Object.assign(env, {
    PATH:process.env.PATH, HOME:dir, USERPROFILE:dir, APPDATA:dir, LOCALAPPDATA:dir,
    CI:"true", NO_UPDATE_NOTIFIER:"true", npm_config_offline:"true", XDG_CONFIG_HOME:dir,
    CLOUDSDK_CONFIG:dir, FIREBASE_EMULATORS_PATH:cache, GCLOUD_PROJECT:project,
    METADATA_SERVER_DETECTION:"none",
    NODE_PATH:path.join(root,"functions/node_modules"),
  });
  if(mode==="--browser"){
    for(const key of ["USERPROFILE","LOCALAPPDATA","APPDATA","ProgramFiles","ProgramFiles(x86)","ProgramW6432","ALLUSERSPROFILE","ProgramData"])
      if(process.env[key])env["QA_"+key]=process.env[key];
    env.PLAYWRIGHT_MODULE=process.env.PLAYWRIGHT_MODULE||path.join(os.homedir(),
      ".cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright");
    env.QUEST_QA_CHROME=process.env.QUEST_QA_CHROME||"C:/Program Files/Google/Chrome/Application/chrome.exe";
  }
  return env;
}

async function seedDemo(){
  const {initializeApp,deleteApp}=require("firebase-admin/app");
  const {getFirestore}=require("firebase-admin/firestore");
  const {createQuestRules}=require("../quest-expedition");
  const {initialFishing}=require("../quest-fishing");
  const rules=createQuestRules(await import("../quest-engine/game-core.mjs"),await import("../quest-engine/gear-catalog.mjs"),
    require("firebase-functions/v2/https").HttpsError);
  const state=rules.load({},false,{});
  const app=initializeApp({projectId:project});
  try {
    // A disposable trial starts open. An unconfigured installation is closed.
    await require("../quest-lake-release").transact(getFirestore(app),
      {action:"set",mode:"open",expectedRevision:0});
    await getFirestore(app).doc("questInventories/fishing-demo-801").create({
      ...state,...rules.projection(state),equipmentVersion:1,
      fishing:{...initialFishing(),xp:801,journal:{minnow:{count:801,maxLengthMm:42}}},
    });
  } finally {await deleteApp(app);}
}

async function tests() {
  if (process.env.GCLOUD_PROJECT !== project ||
      process.env.FIRESTORE_EMULATOR_HOST !== host + ":" + ports.firestore ||
      process.env.FIREBASE_DATABASE_EMULATOR_HOST !== host + ":" + ports.database ||
      process.env.FIREBASE_AUTH_EMULATOR_HOST !== host + ":" + ports.auth) {
    throw new Error("Refusing to run outside the loopback demo.");
  }
  run(["functions/scripts/init-quest-emulator.cjs"],root);
  if(mode==="--release"){
    // A clean, separate project instance. Do not pre-open it for demo users.
    run(["--test","functions/test/quest-lake-release-emulator.test.js"],root,
      {...process.env,RUN_QUEST_RELEASE_EMULATOR:"1"});
    return;
  }
  if(mode!=="--legacy")await seedDemo();
  if(mode==="--play"||mode==="--browser"){
    const server=await require("./stage-quest-lake.cjs").serve();
    try {
      if(mode==="--browser"){
        const voyage=require("./qa-quest-voyage.cjs");
        await voyage({trialOnly:true});
        await voyage({checkRelease:true});
      }else await new Promise(resolve=>server.once("close",resolve));
    } finally {server.close();server.closeAllConnections();}
    return;
  }
  if(mode==="--demo"){
    console.log("Ready: fishing-demo-801. Use fishing-v2-local.cjs in a second terminal. Stops in 15 minutes or with Ctrl+C.");
    await new Promise(resolve=>setTimeout(resolve,15*60*1000));
    return;
  }
  const files = [];
  if (!mode||mode==="--legacy") files.push("functions/test/quest-shop-emulator.test.js");
  if (!mode||mode==="--v2"||mode==="--voyage") files.push("functions/test/quest-integration-current-emulator.test.js");
  if (!mode||mode==="--voyage") files.push("functions/test/quest-voyage-emulator.test.js");
  run(["--test","--test-concurrency=1",...files],root,{
      ...process.env,RUN_QUEST_SHOP_EMULATOR:"1",RUN_QUEST_FISHING_V2_EMULATOR:"1",
    });
}

if(require.main===module){
  if (inside) tests().then(()=>{if(mode==="--browser")process.exit(0);}).catch(error=>{console.error(error);process.exit(1);});
  else start();
}
module.exports={run,findTools,isolatedEnv,prepare};
