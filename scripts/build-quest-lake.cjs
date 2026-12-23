"use strict";

// Offline build. Never start an emulator, copy a save, or rewrite the town's
// Firebase SDK/configuration. Only the generated /quest/lake/ tree is public.
const fs = require("node:fs/promises");
const path = require("node:path");
const { createHash } = require("node:crypto");
const { Script } = require("node:vm");
const { harborFiles } = require("../quest/stage-harbor.cjs");
const root = path.resolve(__dirname, "..");
const source = path.join(root, "tools/mizukagami/shallows");
const output = path.join(root, "quest/lake");
const linked = /(<(?:script|link)\b[^>]*?\b(?:href|src)="\.\/)([^"?]+)(?:\?[^"]*)?"/g;
const textures = {
  "angler-detail": "cloth hair leather skin straw",
  "craft-detail": "braid bronze plank polish",
  "fish-detail": "fin scales swim",
  "ember-detail": "charcoal convection",
  "kitten-detail": "fleece iris leather",
  "land-detail": "bark cedar glaze leaf mineral strata",
  "light-detail": "air canopy mist",
  "water-detail": "flux ripple wave",
  views: "beach blue cove dragon eddy falls hollow lower strait",
  gear: "astral-crown bronze-edge crescent-saber crystal-rapier dawn-brand drake-scale ember-brand frost-fang hunting-saber iron-shield iron-sword marlin-sword mirror-ice oak-round ore-kite pearl-shield rim-buckler silver-wing star-ring sun-disc wood-shield wood-sword",
};
const assets = ["vendor/three.LICENSE.txt", "kitten-detail/pier.mjs",
  "sound/lake.mp3", "sound/morning.mp3", "sound/shore.mp3", "sound/leaves.mp3",
  "sound/oar.wav", "sound/call.wav", "sound/purr.wav", "sound/yawn.wav",
  "sound/reply.wav", "sound/sweet.wav", "sound/trill.wav", "sound/breath.wav",
  "sound/cove.mp3", "sound/flight.mp3", "sound/beach.mp3", "sound/ripple.wav",
  "sound/hollow.mp3", "sound/maple.wav", "sound/strait.mp3", "sound/surf.mp3",
  "sound/blue.mp3", "sound/leap.wav", "sound/falls.mp3", "sound/mist.mp3",
  "sound/eddy.mp3", "sound/pass.mp3", "sound/dragon.mp3", "sound/shadow.mp3"];
const radio = require(path.join(source, "radio-clock.js"));
for (const clip of radio.catalogue) assets.push("radio/" + clip + ".mp3");
for (const [dir, names] of Object.entries(textures)) {
  for (const name of names.split(" ")) assets.push(dir + "/" + name + (dir === "views" ? ".jpg" : ".png"));
}
const version = bytes => createHash("sha256").update(bytes).digest("hex").slice(0, 12);
function publicCode(code) {
  return code.replace(/<!-- @preview-only -->[\s\S]*?<!-- @end-preview -->/g, "")
    .replace(/^[ \t]*\/\/ @preview-only\r?\n[\s\S]*?^[ \t]*\/\/ @end-preview\r?$/gm, "");
}

async function collect() {
  const files = new Map();
  const read = name => fs.readFile(path.join(source, name));
  let html = publicCode((await read("index.html")).toString())
    .replace("<!-- @lake-help -->", "<p>釣り成功時、釣りLv.20から「真珠貝の盾」が5,000分の1、Lv.40から「カジキの剣」が10,000分の1で手に入ります。装飾品の抽選は別に行います。</p>");
  for (const [, , name] of html.matchAll(linked)) {
    if (!/^(?:[a-z0-9-]+\.(?:js|css)|vendor\/three\.min\.js)$/.test(name)) throw Error("Invalid lake entry: " + name);
    if (files.has(name)) throw Error("Duplicate lake entry: " + name);
    let data;
    if (name === "quest-link.js") data = await fs.readFile(path.join(__dirname, "quest-lake-link.js"));
    else if (name === "lake-sky.js") data = await fs.readFile(path.join(root, "functions/quest-lake-sky.js"));
    else data = await read(name);
    if (name === "creel.js" || name === "lake.js" || name === "market.js") data = Buffer.from(publicCode(data.toString()));
    files.set(name, data);
  }
  html = html.replace(linked, (_, prefix, name) => prefix + name + "?v=" + version(files.get(name)) + '"');
  files.set("index.html", Buffer.from(html));
  for (const name of assets) files.set(name, await read(name));
  for (const [name, contents] of await harborFiles()) files.set("town/" + name, Buffer.from(contents));
  return files;
}

async function validate(files) {
  const required = ["index.html", "lake.js", "lake-sky.js", "lake-reply.js", "lake-cloud.js", "creel.js", "quest-link.js",
    "vendor/three.min.js", "town/meeting-scene.mjs", "radio-episodes.js", "radio-clock.js",
    "radio-lengths.js", "radio.js", ...assets];
  for (const name of required) if (!files.has(name)) throw Error("Missing lake asset: " + name);
  const page = files.get("index.html").toString();
  for (const [tag, , name] of page.matchAll(linked)) {
    if (!files.has(name) || !tag.endsWith("?v=" + version(files.get(name)) + '"')) throw Error("Stale lake link: " + name);
  }
  let total = 0, largest = 0;
  const scripts = new Map();
  for (const [name, data] of files) {
    if (!/^(?:index\.html|[a-z0-9-]+\.(?:js|css)|town\/[a-z0-9-]+\.(?:mjs|css)|vendor\/three\.min\.js)$/.test(name) &&
        !assets.includes(name)) throw Error("Unexpected lake file: " + name);
    if (!data.length || data.length > 25 * 1024 * 1024) throw Error("Invalid lake asset size: " + name);
    total += data.length;
    largest = Math.max(largest, data.length);
    if (!/\.(?:html|m?js|css)$/.test(name)) continue;
    const code = data.toString();
    if (/@(?:preview-only|end-preview|lake-help)|\/trial\/|grantTrialCredit|80 Pay|window\.lakeTest|demo-api-key|ローカル版|連携体験|体験版の写真/.test(code) ||
        /(?:^|[\/.-])(?:demo|qa|test|trial)(?:[\/.-]|$)/.test(name)) throw Error("Preview code in " + name);
    if (name.endsWith(".js")) new Script(code, { filename: name });
    if (name.endsWith(".mjs") || name.endsWith(".css") || name === "lake-cloud.js") scripts.set(name, code);
  }
  // Check imports both ways across the shared town/lake boundary.
  for (const name of ["harbor.mjs", "harbor.css"]) {
    scripts.set("../" + name, await fs.readFile(path.join(root, "quest", name), "utf8"));
  }
  for (const [name, code] of scripts) {
    const refs = name.endsWith(".css") ? /url\(\s*["']?(\.[^"')]+)["']?\s*\)/g :
      /(?:\bfrom\s*|\bimport\s*\(?\s*)["'](\.[^"']+)["']/g;
    for (const [, ref] of code.matchAll(refs)) {
      const absolute = path.posix.join("/quest/lake", path.posix.dirname(name), ref.split("?")[0]);
      const target = path.posix.relative("/quest/lake", absolute);
      if (files.has(target)) continue;
      if (/^\.\.\/(?:\.\.\/)?[a-z0-9-]+\.m?js$/.test(target)) {
        await fs.access(path.resolve(output, target));
      } else throw Error("Missing dependency: " + name + " -> " + ref);
    }
  }
  return { files: files.size, bytes: total, largest };
}

// Refuse unexpected output instead of publishing stale demos or deleting local files.
async function checkOutput(files, dir = output, prefix = "") {
  for (const entry of await fs.readdir(dir, { withFileTypes: true })) {
    const name = prefix + entry.name;
    if (entry.isDirectory() && [...files.keys()].some(file => file.startsWith(name + "/"))) {
      await checkOutput(files, path.join(dir, entry.name), name + "/");
    } else if (!entry.isFile() || !files.has(name)) throw Error("Unexpected output in quest/lake: " + name);
  }
}

async function build() {
  const files = await collect();
  const stats = await validate(files);
  await fs.mkdir(output, { recursive: true });
  if ((await fs.lstat(output)).isSymbolicLink()) throw Error("Refusing linked quest/lake output");
  await checkOutput(files);
  for (const [name, data] of files) {
    const target = path.join(output, name);
    await fs.mkdir(path.dirname(target), { recursive: true });
    await fs.writeFile(target, data);
  }
  console.log("Prepared /quest/lake/", stats);
  return stats;
}
module.exports = { build, collect, validate };
if (require.main === module) build().catch(error => { console.error(error); process.exitCode = 1; });
